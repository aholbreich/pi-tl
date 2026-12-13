import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { openTaskLedgerBoard } from "./board.js";
import type { LifecycleAction } from "./board-state.js";
import { ledgerErrorMessage } from "./application/ledger-errors.js";
import type { Ledger, LedgerPort, Notify } from "./application/ledger-port.js";
import { activeClaimHolder, agentActor, HUMAN_ACTOR } from "./domain/claims.js";
import type { Priority, Task } from "./domain/task.js";
import { buildCapturePrompt, buildTriagePrompt, buildTaskWorkflowPrompt, type WorkflowAction } from "./prompts.js";

const TL_BOARD_SHORTCUT = "alt+l";

type BoardActionLedger = Pick<LedgerPort, "readInventory" | "readDetails" | "readTask" | "claim" | "cancel" | "remove" | "changeAs">;
type CommandLedger = BoardActionLedger & Pick<LedgerPort, "discover" | "init">;

const LIFECYCLE_ACTIONS = {
	cancel: {
		title: "Cancel task?",
		consequence: "This will mark the task as cancelled.",
		reasonTitle: "Reason for cancellation",
		reasonPlaceholder: "cancelled from board",
		defaultReason: "cancelled from board",
		verb: "Cancel",
		pastTense: "Cancelled",
	},
	remove: {
		title: "Remove task?",
		consequence: "This deletes the cancelled task; its history is kept.",
		reasonTitle: "Reason for removal",
		reasonPlaceholder: "created by mistake",
		defaultReason: "removed from board",
		verb: "Remove",
		pastTense: "Removed",
	},
} as const;

/**
 * Register user-facing slash commands.
 *
 * Slash commands are what you type in Pi, for example `/tl-board`.
 * They are different from tools: tools are called by the model, commands are
 * usually called directly by the user.
 */
export function registerTlCommands(pi: ExtensionAPI, ledger: CommandLedger, onLedgerChanged?: (ctx: ExtensionContext) => Promise<void>): void {
	pi.registerCommand("tl-capture", {
		description: "Capture rough todos and ask the agent to refine them into task ledger tasks",
		handler: async (args, ctx) => {
			const initialText = args.trim();
			const captured = await ctx.ui.editor(
				"Capture rough todos for tl",
				initialText || "- ",
			);
			const todos = captured?.trim();
			if (!todos || todos === "-") {
				ctx.ui.notify("No todos captured.", "info");
				return;
			}

			pi.sendUserMessage(buildCapturePrompt(todos), ctx.isIdle() ? undefined : { deliverAs: "followUp" });
			ctx.ui.notify("Sent captured todos to the agent for refinement.", "info");
		},
	});

	pi.registerCommand("tl-triage", {
		description: "Ask the agent to triage the task ledger for duplicates, gaps, stale items, and missing dependencies",
		handler: async (_args, ctx) => {
			const found = await ledger.discover(ctx.cwd);
			if (found.kind !== "available") {
				ctx.ui.notify(found.message, found.kind === "absent" ? "info" : "error");
				return;
			}

			pi.sendUserMessage(buildTriagePrompt(), ctx.isIdle() ? undefined : { deliverAs: "followUp" });
			ctx.ui.notify("Sent triage request to the agent.", "info");
		},
	});

	pi.registerCommand("tl-board", {
		description: "Open a keyboard-navigable Task Ledger board overlay",
		handler: async (_args, ctx) => openBoardAndHandleSelection(pi, ledger, ctx, onLedgerChanged),
	});

	pi.registerShortcut(TL_BOARD_SHORTCUT, {
		description: "Open Task Ledger board",
		handler: async (ctx) => openBoardAndHandleSelection(pi, ledger, ctx, onLedgerChanged),
	});

	pi.registerCommand("tl-init", {
		description: "Initialize task ledger in this repository after confirmation",
		handler: async (_args, ctx) => {
			const found = await ledger.discover(ctx.cwd);
			if (found.kind === "error") {
				ctx.ui.notify(found.message, "error");
				return;
			}
			if (found.kind === "available") {
				ctx.ui.notify("A task ledger already exists in this directory or a parent directory.", "info");
				return;
			}

			const ok = await ctx.ui.confirm("Initialize task ledger?", `Create .tl/ in ${ctx.cwd}?`);
			if (!ok) return;
			if (!await ledger.init(ctx.cwd, (message, level) => ctx.ui.notify(message, level))) return;
			await onLedgerChanged?.(ctx);
			ctx.ui.notify(`Initialized task ledger in ${ctx.cwd}.`, "info");
		},
	});
}

async function openBoardAndHandleSelection(pi: ExtensionAPI, ledger: BoardActionLedger, ctx: ExtensionContext, onLedgerChanged?: (ctx: ExtensionContext) => Promise<void>): Promise<void> {
	// Re-open the board after lifecycle actions (cancel/remove) so the user
	// can continue browsing without the overlay losing keyboard focus.
	while (true) {
		const selection = await openTaskLedgerBoard(ledger, ctx);
		if (!selection) return;

		if (selection.action === "edit") {
			if (await editTask(ledger, ctx, selection.id)) await onLedgerChanged?.(ctx);
			continue;
		}
		if (selection.action === "cancel" || selection.action === "remove") {
			await confirmAndRunLifecycleAction(ledger, ctx, selection.action, selection.id, onLedgerChanged);
			continue;
		}
		if (selection.action === "implement") {
			// Like Alt+I: claim for this session first; a rejected claim keeps the board open.
			const actor = agentActor(ctx.sessionManager.getSessionId());
			if (!await ledger.claim(ctx.cwd, selection.id, actor, notifier(ctx))) continue;
			await onLedgerChanged?.(ctx);
			requestWorkflow(pi, ctx, selection.action, selection.id, true);
			return;
		}

		requestWorkflow(pi, ctx, selection.action, selection.id);
		return;
	}
}

/** Ask for confirmation and a reason, then cancel or remove the task as the human actor. */
async function confirmAndRunLifecycleAction(
	ledger: Pick<LedgerPort, "readTask" | "cancel" | "remove">,
	ctx: ExtensionContext,
	action: Exclude<LifecycleAction, "edit">,
	id: string,
	onLedgerChanged?: (ctx: ExtensionContext) => Promise<void>,
): Promise<void> {
	const text = LIFECYCLE_ACTIONS[action];
	// The spec only allows removing cancelled tasks; refuse before asking anything.
	if (action === "remove" && !await isCancelled(ledger, ctx, id)) return;
	// Cancelling a claimed task needs the claim holder; refuse before asking anything.
	const actor = action === "cancel" ? await cancellingActor(ledger, ctx, id) : undefined;
	if (action === "cancel" && !actor) return;

	const confirmed = await ctx.ui.confirm(text.title, `${text.verb} ${id}? ${text.consequence}`);
	if (!confirmed) return;

	const reason = (await ctx.ui.input(text.reasonTitle, text.reasonPlaceholder))?.trim() || text.defaultReason;
	const notify = notifier(ctx);
	const changed = action === "cancel"
		? await ledger.cancel(ctx.cwd, id, reason, notify, actor)
		: await ledger.remove(ctx.cwd, id, reason, notify);
	if (!changed) return;
	await onLedgerChanged?.(ctx);
	ctx.ui.notify(`${text.pastTense} ${id}.`, "info");
}

async function isCancelled(ledger: Pick<LedgerPort, "readTask">, ctx: ExtensionContext, id: string): Promise<boolean> {
	let status: string;
	try {
		status = (await ledger.readTask(ctx.cwd, id)).status;
	} catch (error) {
		ctx.ui.notify(ledgerErrorMessage(error), "error");
		return false;
	}
	if (status === "cancelled") return true;
	ctx.ui.notify(`Cannot remove ${id} while it is ${status}. Cancel it first (c in task details), then remove it.`, "warning");
	return false;
}

function requestWorkflow(pi: ExtensionAPI, ctx: ExtensionContext, action: WorkflowAction, id: string, claimed = false): void {
	pi.sendUserMessage(buildTaskWorkflowPrompt(id, action, { claimed }), ctx.isIdle() ? undefined : { deliverAs: "followUp" });
	ctx.ui.notify(`Sent ${action} request for ${id} to the agent.`, "info");
}

function notifier(ctx: ExtensionContext): Notify {
	return (message, level) => ctx.ui.notify(message, level);
}

type TaskEdit = {
	label: string;
	/** Collects details from the developer; undefined means the developer backed out. */
	ask: (ctx: ExtensionContext, task: Task) => Promise<((ledger: Ledger, actor: string) => Promise<unknown>) | undefined>;
	done: string;
	/** Defaults to the developer (`human`). */
	actor?: string;
};

const ACTIVE: ReadonlySet<string> = new Set(["open", "in_progress"]);
const FINAL: ReadonlySet<string> = new Set(["done", "cancelled"]);

/** Edits offered for a task in its current status; the ledger still enforces the rules. */
/**
 * Who may make claim-guarded changes (close, release, cancel): the developer
 * when no one holds an active claim, this session's agent when it holds it,
 * nobody here when another actor does.
 */
function guardedActor(task: Task, ctx: ExtensionContext): { actor?: string; holder?: string } {
	const holder = activeClaimHolder(task, Date.now());
	if (!holder) return { actor: HUMAN_ACTOR };
	if (holder === agentActor(ctx.sessionManager.getSessionId())) return { actor: holder, holder };
	return { holder };
}

function heldMessage(task: Task, holder: string): string {
	return `${task.id} is claimed by ${holder} until ${task.claim?.expires_at ?? "further notice"}. Ask them to release it, or wait until the claim expires.`;
}

async function cancellingActor(ledger: Pick<LedgerPort, "readTask">, ctx: ExtensionContext, id: string): Promise<string | undefined> {
	let task: Task;
	try {
		task = await ledger.readTask(ctx.cwd, id);
	} catch (error) {
		ctx.ui.notify(ledgerErrorMessage(error), "error");
		return undefined;
	}
	const { actor, holder } = guardedActor(task, ctx);
	if (!actor && holder) ctx.ui.notify(`Cannot cancel ${id}: ${heldMessage(task, holder)}`, "warning");
	return actor;
}

function editsFor(task: Task, ctx: ExtensionContext): TaskEdit[] {
	const guarded = guardedActor(task, ctx);
	const id = task.id;
	const edits: TaskEdit[] = [];
	if (task.status === "pending_human") {
		edits.push({
			label: `Answer: ${task.pending?.question ?? "pending question"}`,
			ask: async (ctx) => withText(await ctx.ui.input("Answer", task.pending?.question ?? ""), (message) => (ledger, actor) => ledger.resolve(id, { actor, message })),
			done: `Answered ${id}; it is open again.`,
		});
	}
	if (!FINAL.has(task.status)) {
		edits.push({
			label: "Add note",
			ask: async (ctx) => withText(await ctx.ui.input("Note", ""), (message) => (ledger, actor) => ledger.appendNote(id, { actor, message })),
			done: `Added a note to ${id}.`,
		});
		edits.push({
			label: "Change priority",
			ask: async (ctx) => {
				const choice = await ctx.ui.select(`Priority of ${id} (now ${task.priority})`, ["high", "medium", "low"]);
				if (!choice || choice === task.priority) return undefined;
				return (ledger, actor) => ledger.refine(id, { actor, priority: choice as Priority });
			},
			done: `Changed the priority of ${id}.`,
		});
	}
	if (ACTIVE.has(task.status)) {
		if (guarded.actor) edits.push({
			actor: guarded.actor,
			label: "Close as done",
			ask: async (ctx) => await ctx.ui.confirm("Close task?", `Close ${id} as done?`) ? (ledger, actor) => ledger.close(id, { actor }) : undefined,
			done: `Closed ${id}.`,
		});
		edits.push({
			label: "Block",
			ask: async (ctx) => withText(await ctx.ui.input("Reason for blocking", ""), (message) => (ledger, actor) => ledger.block(id, { actor, message })),
			done: `Blocked ${id}.`,
		});
	}
	if (task.status === "blocked") {
		edits.push({ label: "Unblock", ask: async () => (ledger, actor) => ledger.unblock(id, { actor }), done: `Unblocked ${id}.` });
	}
	if (task.status === "in_progress" && guarded.actor) {
		edits.push({ actor: guarded.actor, label: "Release claim", ask: async () => (ledger, actor) => ledger.release(id, { actor }), done: `Released ${id}.` });
	}
	return edits;
}

function withText<T>(text: string | undefined, build: (text: string) => T): T | undefined {
	const trimmed = text?.trim();
	return trimmed ? build(trimmed) : undefined;
}

/** Let the developer pick and apply one edit to a task, as the human actor. Returns whether the ledger changed. */
async function editTask(ledger: Pick<LedgerPort, "readTask" | "changeAs">, ctx: ExtensionContext, id: string): Promise<boolean> {
	let task: Task;
	try {
		task = await ledger.readTask(ctx.cwd, id);
	} catch (error) {
		ctx.ui.notify(ledgerErrorMessage(error), "error");
		return false;
	}
	const edits = editsFor(task, ctx);
	const { holder } = guardedActor(task, ctx);
	if (edits.length === 0) {
		ctx.ui.notify(`${id} is ${task.status}; there is nothing to edit.`, "info");
		return false;
	}
	// Explain why close and release are missing while someone else holds the claim.
	const title = holder && holder !== agentActor(ctx.sessionManager.getSessionId())
		? `Edit ${id} (${task.status}). ${heldMessage(task, holder)}`
		: `Edit ${id} (${task.status})`;
	const label = await ctx.ui.select(title, edits.map((edit) => edit.label));
	const edit = edits.find((entry) => entry.label === label);
	if (!edit) return false;
	const change = await edit.ask(ctx, task);
	if (!change) return false;
	if (!await ledger.changeAs(edit.actor ?? HUMAN_ACTOR, ctx.cwd, id, notifier(ctx), change)) return false;
	ctx.ui.notify(edit.done, "info");
	return true;
}
