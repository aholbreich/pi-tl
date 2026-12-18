export type TaskSummary = {
	id?: unknown;
	title?: unknown;
	status?: unknown;
	priority?: unknown;
	tags?: unknown;
	pending?: { readonly question: string };
};

export type Priority = "low" | "medium" | "high";
export type TaskStatus = "open" | "in_progress" | "blocked" | "pending_human" | "done" | "cancelled";

/** Statuses in which a task is still being worked on or can be picked up again. */
export const ACTIVE_TASK_STATUSES: ReadonlySet<TaskStatus> = new Set(["open", "in_progress"]);
/** Statuses that end the task's lifecycle. */
export const FINAL_TASK_STATUSES: ReadonlySet<TaskStatus> = new Set(["done", "cancelled"]);

/** Task data used by the extension, independent of its storage format. */
export interface Task {
	readonly id: string;
	readonly title: string;
	readonly status: TaskStatus;
	readonly priority: Priority;
	readonly type?: string;
	readonly depends_on?: readonly string[];
	readonly tags?: readonly string[];
	readonly references: readonly string[];
	readonly claim?: { readonly actor: string | null; readonly expires_at: string | null; readonly claimed_at?: string | null };
	readonly pending?: { readonly question: string; readonly requester: string; readonly requested_at: string };
	/** Full task document below the front matter: description, notes and further sections. */
	readonly body: string;
	/** Only the "Description" section of the body, as `refine` accepts it. */
	readonly description: string;
}

export type PendingQuestion = Task & { status: "pending_human"; pending: NonNullable<Task["pending"]> };

export function hasPendingQuestion(task: Task): task is PendingQuestion {
	return task.status === "pending_human" && !!task.pending;
}

/** Expired claims can be claimable without being open Ready work. */
export function openReadyTasks(inventory: readonly Task[], ready: readonly Task[]): Task[] {
	const readyIds = new Set(ready.map(task => task.id));
	return inventory.filter(task => task.status === "open" && readyIds.has(task.id));
}

export interface LedgerEvent {
	time: string;
	event: string;
	task_id: string;
	actor?: string;
	value?: string;
}

const PRIORITY_RANK = { high: 0, medium: 1, low: 2 };

export function byPriorityThenId(a: Task, b: Task): number {
	const rank = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
	if (rank !== 0 || a.id === b.id) return rank;
	return a.id < b.id ? -1 : 1;
}
