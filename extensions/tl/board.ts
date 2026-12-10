import type { ExtensionAPI, ExtensionContext, Theme } from "@earendil-works/pi-coding-agent";
import { runTl } from "./cli.js";
import { isArrowUp, isArrowDown, isEscape, isEnter } from "./keys.js";
import { renderTaskLine, tasksFromJson, type TaskSummary, type TaskVisualColor } from "./tasks.js";

const BOARD_MAX_VISIBLE_TASKS = 8;
const BOARD_OVERLAY_WIDTH = 80;
const DETAILS_VISIBLE_LINES = 18;

type BoardAction = "implement" | "refine" | "review" | "plan" | "cancel" | "remove";
type BoardMode = "list" | "details";
type BoardViewMode = "focused" | "all";

export type BoardSelection = {
	action: BoardAction;
	id: string;
};

type BoardEntry = {
	kind: "task";
	section: string;
	icon: string;
	id: string;
	task: TaskSummary;
};

type BoardSection = {
	label: string;
	icon: string;
	tasks: TaskSummary[];
};

const STATUS_SECTIONS: ReadonlyMap<unknown, string> = new Map([
	["in_progress", "In progress"], ["blocked", "Blocked"], ["pending_human", "Pending human"],
	["done", "Done"], ["cancelled", "Cancelled"],
]);

const WORKFLOW_KEYS: ReadonlyMap<string, BoardAction> = new Map([
	["i", "implement"], ["r", "refine"], ["v", "review"], ["p", "plan"],
]);

type BoardTui = { requestRender(): void };

type PanelColor = TaskVisualColor;

export async function openTaskLedgerBoard(pi: ExtensionAPI, ctx: ExtensionContext, execCtx?: Pick<ExtensionContext, "cwd" | "signal">): Promise<BoardSelection | undefined> {
	let sections: BoardSection[];
	try {
		sections = await loadBoardSections(pi, execCtx ?? ctx);
	} catch (error) {
		ctx.ui.notify(error instanceof Error ? error.message : String(error), "error");
		return undefined;
	}
	const entries = sections.flatMap((section) => section.tasks.map((task) => taskEntry(section, task))).filter((entry): entry is BoardEntry => entry !== undefined);
	if (entries.length === 0) {
		ctx.ui.notify("No task ledger tasks found.", "info");
		return undefined;
	}

	const loadDetails = async (id: string): Promise<string> => {
		const run = await runTl(pi, ctx, ["show", id], { color: "never" });
		return run.stdout.trim() || run.stderr.trim() || `tl show ${id} exited with ${run.exitCode}`;
	};

	return ctx.ui.custom<BoardSelection | undefined>(
		(tui, theme, _keybindings, done) => new TaskLedgerBoardComponent(tui, theme, sections, loadDetails, done),
		{
			overlay: true,
			overlayOptions: {
				width: BOARD_OVERLAY_WIDTH,
				maxHeight: "80%",
				anchor: "center",
			},
		},
	);
}

async function loadBoardSections(pi: ExtensionAPI, ctx: Pick<ExtensionContext, "cwd" | "signal">): Promise<BoardSection[]> {
	const listTasks = async (args: string[]): Promise<TaskSummary[]> => {
		const run = await runTl(pi, ctx, args, { parseJson: true });
		if (run.exitCode !== 0) {
			throw new Error(run.stderr.trim() || `tl ${args.join(" ")} failed (${run.exitCode})`);
		}
		if (run.jsonParseError || (run.json !== null && !Array.isArray(run.json))) {
			throw new Error(`tl ${args.join(" ")} returned invalid task JSON`);
		}
		return tasksFromJson(run.json);
	};
	// The inventory is authoritative: ready/stale are overlapping derived views,
	// not an exhaustive partition of task statuses. In particular, an open task
	// waiting on prerequisites is neither ready nor explicitly blocked.
	const [inventory, ready, stale] = await Promise.all([
		listTasks(["list", "--all", "--json"]),
		listTasks(["ready", "--json"]),
		listTasks(["stale", "--json"]),
	]);
	const readyIds = new Set(ready.map((task) => task.id));
	const staleIds = new Set(stale.map((task) => task.id));
	const sections: BoardSection[] = [
		{ label: "In progress", icon: "◐", tasks: [] },
		{ label: "Ready", icon: "○", tasks: [] },
		{ label: "Waiting", icon: "◌", tasks: [] },
		{ label: "Blocked", icon: "▲", tasks: [] },
		{ label: "Pending human", icon: "?", tasks: [] },
		{ label: "Stale claims", icon: "◇", tasks: [] },
		{ label: "Other", icon: "·", tasks: [] },
		{ label: "Done", icon: "✓", tasks: [] },
		{ label: "Cancelled", icon: "✗", tasks: [] },
	];
	const seen = new Set<string>();
	for (const task of inventory) {
		if (typeof task.id !== "string" || seen.has(task.id)) continue;
		seen.add(task.id);
		const label = sectionLabel(task, readyIds, staleIds);
		sections.find((section) => section.label === label)!.tasks.push(task);
	}
	return sections;
}

function sectionLabel(task: TaskSummary, readyIds: ReadonlySet<unknown>, staleIds: ReadonlySet<unknown>): string {
	const label = STATUS_SECTIONS.get(task.status) ?? "Other";
	if (label === "Done" || label === "Cancelled") return label;
	if (staleIds.has(task.id)) return "Stale claims";
	if (task.status !== "open") return label;
	return readyIds.has(task.id) ? "Ready" : "Waiting";
}

function isFocusedSection(section: BoardSection): boolean {
	return section.label !== "Done" && section.label !== "Cancelled";
}

function taskEntry(section: BoardSection, task: TaskSummary): BoardEntry | undefined {
	const id = typeof task.id === "string" ? task.id : undefined;
	if (!id) return undefined;
	return { kind: "task", section: section.label, icon: section.icon, id, task };
}

export class TaskLedgerBoardComponent {
	private readonly focusedEntries: BoardEntry[];
	private readonly allEntries: BoardEntry[];
	private readonly sections: BoardSection[];
	private selectedTaskIndex = 0;
	private scrollOffset = 0;
	private detailsScrollOffset = 0;
	private lastDetailsWidth = BOARD_OVERLAY_WIDTH;
	private mode: BoardMode = "list";
	private viewMode: BoardViewMode = "focused";
	private detailsTaskId: string | undefined;
	private detailsText: string | undefined;
	private detailsLoading = false;

	constructor(
		private readonly tui: BoardTui,
		private readonly theme: Theme,
		sections: BoardSection[],
		private readonly loadDetails: (id: string) => Promise<string>,
		private readonly done: (result: BoardSelection | undefined) => void,
	) {
		this.sections = sections;
		this.focusedEntries = sections
			.filter(isFocusedSection)
			.flatMap((section) =>
				section.tasks.map((task) => taskEntry(section, task)).filter((e): e is BoardEntry => e !== undefined),
			);
		this.allEntries = sections.flatMap((section) =>
			section.tasks.map((task) => taskEntry(section, task)).filter((e): e is BoardEntry => e !== undefined),
		);

		// Also open closed-only ledgers in all-mode, rather than an empty list.
		// Preserve the existing single-active-task auto-expand behavior.
		if (this.focusedEntries.length <= 1 && this.allEntries.length > this.focusedEntries.length) {
			this.viewMode = "all";
		}
	}

	render(width: number): string[] {
		const selected = this.selectedEntry();
		const title = selected ? `Task Ledger Board - ${selected.id}` : "Task Ledger Board";
		const toggleHint = this.viewMode === "all" ? "focused" : "show all";
		const keyRows = this.mode === "details"
			? [
					[{ k: "esc/b", d: "back" }, { k: "c", d: "cancel" }, { k: "x", d: "remove" }, { k: "i", d: "impl" }],
					[{ k: "r", d: "refine" }, { k: "v", d: "review" }, { k: "p", d: "plan" }],
				]
			: [
					[{ k: "esc", d: "close" }, { k: "↑/↓", d: "nav" }, { k: "enter", d: "detail" }, { k: "a", d: toggleHint }],
					[{ k: "i", d: "impl" }, { k: "r", d: "refine" }, { k: "v", d: "review" }, { k: "p", d: "plan" }],
				];
		const lines = [
			this.borderTop(width, title),
			this.emptyLine(width),
			this.summaryLine(width),
			this.emptyLine(width),
			this.separatorLine(width),
		];

		if (this.mode === "details") {
			lines.push(...this.renderDetails(width));
		} else {
			lines.push(...this.renderList(width));
		}
		lines.push(this.separatorLine(width));
		lines.push(this.emptyLine(width));
		lines.push(...this.keyFooterLines(width, keyRows));
		lines.push(this.borderBottom(width));
		return lines;
	}

	handleInput(data: string): void {
		if (isEscape(data) || data === "q") {
			if (this.mode === "details") this.backToList();
			else this.done(undefined);
			return;
		}
		const handled = this.mode === "details" ? this.handleDetailsInput(data) : this.handleListInput(data);
		if (handled) return;
		if (isEnter(data) || data === "d") {
			void this.showDetails();
			return;
		}
		const action = WORKFLOW_KEYS.get(data);
		if (action) this.finish(action);
	}

	/** Handle keys specific to the details view; returns false for keys shared with the list. */
	private handleDetailsInput(data: string): boolean {
		if (data === "b") this.backToList();
		else if (data === "c") this.finish("cancel");
		else if (data === "x") this.finish("remove");
		else if (isArrowUp(data) || data === "k") this.scrollDetails(-1);
		else if (isArrowDown(data) || data === "j") this.scrollDetails(1);
		else return false;
		return true;
	}

	/** Handle keys specific to the list view; returns false for keys shared with details. */
	private handleListInput(data: string): boolean {
		if (data === "a") this.toggleViewMode();
		else if (isArrowUp(data) || data === "k") this.move(-1);
		else if (isArrowDown(data) || data === "j") this.move(1);
		else return false;
		return true;
	}

	invalidate(): void {}

	private move(delta: number): void {
		const total = this.taskEntries().length;
		this.selectedTaskIndex = Math.max(0, Math.min(total - 1, this.selectedTaskIndex + delta));
		this.clampScroll();
		this.tui.requestRender();
	}

	private async showDetails(): Promise<void> {
		const selected = this.selectedEntry();
		if (!selected) return;
		this.mode = "details";
		this.detailsScrollOffset = 0;
		this.detailsTaskId = selected.id;
		this.detailsLoading = true;
		this.detailsText = "Loading task details…";
		this.tui.requestRender();

		try {
			const text = await this.loadDetails(selected.id);
			if (this.detailsTaskId !== selected.id) return;
			this.detailsText = text;
		} catch (error) {
			this.detailsText = error instanceof Error ? error.message : String(error);
		} finally {
			if (this.detailsTaskId === selected.id) this.detailsLoading = false;
			this.tui.requestRender();
		}
	}

	private backToList(): void {
		this.mode = "list";
		this.detailsScrollOffset = 0;
		this.detailsTaskId = undefined;
		this.detailsText = undefined;
		this.detailsLoading = false;
		this.tui.requestRender();
	}

	private finish(action: BoardAction): void {
		const selected = this.selectedEntry();
		if (!selected) return;
		this.done({ action, id: selected.id });
	}

	private selectedEntry(): BoardEntry | undefined {
		return this.taskEntries()[this.selectedTaskIndex];
	}

	private renderList(width: number): string[] {
		this.clampScroll();
		const selected = this.selectedEntry();
		const lines: string[] = [];
		for (const entry of this.visibleTaskEntries()) {
			const isSelected = entry.id === selected?.id;
			const pointer = isSelected ? "▸" : "·";
			const color = isSelected ? "accent" : this.colorForSection(entry.section);
			const innerWidth = Math.max(0, width - 4);
			const rows = renderTaskLine(this.theme, {
				prefix: `${pointer} `,
				prefixColor: isSelected ? "accent" : "dim",
				sectionIcon: entry.icon,
				task: entry.task,
				primaryColor: color,
				width: innerWidth,
				selected: isSelected,
			});
			for (const row of rows) lines.push(this.panelStyledLine(width, row.text, row.visibleLength));
		}

		const total = this.taskEntries().length;
		if (total > BOARD_MAX_VISIBLE_TASKS) {
			const end = Math.min(total, this.scrollOffset + BOARD_MAX_VISIBLE_TASKS);
			lines.push(this.panelLine(width, `Showing ${this.scrollOffset + 1}-${end} of ${total}`, "dim"));
		}
		return lines;
	}

	private detailLines(): string[] {
		return (this.detailsText ?? "").split(/\r?\n/);
	}

	/** Wrap detail body lines at word boundaries to fit the view width. */
	private wrapDetailLines(innerWidth: number): string[] {
		const budget = Math.max(1, innerWidth);
		const lines: string[] = [];
		for (const line of this.detailLines()) {
			if (line.length === 0) {
				lines.push("");
				continue;
			}
			let remaining = line;
			while (remaining.length > 0) {
				if (remaining.length <= budget) {
					lines.push(remaining);
					break;
				}
				let breakAt = budget;
				for (let i = budget; i > 0; i--) {
					if (remaining[i] === " ") {
						breakAt = i;
						break;
					}
				}
				lines.push(remaining.slice(0, breakAt).trimEnd());
				remaining = remaining.slice(breakAt).trimStart();
			}
		}
		return lines;
	}

	private renderDetails(width: number): string[] {
		const selected = this.selectedEntry();
		const header = "Task details";
		const lines: string[] = [];
		if (selected) {
			const rows = renderTaskLine(this.theme, {
				sectionIcon: selected.icon,
				task: selected.task,
				primaryColor: "accent",
				width: Math.max(0, width - 4),
				selected: true,
			});
			for (const row of rows) lines.push(this.panelStyledLine(width, row.text, row.visibleLength));
		} else {
			lines.push(this.panelLine(width, header, "accent", true));
		}

		this.lastDetailsWidth = width;
		const wrapped = this.wrapDetailLines(width - 4);
		const total = wrapped.length;
		const offset = Math.min(this.detailsScrollOffset, Math.max(0, total - DETAILS_VISIBLE_LINES));
		const visible = wrapped.slice(offset, offset + DETAILS_VISIBLE_LINES);
		for (const line of visible) lines.push(this.panelLine(width, line, this.detailsLoading ? "warning" : "text"));

		if (total > DETAILS_VISIBLE_LINES) {
			const start = offset + 1;
			const end = offset + visible.length;
			lines.push(this.panelLine(width, `Showing ${start}-${end} of ${total} lines`, "dim"));
		}
		return lines;
	}

	private visibleTaskEntries(): BoardEntry[] {
		return this.taskEntries().slice(this.scrollOffset, this.scrollOffset + BOARD_MAX_VISIBLE_TASKS);
	}

	private taskEntries(): BoardEntry[] {
		return this.viewMode === "all" ? this.allEntries : this.focusedEntries;
	}

	private toggleViewMode(): void {
		this.viewMode = this.viewMode === "focused" ? "all" : "focused";
		this.selectedTaskIndex = 0;
		this.scrollOffset = 0;
		this.tui.requestRender();
	}

	private clampScroll(): void {
		if (this.selectedTaskIndex < this.scrollOffset) this.scrollOffset = this.selectedTaskIndex;
		if (this.selectedTaskIndex >= this.scrollOffset + BOARD_MAX_VISIBLE_TASKS) {
			this.scrollOffset = this.selectedTaskIndex - BOARD_MAX_VISIBLE_TASKS + 1;
		}
	}

	private scrollDetails(delta: number): void {
		const total = this.wrapDetailLines(this.lastDetailsWidth - 4).length;
		const maxOffset = Math.max(0, total - DETAILS_VISIBLE_LINES);
		this.detailsScrollOffset = Math.max(0, Math.min(maxOffset, this.detailsScrollOffset + delta));
		this.tui.requestRender();
	}

	private colorForSection(section: string): PanelColor {
		if (section === "Ready") return "accent";
		if (section === "In progress") return "success";
		if (section === "Blocked") return "error";
		if (section === "Waiting" || section === "Pending human" || section === "Stale claims") return "warning";
		if (section === "Done" || section === "Cancelled") return "dim";
		return "muted";
	}

	private summaryLine(fullWidth: number): string {
		const entries = this.sections.map((section) => ({
			section,
			count: section.tasks.filter((task) => typeof task.id === "string").length,
		}));
		if (entries.length === 0) return this.panelLine(fullWidth, "No visible tasks", "dim");

		const innerWidth = Math.max(0, fullWidth - 4);
		const segmentFor = (entry: { section: BoardSection; count: number }): { text: string; color: PanelColor } => ({
			text: `${entry.section.icon} ${entry.section.label} ${entry.count}`,
			color: this.colorForSection(entry.section.label),
		});
		const joinSegments = (segments: Array<{ text: string; color: PanelColor }>): { styled: string; visible: number } => {
			let styled = "";
			let visible = 0;
			segments.forEach((segment, index) => {
				if (index > 0) {
					styled += this.theme.fg("dim", " · ");
					visible += 3;
				}
				styled += this.theme.fg(segment.color, segment.text);
				visible += segment.text.length;
			});
			return { styled, visible };
		};

		const all = joinSegments(entries.map(segmentFor));
		if (all.visible <= innerWidth) {
			return this.panelStyledLine(fullWidth, all.styled, all.visible);
		}

		// Overflow: keep the leading sections that fit plus the trailing
		// Done/Cancelled pair, marking the elided middle with a dim ellipsis.
		const ellipsis: { text: string; color: PanelColor } = { text: "…", color: "dim" };
		const tail = entries.slice(-2).map(segmentFor);
		const tailVisible = joinSegments([ellipsis, ...tail]).visible;
		if (tailVisible + 3 > innerWidth) {
			return this.panelLine(fullWidth, entries.map(segmentFor).map((segment) => segment.text).join(" · "), "dim");
		}

		const headBudget = innerWidth - tailVisible - 3;
		const head: Array<{ text: string; color: PanelColor }> = [];
		let used = 0;
		for (const entry of entries.slice(0, -2)) {
			const segment = segmentFor(entry);
			const cost = segment.text.length + (head.length > 0 ? 3 : 0);
			if (used + cost > headBudget) break;
			head.push(segment);
			used += cost;
		}

		const result = joinSegments([...head, ellipsis, ...tail]);
		return this.panelStyledLine(fullWidth, result.styled, result.visible);
	}

	private panelLine(fullWidth: number, text: string, color: PanelColor, selected = false): string {
		const innerWidth = Math.max(0, fullWidth - 4); // 2 chars left ("│ ") + 2 chars right (" │")
		const fitted = this.fitPlain(innerWidth, text);
		const inner = selected ? this.theme.bold(fitted) : fitted;
		return this.panelStyledLine(fullWidth, this.theme.fg(color, inner), fitted.length);
	}

	private panelStyledLine(fullWidth: number, styledInner: string, visibleLength: number): string {
		const innerWidth = Math.max(0, fullWidth - 4); // 2 chars left ("│ ") + 2 chars right (" │")
		const padLen = Math.max(0, innerWidth - visibleLength);
		const left = this.theme.fg("text", "│");
		const right = this.theme.fg("text", "│");
		return this.theme.bg("customMessageBg", `${left} ${styledInner}${" ".repeat(padLen)} ${right}`);
	}

	private keyFooterLines(fullWidth: number, keyRows: Array<Array<{ k: string; d: string }>>): string[] {
		const innerWidth = Math.max(1, fullWidth - 4);
		const cols = keyRows[0]?.length ?? 1;

		// If content doesn't fit in columns, render each row as a plain dim line.
		const maxCellLen = Math.max(...keyRows.flat().map(({ k, d }) => k.length + 1 + d.length));
		const needed = maxCellLen * cols;
		if (needed > innerWidth) {
			return keyRows.map((row) => {
				const text = row.map(({ k, d }) => `${k} ${d}`).join("  ");
				const fitted = this.fitPlain(innerWidth, text);
				return this.panelStyledLine(fullWidth, this.theme.fg("dim", fitted), fitted.length);
			});
		}

		const colWidth = Math.floor(innerWidth / cols);
		return keyRows.map((row) => {
			const cells = row.map(({ k, d }) => {
				const keyStyled = this.theme.fg("accent", k);
				const descStyled = this.theme.fg("dim", ` ${d}`);
				const visLen = k.length + 1 + d.length;
				return keyStyled + descStyled + " ".repeat(Math.max(0, colWidth - visLen));
			});
			return this.panelStyledLine(fullWidth, cells.join(""), row.length * colWidth);
		});
	}

	private emptyLine(width: number): string {
		return this.theme.bg("customMessageBg", `${this.theme.fg("text", "│")}${" ".repeat(Math.max(0, width - 2))}${this.theme.fg("text", "│")}`);
	}

	private borderTop(width: number, title: string): string {
		const innerWidth = Math.max(0, width - 2);
		const titleText = this.fitPlain(innerWidth, ` ${title} `);
		const borderLen = Math.max(0, innerWidth - titleText.length);
		const leftLen = Math.floor(borderLen / 2);
		const rightLen = borderLen - leftLen;
		const left = this.theme.fg("text", "╭" + "─".repeat(leftLen));
		const right = this.theme.fg("text", "─".repeat(rightLen) + "╮");
		return this.theme.bg("customMessageBg", left + this.theme.fg("text", this.theme.bold(titleText)) + right);
	}

	private borderBottom(width: number): string {
		return this.theme.bg("customMessageBg", this.theme.fg("text", `╰${"─".repeat(Math.max(0, width - 2))}╯`));
	}

	private separatorLine(width: number): string {
		const inner = this.theme.fg("borderMuted", "─".repeat(Math.max(0, width - 4)));
		return this.panelStyledLine(width, inner, Math.max(0, width - 4));
	}

	private fitPlain(width: number, text: string): string {
		if (width <= 0) return "";
		if (text.length <= width) return text;
		if (width <= 1) return "…";
		return `${text.slice(0, width - 1)}…`;
	}
}
