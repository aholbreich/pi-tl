import type { ExtensionContext } from "@earendil-works/pi-coding-agent";
import { ledgerErrorMessage } from "../../application/ledger-errors.js";
import { availableEdits, executeEdit, type EditChange, type EditOperation } from "../../application/use-cases/task-edits.js";
import { agentActor, guardedActor } from "../../domain/claims.js";
import type { Priority, Task } from "../../domain/task.js";
import { notifier, heldMessage } from "./workflow.js";
import { openAnswerPanel } from "../answer/panel.js";
import type { AnswerLedger } from "../answer/inbox.js";

type TaskEdit = {
	label: string;
	actor: string;
	done: string;
	ask: (ctx: ExtensionContext, task: Task) => Promise<EditChange | undefined>;
};

/**
 * Let the developer pick and apply one edit to a task. With `only`, that edit is
 * applied directly without the menu. A saved answer may also request a handoff.
 */
export async function editTask(
	ledger: AnswerLedger,
	ctx: ExtensionContext,
	id: string,
	only?: EditOperation["kind"],
): Promise<boolean | { resume: string }> {
	if (only === "resolve") return openAnswerPanel(ledger, ctx, id);
	let task: Task;
	try {
		task = await ledger.readTask(ctx.cwd, id);
	} catch (error) {
		ctx.ui.notify(ledgerErrorMessage(error), "error");
		return false;
	}

	const sessionId = ctx.sessionManager.getSessionId();
	const now = Date.now();
	const guard = guardedActor(task, sessionId, now);
	const edits = availableEdits(task, sessionId, now).filter((edit) => !only || edit.kind === only);
	if (edits.length === 0) {
		ctx.ui.notify(`${id} is ${task.status}; there is nothing to edit.`, "info");
		return false;
	}

	const title = guard.holder && guard.holder !== agentActor(sessionId)
		? `Edit ${id} (${task.status}). ${heldMessage(task, guard.holder)}`
		: `Edit ${id} (${task.status})`;
	const forms = edits.map((edit) => formFor(task, edit));
	const label = only ? forms[0]?.label : await ctx.ui.select(title, forms.map((edit) => edit.label));
	const form = forms.find((entry) => entry.label === label);
	if (!form) return false;
	if ("resolve" in form) return openAnswerPanel(ledger, ctx, id);

	const change = await form.ask(ctx, task);
	if (!change) return false;
	if (!await executeEdit(ledger, ctx.cwd, id, form.actor, notifier(ctx), change)) return false;
	ctx.ui.notify(form.done, "info");
	return true;
}

function formFor(task: Task, operation: EditOperation): TaskEdit | { label: string; resolve: true } {
	const form = (label: string, done: string, ask: TaskEdit["ask"]): TaskEdit => ({ label, actor: operation.actor, done, ask });
	switch (operation.kind) {
		case "resolve":
			return { label: "Answer question", resolve: true };
		case "edit-body":
			return form(
				"Edit body",
				`Updated the body of ${task.id}.`,
				async (ctx) => operation.change(await ctx.ui.editor(`Body of ${task.id}`, operation.description)),
			);
		case "append-note":
			return form("Add note", `Added a note to ${task.id}.`, async (ctx) => operation.change(await ctx.ui.input("Note", "")));
		case "change-priority":
			return form("Change priority", `Changed the priority of ${task.id}.`, async (ctx) => {
				const choice = await ctx.ui.select(`Priority of ${task.id} (now ${task.priority})`, ["high", "medium", "low"]);
				return choice ? operation.change(choice as Priority) : undefined;
			});
		case "close":
			return form("Close as done", `Closed ${task.id}.`, async (ctx) => operation.change(await ctx.ui.confirm("Close task?", `Close ${task.id} as done?`)));
		case "block":
			return form("Block", `Blocked ${task.id}.`, async (ctx) => operation.change(await ctx.ui.input("Reason for blocking", "")));
		case "unblock":
			return form("Unblock", `Unblocked ${task.id}.`, async () => operation.change());
		case "release":
			return form("Release claim", `Released ${task.id}.`, async () => operation.change());
	}
}
