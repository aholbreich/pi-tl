import type { ExtensionContext } from "@earendil-works/pi-coding-agent";
import type { LedgerPort } from "../../application/ledger-port.js";
import { cancellationEligibility, cancelTask, removalEligibility, removeTask } from "../../application/use-cases/task-lifecycle.js";
import type { LifecycleAction } from "../../domain/actions.js";
import { notifier, heldMessage } from "./workflow.js";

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

/** Ask for confirmation and a reason, then cancel or remove the task. */
export async function confirmAndRunLifecycleAction(
	ledger: Pick<LedgerPort, "readTask" | "cancel" | "remove">,
	ctx: ExtensionContext,
	action: Exclude<LifecycleAction, "edit" | "edit-body" | "answer">,
	id: string,
	onLedgerChanged?: (ctx: ExtensionContext) => Promise<void>,
): Promise<void> {
	const text = LIFECYCLE_ACTIONS[action];
	const sessionId = ctx.sessionManager.getSessionId();
	const now = Date.now();

	// Refuse before asking anything: removal needs a cancelled task, and
	// cancellation needs an actor who is allowed to cancel it.
	if (action === "remove") {
		const eligibility = await removalEligibility(ledger, ctx.cwd, id);
		if (eligibility.kind === "error") {
			ctx.ui.notify(eligibility.message, "error");
			return;
		}
		if (eligibility.kind === "not_cancelled") {
			ctx.ui.notify(`Cannot remove ${eligibility.id} while it is ${eligibility.status}. Cancel it first (c in task details), then remove it.`, "warning");
			return;
		}
	}

	let actor: string | undefined;
	if (action === "cancel") {
		const eligibility = await cancellationEligibility(ledger, ctx.cwd, id, sessionId, now);
		if (eligibility.kind === "error") {
			ctx.ui.notify(eligibility.message, "error");
			return;
		}
		if (eligibility.kind === "held_by_other") {
			ctx.ui.notify(`Cannot cancel ${id}: ${heldMessage(eligibility.task, eligibility.holder)}`, "warning");
			return;
		}
		actor = eligibility.actor;
	}

	const confirmed = await ctx.ui.confirm(text.title, `${text.verb} ${id}? ${text.consequence}`);
	if (!confirmed) return;

	const reason = (await ctx.ui.input(text.reasonTitle, text.reasonPlaceholder))?.trim() || text.defaultReason;
	const notify = notifier(ctx);
	const changed = action === "cancel"
		? await cancelTask(ledger, ctx.cwd, id, reason, notify, actor)
		: await removeTask(ledger, ctx.cwd, id, reason, notify);
	if (!changed) return;
	await onLedgerChanged?.(ctx);
	ctx.ui.notify(`${text.pastTense} ${id}.`, "info");
}
