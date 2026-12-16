import type { ToolDefinition } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";
import { buildRefineSteps } from "../../application/use-cases/refine-task.js";
import type { Priority as TaskPriority } from "../../domain/task.js";
import { reportText } from "./report.js";
import { DESCRIPTION_RULE, Priority, TaskId, TextList } from "./schemas.js";
import { actorOf, result, showNotices, type ToolLedger } from "./tool-context.js";

const RefineParams = Type.Object({
	id: TaskId,
	title: Type.Optional(Type.String()),
	description: Type.Optional(Type.String({ description: `Replaces the description; ${DESCRIPTION_RULE}` })),
	priority: Type.Optional(Priority),
	type: Type.Optional(Type.String()),
	addTags: TextList("Tags to add"),
	removeTags: TextList("Tags to remove"),
	addReferences: TextList("References to add"),
	removeReferences: TextList("References to remove"),
	addDependsOn: TextList("Prerequisite task IDs to add"),
	removeDependsOn: TextList("Prerequisite task IDs to remove"),
});

export function buildTlRefine(ledger: ToolLedger): ToolDefinition<typeof RefineParams> {
	return {
		name: "tl_refine",
		label: "tl:refine",
		description: "Edit an existing task: title, description, priority, type, tags, references and dependencies.",
		promptSnippet: "Edit a task ledger task's fields, tags, references and dependencies",
		parameters: RefineParams,
		async execute(_id, params, _signal, _onUpdate, ctx) {
			const actor = actorOf(ctx);
			const { id, addDependsOn = [], removeDependsOn = [], priority, ...rest } = params;
			const fields = { ...rest, priority: priority as TaskPriority | undefined };
			const steps = buildRefineSteps(id, fields, addDependsOn, removeDependsOn, actor);
			if (steps.length === 0) return result("Nothing to change.", {}, true);
			const report = await ledger.writeSteps(ctx.cwd, id, steps);
			showNotices(ctx, report.notices);
			return result(reportText(id, report), { id, ...report }, Boolean(report.failed));
		},
	};
}
