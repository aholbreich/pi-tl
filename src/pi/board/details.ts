import type { ThemeBg, ThemeColor } from "@earendil-works/pi-coding-agent";
import type { LedgerEvent, Task } from "../../domain/task.js";
import { formatHistory } from "../shared/task-details.js";
import { priorityIcon } from "../shared/task-row.js";
import { wrapText } from "../shared/text.js";
import { lineLength, type DetailLine, type DetailSegment } from "./detail-line.js";
import { markdownLines } from "./markdown.js";

/** Below this width the dependency and reference lines collapse into one count line. */
const NARROW_DETAILS_WIDTH = 60;
const ELLIPSIS = "…";
const GAP = "  ";
/** Actor ids longer than this are shortened to SHORT_ACTOR_ID characters. */
const MAX_ACTOR_ID = 12;
const SHORT_ACTOR_ID = 8;
/** A claim that runs out within this time is shown as a warning. */
const CLAIM_WARNING_MS = 15 * 60 * 1000;
/** Labels of the relation lines, padded to one width so their values line up. */
/** An expanded reference list shows at most this many lines. */
const MAX_EXPANDED_REFERENCES = 8;
const NEEDS_LABEL = "⇠ needs  ";
const REFS_LABEL = "⧉ refs   ";
/** Theme roles tags are coloured with; a tag always gets the same one. */
const TAG_COLORS: readonly ThemeColor[] = ["syntaxType", "syntaxString", "syntaxFunction", "syntaxKeyword", "mdLink", "syntaxNumber"];

/** A task opened on the board, with the status of each task it depends on. */
type BoardTaskDetails = {
	task: Task;
	events: readonly LedgerEvent[];
	dependencyStatuses: ReadonlyMap<string, string>;
};

/** Board details are either a loaded task or a plain message (loading, errors). */
export type DetailsContent = string | BoardTaskDetails;

type StatusStyle = { icon: string; color: ThemeColor; bg?: ThemeBg };

const STATUS_STYLES: Record<string, StatusStyle> = {
	open: { icon: "○", color: "accent", bg: "selectedBg" },
	in_progress: { icon: "◐", color: "success", bg: "toolSuccessBg" },
	pending_human: { icon: "?", color: "warning", bg: "toolPendingBg" },
	blocked: { icon: "⊘", color: "error", bg: "toolErrorBg" },
	done: { icon: "✓", color: "dim" },
	cancelled: { icon: "✗", color: "dim" },
};

/** What the developer toggled in the details: the history below the description, one reference per line. */
export type DetailsView = { showHistory: boolean; expandReferences: boolean };

/** Task details as display lines: the fixed header (metadata, then the pending question) and the scrollable body. */
export type DetailsLayout = { metadata: DetailLine[]; question: DetailLine[]; body: DetailLine[] };

/**
 * Lay out task details for the board. The id and title are already in the
 * board's heading, so the metadata is reduced to a few one-line summaries;
 * only the pending question, description and history wrap. A plain message
 * has no header.
 */
export function detailsLayout(content: DetailsContent, width: number, view: DetailsView, now = Date.now()): DetailsLayout {
	const bodyWidth = Math.min(width, 100);
	if (typeof content === "string") return { metadata: [], question: [], body: plainLines(content, bodyWidth) };
	const { task, events, dependencyStatuses } = content;
	const description = task.body.replace(/^\r?\n/, "").trimEnd();
	const body = view.showHistory ? `${description}\n\n${formatHistory(events)}` : description;
	return {
		metadata: metadataLines(task, dependencyStatuses, width, now, view.expandReferences),
		question: questionLines(task, width),
		body: markdownLines(body, bodyWidth),
	};
}

/**
 * The rule between the header and the body. A label, such as the scroll position, sits at its right end.
 */
export function ruleLine(width: number, label?: string): DetailLine {
	const text = label ? ` ${label} ` : "";
	if (!label || text.length + 2 > width) return [{ text: "┄".repeat(width), color: "borderMuted" }];
	return [
		{ text: "┄".repeat(width - text.length - 1), color: "borderMuted" },
		{ text, color: "dim" },
		{ text: "┄", color: "borderMuted" },
	];
}

function plainLines(text: string, width: number): DetailLine[] {
	return text.split(/\r?\n/).flatMap((line) => line === "" ? [[]] : wrapText(line, width).map((chunk) => [{ text: chunk, color: "text" as const }]));
}

function metadataLines(task: Task, statuses: ReadonlyMap<string, string>, width: number, now: number, expandReferences: boolean): DetailLine[] {
	const lines = [spread(factSegments(task), claimSegment(task.claim, now), width)];
	const dependencies = task.depends_on ?? [];
	const references = task.references;
	if (width < NARROW_DETAILS_WIDTH) {
		const counts = countSegments(dependencies, statuses, expandReferences ? 0 : references.length);
		if (counts.length) lines.push(cut(counts, width));
	} else if (dependencies.length) {
		const items = dependencies.map((id) => [dependencySegment(id, statuses.get(id))]);
		lines.push(spread(fitList(NEEDS_LABEL, items, width - progressWidth(dependencies.length) - GAP.length), progressSegment(dependencies, statuses), width));
	}
	if (expandReferences) lines.push(...expandedReferenceLines(references, width));
	else if (references.length && width >= NARROW_DETAILS_WIDTH) lines.push(referencesLine(references, width));
	return lines;
}

/** Full paths first; when they do not all fit, file names alone show more of the list. */
function referencesLine(references: readonly string[], width: number): DetailLine {
	const full = fitList(REFS_LABEL, references.map((ref) => referenceSegments(ref, true)), width);
	const shown = (line: DetailLine) => line.filter((segment) => segment.color === "mdLink").length;
	const short = fitList(REFS_LABEL, references.map((ref) => referenceSegments(ref, false)), width);
	return shown(short) > shown(full) ? short : full;
}

/** One reference per line under the "refs" label; a long list is cut so the description keeps room. */
function expandedReferenceLines(references: readonly string[], width: number): DetailLine[] {
	const lines = references.slice(0, MAX_EXPANDED_REFERENCES).map((ref, index): DetailLine => cut([
		{ text: index === 0 ? REFS_LABEL : " ".repeat(REFS_LABEL.length), color: "dim" },
		...referenceSegments(ref, true),
	], width));
	const hidden = references.length - MAX_EXPANDED_REFERENCES;
	if (hidden > 0) lines.push([{ text: `${" ".repeat(REFS_LABEL.length)}+${hidden} more`, color: "dim" }]);
	return lines;
}

/** Status badge, priority, type and tag chips, leaving out what the task does not have. */
function factSegments(task: Task): DetailSegment[] {
	const status = STATUS_STYLES[task.status] ?? { icon: "·", color: "muted" };
	const priority = priorityIcon(task.priority);
	const badge: DetailSegment = { text: ` ${status.icon} ${task.status.replace(/_/g, " ").toUpperCase()} `, color: status.color, bold: true };
	if (status.bg) badge.bg = status.bg;
	const segments: DetailSegment[] = [
		badge,
		{ text: GAP, color: "dim" },
		{ text: `${priority.icon} ${task.priority.toUpperCase()}`, color: priority.color, bold: true },
	];
	if (task.type) segments.push({ text: GAP, color: "dim" }, { text: `⌁ ${task.type}`, color: "muted" });
	for (const tag of task.tags ?? []) segments.push({ text: GAP, color: "dim" }, { text: `#${tag}`, color: tagColor(tag) });
	return segments;
}

function tagColor(tag: string): ThemeColor {
	let hash = 0;
	for (const char of tag) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
	return TAG_COLORS[hash % TAG_COLORS.length] ?? "muted";
}

function claimSegment(claim: Task["claim"], now: number): DetailSegment {
	if (!claim?.actor) return { text: "unclaimed", color: "dim" };
	const expires = claim.expires_at ? Date.parse(claim.expires_at) : NaN;
	const until = claim.expires_at ? ` →${shortTime(claim.expires_at, now)}` : "";
	return { text: `◷ ${shortActor(claim.actor)}${until}`, color: claimColor(expires - now) };
}

/** Accent while the claim has time left, warning when it runs out soon, error once it has expired. */
function claimColor(remainingMs: number): ThemeColor {
	if (remainingMs <= 0) return "error";
	if (remainingMs <= CLAIM_WARNING_MS) return "warning";
	return "accent";
}

/** Session actors such as "pi:01a27132-ea6b-…" are cut to a recognisable prefix so the claim expiry still fits. */
function shortActor(actor: string): string {
	const colon = actor.indexOf(":");
	const id = actor.slice(colon + 1);
	if (colon < 0 || id.length <= MAX_ACTOR_ID) return actor;
	return actor.slice(0, colon + 1) + id.slice(0, SHORT_ACTOR_ID) + ELLIPSIS;
}

/** "HH:MM" for a time later today (UTC, like the ledger), otherwise "YYYY-MM-DD HH:MM". */
function shortTime(iso: string, now: number): string {
	const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/.exec(iso);
	if (!match) return iso;
	return match[1] === new Date(now).toISOString().slice(0, 10) ? `${match[2]}` : `${match[1]} ${match[2]}`;
}

function dependencySegment(id: string, status: string | undefined): DetailSegment {
	if (status === "done") return { text: `✓ ${id}`, color: "success" };
	if (status === "cancelled") return { text: `✗ ${id}`, color: "dim" };
	if (status === undefined) return { text: `? ${id}`, color: "dim" };
	return { text: `● ${id}`, color: "warning" };
}

/** "▰▱▱ 1/3": how many prerequisites are done. */
function progressSegment(dependencies: readonly string[], statuses: ReadonlyMap<string, string>): DetailSegment {
	const done = dependencies.filter((id) => statuses.get(id) === "done").length;
	const bar = "▰".repeat(done) + "▱".repeat(dependencies.length - done);
	return { text: `${bar} ${done}/${dependencies.length}`, color: done === dependencies.length ? "success" : "warning" };
}

function progressWidth(count: number): number {
	return count * 2 + 2 + String(count).length;
}

/** Directory dim (or left out), file name as a link; feature files are marked as specs with ◆. */
function referenceSegments(ref: string, withDirectory: boolean): DetailSegment[] {
	const isUrl = /^[a-z][a-z0-9+.\-]*:\/\//i.test(ref);
	const slash = isUrl ? -1 : ref.lastIndexOf("/", ref.length - 2);
	const segments: DetailSegment[] = [];
	if (!isUrl && ref.endsWith(".feature")) segments.push({ text: "◆ ", color: "syntaxKeyword" });
	if (slash >= 0 && withDirectory) segments.push({ text: ref.slice(0, slash + 1), color: "dim" });
	segments.push({ text: ref.slice(slash + 1), color: "mdLink" });
	return segments;
}

/** Narrow layout: "⇠ 1/3 done · ⧉ 6 refs". */
function countSegments(dependencies: readonly string[], statuses: ReadonlyMap<string, string>, references: number): DetailSegment[] {
	const segments: DetailSegment[] = [];
	if (dependencies.length) {
		const done = dependencies.filter((id) => statuses.get(id) === "done").length;
		segments.push({ text: `⇠ ${done}/${dependencies.length} done`, color: done === dependencies.length ? "success" : "warning" });
	}
	if (references) segments.push(...(segments.length ? [{ text: " · ", color: "dim" as const }] : []), { text: `⧉ ${references} refs`, color: "muted" });
	return segments;
}

/** The pending question in a frame, with the key that answers it in the bottom border. */
function questionLines(task: Task, width: number): DetailLine[] {
	if (!task.pending) return [];
	const inner = Math.max(1, width - 4);
	const title = "─ ? QUESTION ";
	const asker = ` asked by ${shortActor(task.pending.requester)} ─`;
	const hint = " a answer ─";
	const border = (text: string): DetailSegment => ({ text, color: "warning" });
	const rule = (used: number) => "─".repeat(Math.max(0, width - 2 - used));
	const top: DetailSegment[] = width >= title.length + asker.length + 2
		? [border("╭"), { text: title, color: "warning", bold: true }, border(rule(title.length + asker.length)), { text: asker, color: "dim" }, border("╮")]
		: [border(`╭${"─".repeat(Math.max(0, width - 2))}╮`)];
	const body = wrapText(task.pending.question, inner).map((chunk): DetailLine => [
		border("│ "), { text: chunk.padEnd(inner), color: "text", bold: true }, border(" │"),
	]);
	const bottom: DetailSegment[] = width >= hint.length + 2
		? [border(`╰${rule(hint.length)}`), { text: " a", color: "accent" }, { text: " answer", color: "dim" }, border(" ─╯")]
		: [border(`╰${"─".repeat(Math.max(0, width - 2))}╯`)];
	return [cut(top, width), ...body.map((line) => cut(line, width)), cut(bottom, width), []];
}

/** Left segments, then the right segment pushed to the far edge; the right one is dropped when it does not fit. */
function spread(left: readonly DetailSegment[], right: DetailSegment, width: number): DetailLine {
	const used = lineLength([...left]);
	if (used + GAP.length + right.text.length > width) return cut(left, width);
	return [...left, { text: " ".repeat(width - used - right.text.length), color: "dim" }, right];
}

/** Shorten a line to the width, marking the cut with an ellipsis. */
function cut(segments: readonly DetailSegment[], width: number): DetailLine {
	const line: DetailLine = [];
	let room = width;
	for (const segment of segments) {
		if (segment.text.length <= room) {
			line.push(segment);
			room -= segment.text.length;
			continue;
		}
		if (room > 0) line.push({ ...segment, text: segment.text.slice(0, room - 1) + ELLIPSIS });
		break;
	}
	return line;
}

/** "<label>a  b  +4": as many items as fit, then the count of the rest. */
function fitList(label: string, items: readonly DetailSegment[][], width: number): DetailLine {
	const line: DetailLine = [{ text: label, color: "dim" }];
	let used = label.length;
	for (const [index, item] of items.entries()) {
		const gap = index ? GAP.length : 0;
		const length = lineLength(item);
		const rest = items.length - index - 1;
		const moreText = rest ? ` +${rest}` : "";
		if (used + gap + length + moreText.length > width) {
			line.push({ text: ` +${items.length - index}`, color: "dim" });
			return cut(line, width);
		}
		if (gap) line.push({ text: GAP, color: "dim" });
		line.push(...item);
		used += gap + length;
	}
	return line;
}
