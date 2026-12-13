import type { Task } from "../../domain/task.js";
import { guardedActor, HUMAN_ACTOR } from "../../domain/claims.js";
import { ledgerErrorMessage } from "../ledger-errors.js";
import type { LedgerPort, Notify } from "../ledger-port.js";

export type CancelEligibility =
	| { kind: "allowed"; actor: string }
	| { kind: "held_by_other"; task: Task; holder: string }
	| { kind: "error"; message: string };

export type RemoveEligibility =
	| { kind: "allowed" }
	| { kind: "not_cancelled"; id: string; status: string }
	| { kind: "error"; message: string };

/**
 * Decide who may cancel a task before asking the developer to confirm. The
 * human may cancel unclaimed tasks; the session's agent may cancel its own
 * claim; nobody here may cancel while another actor holds the claim.
 */
export async function cancellationEligibility(
	ledger: Pick<LedgerPort, "readTask">,
	cwd: string,
	id: string,
	sessionId: string,
	now: number,
): Promise<CancelEligibility> {
	try {
		const task = await ledger.readTask(cwd, id);
		const { actor, holder } = guardedActor(task, sessionId, now);
		if (!actor && holder) return { kind: "held_by_other", task, holder };
		return { kind: "allowed", actor: actor ?? HUMAN_ACTOR };
	} catch (error) {
		return { kind: "error", message: ledgerErrorMessage(error) };
	}
}

/** Removal is only valid for cancelled tasks; refuse before asking anything. */
export async function removalEligibility(
	ledger: Pick<LedgerPort, "readTask">,
	cwd: string,
	id: string,
): Promise<RemoveEligibility> {
	try {
		const status = (await ledger.readTask(cwd, id)).status;
		if (status === "cancelled") return { kind: "allowed" };
		return { kind: "not_cancelled", id, status };
	} catch (error) {
		return { kind: "error", message: ledgerErrorMessage(error) };
	}
}

export async function cancelTask(
	ledger: Pick<LedgerPort, "cancel">,
	cwd: string,
	id: string,
	reason: string,
	notify: Notify,
	actor?: string,
): Promise<boolean> {
	return ledger.cancel(cwd, id, reason, notify, actor);
}

export async function removeTask(
	ledger: Pick<LedgerPort, "remove">,
	cwd: string,
	id: string,
	reason: string,
	notify: Notify,
): Promise<boolean> {
	return ledger.remove(cwd, id, reason, notify);
}
