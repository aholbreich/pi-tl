import { StringEnum } from "@earendil-works/pi-ai";
import type { ToolDefinition } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";
import { isView, matchesTaskText, tasksByView, VIEWS, type View } from "../../application/use-cases/find-tasks.js";
import { taskLine } from "./task-line.js";
import { guarded, result, type ToolLedger } from "./tool-context.js";

const PAGE_SIZE = 40;

const FindParams = Type.Object({
	view: Type.Optional(StringEnum(VIEWS, { description: "ready (default): claimable work; open: everything not done or cancelled; all: including done and cancelled" })),
	offset: Type.Optional(Type.Integer({ minimum: 0, description: "Skip this many tasks, to page through long lists" })),
	text: Type.Optional(Type.String({ description: "Only tasks whose ID, title or tags contain this text" })),
});

export function buildTlFind(ledger: ToolLedger): ToolDefinition<typeof FindParams> {
	return {
		name: "tl_find",
		label: "tl:find",
		description: "Find task ledger tasks without changing them. view=ready (default) lists claimable work, highest priority first.",
		promptSnippet: "Find task ledger work: ready, active, blocked, pending, stale, open or all tasks",
		promptGuidelines: [
			"Use tl_find before choosing task ledger work, and tl_task to read a task before working on it.",
			"If a task ledger exists and the user requests substantial implementation work without naming a task, check tl_find for a matching task first.",
		],
		parameters: FindParams,
		async execute(_id, params, _signal, _onUpdate, ctx) {
			return guarded(async () => {
				const { inventory, ready, stale } = await ledger.readInventory(ctx.cwd);
				const view = (typeof params.view === "string" && isView(params.view) ? params.view : "ready") as View;
				const needle = params.text?.toLowerCase();
				const tasks = tasksByView({ inventory, ready, stale }, view).filter((task) => !needle || matchesTaskText(task, needle));
				const matching = needle ? ` matching "${params.text}"` : "";
				if (tasks.length === 0) return result(`No ${view} tasks${matching}.`, { ids: [] });
				const offset = params.offset ?? 0;
				const page = tasks.slice(offset, offset + PAGE_SIZE);
				const lines = page.map(taskLine);
				const rest = tasks.length - offset - page.length;
				if (rest > 0) lines.push(`… ${rest} more; call tl_find again with offset ${offset + page.length}.`);
				if (page.length === 0) lines.push(`No ${view} tasks after offset ${offset}; there are ${tasks.length}.`);
				return result(lines.join("\n"), { ids: page.map((task) => task.id), total: tasks.length });
			});
		},
	};
}
