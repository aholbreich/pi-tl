import { guardedActor, HUMAN_ACTOR } from "../../domain/claims.js";
import { ACTIVE_TASK_STATUSES, FINAL_TASK_STATUSES, type Priority, type Task } from "../../domain/task.js";
import type { Ledger, LedgerPort, Notify } from "../ledger-port.js";

/** A ledger mutation built from the values the developer provided. */
export type EditChange = (ledger: Ledger, actor: string) => Promise<unknown>;

export type EditOperation =
	| { kind: "resolve"; actor: string; question: string; change: (message: string | undefined) => EditChange | undefined }
	| { kind: "edit-body"; actor: string; description: string; change: (description: string | undefined) => EditChange | undefined }
	| { kind: "append-note"; actor: string; change: (message: string | undefined) => EditChange | undefined }
	| { kind: "change-priority"; actor: string; change: (priority: Priority) => EditChange | undefined }
	| { kind: "close"; actor: string; change: (confirmed: boolean) => EditChange | undefined }
	| { kind: "block"; actor: string; change: (message: string | undefined) => EditChange | undefined }
	| { kind: "unblock"; actor: string; change: () => EditChange }
	| { kind: "release"; actor: string; change: () => EditChange };

/** The edits offered for a task in its current status; the ledger still enforces the rules. */
export function availableEdits(task: Task, sessionId: string, now: number): EditOperation[] {
	const guarded = guardedActor(task, sessionId, now);
	const id = task.id;
	const edits: EditOperation[] = [];

	if (task.status === "pending_human") edits.push(answerOperation(task));

	if (!FINAL_TASK_STATUSES.has(task.status)) {
		edits.push(editBodyOperation(task));
		edits.push({
			kind: "append-note",
			actor: HUMAN_ACTOR,
			change: textChange((message) => (ledger, actor) => ledger.appendNote(id, { actor, message })),
		});
		edits.push(changePriorityOperation(task));
	}

	if (ACTIVE_TASK_STATUSES.has(task.status)) {
		if (guarded.actor) {
			edits.push({
				kind: "close",
				actor: guarded.actor,
				change: (confirmed) => confirmed ? (ledger, actor) => ledger.close(id, { actor }) : undefined,
			});
		}
		edits.push({
			kind: "block",
			actor: HUMAN_ACTOR,
			change: textChange((message) => (ledger, actor) => ledger.block(id, { actor, message })),
		});
	}

	if (task.status === "blocked") {
		edits.push({
			kind: "unblock",
			actor: HUMAN_ACTOR,
			change: () => (ledger, actor) => ledger.unblock(id, { actor }),
		});
	}

	if (task.status === "in_progress" && guarded.actor) {
		edits.push({
			kind: "release",
			actor: guarded.actor,
			change: () => (ledger, actor) => ledger.release(id, { actor }),
		});
	}

	return edits;
}

export function answerOperation(task: Task): Extract<EditOperation, { kind: "resolve" }> {
	return {
		kind: "resolve",
		actor: HUMAN_ACTOR,
		question: task.pending?.question ?? "",
		change: textChange((message) => (ledger, actor) => ledger.resolve(task.id, { actor, message })),
	};
}

function changePriorityOperation(task: Task): EditOperation {
	return {
		kind: "change-priority",
		actor: HUMAN_ACTOR,
		change: (priority) => priority === task.priority
			? undefined
			: (ledger, actor) => ledger.refine(task.id, { actor, priority }),
	};
}

function editBodyOperation(task: Task): EditOperation {
	return {
		kind: "edit-body",
		actor: HUMAN_ACTOR,
		description: task.description,
		// A cancelled editor gives undefined; an emptied one clears the description.
		change: (description) => description === undefined || description.trim() === task.description.trim()
			? undefined
			: (ledger, actor) => ledger.refine(task.id, { actor, description }),
	};
}

/** Record one collected edit as `actor`; the change decides which ledger mutation runs. */
export async function executeEdit(
	ledger: Pick<LedgerPort, "changeAs">,
	cwd: string,
	id: string,
	actor: string,
	notify: Notify,
	change: EditChange,
): Promise<boolean> {
	return ledger.changeAs(actor, cwd, id, notify, change);
}

function textChange(build: (message: string) => (ledger: Ledger, actor: string) => Promise<unknown>) {
	return (message: string | undefined): EditChange | undefined => {
		const trimmed = message?.trim();
		return trimmed ? build(trimmed) : undefined;
	};
}
