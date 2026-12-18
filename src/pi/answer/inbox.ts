import type { ExtensionContext } from "@earendil-works/pi-coding-agent";
import { ledgerErrorMessage } from "../../application/ledger-errors.js";
import type { LedgerPort } from "../../application/ledger-port.js";
import { answerOperation, executeEdit } from "../../application/use-cases/task-edits.js";
import { byPriorityThenId, hasPendingQuestion, type PendingQuestion } from "../../domain/task.js";

export type AnswerLedger = Pick<LedgerPort, "readPendingQuestions" | "readTask" | "changeAs">;

/** A task can be asked the same question again. Neither drafts nor saves may cross requests. */
export function requestKey({ id, pending }: PendingQuestion): string {
	return JSON.stringify([id, pending.requester, pending.requested_at, pending.question]);
}

export class QuestionInbox {
	private constructor(
		private readonly ledger: AnswerLedger,
		private readonly ctx: ExtensionContext,
		private questions: PendingQuestion[],
		private index: number,
	) {}

	static async open(ledger: AnswerLedger, ctx: ExtensionContext, id: string) {
		try {
			const questions = await ledger.readPendingQuestions(ctx.cwd);
			const index = questions.findIndex(task => task.id === id);
			if (index >= 0) return new QuestionInbox(ledger, ctx, questions, index);
			ctx.ui.notify(`${id} is no longer awaiting an answer.`, "info");
		} catch (error) {
			ctx.ui.notify(ledgerErrorMessage(error), "error");
		}
		return undefined;
	}

	get current() { return this.questions[this.index]!; }
	get multiple() { return this.questions.length > 1; }
	get position() { return `${this.index + 1} of ${this.questions.length}`; }

	/** Locate the neighbour by sort key, not the old index: earlier entries may have disappeared too. */
	async move(direction: -1 | 1): Promise<boolean> {
		const questions = await this.ledger.readPendingQuestions(this.ctx.cwd);
		if (!questions.length) return false;
		const pivot = questions.find(task => task.id === this.current.id) ?? this.current;
		if (direction === 1) {
			const next = questions.findIndex(task => byPriorityThenId(task, pivot) > 0);
			this.index = next < 0 ? 0 : next;
		} else {
			const boundary = questions.findIndex(task => byPriorityThenId(task, pivot) >= 0);
			this.index = boundary <= 0 ? questions.length - 1 : boundary - 1;
		}
		this.questions = questions;
		return true;
	}

	/** A message keeps the panel open for correction or retry. */
	async save(text: string): Promise<string | undefined> {
		const { ledger, ctx, current } = this;
		const operation = answerOperation(current);
		const change = operation.change(text);
		if (!change) return "Enter an answer first.";
		const latest = await ledger.readTask(ctx.cwd, current.id);
		if (!hasPendingQuestion(latest)) return "No longer awaiting an answer. Esc to return.";
		if (requestKey(latest) !== requestKey(current)) return "Question changed. Esc to return and review it.";

		let failure = "Could not save. Enter to retry.";
		const written = await executeEdit(ledger, ctx.cwd, current.id, operation.actor, (message, level) => {
			if (level === "error") failure = message;
			else ctx.ui.notify(message, level);
		}, change);
		return written ? undefined : failure;
	}
}
