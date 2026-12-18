import type { ExtensionContext } from "@earendil-works/pi-coding-agent";
import type { BoardFocus, BoardSelection } from "../board/state.js";
import { openTaskLedgerBoard } from "../board/controller.js";
import type { LedgerPort } from "../../application/ledger-port.js";
import { claimThenPrompt } from "../../application/use-cases/claim-then-prompt.js";
import type { EditAction } from "../../domain/actions.js";
import { agentActor } from "../../domain/claims.js";
import { newTasks } from "../capture/new-tasks.js";
import { confirmAndRunLifecycleAction } from "./lifecycle.js";
import { editTask } from "./task-edit-forms.js";
import { editTaskMetadata } from "./task-metadata-form.js";
import { editTaskRaw } from "./task-raw-edit-form.js";
import type { CommandDeps, SlashCommand } from "./types.js";
import { BOARD_KEY } from "../shared/keys.js";
import { notifier, requestWorkflow, resumeAnsweredTask } from "./workflow.js";

export const boardCommand: SlashCommand = {
	name: "tl-board",
	description: "Open a keyboard-navigable task ledger board",
	shortcut: { key: BOARD_KEY, description: "Open Task Ledger board" },
	handler: (deps, _args, ctx) => openBoardAndHandleSelection(deps, ctx),
};

type EditLedger = Pick<LedgerPort, "readInventory" | "readPendingQuestions" | "readTask" | "changeAs">;

async function openBoardAndHandleSelection(
	deps: CommandDeps, ctx: ExtensionContext,
): Promise<void> {
	let focus: BoardFocus | undefined;
	// Re-open the board after lifecycle actions (cancel/remove) so the developer
	// can continue browsing without the board losing keyboard focus.
	while (true) {
		const selection = await openTaskLedgerBoard(deps.ledger, ctx, focus);
		if (!selection) return;
		if (selection.action === "new") {
			const id = await newTasks(deps, ctx, selection.related) ?? selection.previous;
			focus = id ? { id } : undefined;
			continue;
		}
		if (await handleTaskAction(deps, ctx, selection)) return;
		focus = selection.focus;
	}
}

/** Return true when the board hands work to the agent. */
async function handleTaskAction(
	deps: CommandDeps, ctx: ExtensionContext, { action, id }: Exclude<BoardSelection, { action: "new" }>,
): Promise<boolean> {
	const { pi, ledger, onLedgerChanged } = deps;

	if (isEditAction(action)) return editSelection(deps, ctx, action, id);
	if (action === "cancel" || action === "remove") {
		await confirmAndRunLifecycleAction(ledger, ctx, action, id, onLedgerChanged);
		return false;
	}
	if (action === "implement") return implementSelection(deps, ctx, id);
	requestWorkflow(pi, ctx, action, id);
	return true;
}

/** Like Alt+I, claim first. A rejected claim keeps the board open. */
async function implementSelection({ pi, ledger, onLedgerChanged }: CommandDeps, ctx: ExtensionContext, id: string) {
	const actor = agentActor(ctx.sessionManager.getSessionId());
	return claimThenPrompt(ledger, ctx.cwd, id, actor, notifier(ctx), async () => {
		await onLedgerChanged?.(ctx);
		requestWorkflow(pi, ctx, "implement", id, true);
	});
}

function isEditAction(action: BoardSelection["action"]): action is EditAction {
	return action === "edit" || action === "edit-body" || action === "edit-metadata" || action === "edit-raw" || action === "answer";
}

async function editSelection({ pi, ledger, onLedgerChanged }: CommandDeps, ctx: ExtensionContext, action: EditAction, id: string) {
	const result = await runEdit(ledger, ctx, action, id);
	if (!result) return false;
	const sent = typeof result === "object" && await resumeAnsweredTask(pi, ledger, ctx, result.resume);
	await onLedgerChanged?.(ctx);
	return sent;
}

async function runEdit(ledger: EditLedger, ctx: ExtensionContext, action: EditAction, id: string) {
	if (action === "edit-metadata") return editTaskMetadata(ledger, ctx, id);
	if (action === "edit-raw") return editTaskRaw(ledger, ctx, id);
	return editTask(ledger, ctx, id, editKind(action));
}

/** "answer" and "edit-body" go straight to their form; "edit" shows the menu of all edits. */
function editKind(action: Exclude<EditAction, "edit-metadata" | "edit-raw">): "resolve" | "edit-body" | undefined {
	if (action === "answer") return "resolve";
	return action === "edit-body" ? action : undefined;
}
