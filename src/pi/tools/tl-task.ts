import type { ToolDefinition } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";
import { formatTask, formatTaskWithHistory } from "../shared/task-details.js";
import { TaskId } from "./schemas.js";
import { guarded, result, type ToolLedger } from "./tool-context.js";

const TaskParams = Type.Object({ id: TaskId, history: Type.Optional(Type.Boolean({ description: "Include the event history" })) });

export function buildTlTask(ledger: ToolLedger): ToolDefinition<typeof TaskParams> {
	return {
		name: "tl_task",
		label: "tl:task",
		description: "Read one task: fields, description and notes; history=true adds its event history.",
		promptSnippet: "Read a task ledger task and optionally its history",
		parameters: TaskParams,
		async execute(_id, params, _signal, _onUpdate, ctx) {
			return guarded(async () => {
				const { task, events } = await ledger.readDetails(ctx.cwd, params.id, Boolean(params.history));
				const text = params.history ? formatTaskWithHistory(task, events) : formatTask(task);
				return result(text, { id: task.id, status: task.status });
			});
		},
	};
}
