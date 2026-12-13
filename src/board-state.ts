import { isClosedSection, type BoardSection, type SectionLabel } from "./domain/sections.js";
import { isArrowDown, isArrowUp, isEnter, isEscape } from "./keys.js";
import type { WorkflowAction } from "./prompts.js";
import type { TaskSummary } from "./domain/task.js";
import { wrapText } from "./text.js";

const MAX_VISIBLE_TASKS = 8;
const MAX_VISIBLE_DETAIL_LINES = 18;

/** Changes the developer makes to the selected task; handled outside the board, which then reopens. */
export type LifecycleAction = "cancel" | "remove" | "edit";

export type BoardSelection = {
	action: WorkflowAction | LifecycleAction;
	id: string;
};

export type BoardEntry = {
	section: SectionLabel;
	id: string;
	task: TaskSummary;
};

/** The visible part of a scrollable list; `offset` is the index of its first item. */
export type ScrollWindow<T> = { items: T[]; offset: number; total: number };

export type BoardCallbacks = {
	requestRender: () => void;
	loadDetails: (id: string) => Promise<string>;
	done: (result: BoardSelection | undefined) => void;
};

const WORKFLOW_KEYS: ReadonlyMap<string, WorkflowAction> = new Map([
	["i", "implement"], ["r", "refine"], ["v", "review"], ["p", "plan"],
]);

export function boardEntries(sections: BoardSection[]): BoardEntry[] {
	return sections.flatMap(({ label, tasks }) =>
		tasks.flatMap((task) => typeof task.id === "string" && task.id ? [{ section: label, id: task.id, task }] : []),
	);
}

/** What the board shows and how keys change it. Knows nothing about rendering. */
export class BoardState {
	private readonly focusedEntries: BoardEntry[];
	private readonly allEntries: BoardEntry[];
	private showAll: boolean;
	private selectedIndex = 0;
	private listOffset = 0;
	/** Task whose details are open; undefined while the list is shown. */
	private detailsTaskId: string | undefined;
	private detailsText = "";
	private detailsLoading = false;
	private detailsOffset = 0;

	constructor(
		readonly sections: BoardSection[],
		/** Characters available per details line; needed to know how far details can scroll. */
		private detailsWidth: number,
		private readonly callbacks: BoardCallbacks,
	) {
		this.focusedEntries = boardEntries(sections.filter((section) => !isClosedSection(section.label)));
		this.allEntries = boardEntries(sections);
		// Also open closed-only ledgers in all-mode, rather than an empty list.
		// Preserve the existing single-active-task auto-expand behavior.
		this.showAll = this.focusedEntries.length <= 1 && this.allEntries.length > this.focusedEntries.length;
	}

	get isShowingAll(): boolean {
		return this.showAll;
	}

	get isShowingDetails(): boolean {
		return this.detailsTaskId !== undefined;
	}

	get isLoadingDetails(): boolean {
		return this.detailsLoading;
	}

	get selected(): BoardEntry | undefined {
		return this.entries()[this.selectedIndex];
	}

	visibleEntries(): ScrollWindow<BoardEntry> {
		return scrollWindow(this.entries(), this.listOffset, MAX_VISIBLE_TASKS);
	}

	visibleDetails(): ScrollWindow<string> {
		return scrollWindow(this.detailLines(), this.detailsOffset, MAX_VISIBLE_DETAIL_LINES);
	}

	resizeDetails(width: number): void {
		this.detailsWidth = Math.max(1, width);
	}

	handleInput(data: string): void {
		if (isEscape(data) || data === "q") {
			if (this.isShowingDetails) this.backToList();
			else this.callbacks.done(undefined);
			return;
		}
		const handled = this.isShowingDetails ? this.handleDetailsInput(data) : this.handleListInput(data);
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
		else if (data === "e") this.finish("edit");
		else if (isArrowUp(data) || data === "k") this.scrollDetails(-1);
		else if (isArrowDown(data) || data === "j") this.scrollDetails(1);
		else return false;
		return true;
	}

	/** Handle keys specific to the list view; returns false for keys shared with details. */
	private handleListInput(data: string): boolean {
		if (data === "a") this.toggleShowAll();
		else if (isArrowUp(data) || data === "k") this.moveSelection(-1);
		else if (isArrowDown(data) || data === "j") this.moveSelection(1);
		else return false;
		return true;
	}

	private entries(): BoardEntry[] {
		return this.showAll ? this.allEntries : this.focusedEntries;
	}

	private detailLines(): string[] {
		return this.detailsText.split(/\r?\n/).flatMap((line) => line === "" ? [""] : wrapText(line, this.detailsWidth));
	}

	private toggleShowAll(): void {
		this.showAll = !this.showAll;
		this.selectedIndex = 0;
		this.listOffset = 0;
		this.callbacks.requestRender();
	}

	private moveSelection(delta: number): void {
		this.selectedIndex = clamp(this.selectedIndex + delta, this.entries().length - 1);
		// Scroll just far enough to keep the selection visible.
		const firstOffset = this.selectedIndex - MAX_VISIBLE_TASKS + 1;
		this.listOffset = Math.max(firstOffset, Math.min(this.listOffset, this.selectedIndex));
		this.callbacks.requestRender();
	}

	private scrollDetails(delta: number): void {
		const maxOffset = this.detailLines().length - MAX_VISIBLE_DETAIL_LINES;
		this.detailsOffset = clamp(this.detailsOffset + delta, maxOffset);
		this.callbacks.requestRender();
	}

	private async showDetails(): Promise<void> {
		const id = this.selected?.id;
		if (id === undefined) return;
		this.detailsTaskId = id;
		this.detailsOffset = 0;
		this.detailsLoading = true;
		this.detailsText = "Loading task details…";
		this.callbacks.requestRender();

		const text = await this.callbacks.loadDetails(id).catch((error: unknown) => error instanceof Error ? error.message : String(error));
		// The user may have left or opened another task while tl was running.
		if (this.detailsTaskId !== id) return;
		this.detailsText = text;
		this.detailsLoading = false;
		this.callbacks.requestRender();
	}

	private backToList(): void {
		this.detailsTaskId = undefined;
		this.detailsText = "";
		this.detailsLoading = false;
		this.detailsOffset = 0;
		this.callbacks.requestRender();
	}

	private finish(action: BoardSelection["action"]): void {
		if (this.selected) this.callbacks.done({ action, id: this.selected.id });
	}
}

/** Limit an index to 0..max; a negative max means there is nothing to move through. */
function clamp(value: number, max: number): number {
	return Math.max(0, Math.min(max, value));
}

function scrollWindow<T>(items: T[], requestedOffset: number, size: number): ScrollWindow<T> {
	const offset = clamp(requestedOffset, items.length - size);
	return { items: items.slice(offset, offset + size), offset, total: items.length };
}
