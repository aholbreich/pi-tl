import type { Priority, Task } from "../../domain/task.js";
import type { EditChange } from "./task-edits.js";
import { definedOnly } from "./fields.js";

/** Types offered first when picking a task type; any other type can still be typed in. */
export const COMMON_TASK_TYPES: readonly string[] = ["task", "bug", "feature", "chore"];

/** The task fields the metadata form edits. */
export type TaskMetadata = {
	title: string;
	priority: Priority;
	type: string;
	tags: readonly string[];
	dependencies: readonly string[];
	references: readonly string[];
};

export function metadataOf(task: Task): TaskMetadata {
	return {
		title: task.title,
		priority: task.priority,
		type: task.type ?? "",
		tags: task.tags ?? [],
		dependencies: task.depends_on ?? [],
		references: task.references,
	};
}

/** Split comma- or line-separated text into trimmed, distinct, non-empty tokens. */
export function parseTokens(text: string): string[] {
	return [...new Set(text.split(/[,\n]/).map((token) => token.trim()).filter(Boolean))];
}

/** Why `added` cannot become dependencies of `id`, or undefined when they can. */
export function dependencyProblem(id: string, added: readonly string[], inventory: readonly Task[]): string | undefined {
	const known = new Map(inventory.map((task) => [task.id, task]));
	const unknown = added.filter((target) => !known.has(target));
	if (unknown.length) return `Unknown task ${unknown.length === 1 ? "ID" : "IDs"}: ${unknown.join(", ")}. A dependency must be an existing task.`;
	if (added.includes(id)) return `${id} cannot depend on itself.`;
	for (const target of added) {
		const path = dependencyPath(target, id, known);
		if (path) return `Dependency cycle: ${[id, ...path].join(" → ")}. ${target} already depends on ${id}.`;
	}
	return undefined;
}

/** The chain of dependencies leading from `from` to `to` (both included), if there is one. */
function dependencyPath(from: string, to: string, tasks: ReadonlyMap<string, Task>, visited = new Set<string>()): string[] | undefined {
	if (from === to) return [from];
	if (visited.has(from)) return undefined;
	visited.add(from);
	for (const next of tasks.get(from)?.depends_on ?? []) {
		const rest = dependencyPath(next, to, tasks, visited);
		if (rest) return [from, ...rest];
	}
	return undefined;
}

/**
 * The ledger writes that turn `before` into `after` for task `id`, with a new `description` in the
 * same refine when given; undefined when nothing differs.
 */
export function metadataChange(id: string, before: TaskMetadata, after: TaskMetadata, description?: string): EditChange | undefined {
	const tags = diff(before.tags, after.tags);
	const references = diff(before.references, after.references);
	const dependencies = diff(before.dependencies, after.dependencies);
	const fields = definedOnly({
		title: after.title !== before.title ? after.title : undefined,
		priority: after.priority !== before.priority ? after.priority : undefined,
		type: after.type !== before.type ? after.type : undefined,
		description,
		addTags: nonEmpty(tags.added),
		removeTags: nonEmpty(tags.removed),
		addReferences: nonEmpty(references.added),
		removeReferences: nonEmpty(references.removed),
	});
	const refines = Object.keys(fields).length > 0;
	if (!refines && !dependencies.added.length && !dependencies.removed.length) return undefined;
	return async (ledger, actor) => {
		if (refines) await ledger.refine(id, { actor, ...fields });
		for (const target of dependencies.removed) await ledger.removeDependency(id, target, { actor });
		for (const target of dependencies.added) await ledger.addDependency(id, target, { actor });
	};
}

function diff(before: readonly string[], after: readonly string[]): { added: string[]; removed: string[] } {
	return { added: after.filter((item) => !before.includes(item)), removed: before.filter((item) => !after.includes(item)) };
}

function nonEmpty(items: string[]): string[] | undefined {
	return items.length ? items : undefined;
}
