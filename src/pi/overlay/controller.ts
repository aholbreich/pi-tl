import type { ExtensionContext, ExtensionUIContext, Theme } from "@earendil-works/pi-coding-agent";
import { openReadyTasks, type Task } from "../../domain/task.js";
import { activeClaimHolder, agentActor } from "../../domain/claims.js";
import { isMissingLedger, ledgerErrorMessage } from "../../application/ledger-errors.js";
import type { LedgerPort } from "../../application/ledger-port.js";
import { hasVisibleContent, missingLedgerStatus, overlayStatus, renderOverlayLines, type LedgerProgress, type OverlaySnapshot } from "./view.js";

const TL_OVERLAY_WIDGET_KEY = "pi-tl-overlay";

type TuiHandle = { requestRender(): void };

/** Context the summary refreshes from; the session identifies this session's own claims. */
type RefreshContext = Pick<ExtensionContext, "cwd" | "signal" | "hasUI"> & {
	ui: ExtensionUIContext;
	sessionManager?: { getSessionId(): string };
};

/** How often the `working 4m` time is redrawn. */
const WORKING_TICK_MS = 60_000;

const EMPTY_SNAPSHOT: OverlaySnapshot = {
	ready: [],
	inProgress: [],
	blocked: [],
	pendingHuman: [],
	stale: [],
};

function ledgerProgress(inventory: readonly Task[], ready: readonly Task[]): LedgerProgress {
	const readyIds = new Set(ready.map(task => task.id));
	const counted = inventory.filter(task => task.status !== "cancelled");
	return {
		waiting: counted.filter(task => task.status === "open" && !readyIds.has(task.id)).length,
		done: counted.filter(task => task.status === "done").length,
		total: counted.length,
	};
}

/** Persistent summary of the on-disk ledger, independent of CLI availability. */
export class TaskSummaryController {
	private uiCtx: ExtensionUIContext | undefined;
	private widgetRegistered = false;
	private workingTaskId: string | undefined;
	private tui: TuiHandle | undefined;
	private snapshot: OverlaySnapshot = EMPTY_SNAPSHOT;
	// Incrementing serial that cancels stale async refreshes.
	// Each refresh() bumps this; the loadSnapshot callback checks it
	// after the await so a newer refresh won't be overwritten.
	private refreshSerial = 0;
	private hidden = false;
	/** Refreshes on ledger changes made outside Pi; replaced when the ledger directory changes. */
	private watcher: { dir: string; stop: () => void } | undefined;
	private lastCtx: RefreshContext | undefined;
	/** Redraws the elapsed working time while this session works on a task. */
	private tick: ReturnType<typeof setInterval> | undefined;
	/** Pi creates a new extension instance per session, so a disposed overlay stays disposed. */
	private disposed = false;

	constructor(private readonly ledger: Pick<LedgerPort, "readSummary" | "ledgerDir" | "watch">) {}

	/**
	 * Update the stored UI context. Called on every refresh and toggle.
	 * When the context changes (e.g., session restart), resets the widget
	 * registration so the next updateWidget call re-registers from scratch.
	 */
	private setContext(ctx: Pick<ExtensionContext, "cwd"> & { ui: ExtensionUIContext }): void {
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
	async refresh(ctx: RefreshContext): Promise<void> {
		if (!ctx.hasUI || this.disposed) return;
		this.setContext(ctx);

		this.lastCtx = ctx;
		const serial = ++this.refreshSerial;
		const next = await this.loadSnapshot(ctx.cwd, ctx.sessionManager?.getSessionId());
		if (serial !== this.refreshSerial) return;
		try {
			await this.watchLedger(ctx.cwd, serial);
		} catch (error) {
			if (serial === this.refreshSerial) this.reportWatchError(error);
		}
		if (serial !== this.refreshSerial) return;
		this.snapshot = next ?? EMPTY_SNAPSHOT;
		this.updateWorkingMessage();
		if (!next) {
			if (this.uiCtx) this.uiCtx.setStatus("pi-tl", missingLedgerStatus(this.uiCtx.theme));
			this.hide();
			return;
		}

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
	async toggle(ctx: RefreshContext): Promise<void> {
		this.setContext(ctx);
		this.hidden = !this.hidden;
		if (this.hidden) {
			this.hide();
			ctx.ui.notify("Task summary hidden", "info");
			return;
		}

		await this.refresh(ctx);
		ctx.ui.notify("Task summary shown", "info");
	}

	dispose(): void {
		this.disposed = true;
		++this.refreshSerial;
		this.watcher?.stop();
		this.watcher = undefined;
		this.lastCtx = undefined;
		this.snapshot = EMPTY_SNAPSHOT;
		this.updateWorkingMessage();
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
			if (this.lastCtx) this.refresh(this.lastCtx).catch((error: unknown) => this.uiCtx?.notify(ledgerErrorMessage(error), "error"));
		}, (error) => {
			this.watcher = undefined;
			this.reportWatchError(error);
		});
		this.watcher = { dir, stop };
	}

	private reportWatchError(error: unknown): void {
		this.uiCtx?.notify(`Cannot watch the task ledger for changes: ${ledgerErrorMessage(error)}`, "warning");
	}

	firstPendingTaskId(): string | undefined {
		const id = this.snapshot.pendingHuman[0]?.id;
		return typeof id === "string" ? id : undefined;
	}

	firstReadyTaskId(): string | undefined {
		const task = this.snapshot.ready.find((entry) => typeof entry.id === "string");
		return typeof task?.id === "string" ? task.id : undefined;
	}

	private async loadSnapshot(cwd: string, sessionId: string | undefined): Promise<OverlaySnapshot | undefined> {
		try {
			const { inventory, ready } = await this.ledger.readSummary(cwd);
			const now = Date.now();
			const claimed = inventory.filter(task => task.status === "in_progress");
			// A claimed task without a live holder has an expired claim: it needs the developer, and is no Ready shortcut target.
			const stale = claimed.filter(task => task.claim?.actor && !activeClaimHolder(task, now));
			const active = claimed.filter(task => !stale.includes(task));
			const actor = sessionId === undefined ? undefined : agentActor(sessionId);
			return {
				inProgress: active,
				blocked: inventory.filter(task => task.status === "blocked"),
				pendingHuman: inventory.filter(task => task.status === "pending_human"),
				ready: openReadyTasks(inventory, ready),
				stale,
				working: active
					.filter(task => actor !== undefined && task.claim?.actor === actor)
					.map(task => ({ task, ...(task.claim?.claimed_at ? { since: task.claim.claimed_at } : {}) })),
				progress: ledgerProgress(inventory, ready),
			};
		} catch (error) {
			if (isMissingLedger(error)) return undefined;
			return { ...EMPTY_SNAPSHOT, error: ledgerErrorMessage(error) };
		}
	}

	/** Pi shares this message across extensions. Only write when our current task changes. */
	private updateWorkingMessage(): void {
		const id = this.snapshot.working?.[0]?.task.id;
		const next = typeof id === "string" ? id : undefined;
		if (next === this.workingTaskId) return;
		this.uiCtx?.setWorkingMessage?.(next);
		this.workingTaskId = next;
	}

	private updateStatus(): void {
		if (!this.uiCtx) return;
		this.uiCtx.setStatus("pi-tl", overlayStatus(this.snapshot, this.uiCtx.theme));
	}

	private updateWidget(): void {
		if (!this.uiCtx) return;
		if (!hasVisibleContent(this.snapshot)) {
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
		} else {
			this.tui?.requestRender();
		}
		this.updateTick();
	}

	/** Tick only while a `working` row is on screen. */
	private updateTick(): void {
		const needed = this.widgetRegistered && (this.snapshot.working?.length ?? 0) > 0;
		if (needed && !this.tick) {
			this.tick = setInterval(() => this.tui?.requestRender(), WORKING_TICK_MS);
			this.tick.unref?.();
		} else if (!needed && this.tick) {
			clearInterval(this.tick);
			this.tick = undefined;
		}
	}

	private hide(): void {
		if (this.uiCtx) this.uiCtx.setWidget(TL_OVERLAY_WIDGET_KEY, undefined);
		this.widgetRegistered = false;
		this.tui = undefined;
		this.updateTick();
	}

	private render(theme: Theme, width: number): string[] {
		return renderOverlayLines(this.snapshot, theme, width);
	}
}
