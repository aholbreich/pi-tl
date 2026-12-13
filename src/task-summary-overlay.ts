import type { ExtensionContext, ExtensionUIContext, Theme } from "@earendil-works/pi-coding-agent";
import { isMissingLedger, ledgerErrorMessage } from "./application/ledger-errors.js";
import type { LedgerPort } from "./application/ledger-port.js";
import { renderTaskLine, type RenderedLine, type TaskSummary } from "./tasks.js";
import { truncateText } from "./text.js";

const TL_OVERLAY_WIDGET_KEY = "pi-tl-overlay";
const MAX_OVERLAY_LINES = 12;
const MAX_TASKS_PER_SECTION = 3;
const READY_ACTION_LEGEND = "Alt: i implement · r refine · p plan";

type TuiHandle = { requestRender(): void };
type OverlayColor = "accent" | "success" | "warning" | "error" | "muted" | "dim";

type OverlaySection = {
	label: string;
	icon: string;
	color: OverlayColor;
	tasks: TaskSummary[];
};

type OverlaySnapshot = {
	ready: TaskSummary[];
	inProgress: TaskSummary[];
	blocked: TaskSummary[];
	pendingHuman: TaskSummary[];
	stale: TaskSummary[];
	error?: string;
};

const EMPTY_SNAPSHOT: OverlaySnapshot = {
	ready: [],
	inProgress: [],
	blocked: [],
	pendingHuman: [],
	stale: [],
};

/** Persistent summary of the on-disk ledger, independent of CLI availability. */
export class TaskLedgerOverlay {
	private uiCtx: ExtensionUIContext | undefined;
	private widgetRegistered = false;
	private tui: TuiHandle | undefined;
	private snapshot: OverlaySnapshot = EMPTY_SNAPSHOT;
	// Incrementing serial that cancels stale async refreshes.
	// Each refresh() bumps this; the loadSnapshot callback checks it
	// after the await so a newer refresh won't be overwritten.
	private refreshSerial = 0;
	private hidden = false;
	/** Refreshes on ledger changes made outside Pi; replaced when the ledger directory changes. */
	private watcher: { dir: string; stop: () => void } | undefined;
	private lastCtx: Parameters<TaskLedgerOverlay["refresh"]>[0] | undefined;
	/** Pi creates a new extension instance per session, so a disposed overlay stays disposed. */
	private disposed = false;

	constructor(private readonly ledger: Pick<LedgerPort, "readSummary" | "ledgerDir" | "watch">) {}

	/**
	 * Update the stored UI context. Called on every refresh and toggle.
	 * When the context changes (e.g., session restart), resets the widget
	 * registration so the next updateWidget call re-registers from scratch.
	 */
	setContext(ctx: Pick<ExtensionContext, "cwd"> & { ui: ExtensionUIContext }): void {
		if (ctx.ui !== this.uiCtx) {
			this.uiCtx = ctx.ui;
			this.widgetRegistered = false;
			this.tui = undefined;
		}
	}

	/**
	 * Main refresh entry point. Called after session events and successful
	 * tl tool executions. Loads fresh snapshot data, updates the footer
	 * status line, and re-renders the widget unless hidden.
	 */
	async refresh(ctx: Pick<ExtensionContext, "cwd" | "signal" | "hasUI"> & { ui: ExtensionUIContext }): Promise<void> {
		if (!ctx.hasUI || this.disposed) return;
		this.setContext(ctx);

		this.lastCtx = ctx;
		const serial = ++this.refreshSerial;
		const next = await this.loadSnapshot(ctx.cwd);
		if (serial !== this.refreshSerial) return;
		await this.watchLedger(ctx.cwd, serial);
		if (serial !== this.refreshSerial) return;
		if (!next) {
			this.snapshot = EMPTY_SNAPSHOT;
			this.uiCtx?.setStatus("pi-tl", this.uiCtx.theme.fg("dim", "tl: no ledger"));
			this.hide();
			return;
		}

		this.snapshot = next;
		this.updateStatus();
		if (this.hidden) {
			this.hide();
			return;
		}
		this.updateWidget();
	}

	/**
	 * Toggle the overlay visibility. Hidden state survives refreshes within
	 * a session. When shown, performs a full refresh to pick up current data.
	 */
	async toggle(ctx: Pick<ExtensionContext, "cwd" | "signal" | "hasUI"> & { ui: ExtensionUIContext }): Promise<void> {
		this.setContext(ctx);
		this.hidden = !this.hidden;
		if (this.hidden) {
			this.hide();
			ctx.ui.notify("Task Ledger overlay hidden", "info");
			return;
		}

		await this.refresh(ctx);
		ctx.ui.notify("Task Ledger overlay shown", "info");
	}

	dispose(): void {
		this.disposed = true;
		++this.refreshSerial;
		this.watcher?.stop();
		this.watcher = undefined;
		this.lastCtx = undefined;
		this.snapshot = EMPTY_SNAPSHOT;
		this.hide();
		this.uiCtx = undefined;
	}

	/** Keep one watcher on the ledger the summary shows; drop it once the ledger is gone. */
	private async watchLedger(cwd: string, serial: number): Promise<void> {
		const dir = await this.ledger.ledgerDir(cwd);
		if (serial !== this.refreshSerial || dir === this.watcher?.dir) return;
		this.watcher?.stop();
		this.watcher = undefined;
		if (!dir) return;
		const stop = this.ledger.watch(dir, () => {
			// A failed background refresh must not become an unhandled rejection; the next one retries.
			if (this.lastCtx) this.refresh(this.lastCtx).catch(() => undefined);
		});
		if (stop) this.watcher = { dir, stop };
	}

	firstReadyTaskId(): string | undefined {
		const task = this.snapshot.ready.find((entry) => typeof entry.id === "string");
		return typeof task?.id === "string" ? task.id : undefined;
	}

	private async loadSnapshot(cwd: string): Promise<OverlaySnapshot | undefined> {
		try {
			const { inventory, ready } = await this.ledger.readSummary(cwd);
			const readyIds = new Set(ready.map(task => task.id));
			return {
				inProgress: inventory.filter(task => task.status === "in_progress"),
				blocked: inventory.filter(task => task.status === "blocked"),
				pendingHuman: inventory.filter(task => task.status === "pending_human"),
				// Expired claims remain Active here, not targets for Ready shortcuts.
				ready: inventory.filter(task => task.status === "open" && readyIds.has(task.id)),
				stale: [],
			};
		} catch (error) {
			if (isMissingLedger(error)) return undefined;
			return { ...EMPTY_SNAPSHOT, error: ledgerErrorMessage(error) };
		}
	}

	private updateStatus(): void {
		if (!this.uiCtx) return;
		const label = "tl";
		if (!this.hasVisibleContent()) {
			this.uiCtx.setStatus("pi-tl", this.uiCtx.theme.fg("dim", `${label}: 0r`));
			return;
		}
		if (this.snapshot.error) {
			this.uiCtx.setStatus("pi-tl", this.uiCtx.theme.fg("error", `${label}: !`));
			return;
		}

		const parts: string[] = [];
		if (this.snapshot.ready.length > 0) parts.push(this.uiCtx.theme.fg("accent", `○${this.snapshot.ready.length}`));
		if (this.snapshot.inProgress.length > 0) parts.push(this.uiCtx.theme.fg("success", `◐${this.snapshot.inProgress.length}`));
		if (this.snapshot.blocked.length > 0) parts.push(this.uiCtx.theme.fg("error", `▲${this.snapshot.blocked.length}`));
		if (this.snapshot.pendingHuman.length > 0) parts.push(this.uiCtx.theme.fg("warning", `?${this.snapshot.pendingHuman.length}`));
		if (this.snapshot.stale.length > 0) parts.push(this.uiCtx.theme.fg("warning", `◇${this.snapshot.stale.length}`));
		this.uiCtx.setStatus("pi-tl", [this.uiCtx.theme.fg("success", `${label}:`), ...parts].join(" "));
	}

	private updateWidget(): void {
		if (!this.uiCtx) return;
		if (!this.hasVisibleContent()) {
			this.hide();
			return;
		}

		if (!this.widgetRegistered) {
			this.uiCtx.setWidget(
				TL_OVERLAY_WIDGET_KEY,
				(tui: TuiHandle, theme: Theme) => {
					this.tui = tui;
					return {
						render: (width: number) => this.render(theme, width),
						invalidate: () => {},
					};
				},
				{ placement: "aboveEditor" },
			);
			this.widgetRegistered = true;
			return;
		}

		this.tui?.requestRender();
	}

	private hide(): void {
		if (this.uiCtx) this.uiCtx.setWidget(TL_OVERLAY_WIDGET_KEY, undefined);
		this.widgetRegistered = false;
		this.tui = undefined;
	}

	private hasVisibleContent(): boolean {
		return Boolean(
			this.snapshot.error ||
				this.snapshot.ready.length > 0 ||
				this.snapshot.inProgress.length > 0 ||
				this.snapshot.blocked.length > 0 ||
				this.snapshot.pendingHuman.length > 0 ||
				this.snapshot.stale.length > 0,
		);
	}

	/**
	 * Render the passive overlay as an array of styled lines.
	 *
	 * Produces a header line with a section breakdown, then up to
	 * MAX_OVERLAY_LINES of task rows per section (capped at
	 * MAX_TASKS_PER_SECTION each), with overflow "N more …" indicators.
	 * The final visible task/overflow branch uses └─ for visual closure;
	 * the action legend is a subordinate line beneath its target task.
	 *
	 * @param theme  Pi theme for color styling
	 * @param width  Available terminal width in characters
	 */
	private render(theme: Theme, width: number): string[] {
		return renderOverlayLines(this.snapshot, theme, width, (section, task, w) =>
			this.renderTaskLine(theme, w, section, task),
		);
	}

	/**
	 * Format a single task row: "├─ <icon> <id> <priIcon> <title>".
	 * The section icon + id + title use the section color; only the priority
	 * icon gets its own distinct color (error/warning/dim). Truncates the
	 * title to fit within the available width.
	 */
	private renderTaskLine(theme: Theme, width: number, section: OverlaySection, task: TaskSummary): RenderedLine[] {
		return renderTaskLine(theme, {
			prefix: "├─ ",
			prefixColor: "dim",
			sectionIcon: section.icon,
			task,
			primaryColor: section.color,
			width,
		});
	}
}

/**
 * Standalone render function — testable without instantiating TaskLedgerOverlay.
 * Used by TaskLedgerOverlay.render() and by unit tests directly.
 */
export function renderOverlayLines(
	snapshot: OverlaySnapshot,
	theme: Theme,
	width: number,
	renderTaskRow: (section: OverlaySection, task: TaskSummary, w: number) => RenderedLine[],
): string[] {
	if (snapshot.error) {
		return [
			fitStyled(theme, width, "error", "▲", `Task Ledger: ${snapshot.error}`),
		];
	}

	const sections = overlaySections(snapshot).filter((section) => section.tasks.length > 0);
	const total = sections.reduce((sum, section) => sum + section.tasks.length, 0);
	if (total === 0) return [];

	const summary = sections.map((section) => `${section.tasks.length} ${section.label.toLowerCase()}`).join(" · ");
	const lines = [fitStyled(theme, width, "accent", "●", `Task Ledger  ${summary}`)];

	const layout: OverlayLayout = { lines, legendIndex: undefined, lastBranchIndex: undefined };
	for (const section of sections) {
		appendSection(layout, theme, width, section, (task) => renderTaskRow(section, task, width));
	}
	finishConnectors(layout, theme, width);
	return lines;
}

type OverlayLayout = {
	lines: string[];
	/** Line reserved for the Ready action legend. */
	legendIndex: number | undefined;
	/** Most recent line that starts a branch; it becomes the closing connector. */
	lastBranchIndex: number | undefined;
};

function isFull(layout: OverlayLayout): boolean {
	return layout.lines.length >= MAX_OVERLAY_LINES;
}

/** Add a section's first tasks and its "more" line, stopping when the overlay is full. */
function appendSection(
	layout: OverlayLayout,
	theme: Theme,
	width: number,
	section: OverlaySection,
	renderRows: (task: TaskSummary) => RenderedLine[],
): void {
	const visible = section.tasks.slice(0, MAX_TASKS_PER_SECTION);
	for (const [index, task] of visible.entries()) {
		if (isFull(layout)) return;
		appendTask(layout, renderRows(task), section.label === "Ready" && index === 0);
	}
	const remaining = section.tasks.length - visible.length;
	if (remaining > 0 && !isFull(layout)) {
		layout.lastBranchIndex = layout.lines.length;
		layout.lines.push(fitStyled(theme, width, "dim", "├─", `${remaining} more ${section.label.toLowerCase()}`));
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
		{ label: "Active", icon: "◐", color: "success", tasks: snapshot.inProgress },
		{ label: "Blocked", icon: "▲", color: "error", tasks: snapshot.blocked },
		{ label: "Pending", icon: "?", color: "warning", tasks: snapshot.pendingHuman },
		{ label: "Ready", icon: "○", color: "accent", tasks: snapshot.ready },
		{ label: "Stale", icon: "◇", color: "warning", tasks: snapshot.stale },
	];
}

function fitStyled(theme: Theme, width: number, color: OverlayColor, prefix: string, text: string): string {
	const visiblePrefix = `${prefix} `;
	const budget = Math.max(1, width - visiblePrefix.length);
	return `${theme.fg("dim", prefix)} ${theme.fg(color, truncateText(text, budget))}`;
}
