import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import type { BoardSelection } from "../board/state.js";
import { openTaskLedgerBoard } from "../board/controller.js";
import type { LedgerPort } from "../../application/ledger-port.js";
import { claimThenPrompt } from "../../application/use-cases/claim-then-prompt.js";
import type { EditAction } from "../../domain/actions.js";
import { agentActor } from "../../domain/claims.js";
import { confirmAndRunLifecycleAction } from "./lifecycle.js";
import { editTask } from "./task-edit-forms.js";
import { editTaskMetadata } from "./task-metadata-form.js";
import { editTaskRaw } from "./task-raw-edit-form.js";
import type { SlashCommand } from "./types.js";
import { notifier, requestWorkflow } from "./workflow.js";

const TL_BOARD_SHORTCUT = "alt+l";

export const boardCommand: SlashCommand = {
	name: "tl-board",
	description: "Open a keyboard-navigable task ledger board",
	shortcut: { key: TL_BOARD_SHORTCUT, description: "Open Task Ledger board" },
	handler: ({ pi, ledger, onLedgerChanged }, _args, ctx) =>
		openBoardAndHandleSelection(pi, ledger, ctx, onLedgerChanged),
};

type EditLedger = Pick<LedgerPort, "readInventory" | "readTask" | "changeAs">;

async function openBoardAndHandleSelection(
	pi: ExtensionAPI,
	ledger: EditLedger & Pick<LedgerPort, "readDetails" | "claim" | "cancel" | "remove">,
	ctx: ExtensionContext,
	onLedgerChanged?: (ctx: ExtensionContext) => Promise<void>,
): Promise<void> {
	// Re-open the board after lifecycle actions (cancel/remove) so the developer
	// can continue browsing without the board losing keyboard focus.
	while (true) {
		const selection = await openTaskLedgerBoard(ledger, ctx);
		if (!selection) return;
		const { action, id } = selection;

		if (isEditAction(action)) {
			if (await runEdit(ledger, ctx, action, id)) await onLedgerChanged?.(ctx);
			continue;
		}
		if (action === "cancel" || action === "remove") {
			await confirmAndRunLifecycleAction(ledger, ctx, action, id, onLedgerChanged);
			continue;
		}
		if (action === "implement") {
			// Like Alt+I: claim for this session first; a rejected claim keeps the board open.
			const actor = agentActor(ctx.sessionManager.getSessionId());
			const claimed = await claimThenPrompt(ledger, ctx.cwd, id, actor, notifier(ctx), async () => {
				await onLedgerChanged?.(ctx);
				requestWorkflow(pi, ctx, action, id, true);
			});
			if (!claimed) continue;
			return;
		}

		requestWorkflow(pi, ctx, action, id);
		return;
	}
}

function isEditAction(action: BoardSelection["action"]): action is EditAction {
	return action === "edit" || action === "edit-body" || action === "edit-metadata" || action === "edit-raw" || action === "answer";
}

async function runEdit(ledger: EditLedger, ctx: ExtensionContext, action: EditAction, id: string): Promise<boolean> {
	if (action === "edit-metadata") return editTaskMetadata(ledger, ctx, id);
	if (action === "edit-raw") return editTaskRaw(ledger, ctx, id);
	return editTask(ledger, ctx, id, editKind(action));
}

/** "answer" and "edit-body" go straight to their form; "edit" shows the menu of all edits. */
function editKind(action: Exclude<EditAction, "edit-metadata" | "edit-raw">): "resolve" | "edit-body" | undefined {
	if (action === "answer") return "resolve";
	return action === "edit-body" ? action : undefined;
}
