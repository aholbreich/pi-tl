import type { TaskSummary, TaskVisualColor } from "./tasks.js";

export type BoardSection = {
	label: string;
	icon: string;
	tasks: TaskSummary[];
};

type SectionDefinition = {
	label: string;
	icon: string;
	color: TaskVisualColor;
	/** tl status shown in this section unless a derived view takes precedence. */
	status?: string;
	/** Closed sections are hidden in the focused view. */
	closed?: boolean;
};

const READY = "Ready";
const WAITING = "Waiting";
const STALE = "Stale claims";
const OTHER = "Other";

/** Board sections in display order. Add or restyle a section here. */
const SECTIONS: readonly SectionDefinition[] = [
	{ label: "In progress", icon: "◐", color: "success", status: "in_progress" },
	{ label: READY, icon: "○", color: "accent" },
	{ label: WAITING, icon: "◌", color: "warning" },
	{ label: "Blocked", icon: "▲", color: "error", status: "blocked" },
	{ label: "Pending human", icon: "?", color: "warning", status: "pending_human" },
	{ label: STALE, icon: "◇", color: "warning" },
	{ label: OTHER, icon: "·", color: "muted" },
	{ label: "Done", icon: "✓", color: "dim", status: "done", closed: true },
	{ label: "Cancelled", icon: "✗", color: "dim", status: "cancelled", closed: true },
];

export function sectionColor(label: string): TaskVisualColor {
	return SECTIONS.find((section) => section.label === label)?.color ?? "muted";
}

export function isClosedSection(label: string): boolean {
	return SECTIONS.some((section) => section.label === label && section.closed);
}

/**
 * Sort every inventory task into exactly one section.
 *
 * The inventory is authoritative: ready/stale are overlapping derived views,
 * not an exhaustive partition of task statuses. In particular, an open task
 * waiting on prerequisites is neither ready nor explicitly blocked.
 */
export function groupIntoSections(inventory: TaskSummary[], ready: TaskSummary[], stale: TaskSummary[]): BoardSection[] {
	const readyIds = new Set(ready.map((task) => task.id));
	const staleIds = new Set(stale.map((task) => task.id));
	const tasksByLabel = new Map<string, TaskSummary[]>(SECTIONS.map(({ label }) => [label, []]));
	const seen = new Set<string>();
	for (const task of inventory) {
		if (typeof task.id !== "string" || seen.has(task.id)) continue;
		seen.add(task.id);
		tasksByLabel.get(sectionLabel(task, readyIds, staleIds))?.push(task);
	}
	return SECTIONS.map(({ label, icon }) => ({ label, icon, tasks: tasksByLabel.get(label) ?? [] }));
}

function sectionLabel(task: TaskSummary, readyIds: ReadonlySet<unknown>, staleIds: ReadonlySet<unknown>): string {
	const byStatus = SECTIONS.find((section) => section.status !== undefined && section.status === task.status);
	if (byStatus?.closed) return byStatus.label;
	if (staleIds.has(task.id)) return STALE;
	if (task.status === "open") return readyIds.has(task.id) ? READY : WAITING;
	return byStatus?.label ?? OTHER;
}
