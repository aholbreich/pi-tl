import type { ExtensionContext } from "@earendil-works/pi-coding-agent";
import { ledgerErrorMessage } from "../../application/ledger-errors.js";
import type { LedgerPort } from "../../application/ledger-port.js";
import { executeEdit } from "../../application/use-cases/task-edits.js";
import { parseRawTaskEdit, rawEditChange, rawTaskDocument, withProblemComments } from "../../application/use-cases/task-raw-edit.js";
import { HUMAN_ACTOR } from "../../domain/claims.js";
import { FINAL_TASK_STATUSES, type Task } from "../../domain/task.js";
import { notifier } from "./workflow.js";

/**
 * Let the developer edit a task as one document (front matter fields and body).
 * A document with problems is not saved: the problems are shown and the editor
 * reopens with the developer's text; cancelling changes nothing. Returns whether
 * the ledger changed.
 */
export async function editTaskRaw(
	ledger: Pick<LedgerPort, "readTask" | "readInventory" | "changeAs">,
	ctx: ExtensionContext,
	id: string,
): Promise<boolean> {
	let task: Task;
	let inventory: Task[];
	try {
		task = await ledger.readTask(ctx.cwd, id);
		inventory = (await ledger.readInventory(ctx.cwd)).inventory;
	} catch (error) {
		ctx.ui.notify(ledgerErrorMessage(error), "error");
		return false;
	}
	if (FINAL_TASK_STATUSES.has(task.status)) {
		ctx.ui.notify(`${id} is ${task.status}; there is nothing to edit.`, "info");
		return false;
	}

	let text = await ctx.ui.editor(`Raw edit of ${id}`, rawTaskDocument(task));
	while (text !== undefined) {
		const parsed = parseRawTaskEdit(text, task, inventory);
		if ("errors" in parsed) {
			ctx.ui.notify(["Not saved:", ...parsed.errors.map((error) => `• ${error}`)].join("\n"), "error");
			text = await ctx.ui.editor(`Raw edit of ${id}`, withProblemComments(text, parsed.errors));
			continue;
		}
		const change = rawEditChange(task, parsed.edit);
		if (!change || !await executeEdit(ledger, ctx.cwd, id, HUMAN_ACTOR, notifier(ctx), change)) return false;
		ctx.ui.notify(`Updated ${id}.`, "info");
		return true;
	}
	return false;
}
