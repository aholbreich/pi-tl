import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { openTaskLedgerBoard } from "./board.js";
import type { LifecycleAction } from "./board-state.js";
import { getTlVersion, isTlAvailable, isTlVersionCompatible, MIN_TL_VERSION } from "./cli.js";
import { ledgerErrorMessage } from "./ledger-feedback.js";
import { agentActor, type LedgerService, type Notify } from "./ledger-service.js";
import { buildCapturePrompt, buildTriagePrompt, buildTaskWorkflowPrompt, type WorkflowAction } from "./prompts.js";

const TL_BOARD_SHORTCUT = "alt+l";
const TL_INSTALL_GUIDE = "https://github.com/aholbreich/tl#installation-options";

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
export function registerTlCommands(pi: ExtensionAPI, ledger: LedgerService, onLedgerChanged?: (ctx: ExtensionContext) => Promise<void>): void {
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
			await warnAboutAgentCli(pi, ctx);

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

/** Initialization no longer needs the CLI, but agent workflows still do; warn without blocking. */
async function warnAboutAgentCli(pi: ExtensionAPI, ctx: ExtensionContext): Promise<void> {
	if (!await isTlAvailable(pi, ctx)) {
		ctx.ui.notify(`Cannot run the tl CLI on PATH. The ledger can still be initialized, but agent workflows need tl ${MIN_TL_VERSION} or newer. See ${TL_INSTALL_GUIDE}`, "warning");
		return;
	}
	const version = await getTlVersion(pi, ctx);
	if (version === null) {
		ctx.ui.notify(`Cannot verify tl version compatibility (minimum ${MIN_TL_VERSION}) for agent workflows. Initialization can still proceed. See ${TL_INSTALL_GUIDE}`, "warning");
	} else if (!isTlVersionCompatible(version)) {
		ctx.ui.notify(`tl ${version} is older than the supported minimum ${MIN_TL_VERSION}. Upgrade using ${TL_INSTALL_GUIDE}. Initialization can still proceed.`, "warning");
	}
}

async function openBoardAndHandleSelection(pi: ExtensionAPI, ledger: LedgerService, ctx: ExtensionContext, onLedgerChanged?: (ctx: ExtensionContext) => Promise<void>): Promise<void> {
	// Re-open the board after lifecycle actions (cancel/remove) so the user
	// can continue browsing without the overlay losing keyboard focus.
	while (true) {
		const selection = await openTaskLedgerBoard(ledger, ctx);
		if (!selection) return;

		if (selection.action === "cancel" || selection.action === "remove") {
			await confirmAndRunLifecycleAction(ledger, ctx, selection.action, selection.id, onLedgerChanged);
			continue;
		}

		requestWorkflow(pi, ctx, selection.action, selection.id);
		return;
	}
}

/** Ask for confirmation and a reason, then cancel or remove the task as the human actor. */
async function confirmAndRunLifecycleAction(
	ledger: LedgerService,
	ctx: ExtensionContext,
	action: LifecycleAction,
	id: string,
	onLedgerChanged?: (ctx: ExtensionContext) => Promise<void>,
): Promise<void> {
	const text = LIFECYCLE_ACTIONS[action];
	// The spec only allows removing cancelled tasks; refuse before asking anything.
	if (action === "remove" && !await isCancelled(ledger, ctx, id)) return;

	const confirmed = await ctx.ui.confirm(text.title, `${text.verb} ${id}? ${text.consequence}`);
	if (!confirmed) return;

	const reason = (await ctx.ui.input(text.reasonTitle, text.reasonPlaceholder))?.trim() || text.defaultReason;
	const notify: Notify = (message, level) => ctx.ui.notify(message, level);
	const changed = action === "cancel"
		? await ledger.cancel(ctx.cwd, id, reason, notify)
		: await ledger.remove(ctx.cwd, id, reason, notify);
	if (!changed) return;
	await onLedgerChanged?.(ctx);
	ctx.ui.notify(`${text.pastTense} ${id}.`, "info");
}

async function isCancelled(ledger: LedgerService, ctx: ExtensionContext, id: string): Promise<boolean> {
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

function requestWorkflow(pi: ExtensionAPI, ctx: ExtensionContext, action: WorkflowAction, id: string): void {
	const identity = action === "implement" ? { actor: agentActor(ctx.sessionManager.getSessionId()) } : undefined;
	pi.sendUserMessage(buildTaskWorkflowPrompt(id, action, identity), ctx.isIdle() ? undefined : { deliverAs: "followUp" });
	ctx.ui.notify(`Sent ${action} request for ${id} to the agent.`, "info");
}
