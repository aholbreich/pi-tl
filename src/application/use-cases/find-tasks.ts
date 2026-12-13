import { FINAL_TASK_STATUSES, openReadyTasks, type Task } from "../../domain/task.js";

export const VIEWS = ["ready", "active", "blocked", "pending", "stale", "open", "all"] as const;
export type View = (typeof VIEWS)[number];

export type FindInventory = {
	inventory: readonly Task[];
	ready: readonly Task[];
	stale: readonly Task[];
};

export function isView(value: string): value is View {
	return (VIEWS as readonly string[]).includes(value);
}

/** Map inventory plus expired claims to the named `tl_find` view. */
export function tasksByView({ inventory, ready, stale }: FindInventory, view: View): Task[] {
	switch (view) {
		case "ready": return openReadyTasks(inventory, ready);
		case "active": return inventory.filter((task) => task.status === "in_progress");
		case "blocked": return inventory.filter((task) => task.status === "blocked");
		case "pending": return inventory.filter((task) => task.status === "pending_human");
		case "stale": return [...stale];
		case "open": return inventory.filter((task) => !FINAL_TASK_STATUSES.has(task.status));
		case "all": return [...inventory];
	}
}

/** Case-insensitive match on a task's ID, title or tags. */
export function matchesTaskText(task: Task, needle: string): boolean {
	const lowered = needle.toLowerCase();
	return [task.id, task.title, ...(task.tags ?? [])].some((value) => value.toLowerCase().includes(lowered));
}
