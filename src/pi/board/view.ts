import type { Theme } from "@earendil-works/pi-coding-agent";
import { visibleWidth } from "@earendil-works/pi-tui";
import { isClosedSection, type BoardSection } from "../../domain/sections.js";
import type { BoardState, ScrollWindow } from "./state.js";
import { renderTaskLine, sectionStyle, type RenderedLine, type TaskVisualColor } from "../shared/task-row.js";
import { questionPreview, truncateText } from "../shared/text.js";
import { lineLength, type DetailLine } from "./detail-line.js";
import { ruleLine } from "./details.js";

/** Border and padding on both sides of a panel line: "│ " and " │". */
export const PANEL_CHROME_WIDTH = 4;

const SEPARATOR = " · ";
const PANEL_BACKGROUND = "customMessageBg";
/** Details hints per row; the columns of one row line up with those of the others. */
const DETAILS_HINT_COLUMNS = 6;
/** Statuses in which a task cannot be picked up for implementation right now. */
const NOT_IMPLEMENTABLE_STATUSES: ReadonlySet<unknown> = new Set(["done", "cancelled", "pending_human", "blocked"]);

type KeyHint = { k: string; d: string };
type Segment = { text: string; color: TaskVisualColor };

/** Measure the fixed rows before sizing the scrollable details viewport. */
export function renderBoard(state: BoardState, theme: Theme, width: number, preset = "Compact", height?: number): string[] {
	const layoutHint = { k: "w", d: preset };
	const panel = new Panel(theme, width);
	const title = state.selected ? `Task Ledger Board - ${state.selected.id}` : "Task Ledger Board";
	if (state.isEmpty) return [
		panel.borderTop(title),
		panel.empty(),
		panel.text("No tasks yet.", "text"),
		panel.text("Press n to create your first task.", "dim"),
		panel.empty(),
		panel.separator(),
		...keyHintLines(panel, theme, [[{ k: "n", d: "new" }, { k: "Esc", d: "close" }, layoutHint]]),
		panel.borderBottom(),
	];
	const header = [panel.borderTop(title), panel.empty(), ...summaryLines(panel, theme, state.sections, preset !== "Compact"), panel.separator()];
	const footer = [panel.separator(), ...keyHintLines(panel, theme, keyHints(state, layoutHint)), panel.borderBottom()];
	const available = height === undefined ? undefined : height - header.length - footer.length;
	const content = state.isShowingDetails ? detailsLines(panel, theme, state, available) : listLines(panel, theme, state, available);
	return [...header, ...content, ...footer];
}

/** Frame primitives shared by all parts of the board. */
class Panel {
	readonly innerWidth: number;

	constructor(private readonly theme: Theme, private readonly width: number) {
		this.innerWidth = Math.max(0, width - PANEL_CHROME_WIDTH);
	}

	/** Plain text in one color, shortened to fit. */
	text(text: string, color: TaskVisualColor): string {
		const fitted = truncateText(text, this.innerWidth);
		return this.styled({ text: this.theme.fg(color, fitted), visibleLength: fitted.length });
	}

	/** Already styled text; the visible length excludes color codes. */
	styled({ text, visibleLength }: RenderedLine): string {
		const border = this.theme.fg("text", "│");
		const padding = " ".repeat(Math.max(0, this.innerWidth - visibleLength));
		return this.background(`${border} ${text}${padding} ${border}`);
	}

	/** Styled text on the selection background, filling the whole width between the borders. */
	highlighted({ text, visibleLength }: RenderedLine): string {
		const border = this.theme.fg("text", "│");
		const padding = " ".repeat(Math.max(0, this.innerWidth - visibleLength));
		const row = this.theme.bg("selectedBg", ` ${text}${padding} `);
		return this.background(`${border}${row}${panelBackgroundAnsi(this.theme)}${border}`);
	}

	empty(): string {
		const border = this.theme.fg("text", "│");
		return this.background(border + " ".repeat(this.betweenBorders()) + border);
	}

	separator(): string {
		return this.styled({ text: this.theme.fg("borderMuted", "─".repeat(this.innerWidth)), visibleLength: this.innerWidth });
	}

	borderTop(title: string): string {
		const titleText = truncateText(` ${title} `, this.betweenBorders());
		const ruleLength = Math.max(0, this.betweenBorders() - titleText.length);
		const leftLength = Math.floor(ruleLength / 2);
		const left = this.theme.fg("text", "╭" + "─".repeat(leftLength));
		const right = this.theme.fg("text", "─".repeat(ruleLength - leftLength) + "╮");
		return this.background(left + this.theme.fg("text", this.theme.bold(titleText)) + right);
	}

	borderBottom(): string {
		return this.background(this.theme.fg("text", `╰${"─".repeat(this.betweenBorders())}╯`));
	}

	private betweenBorders(): number {
		return Math.max(0, this.width - 2);
	}

	private background(text: string): string {
		return this.theme.bg(PANEL_BACKGROUND, text);
	}
}

function listLines(panel: Panel, theme: Theme, state: BoardState, available?: number): string[] {
	const { items, offset, total } = state.visibleEntries();
	const groups = items.map((entry) => {
		const isSelected = entry.id === state.selected?.id;
		const closed = isClosedSection(entry.section);
		const rows = renderTaskLine(theme, {
			prefix: isSelected ? "▸ " : "  ",
			prefixColor: "accent",
			sectionIcon: sectionStyle(entry.section).icon,
			task: entry.task,
			primaryColor: sectionStyle(entry.section).color,
			idColor: isSelected ? "accent" : "dim",
			titleColor: closed && !isSelected ? "dim" : "text",
			width: panel.innerWidth,
			selected: isSelected,
		});
		if (isSelected && state.canAnswer && entry.task.pending) {
			rows.push(previewLine(theme, panel.innerWidth, entry.task.pending.question));
		}
		return rows.map((row) => isSelected ? panel.highlighted(row) : panel.styled(row));
	});
	const selected = items.findIndex(entry => entry.id === state.selected?.id);
	return fitList(panel, groups, selected, offset, total, available);
}

function previewLine(theme: Theme, width: number, question: string): RenderedLine {
	const indent = "    ";
	const key = "  a";
	const room = width - indent.length - key.length;
	// Drop the label before squeezing the question below four cells.
	const label = room >= " answer".length + 4 ? " answer" : "";
	const preview = questionPreview(question, room - label.length);
	return {
		text: indent + theme.fg("warning", preview) + theme.fg("accent", key) + theme.fg("dim", label),
		visibleLength: indent.length + visibleWidth(preview) + key.length + label.length,
	};
}

/** Pi clips overlays from the bottom. Scroll by whole tasks, including wrapped titles and the preview. */
function fitList(panel: Panel, groups: string[][], selected: number, offset: number, total: number, available = Infinity): string[] {
	if (selected < 0) return [];
	const height = groups.reduce((sum, group) => sum + group.length, 0);
	if (height <= available && total === groups.length) return groups.flat();
	const room = Math.max(2, available - 1);
	let first = selected;
	let end = first + 1;
	let used = groups[first]!.length;
	while (first > 0 && used + groups[first - 1]!.length <= room) {
		first--;
		used += groups[first]!.length;
	}
	while (end < groups.length && used + groups[end]!.length <= room) {
		used += groups[end]!.length;
		end++;
	}
	const lines = groups.slice(first, end).flat();
	// If one title fills the viewport, retain its ID and the preview underneath it.
	if (lines.length > room) lines.splice(room - 1, lines.length - room);
	if (lines.length < available) lines.push(panel.text(`Showing ${offset + first + 1}-${offset + end} of ${total}`, "dim"));
	return lines;
}

function detailsLines(panel: Panel, theme: Theme, state: BoardState, available?: number): string[] {
	const heading = state.selected
		? renderTaskLine(theme, {
				sectionIcon: sectionStyle(state.selected.section).icon,
				task: state.selected.task,
				primaryColor: "accent",
				width: panel.innerWidth,
				selected: true,
			})
		: [];
	state.resizeDetails(panel.innerWidth, available === undefined ? undefined : available - heading.length);
	const { metadata, question, body } = state.visibleDetails();
	return [
		...heading.map((row) => panel.styled(row)),
		...[...metadata, ruleLine(panel.innerWidth, scrollIndicator(body)), ...question, ...body.items]
			.map((line) => panel.styled(detailLine(theme, line, state.isLoadingDetails))),
	];
}

/** "body 1-12/73"; nothing when the whole body is visible. */
function scrollIndicator({ items, offset, total }: ScrollWindow<DetailLine>): string | undefined {
	return total > items.length ? `body ${offset + 1}-${offset + items.length}/${total}` : undefined;
}

function detailLine(theme: Theme, line: DetailLine, loading: boolean): RenderedLine {
	const text = line.map((segment) => {
		const coloured = theme.fg(loading ? "warning" : segment.color, segment.bold ? theme.bold(segment.text) : segment.text);
		// theme.bg ends with a background reset, so the panel's own background is switched back on afterwards.
		return segment.bg && !loading ? theme.bg(segment.bg, coloured) + panelBackgroundAnsi(theme) : coloured;
	}).join("");
	return { text, visibleLength: lineLength(line) };
}

function panelBackgroundAnsi(theme: Theme): string {
	return typeof theme.getBgAnsi === "function" ? theme.getBgAnsi(PANEL_BACKGROUND) : "";
}

function keyHints(state: BoardState, layoutHint: KeyHint): KeyHint[][] {
	if (state.isShowingDetails) return chunk([...detailsKeyHints(state), layoutHint], DETAILS_HINT_COLUMNS);
	const toggleHint = state.isShowingAll ? "focused" : "show all";
	return [
		[{ k: "n", d: "new" }, { k: "esc", d: "close" }, { k: "↑/↓", d: "nav" }, { k: "enter", d: "detail" }, { k: "f", d: toggleHint }],
		[{ k: "i", d: "impl" }, { k: "r", d: "refine" }, layoutHint],
	];
}

/** Only the keys that do something for the open task's status. */
function detailsKeyHints(state: BoardState): KeyHint[] {
	const status = state.selected?.task.status;
	const isFinal = status === "done" || status === "cancelled";
	const hints: Array<KeyHint | false> = [
		state.canAnswer && { k: "a", d: "answer" },
		{ k: "esc/b", d: "back" },
		{ k: "n", d: "follow-up" },
		!isFinal && { k: "e", d: "edit body" },
		!isFinal && { k: "o", d: "actions" },
		!isFinal && { k: "m", d: "meta" },
		!isFinal && { k: "E", d: "raw" },
		!isFinal && { k: "c", d: "cancel" },
		status === "cancelled" && { k: "x", d: "remove" },
		!NOT_IMPLEMENTABLE_STATUSES.has(status) && { k: "i", d: "impl" },
		{ k: "r", d: "refine" },
		{ k: "h", d: "history" },
		state.hasReferences && { k: "tab", d: "refs" },
	];
	return hints.filter((hint): hint is KeyHint => hint !== false);
}

function chunk<T>(items: readonly T[], size: number): T[][] {
	return Array.from({ length: Math.ceil(items.length / size) }, (_, row) => items.slice(row * size, (row + 1) * size));
}

function keyHintLines(panel: Panel, theme: Theme, rows: KeyHint[][]): string[] {
	const columns = rows[0]?.length ?? 1;
	const widestCell = Math.max(...rows.flat().map(({ k, d }) => k.length + 1 + d.length));

	// If content doesn't fit in columns, render each row as a plain dim line.
	if (widestCell * columns > Math.max(1, panel.innerWidth)) {
		return rows.flatMap(row => {
			const lines = [""];
			for (const { k, d } of row) {
				const hint = `${k} ${d}`;
				const next = `${lines.at(-1)}  ${hint}`.trim();
				if (next.length > panel.innerWidth && lines.at(-1)) lines.push(hint);
				else lines[lines.length - 1] = next;
			}
			return lines.map(line => panel.text(line, "dim"));
		});
	}

	const columnWidth = Math.floor(panel.innerWidth / columns);
	return rows.map((row) => {
		const cells = row.map(({ k, d }) => {
			const padding = " ".repeat(Math.max(0, columnWidth - (k.length + 1 + d.length)));
			return theme.fg("accent", k) + theme.fg("dim", ` ${d}`) + padding;
		});
		return panel.styled({ text: cells.join(""), visibleLength: row.length * columnWidth });
	});
}

function summaryLines(panel: Panel, theme: Theme, sections: BoardSection[], wrap: boolean): string[] {
	if (sections.length === 0) return [panel.text("No visible tasks", "dim")];

	const segments = sections.map((section): Segment => {
		// Keep the Ready count visible alongside questions and active work at 80 columns.
		const label = !wrap && section.label === "Pending human" ? "Pending" : section.label;
		const { icon, color } = sectionStyle(section.label);
		const count = section.tasks.filter(task => typeof task.id === "string").length;
		return { text: `${icon} ${label} ${count}`, color };
	});
	if (segmentsLength(segments) <= panel.innerWidth) return [panel.styled(joinSegments(theme, segments))];
	if (wrap) {
		const rows: Segment[][] = [[]];
		for (const segment of segments) {
			const row = rows[rows.length - 1]!;
			if (segmentsLength([...row, segment]) > panel.innerWidth) rows.push([segment]);
			else row.push(segment);
		}
		return rows.map(row => panel.styled(joinSegments(theme, row)));
	}

	// Overflow: keep the leading sections that fit plus the trailing
	// Done/Cancelled pair, marking the elided middle with a dim ellipsis.
	const tail: Segment[] = [{ text: "…", color: "dim" }, ...segments.slice(-2)];
	const headBudget = panel.innerWidth - segmentsLength(tail) - SEPARATOR.length;
	if (headBudget < 0) return [panel.text(segments.map((segment) => segment.text).join(SEPARATOR), "dim")];

	const head = segments.slice(0, -2);
	while (segmentsLength(head) > headBudget) head.pop();
	return [panel.styled(joinSegments(theme, [...head, ...tail]))];
}

function segmentsLength(segments: Segment[]): number {
	return segments.map((segment) => segment.text).join(SEPARATOR).length;
}

function joinSegments(theme: Theme, segments: Segment[]): RenderedLine {
	return {
		text: segments.map((segment) => theme.fg(segment.color, segment.text)).join(theme.fg("dim", SEPARATOR)),
		visibleLength: segmentsLength(segments),
	};
}
