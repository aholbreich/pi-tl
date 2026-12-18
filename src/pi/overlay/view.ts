import type { Theme } from "@earendil-works/pi-coding-agent";
import { visibleWidth } from "@earendil-works/pi-tui";
import type { SectionLabel } from "../../domain/sections.js";
import type { TaskSummary } from "../../domain/task.js";
import { altPrefix, ANSWER_KEY, BOARD_KEY, keyLetter, NEW_TASK_KEY } from "../shared/keys.js";
import { fitPlainText, questionPreview, truncateText } from "../shared/text.js";
import { priorityIcon, sectionStyle, type TaskVisualColor } from "../shared/task-row.js";

/** The focus row plus one row for what needs the developer or what comes next. */
const MAX_OVERLAY_LINES = 2;
const MIN_TITLE_WIDTH = 12;
const TRAILING_GAP = 3;
const ACTION_HINTS = [{ key: "i", label: "implement" }, { key: "r", label: "refine" }] as const;

type PendingTask = { readonly id: string; readonly pending?: { readonly question: string } };

export type OverlaySnapshot = {
	readonly ready: readonly TaskSummary[];
	readonly inProgress: readonly TaskSummary[];
	readonly blocked: readonly TaskSummary[];
	/** Ledger order: the first question is also the Alt+A target. */
	readonly pendingHuman: readonly PendingTask[];
	readonly stale: readonly TaskSummary[];
	/** Tasks this session holds an active claim on; `since` is the claim time. */
	readonly working?: readonly { readonly task: TaskSummary; readonly since?: string }[];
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

/** Render the focus line: the next ready task or this session's work, plus what needs the developer. At most two rows. */
export function renderOverlayLines(snapshot: OverlaySnapshot, theme: Theme, width: number, now: number = Date.now()): string[] {
	if (snapshot.error) {
		return [fitStyled(theme, width, "error", "▲", `Task Ledger: ${snapshot.error}`)];
	}

	const working = snapshot.working ?? [];
	const rows: Row[] = [];
	if (working[0]) {
		const more = working.length > 1 ? ` · +${working.length - 1}` : "";
		rows.push(taskRow({ label: "now:", color: "success", task: working[0].task }, [[`${workingLabel(working[0].since, now)}${more}`, "dim"]]));
	} else if (snapshot.ready[0]) {
		rows.push(nextTaskRow(snapshot.ready));
	}

	rows.push(...followingRows(snapshot, theme, width, MAX_OVERLAY_LINES - rows.length));
	return layoutRows(theme, width, rows);
}

/** A finished line, or a task row whose trailing part lines up with the other task rows. */
type Row = string | TaskRow;

/** What needs the developer; otherwise the shortcut target while working, or the next ready ids. */
function followingRows(snapshot: OverlaySnapshot, theme: Theme, width: number, room: number): Row[] {
	const questions = snapshot.pendingHuman.slice(0, room);
	const rows = questions.map((task, index) => {
		const hidden = index === questions.length - 1 ? snapshot.pendingHuman.length - questions.length : 0;
		return questionRow(theme, width, task, hidden, index === 0);
	});
	if (rows.length === room) return rows;

	const attention = attentionItems(snapshot);
	const shown = attention.slice(0, room - rows.length);
	for (const [index, item] of shown.entries()) {
		const hidden = index === shown.length - 1 ? attention.length - shown.length : 0;
		rows.push(attentionRow(theme, width, item, hidden));
	}
	if (rows.length) return rows;

	const [target, ...after] = snapshot.ready;
	if (!target) return [];
	// The Alt shortcuts still act on the first ready task while this session works.
	if (snapshot.working?.length) return [nextTaskRow(snapshot.ready)];
	return after.length > 0 ? [nextRow(theme, width, after)] : [];
}

function appendStatusCount(parts: string[], theme: Theme, label: SectionLabel, count: number): void {
	if (count === 0) return;
	const { icon, color } = sectionStyle(label);
	parts.push(theme.fg(color, `${icon}${count}`));
}

export function hasVisibleContent(snapshot: OverlaySnapshot): boolean {
	return Boolean(snapshot.error || snapshot.ready.length || snapshot.working?.length || snapshot.pendingHuman.length || snapshot.stale.length || snapshot.blocked.length);
}

type Styled = readonly [text: string, color: TaskVisualColor];

type AttentionItem = { task: TaskSummary; icon: string; color: TaskVisualColor; label: string };

/** Tasks that wait on the developer, most urgent first. */
function attentionItems(snapshot: OverlaySnapshot): AttentionItem[] {
	const items = (label: SectionLabel, text: string, tasks: readonly TaskSummary[]) =>
		tasks.map((task) => ({ task, ...sectionStyle(label), label: text }));
	return [
		...items("Stale claims", "claim expired", snapshot.stale),
		...items("Blocked", "blocked", snapshot.blocked),
	];
}

/** `alt: i implement · r refine`, keys brighter than their labels. */
function actionHints(actions: readonly KeyHint[] = ACTION_HINTS): Styled[] {
	const hints: Styled[] = [[`${altPrefix()} `, "dim"]];
	for (const [index, { key, label }] of actions.entries()) {
		if (index > 0) hints.push([" · ", "dim"]);
		hints.push([key, "text"], [` ${label}`, "dim"]);
	}
	return hints;
}

/** `working 4m` from the claim time; plain `working` without one. */
function workingLabel(since: string | undefined, now: number): string {
	const started = since ? Date.parse(since) : Number.NaN;
	if (!Number.isFinite(started)) return "working";
	const minutes = Math.max(0, Math.floor((now - started) / 60_000));
	if (minutes < 1) return "working <1m";
	if (minutes < 60) return `working ${minutes}m`;
	const hours = Math.floor(minutes / 60);
	if (hours < 24) return `working ${hours}h ${minutes % 60}m`;
	return `working ${Math.floor(hours / 24)}d`;
}

/** `now:`, `next:` and `then:` start their rows, so ids line up underneath each other. */
const LABEL_WIDTH = 5;

type RowTask = { label: string; color: TaskVisualColor; task: TaskSummary; showPriority?: boolean };

function rowLabel(label: string): string {
	return `${label.padEnd(LABEL_WIDTH)} `;
}

/** `next: <id> [▲] <title…>   alt: i implement · r refine`: the task the Alt shortcuts act on. */
function nextTaskRow(ready: readonly TaskSummary[]): TaskRow {
	const showPriority = new Set(ready.map((task) => task.priority)).size > 1;
	return taskRow({ label: "next:", color: "accent", task: ready[0] ?? {}, showPriority }, actionHints());
}

type TaskRow = { left: readonly Styled[]; title: string; trailing: readonly Styled[] };

/** `<label> <id> [▲] <title…>`, followed by `trailing`. */
function taskRow(row: RowTask, trailing: readonly Styled[]): TaskRow {
	const id = typeof row.task.id === "string" ? row.task.id : "unknown";
	const title = typeof row.task.title === "string" ? row.task.title : "(untitled)";
	const left: Styled[] = [[rowLabel(row.label), row.color], [`${id} `, "dim"]];
	if (row.showPriority) {
		const priority = priorityIcon(row.task.priority);
		left.push([priority.icon, priority.color], [" ", "text"]);
	}
	return { left, title, trailing };
}

/**
 * Trailing parts start a short gap after the longest title, in one column for all task rows,
 * so they stay near the titles on wide terminals. Titles are cut when the row would not fit;
 * the trailing part is dropped when the title would get too short.
 */
function layoutRows(theme: Theme, width: number, rows: readonly Row[]): string[] {
	const taskRows = rows.filter((row): row is TaskRow => typeof row !== "string");
	const natural = Math.max(0, ...taskRows.map((row) => visibleLength(row.left) + row.title.length));
	const longestTrailing = Math.max(0, ...taskRows.map((row) => visibleLength(row.trailing)));
	const column = Math.min(natural + TRAILING_GAP, width - longestTrailing);
	return rows.map((row) => (typeof row === "string" ? row : renderTaskRow(theme, width, row, column)));
}

function renderTaskRow(theme: Theme, width: number, { left, title, trailing }: TaskRow, column: number): string {
	const fixed = visibleLength(left);
	const titleBudget = column - TRAILING_GAP - fixed;
	if (titleBudget < Math.min(title.length, MIN_TITLE_WIDTH)) return styled(theme, [...left, [truncateText(title, width - fixed), "text"]], width);
	const shownTitle = truncateText(title, titleBudget);
	return styled(theme, [...left, [shownTitle, "text"], [" ".repeat(column - fixed - shownTitle.length), "dim"], ...trailing], width);
}

/** Reserve the count and answer shortcut before fitting the one-line question. */
function questionRow(theme: Theme, width: number, task: PendingTask, hidden: number, first: boolean): string {
	const { icon, color } = sectionStyle("Pending human");
	const left: Styled[] = [[`${icon} `, color], [task.id, "dim"]];
	const more = hidden > 0 ? ` +${hidden}` : "";
	const room = width - visibleLength(left) - more.length;
	const hint = first && task.pending ? answerHint(room) : [];
	const preview = questionPreview(task.pending?.question ?? "", room - visibleLength(hint) - 1);
	return styled(theme, [...left, [preview ? ` ${preview}` : "", "text"], [more, "dim"], ...hint], width);
}

function answerHint(room: number): Styled[] {
	const full = actionHints([{ key: keyLetter(ANSWER_KEY), label: "answer" }]);
	const gap = " ".repeat(TRAILING_GAP);
	// Leave at least a space, a character and the ellipsis before the full hint.
	if (room >= visibleLength(full) + gap.length + 3) return [[gap, "dim"], ...full];
	const compact: Styled[] = [[` ${altPrefix()} `, "dim"], [keyLetter(ANSWER_KEY), "text"]];
	return room >= visibleLength(compact) ? compact : [];
}

function attentionRow(theme: Theme, width: number, item: AttentionItem, hidden: number): string {
	const id = typeof item.task.id === "string" ? item.task.id : "unknown";
	const title = typeof item.task.title === "string" ? item.task.title : "";
	const more = hidden > 0 ? ` +${hidden}` : "";
	const left: Styled[] = [[`${item.icon} `, item.color], [id, "dim"], [` ${item.label}`, item.color]];
	const budget = width - visibleLength(left) - more.length - 3;
	const shownTitle = title && budget >= MIN_TITLE_WIDTH ? ` · ${truncateText(title, budget)}` : "";
	return styled(theme, [...left, [shownTitle, "muted"], [more, "dim"]], width);
}

/** `then: task-5fa, task-f9u +3`: the ready tasks after the next one, ids only. */
function nextRow(theme: Theme, width: number, tasks: readonly TaskSummary[]): string {
	const ids = tasks.map((task) => (typeof task.id === "string" ? task.id : "unknown"));
	const lead = rowLabel("then:");
	let shown = ids.length;
	const text = (count: number) => ids.slice(0, count).join(", ") + (count < ids.length ? ` +${ids.length - count}` : "");
	while (shown > 1 && lead.length + text(shown).length > width) shown--;
	return styled(theme, [[lead, "dim"], [text(shown), "muted"]], width);
}

function visibleLength(parts: readonly Styled[]): number {
	return parts.reduce((sum, [text]) => sum + visibleWidth(text), 0);
}

/** Style the parts, cutting the plain text at the width so the row never wraps. */
function styled(theme: Theme, parts: readonly Styled[], width: number): string {
	let room = width;
	const out: string[] = [];
	for (const [text, color] of parts) {
		if (room <= 0 || text.length === 0) continue;
		const piece = fitPlainText(text, room);
		out.push(theme.fg(color, piece));
		room -= visibleWidth(piece);
	}
	return out.join("");
}

function fitStyled(theme: Theme, width: number, color: TaskVisualColor, prefix: string, text: string): string {
	const visiblePrefix = `${prefix} `;
	const budget = Math.max(1, width - visiblePrefix.length);
	return `${theme.fg("dim", prefix)} ${theme.fg(color, truncateText(text, budget))}`;
}
