import type { WriteStep } from "../ledger-port.js";

export const STATUSES = ["done", "released", "blocked", "unblocked", "pending_human", "resolved", "cancelled"] as const;
export type UpdateStatus = (typeof STATUSES)[number];

const NEEDS_REASON: ReadonlySet<UpdateStatus> = new Set(["blocked", "pending_human", "resolved", "cancelled"]);

export function isUpdateStatus(value: string): value is UpdateStatus {
	return (STATUSES as readonly string[]).includes(value);
}

/** Statuses whose semantic meaning is the reason (a question, answer or rationale). */
export function requiresReason(status: UpdateStatus): boolean {
	return NEEDS_REASON.has(status);
}

/** @testonly */
export function transitionStep(id: string, status: UpdateStatus, actor: string, reason: string): WriteStep {
	return {
		describe: `status set to ${status}`,
		run: (ledger) => {
			switch (status) {
				case "done": return ledger.close(id, { actor });
				case "released": return ledger.release(id, { actor });
				case "blocked": return ledger.block(id, { actor, message: reason });
				case "unblocked": return ledger.unblock(id, { actor });
				case "pending_human": return ledger.ask(id, { actor, question: reason });
				case "resolved": return ledger.resolve(id, { actor, message: reason });
				case "cancelled": return ledger.cancel(id, { actor, message: reason });
			}
		},
	};
}

/**
 * Ordered `tl_update` writes: the note first, then the status transition.
 * A reason the status does not use is kept as part of the note rather than dropped.
 */
export function buildUpdateSteps(id: string, opts: { note?: string | undefined; status?: UpdateStatus | undefined; actor: string; reason?: string | undefined }): WriteStep[] {
	const needsReason = opts.status !== undefined && requiresReason(opts.status);
	const note = [opts.note, needsReason ? undefined : opts.reason].filter((part) => part?.trim()).join("\n\n");
	const steps: WriteStep[] = [];
	if (note) steps.push({ describe: "note saved", run: (ledger) => ledger.appendNote(id, { actor: opts.actor, message: note }) });
	if (opts.status) steps.push(transitionStep(id, opts.status, opts.actor, opts.reason ?? ""));
	return steps;
}
