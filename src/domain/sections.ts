import type { TaskSummary } from "./task.js";

export type SectionLabel = (typeof SECTIONS)[number]["label"];

export type BoardSection = {
	label: SectionLabel;
	tasks: TaskSummary[];
};

type SectionDefinition = {
	label: string;
	/** tl status shown in this section unless a derived view takes precedence. */
	status?: string;
	/** Closed sections are hidden in the focused view. */
	closed?: boolean;
};

const READY = "Ready";
const WAITING = "Waiting";
const STALE = "Stale claims";
const OTHER = "Other";

/** Board sections in display order. */
const SECTIONS = [
	{ label: "Pending human", status: "pending_human" },
	{ label: "In progress", status: "in_progress" },
	{ label: READY },
	{ label: WAITING },
	{ label: "Blocked", status: "blocked" },
	{ label: STALE },
	{ label: OTHER },
	{ label: "Done", status: "done", closed: true },
	{ label: "Cancelled", status: "cancelled", closed: true },
] as const satisfies readonly SectionDefinition[];

export function isClosedSection(label: string): boolean {
	return SECTIONS.some((section) => section.label === label && "closed" in section && section.closed);
}

/**
 * Sort every inventory task into exactly one section.
 *
 * The inventory is authoritative: ready/stale are overlapping derived views,
 * not an exhaustive partition of task statuses. In particular, an open task
 * waiting on prerequisites is neither ready nor explicitly blocked.
 */
export function groupIntoSections(inventory: readonly TaskSummary[], ready: readonly TaskSummary[], stale: readonly TaskSummary[]): BoardSection[] {
	const readyIds = new Set(ready.map((task) => task.id));
	const staleIds = new Set(stale.map((task) => task.id));
	const tasksByLabel = new Map<string, TaskSummary[]>(SECTIONS.map(({ label }) => [label, []]));
	const seen = new Set<string>();
	for (const task of inventory) {
		if (typeof task.id !== "string" || seen.has(task.id)) continue;
		seen.add(task.id);
		tasksByLabel.get(sectionLabel(task, readyIds, staleIds))?.push(task);
	}
	return SECTIONS.map(({ label }) => ({ label, tasks: tasksByLabel.get(label) ?? [] }));
}

function sectionLabel(task: TaskSummary, readyIds: ReadonlySet<unknown>, staleIds: ReadonlySet<unknown>): SectionLabel {
	const byStatus = SECTIONS.find((section) => "status" in section && section.status === task.status);
	if (byStatus && "closed" in byStatus && byStatus.closed) return byStatus.label;
	if (staleIds.has(task.id)) return STALE;
	if (task.status === "open") return readyIds.has(task.id) ? READY : WAITING;
	return byStatus?.label ?? OTHER;
}
