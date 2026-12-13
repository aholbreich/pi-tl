import type { LedgerEvent, Task } from "../../domain/task.js";

function detailList(label: string, values: readonly string[] = []): string {
	if (!values.length) return `${label}: none`;
	return [`${label}:`, ...values.map(value => `  - ${value}`)].join("\n");
}

/** A reference as shown to people: feature files are marked as specs. */
export function referenceLabel(ref: string): string {
	return ref.endsWith(".feature") && !/^[a-z][a-z0-9+.\-]*:\/\//i.test(ref) ? `${ref} (spec)` : ref;
}

/** A task's events, oldest first, as a Markdown section. */
export function formatHistory(events: readonly LedgerEvent[]): string {
	const lines = events.map((event) => {
		const by = event.actor ? " by " + event.actor : "";
		const value = event.value ? ": " + event.value : "";
		return `- ${event.time} ${event.event}${by}${value}`;
	});
	return `## History\n\n${lines.join("\n") || "none"}`;
}

/** Task details modelled on `tl show`, plus type, tags, claim expiry and any pending question. */
export function formatTask(task: Task): string {
	const until = task.claim?.expires_at ? " until " + task.claim.expires_at : "";
	const claim = task.claim?.actor ? task.claim.actor + until : "none";
	return [
		`ID: ${task.id}`, `Title: ${task.title}`, `Status: ${task.status}`, `Priority: ${task.priority}`,
		...(task.type ? [`Type: ${task.type}`] : []),
		...(task.tags?.length ? [`Tags: ${task.tags.join(", ")}`] : []),
		detailList("Depends On", task.depends_on), detailList("References", task.references.map(referenceLabel)),
		`Claim: ${claim}`,
		...(task.pending ? [`Pending: ${task.pending.question} (asked by ${task.pending.requester})`] : []),
		"", task.body.replace(/^\r?\n/, ""),
	].join("\n").trimEnd();
}

/** Task details (see formatTask) followed by the task's event history. */
export function formatTaskWithHistory(task: Task, events: readonly LedgerEvent[]): string {
	return `${formatTask(task)}\n\n${formatHistory(events)}`;
}
