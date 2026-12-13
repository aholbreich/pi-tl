import type { SectionLabel } from "../../domain/sections.js";
import type { TaskSummary } from "../../domain/task.js";
import { wrapText } from "./text.js";

/** Split a long word rather than leave more than this many columns empty. */
const TITLE_BREAK_LOOKBACK = 20;

const SECTION_STYLES = {
	"In progress": { icon: "◐", color: "success" },
	Ready: { icon: "○", color: "accent" },
	Waiting: { icon: "◌", color: "warning" },
	Blocked: { icon: "▲", color: "error" },
	"Pending human": { icon: "?", color: "warning" },
	"Stale claims": { icon: "◇", color: "warning" },
	Other: { icon: "·", color: "muted" },
	Done: { icon: "✓", color: "dim" },
	Cancelled: { icon: "✗", color: "dim" },
} satisfies Record<SectionLabel, { icon: string; color: TaskVisualColor }>;

export function sectionStyle(label: SectionLabel) {
	return SECTION_STYLES[label];
}

export type TaskVisualColor = "accent" | "borderMuted" | "dim" | "error" | "muted" | "success" | "text" | "warning";

type TaskLineTheme = {
	fg(color: TaskVisualColor, text: string): string;
	bold(text: string): string;
};

export type RenderTaskLineOptions = {
	sectionIcon: string;
	sectionLabel?: string;
	task: TaskSummary;
	primaryColor: TaskVisualColor;
	width: number;
	leading?: string;
	prefix?: string;
	prefixColor?: TaskVisualColor;
	showTags?: boolean;
	tagColor?: TaskVisualColor;
	/** Colour of the id; defaults to primaryColor. */
	idColor?: TaskVisualColor;
	/** Colour of the title; defaults to primaryColor. */
	titleColor?: TaskVisualColor;
	selected?: boolean;
};

/**
 * Map a task priority string to a visual icon + color pair.
 * Shared by the board, its task details and the overlay so all show
 * the same priority indicator shape with color conveying priority.
 */
export function priorityIcon(priority: unknown): { icon: string; color: "error" | "warning" | "dim" | "muted" } {
	if (typeof priority !== "string") return { icon: "▲", color: "muted" };
	const p = priority.toLowerCase();
	if (p === "high") return { icon: "▲", color: "error" };
	if (p === "medium") return { icon: "▲", color: "warning" };
	if (p === "low") return { icon: "▲", color: "dim" };
	return { icon: "▲", color: "muted" };
}

export type RenderedLine = { text: string; visibleLength: number };

/** " #a #b" when tags are wanted and the task has some. */
function tagText(options: RenderTaskLineOptions): string {
	const tags = options.task.tags;
	return options.showTags && Array.isArray(tags) && tags.length > 0 ? ` #${tags.join(" #")}` : "";
}

/**
 * Render a task row structurally instead of splitting a preformatted label.
 * Returns one or more lines — long titles wrap to continuation lines instead
 * of being truncated with an ellipsis.
 *
 * First line shape: "<prefix><icon> <id> <prio> <title-start> [#tags]".
 * Continuation line shape: "<indent><title-continuation>".
 * Tags are only shown when the full title fits on one line.
 */
export function renderTaskLine(theme: TaskLineTheme, options: RenderTaskLineOptions): RenderedLine[] {
	const id = typeof options.task.id === "string" ? options.task.id : "unknown";
	const title = typeof options.task.title === "string" ? options.task.title : "(untitled)";
	const tags = tagText(options);
	const { icon: priIcon, color: priColor } = priorityIcon(options.task.priority);

	const prefix = options.prefix ?? "";
	const leading = options.leading ?? "";
	const sectionLabel = options.sectionLabel ? ` ${options.sectionLabel}:` : "";
	const marker = `${leading}${options.sectionIcon}${sectionLabel} `;
	const beforePriority = `${marker}${id} `;
	const titleColor = options.titleColor ?? options.primaryColor;
	const usedWithoutTitle = prefix.length + beforePriority.length + priIcon.length + 1;

	const style = (color: TaskVisualColor, text: string): string => theme.fg(color, options.selected ? theme.bold(text) : text);

	// Build the styled prefix portion shared by the first line.
	const firstPrefix =
		style(options.prefixColor ?? "dim", prefix) +
		style(options.primaryColor, marker) +
		style(options.idColor ?? options.primaryColor, `${id} `) +
		style(priColor, priIcon) +
		style(titleColor, " ");

	// Indent for continuation lines: visible spaces to align with title start.
	const contIndent = " ".repeat(usedWithoutTitle);
	const contIndentStyled = style(titleColor, contIndent);

	// Does the whole entry (title + tags) fit on one line?
	const fullWidth = usedWithoutTitle + title.length + tags.length;
	if (fullWidth <= options.width) {
		return [{
			text: firstPrefix + style(titleColor, title) + style(options.tagColor ?? "muted", tags),
			visibleLength: usedWithoutTitle + title.length + tags.length,
		}];
	}

	// Title wraps — split into chunks, drop tags.
	const chunks = wrapText(title, Math.max(1, options.width - usedWithoutTitle), TITLE_BREAK_LOOKBACK);

	return chunks.map((chunk, i) =>
		i === 0
			? { text: firstPrefix + style(titleColor, chunk), visibleLength: usedWithoutTitle + chunk.length }
			: { text: contIndentStyled + style(titleColor, chunk), visibleLength: usedWithoutTitle + chunk.length },
	);
}
