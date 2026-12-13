import type { Task } from "../../domain/task.js";

export function taskLine(task: Task): string {
	const tags = task.tags?.length ? ` #${task.tags.join(" #")}` : "";
	const claim = task.status === "in_progress" && task.claim?.actor ? ` (claim: ${task.claim.actor})` : "";
	return `${task.id} [${task.priority}] ${task.status}: ${task.title}${tags}${claim}`;
}
