import type { LedgerEvent, Task } from "../../domain/task.js";
import { formatHistory, referenceLabel } from "../shared/task-details.js";
import { priorityIcon, type TaskVisualColor } from "../shared/task-row.js";
import { wrapText } from "../shared/text.js";

/** Below this width the dependency and reference lines collapse into one count line. */
const NARROW_DETAILS_WIDTH = 60;
const SEPARATOR = " · ";
const ELLIPSIS = "…";
/** Actor ids longer than this are shortened to SHORT_ACTOR_ID characters. */
const MAX_ACTOR_ID = 12;
const SHORT_ACTOR_ID = 8;

type DetailSegment = { text: string; color: TaskVisualColor };
/** One display line of task details; its text never exceeds the width it was built for. */
export type DetailLine = DetailSegment[];

/** A task opened on the board, with the status of each task it depends on. */
type BoardTaskDetails = {
	task: Task;
	events: readonly LedgerEvent[];
	dependencyStatuses: ReadonlyMap<string, string>;
};

/** Board details are either a loaded task or a plain message (loading, errors). */
export type DetailsContent = string | BoardTaskDetails;

/**
 * Lay out task details for the board. The id and title are already in the
 * board's heading, so the metadata is reduced to a few one-line summaries;
 * only the description and history wrap.
 */
export function detailLines(content: DetailsContent, width: number): DetailLine[] {
	if (typeof content === "string") return bodyLines(content, width);
	const { task, events, dependencyStatuses } = content;
	const pending = task.pending ? `Pending question: ${task.pending.question} (asked by ${task.pending.requester})\n\n` : "";
	const body = `${pending}${task.body.replace(/^\r?\n/, "").trimEnd()}\n\n${formatHistory(events)}`;
	return [...metadataLines(task, dependencyStatuses, width), [], ...bodyLines(body, width)];
}

/** Plain-text length of a line; used by tests and the view. */
export function lineLength(line: DetailLine): number {
	return line.reduce((sum, segment) => sum + segment.text.length, 0);
}

function bodyLines(text: string, width: number): DetailLine[] {
	return text.split(/\r?\n/).flatMap((line) => line === "" ? [[]] : wrapText(line, width).map((chunk) => [{ text: chunk, color: "text" as const }]));
}

function metadataLines(task: Task, statuses: ReadonlyMap<string, string>, width: number): DetailLine[] {
	const lines = [fitSegments(factSegments(task), width)];
	const dependencies = task.depends_on ?? [];
	if (width < NARROW_DETAILS_WIDTH) {
		const counts = countSegments(dependencies, statuses, task.references.length);
		if (counts.length) lines.push(fitSegments(counts, width));
		return lines;
	}
	if (dependencies.length) {
		lines.push(fitList("depends on ", dependencies.map((id) => dependencySegment(id, statuses.get(id))), width));
	}
	if (task.references.length) {
		lines.push(fitList("refs ", task.references.map((ref) => ({ text: referenceLabel(ref), color: "muted" })), width));
	}
	return lines;
}

/** status · priority · type · #tags · claim, leaving out what the task does not have. */
function factSegments(task: Task): DetailSegment[] {
	const segments: DetailSegment[] = [
		{ text: task.status, color: statusColor(task.status) },
		{ text: task.priority, color: priorityIcon(task.priority).color },
	];
	if (task.type) segments.push({ text: task.type, color: "muted" });
	if (task.tags?.length) segments.push({ text: task.tags.map((tag) => `#${tag}`).join(" "), color: "muted" });
	segments.push(claimSegment(task.claim));
	return segments;
}

function claimSegment(claim: Task["claim"]): DetailSegment {
	if (!claim?.actor) return { text: "unclaimed", color: "dim" };
	const until = claim.expires_at ? " until " + shortTime(claim.expires_at) : "";
	return { text: `held by ${shortActor(claim.actor)}${until}`, color: "accent" };
}

/** Session actors such as "pi:01a27132-ea6b-…" are cut to a recognisable prefix so the claim expiry still fits. */
function shortActor(actor: string): string {
	const colon = actor.indexOf(":");
	const id = actor.slice(colon + 1);
	if (colon < 0 || id.length <= MAX_ACTOR_ID) return actor;
	return actor.slice(0, colon + 1) + id.slice(0, SHORT_ACTOR_ID) + ELLIPSIS;
}

function statusColor(status: string): TaskVisualColor {
	if (status === "done") return "success";
	if (status === "blocked") return "error";
	if (status === "pending_human") return "warning";
	if (status === "in_progress") return "accent";
	if (status === "cancelled") return "dim";
	return "text";
}

function dependencySegment(id: string, status: string | undefined): DetailSegment {
	if (status === "done") return { text: `✓ ${id}`, color: "success" };
	if (status === "cancelled") return { text: `✗ ${id}`, color: "dim" };
	if (status === undefined) return { text: `? ${id}`, color: "dim" };
	return { text: `● ${id}`, color: "warning" };
}

/** Narrow layout: "deps 1/3 done · 6 refs". */
function countSegments(dependencies: readonly string[], statuses: ReadonlyMap<string, string>, references: number): DetailSegment[] {
	const segments: DetailSegment[] = [];
	if (dependencies.length) {
		const done = dependencies.filter((id) => statuses.get(id) === "done").length;
		segments.push({ text: `deps ${done}/${dependencies.length} done`, color: done === dependencies.length ? "success" : "warning" });
	}
	if (references) segments.push({ text: `${references} refs`, color: "muted" });
	return segments;
}

/** "HH:MM" for an expiry later today (UTC, like the ledger), otherwise "YYYY-MM-DD HH:MM". */
function shortTime(iso: string, now = new Date()): string {
	const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/.exec(iso);
	if (!match) return iso;
	return match[1] === now.toISOString().slice(0, 10) ? `${match[2]}` : `${match[1]} ${match[2]}`;
}

/** Join segments with a dim separator and cut the line at the width. */
function fitSegments(segments: readonly DetailSegment[], width: number): DetailLine {
	return cut(segments.flatMap((segment, index) => index ? [{ text: SEPARATOR, color: "dim" as const }, segment] : [segment]), width);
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
		if (room > 0) line.push({ text: segment.text.slice(0, room - 1) + ELLIPSIS, color: segment.color });
		break;
	}
	return line;
}

/** "<label>a  b  +4": as many items as fit, then the count of the rest. */
function fitList(label: string, items: readonly DetailSegment[], width: number): DetailLine {
	const line: DetailLine = [{ text: label, color: "dim" }];
	let used = label.length;
	for (const [index, item] of items.entries()) {
		const gap = index ? 2 : 0;
		const rest = items.length - index - 1;
		const moreText = rest ? ` +${rest}` : "";
		if (used + gap + item.text.length + moreText.length > width) {
			const more = ` +${items.length - index}`;
			line.push({ text: more, color: "dim" });
			return cut(line, width);
		}
		if (gap) line.push({ text: "  ", color: "dim" });
		line.push(item);
		used += gap + item.text.length;
	}
	return line;
}
