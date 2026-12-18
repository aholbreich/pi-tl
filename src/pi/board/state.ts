import { ledgerErrorMessage } from "../../application/ledger-errors.js";
import { isClosedSection, type BoardSection, type SectionLabel } from "../../domain/sections.js";
import { isArrowDown, isArrowUp, isEnter, isEscape, isTab } from "./input.js";
import type { LifecycleAction, WorkflowAction } from "../../domain/actions.js";
import type { TaskSummary } from "../../domain/task.js";
import type { DetailLine } from "./detail-line.js";
import { detailsLayout, type DetailsContent, type DetailsLayout } from "./details.js";

const MAX_VISIBLE_TASKS = 8;
const MAX_VISIBLE_DETAIL_LINES = 18;

type DetailPosition = { offset: number; showHistory: boolean; expandReferences: boolean };

/** Restore by ID, not index: answering a task can move it to a different section. */
export type BoardFocus = {
	id: string;
	showAll?: boolean;
	listOffset?: number;
	details?: DetailPosition;
};

export type BoardSelection = { action: "new"; related?: string; previous?: string } | {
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

/** What the details view shows: a fixed header above the rule and the visible part of the scrollable body. */
export type VisibleDetails = { metadata: DetailLine[]; question: DetailLine[]; body: ScrollWindow<DetailLine> };

export type BoardCallbacks = {
	requestRender: () => void;
	loadDetails: (id: string) => Promise<DetailsContent>;
	done: (result: BoardSelection | undefined, focus?: BoardFocus) => void;
};

const WORKFLOW_KEYS: ReadonlyMap<string, WorkflowAction> = new Map([
	["i", "implement"], ["r", "refine"],
]);

/** Details keys that hand the open task to the command: "o" opens the menu of all edits, "e" edits the body directly, "m" the metadata, "E" everything as one document. */
const DETAILS_ACTION_KEYS: ReadonlyMap<string, LifecycleAction> = new Map([
	["c", "cancel"], ["x", "remove"], ["e", "edit-body"], ["m", "edit-metadata"], ["E", "edit-raw"], ["o", "edit"],
]);

function boardEntries(sections: BoardSection[]): BoardEntry[] {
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
	private detailsContent: DetailsContent = "";
	private detailsLoading = false;
	private detailsOffset = 0;
	private detailsHeight = MAX_VISIBLE_DETAIL_LINES;
	private showHistory = false;
	private expandReferences = false;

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

	restoreFocus(focus: BoardFocus): void {
		if (!this.allEntries.some(entry => entry.id === focus.id)) return;
		this.showAll = focus.showAll ?? this.showAll;
		if (!this.focusedEntries.some(entry => entry.id === focus.id)) this.showAll = true;
		const index = this.entries().findIndex(entry => entry.id === focus.id);
		this.selectedIndex = index;
		this.listOffset = Math.max(index - MAX_VISIBLE_TASKS + 1, Math.min(index, focus.listOffset ?? 0));
		if (focus.details) void this.showDetails(focus.details);
	}

	get isEmpty(): boolean {
		return this.allEntries.length === 0;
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

	/** The board shortcut always applies to the selection, even in the list. */
	get canAnswer(): boolean {
		return this.selected?.task.status === "pending_human";
	}

	answerSelected(): void {
		if (this.canAnswer) this.finish("answer");
	}

	/** The open task has references that tab can list one per line. */
	get hasReferences(): boolean {
		return typeof this.detailsContent !== "string" && this.detailsContent.task.references.length > 0;
	}

	get selected(): BoardEntry | undefined {
		return this.entries()[this.selectedIndex];
	}

	visibleEntries(): ScrollWindow<BoardEntry> {
		return scrollWindow(this.entries(), this.listOffset, MAX_VISIBLE_TASKS);
	}

	visibleDetails(): VisibleDetails {
		const { metadata, question, body } = this.detailLayout();
		return { metadata, question, body: scrollWindow(body, this.detailsOffset, bodyWindowSize(this.detailsHeight, metadata, question)) };
	}

	resizeDetails(width: number, height = MAX_VISIBLE_DETAIL_LINES): void {
		this.detailsWidth = Math.max(1, width);
		this.detailsHeight = height;
	}

	handleInput(data: string): void {
		if (isEscape(data) || data === "q") {
			if (this.isShowingDetails) this.backToList();
			else this.callbacks.done(undefined);
			return;
		}
		if (data === "n") return this.newTask();
		if (this.isEmpty) return;
		if (data === "a") return this.answerSelected();
		const handled = this.isShowingDetails ? this.handleDetailsInput(data) : this.handleListInput(data);
		if (handled) return;
		if (isEnter(data) || data === "d") {
			void this.showDetails();
			return;
		}
		const action = WORKFLOW_KEYS.get(data);
		if (action) this.finish(action);
	}

	private newTask(): void {
		this.callbacks.done({
			action: "new",
			...(this.selected && { previous: this.selected.id }),
			...(this.detailsTaskId && { related: this.detailsTaskId }),
		});
	}

	/** Handle keys specific to the details view; returns false for keys shared with the list. */
	private handleDetailsInput(data: string): boolean {
		const action = DETAILS_ACTION_KEYS.get(data);
		if (action) {
			this.finish(action);
			return true;
		}
		if (data === "b") this.backToList();
		else if (data === "h") this.toggleHistory();
		else if (isTab(data)) this.toggleReferences();
		else if (isArrowUp(data) || data === "k") this.scrollDetails(-1);
		else if (isArrowDown(data) || data === "j") this.scrollDetails(1);
		else return false;
		return true;
	}

	/** Handle keys specific to the list view; returns false for keys shared with details. */
	private handleListInput(data: string): boolean {
		if (data === "f") this.toggleShowAll();
		else if (isArrowUp(data) || data === "k") this.moveSelection(-1);
		else if (isArrowDown(data) || data === "j") this.moveSelection(1);
		else return false;
		return true;
	}

	private entries(): BoardEntry[] {
		return this.showAll ? this.allEntries : this.focusedEntries;
	}

	private detailLayout(): DetailsLayout {
		return detailsLayout(this.detailsContent, this.detailsWidth, { showHistory: this.showHistory, expandReferences: this.expandReferences });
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
		const { body } = this.visibleDetails();
		this.detailsOffset = clamp(body.offset + delta, body.total - body.items.length);
		this.callbacks.requestRender();
	}

	private toggleHistory(): void {
		this.showHistory = !this.showHistory;
		// A shorter body may end above the current offset.
		this.scrollDetails(0);
	}

	private toggleReferences(): void {
		this.expandReferences = !this.expandReferences;
		// The taller header leaves the body less room, so the offset may need to move.
		this.scrollDetails(0);
	}

	private async showDetails(position?: DetailPosition): Promise<void> {
		const id = this.selected?.id;
		if (id === undefined) return;
		this.detailsTaskId = id;
		this.detailsOffset = position?.offset ?? 0;
		this.showHistory = position?.showHistory ?? false;
		this.expandReferences = position?.expandReferences ?? false;
		this.detailsLoading = true;
		this.detailsContent = "Loading task details…";
		this.callbacks.requestRender();

		const content = await this.callbacks.loadDetails(id).catch(ledgerErrorMessage);
		// The user may have left or opened another task while tl was running.
		if (this.detailsTaskId !== id) return;
		this.detailsContent = content;
		this.detailsLoading = false;
		this.callbacks.requestRender();
	}

	private backToList(): void {
		this.detailsTaskId = undefined;
		this.detailsContent = "";
		this.detailsLoading = false;
		this.detailsOffset = 0;
		this.callbacks.requestRender();
	}

	private finish(action: WorkflowAction | LifecycleAction): void {
		const id = this.selected?.id;
		if (!id) return;
		if (this.canAnswer && (action === "answer" || action === "edit")) {
			const focus: BoardFocus = { id, showAll: this.showAll, listOffset: this.listOffset };
			if (this.isShowingDetails) {
				focus.details = { offset: this.detailsOffset, showHistory: this.showHistory, expandReferences: this.expandReferences };
			}
			this.callbacks.done({ action, id }, focus);
		} else this.callbacks.done({ action, id });
	}
}

/** The header takes its lines from the details height, plus one for the rule; the body gets the rest. */
function bodyWindowSize(height: number, metadata: readonly DetailLine[], question: readonly DetailLine[]): number {
	return Math.max(1, height - metadata.length - 1 - question.length);
}

/** Limit an index to 0..max; a negative max means there is nothing to move through. */
function clamp(value: number, max: number): number {
	return Math.max(0, Math.min(max, value));
}

function scrollWindow<T>(items: T[], requestedOffset: number, size: number): ScrollWindow<T> {
	const offset = clamp(requestedOffset, items.length - size);
	return { items: items.slice(offset, offset + size), offset, total: items.length };
}
