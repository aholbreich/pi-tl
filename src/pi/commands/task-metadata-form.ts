import type { ExtensionContext } from "@earendil-works/pi-coding-agent";
import { ledgerErrorMessage } from "../../application/ledger-errors.js";
import type { LedgerPort } from "../../application/ledger-port.js";
import { executeEdit } from "../../application/use-cases/task-edits.js";
import { COMMON_TASK_TYPES, dependencyProblem, metadataChange, metadataOf, parseTokens, type TaskMetadata } from "../../application/use-cases/task-metadata.js";
import { HUMAN_ACTOR } from "../../domain/claims.js";
import { FINAL_TASK_STATUSES, type Priority, type Task } from "../../domain/task.js";
import { notifier } from "./workflow.js";

const OTHER_TYPE = "other…";
const LABEL_WIDTH = 14;

/** What a row edit may change; undefined when the developer left it as it was. */
type RowEdit = (ctx: ExtensionContext, task: Task, draft: TaskMetadata, inventory: readonly Task[]) => Promise<Partial<TaskMetadata> | undefined>;
type MetadataRow = { label: string; show: (draft: TaskMetadata) => string; edit: RowEdit };

const list = (items: readonly string[]) => items.join(", ") || "–";

/** Why the new tokens of a list row are refused, or undefined when they are fine. */
type ListCheck = (task: Task, added: readonly string[], inventory: readonly Task[]) => string | undefined;

/** Tags, dependencies and references are edited as one comma-separated text. */
function listRow(label: string, field: "tags" | "dependencies" | "references", check?: ListCheck): MetadataRow {
	return {
		label,
		show: (draft) => list(draft[field]),
		edit: async (ctx, task, draft, inventory) => {
			const text = await ctx.ui.editor(`${label} of ${task.id} (comma-separated)`, draft[field].join(", "));
			if (text === undefined) return undefined;
			const tokens = parseTokens(text);
			const problem = check?.(task, tokens.filter((token) => !draft[field].includes(token)), inventory);
			if (problem) {
				ctx.ui.notify(problem, "error");
				return undefined;
			}
			return { [field]: tokens };
		},
	};
}

const ROWS: readonly MetadataRow[] = [
	{
		label: "Title",
		show: (draft) => draft.title,
		edit: async (ctx, task, draft) => {
			const title = (await ctx.ui.editor(`Title of ${task.id}`, draft.title))?.replace(/\s+/g, " ").trim();
			return title ? { title } : undefined;
		},
	},
	{
		label: "Priority",
		show: (draft) => draft.priority,
		edit: async (ctx, task, draft) => {
			const priority = await ctx.ui.select(`Priority of ${task.id} (now ${draft.priority})`, ["high", "medium", "low"]);
			return priority ? { priority: priority as Priority } : undefined;
		},
	},
	{
		label: "Type",
		show: (draft) => draft.type || "–",
		edit: async (ctx, task, draft) => {
			const choice = await ctx.ui.select(`Type of ${task.id} (now ${draft.type || "none"})`, [...COMMON_TASK_TYPES, OTHER_TYPE]);
			const type = choice === OTHER_TYPE ? (await ctx.ui.input("Type", draft.type))?.trim() : choice;
			return type ? { type } : undefined;
		},
	},
	listRow("Tags", "tags"),
	listRow("Dependencies", "dependencies", (task, added, inventory) => dependencyProblem(task.id, added, inventory)),
	listRow("References", "references"),
];

/**
 * Let the developer edit a task's title, priority, type, tags, dependencies and
 * references in one form: pick a row, change it, and finish with esc. All
 * changes are saved together as the human. Returns whether the ledger changed.
 */
export async function editTaskMetadata(
	ledger: Pick<LedgerPort, "readTask" | "readInventory" | "changeAs">,
	ctx: ExtensionContext,
	id: string,
): Promise<boolean> {
	let task: Task;
	let inventory: Task[];
	try {
		task = await ledger.readTask(ctx.cwd, id);
		inventory = (await ledger.readInventory(ctx.cwd)).inventory;
	} catch (error) {
		ctx.ui.notify(ledgerErrorMessage(error), "error");
		return false;
	}
	if (FINAL_TASK_STATUSES.has(task.status)) {
		ctx.ui.notify(`${id} is ${task.status}; there is nothing to edit.`, "info");
		return false;
	}

	const before = metadataOf(task);
	let draft = before;
	for (let row = await pickRow(ctx, id, draft); row; row = await pickRow(ctx, id, draft)) {
		draft = { ...draft, ...await row.edit(ctx, task, draft, inventory) };
	}

	const change = metadataChange(id, before, draft);
	if (!change || !await executeEdit(ledger, ctx.cwd, id, HUMAN_ACTOR, notifier(ctx), change)) return false;
	ctx.ui.notify(`Updated the metadata of ${id}.`, "info");
	return true;
}

async function pickRow(ctx: ExtensionContext, id: string, draft: TaskMetadata): Promise<MetadataRow | undefined> {
	const labels = ROWS.map((row) => `${row.label.padEnd(LABEL_WIDTH)}${row.show(draft)}`);
	const choice = await ctx.ui.select(`Metadata of ${id} (esc to save and finish)`, labels);
	return ROWS[labels.indexOf(choice ?? "")];
}
