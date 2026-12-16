import type { Theme } from "@earendil-works/pi-coding-agent";
import type { SectionLabel } from "../../domain/sections.js";
import type { TaskSummary } from "../../domain/task.js";
import { altPrefix, BOARD_KEY, keyLetter, NEW_TASK_KEY } from "../shared/keys.js";
import { truncateText } from "../shared/text.js";
import { renderTaskLine, sectionStyle, type RenderedLine, type TaskVisualColor } from "../shared/task-row.js";

const MAX_OVERLAY_LINES = 12;
const MAX_TASKS_PER_SECTION = 3;
const READY_ACTION_LEGEND = "Alt: i implement · r refine";

export type OverlaySnapshot = {
	readonly ready: readonly TaskSummary[];
	readonly inProgress: readonly TaskSummary[];
	readonly blocked: readonly TaskSummary[];
	readonly pendingHuman: readonly TaskSummary[];
	readonly stale: readonly TaskSummary[];
	/** Whole-ledger counts for the footer; the widget shows only the sections above. */
	readonly progress?: LedgerProgress;
	readonly error?: string;
};

export type LedgerProgress = {
	/** Open tasks whose prerequisites are not finished. */
	readonly waiting: number;
	readonly done: number;
	/** Every task except cancelled ones. */
	readonly total: number;
};

const STATUS_LABEL = "tasks:";

type OverlaySection = {
	label: SectionLabel;
	summaryLabel: string;
	tasks: readonly TaskSummary[];
};

type OverlayLayout = {
	lines: string[];
	/** Line reserved for the Ready action legend. */
	legendIndex: number | undefined;
	/** Most recent line that starts a branch; it becomes the closing connector. */
	lastBranchIndex: number | undefined;
};

/** Format the footer status for the current overlay snapshot. */
export function overlayStatus(snapshot: OverlaySnapshot, theme: Theme): string {
	if (snapshot.error) return theme.fg("error", `${STATUS_LABEL} !`);
	const { waiting, done, total } = snapshot.progress ?? { waiting: 0, done: 0, total: unfinishedCount(snapshot) };
	const hints = keyHints(theme, BOARD_HINTS);
	if (total === 0) return [theme.fg("dim", `${STATUS_LABEL} none`), hints].join(" ");
	const progress = `${done}/${total} done`;
	if (done === total) return [theme.fg("success", STATUS_LABEL), theme.fg("success", `✓ ${progress}`), hints].join(" ");

	const ready = snapshot.ready.length;
	const parts = [theme.fg("success", STATUS_LABEL), theme.fg(ready > 0 ? "accent" : "dim", `${ready} ready`)];
	appendStatusCount(parts, theme, "In progress", snapshot.inProgress.length);
	appendStatusCount(parts, theme, "Waiting", waiting);
	appendStatusCount(parts, theme, "Blocked", snapshot.blocked.length);
	appendStatusCount(parts, theme, "Pending human", snapshot.pendingHuman.length);
	appendStatusCount(parts, theme, "Stale claims", snapshot.stale.length);
	if (snapshot.progress) parts.push(theme.fg("dim", `· ${progress}`));
	return [...parts, hints].join(" ");
}

/** Footer status when no ledger exists yet: point to creating the first task. */
export function missingLedgerStatus(theme: Theme): string {
	return [theme.fg("dim", `${STATUS_LABEL} no ledger`), keyHints(theme, [NEW_TASK_HINT])].join(" ");
}

function unfinishedCount(snapshot: OverlaySnapshot): number {
	return snapshot.ready.length + snapshot.inProgress.length + snapshot.blocked.length + snapshot.pendingHuman.length + snapshot.stale.length;
}

type KeyHint = { key: string; label: string };
const NEW_TASK_HINT: KeyHint = { key: NEW_TASK_KEY, label: "new" };
const BOARD_HINTS: readonly KeyHint[] = [{ key: BOARD_KEY, label: "ledger" }, NEW_TASK_HINT];

/** `· alt: l ledger · n new`, with key letters brighter than their labels. */
function keyHints(theme: Theme, hints: readonly KeyHint[]): string {
	const items = hints.map(({ key, label }) => [theme.fg("text", keyLetter(key)), theme.fg("dim", label)].join(" "));
	return [theme.fg("dim", "· " + altPrefix()), items.join(theme.fg("dim", " · "))].join(" ");
}

/** Render the passive overlay as an array of styled lines. */
export function renderOverlayLines(snapshot: OverlaySnapshot, theme: Theme, width: number): string[] {
	if (snapshot.error) {
		return [fitStyled(theme, width, "error", "▲", `Task Ledger: ${snapshot.error}`)];
	}

	const sections = overlaySections(snapshot).filter((section) => section.tasks.length > 0);
	const total = sections.reduce((sum, section) => sum + section.tasks.length, 0);
	if (total === 0) return [];

	const summary = sections.map((section) => `${section.tasks.length} ${section.summaryLabel.toLowerCase()}`).join(" · ");
	const lines = [fitStyled(theme, width, "accent", "●", `Task Ledger  ${summary}`)];
	const layout: OverlayLayout = { lines, legendIndex: undefined, lastBranchIndex: undefined };
	for (const section of sections) appendSection(layout, theme, width, section);
	finishConnectors(layout, theme, width);
	return lines;
}

function appendStatusCount(parts: string[], theme: Theme, label: SectionLabel, count: number): void {
	if (count === 0) return;
	const { icon, color } = sectionStyle(label);
	parts.push(theme.fg(color, `${icon}${count}`));
}

export function hasVisibleContent(snapshot: OverlaySnapshot): boolean {
	return Boolean(
		snapshot.error ||
			snapshot.ready.length > 0 ||
			snapshot.inProgress.length > 0 ||
			snapshot.blocked.length > 0 ||
			snapshot.pendingHuman.length > 0 ||
			snapshot.stale.length > 0,
	);
}

function isFull(layout: OverlayLayout): boolean {
	return layout.lines.length >= MAX_OVERLAY_LINES;
}

/** Add a section's first tasks and its "more" line, stopping when the overlay is full. */
function appendSection(layout: OverlayLayout, theme: Theme, width: number, section: OverlaySection): void {
	const visible = section.tasks.slice(0, MAX_TASKS_PER_SECTION);
	const style = sectionStyle(section.label);
	for (const [index, task] of visible.entries()) {
		if (isFull(layout)) return;
		appendTask(
			layout,
			renderTaskLine(theme, {
				prefix: "├─ ",
				prefixColor: "dim",
				sectionIcon: style.icon,
				task,
				primaryColor: style.color,
				idColor: "dim",
				titleColor: "text",
				width,
			}),
			section.label === "Ready" && index === 0,
		);
	}
	const remaining = section.tasks.length - visible.length;
	if (remaining > 0 && !isFull(layout)) {
		layout.lastBranchIndex = layout.lines.length;
		layout.lines.push(fitStyled(theme, width, "dim", "├─", `${remaining} more ${section.summaryLabel.toLowerCase()}`));
	}
}

function appendTask(layout: OverlayLayout, rows: RenderedLine[], withLegend: boolean): void {
	if (rows.length === 0) return;
	layout.lastBranchIndex = layout.lines.length;
	const room = MAX_OVERLAY_LINES - layout.lines.length;
	layout.lines.push(...rows.slice(0, room).map((row) => row.text));
	// Reserve a subordinate line after the target's complete wrapped title.
	// Its outer connector depends on whether another branch fits below it.
	if (withLegend && !isFull(layout)) {
		layout.legendIndex = layout.lines.length;
		layout.lines.push("");
	}
}

/** Close the last branch and fill in the reserved legend line. */
function finishConnectors({ lines, legendIndex, lastBranchIndex }: OverlayLayout, theme: Theme, width: number): void {
	if (lastBranchIndex !== undefined) {
		lines[lastBranchIndex] = (lines[lastBranchIndex] ?? "").replace("├─", "└─");
	}
	if (legendIndex !== undefined) {
		const continued = lastBranchIndex !== undefined && lastBranchIndex > legendIndex;
		const prefix = continued ? "│    ↳ " : "     ↳ ";
		lines[legendIndex] = theme.fg("dim", truncateText(prefix + READY_ACTION_LEGEND, width));
	}
}

function overlaySections(snapshot: OverlaySnapshot): OverlaySection[] {
	return [
		{ label: "In progress", summaryLabel: "Active", tasks: snapshot.inProgress },
		{ label: "Blocked", summaryLabel: "Blocked", tasks: snapshot.blocked },
		{ label: "Pending human", summaryLabel: "Pending", tasks: snapshot.pendingHuman },
		{ label: "Ready", summaryLabel: "Ready", tasks: snapshot.ready },
		{ label: "Stale claims", summaryLabel: "Stale", tasks: snapshot.stale },
	];
}

function fitStyled(theme: Theme, width: number, color: TaskVisualColor, prefix: string, text: string): string {
	const visiblePrefix = `${prefix} `;
	const budget = Math.max(1, width - visiblePrefix.length);
	return `${theme.fg("dim", prefix)} ${theme.fg(color, truncateText(text, budget))}`;
}
