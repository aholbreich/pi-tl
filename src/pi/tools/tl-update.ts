import { StringEnum } from "@earendil-works/pi-ai";
import type { ToolDefinition } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";
import { buildUpdateSteps, isUpdateStatus, requiresReason, STATUSES } from "../../application/use-cases/task-transitions.js";
import { reportText } from "./report.js";
import { TaskId } from "./schemas.js";
import { actorOf, result, showNotices, type ToolLedger } from "./tool-context.js";

const UpdateParams = Type.Object({
	id: TaskId,
	note: Type.Optional(Type.String({ description: "Progress note" })),
	status: Type.Optional(StringEnum(STATUSES, { description: "New status" })),
	reason: Type.Optional(Type.String({ description: "Required for blocked and cancelled; the question for pending_human; the answer for resolved; otherwise added to the note" })),
});

export function buildTlUpdate(ledger: ToolLedger): ToolDefinition<typeof UpdateParams> {
	return {
		name: "tl_update",
		label: "tl:update",
		description: "Add a progress note and/or change the status of a task: done, released, blocked, unblocked, pending_human (ask a question), resolved (record the answer) or cancelled. The note is saved first.",
		promptSnippet: "Record progress on a task ledger task and change its status",
		promptGuidelines: [
			"Use tl_update with a note when you make meaningful progress, and status done only when the task is finished and verified.",
			"If you stop before finishing a claimed task, use tl_update with a note on where you stopped and status released or blocked. Use pending_human if you need the user's answer.",
			"Use tl_update status resolved or cancelled only with an answer or agreement the user gave in this conversation.",
		],
		parameters: UpdateParams,
		async execute(_id, params, _signal, _onUpdate, ctx) {
			// StringEnum is typed loosely; the schema restricts the values.
			const status = typeof params.status === "string" && isUpdateStatus(params.status) ? params.status : undefined;
			if (!params.note && !status) return result("Give a note, a status or both.", {}, true);
			const needsReason = status !== undefined && requiresReason(status);
			if (needsReason && !params.reason?.trim()) return result(`Status ${status} needs a reason.`, {}, true);
			const actor = actorOf(ctx);
			const steps = buildUpdateSteps(params.id, { note: params.note, status, actor, reason: params.reason });
			const report = await ledger.writeSteps(ctx.cwd, params.id, steps);
			showNotices(ctx, report.notices);
			return result(reportText(params.id, report), { id: params.id, ...report }, Boolean(report.failed));
		},
	};
}
