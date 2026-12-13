import type { ExtensionContext, ExtensionUIContext, Theme } from "@earendil-works/pi-coding-agent";
import { isMissingLedger, ledgerErrorMessage } from "./application/ledger-errors.js";
import type { LedgerPort } from "./application/ledger-port.js";
import { overlayStatus, renderOverlayLines, type OverlaySnapshot } from "./pi/overlay/view.js";

const TL_OVERLAY_WIDGET_KEY = "pi-tl-overlay";

type TuiHandle = { requestRender(): void };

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
		this.uiCtx.setStatus("pi-tl", overlayStatus(this.snapshot, this.uiCtx.theme));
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

	private render(theme: Theme, width: number): string[] {
		return renderOverlayLines(this.snapshot, theme, width);
	}
}
