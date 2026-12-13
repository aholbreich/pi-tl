import { wrapText } from "../shared/text.js";
import type { DetailLine, DetailSegment } from "./detail-line.js";

const FENCE = "```";
const HEADING = /^#{1,6} (.*)$/;
const LIST_ITEM = /^( *)([-*+]|\d+\.) (.*)$/;
const INLINE_SPAN = /(`[^`]+`|\*\*[^*]+\*\*)/;
const CODE_GUTTER = "│ ";

/**
 * Lay out Markdown text as display lines of at most `width` characters. Handles headings, list items,
 * fenced code blocks and inline `code` and **bold**; everything else is plain wrapped text.
 */
export function markdownLines(text: string, width: number): DetailLine[] {
	const lines: DetailLine[] = [];
	let inCode = false;
	for (const source of text.split(/\r?\n/)) {
		if (source.trimStart().startsWith(FENCE)) {
			lines.push(fenceLine(inCode ? undefined : source.trimStart().slice(FENCE.length).trim(), width));
			inCode = !inCode;
		} else if (inCode) {
			lines.push(...codeLines(source, width));
		} else {
			lines.push(...textLines(source, width));
		}
	}
	return lines;
}

function fenceLine(language: string | undefined, width: number): DetailLine {
	const opening = language ? `╭─ ${language}` : "╭─";
	return [{ text: (language === undefined ? "╰─" : opening).slice(0, width), color: "mdCodeBlockBorder" }];
}

function codeLines(source: string, width: number): DetailLine[] {
	const gutter: DetailSegment = { text: CODE_GUTTER.trimEnd(), color: "mdCodeBlockBorder" };
	if (source === "") return [[gutter]];
	return wrapText(source, Math.max(1, width - CODE_GUTTER.length)).map((chunk) => [
		{ ...gutter, text: CODE_GUTTER }, { text: chunk, color: "mdCodeBlock" },
	]);
}

function textLines(source: string, width: number): DetailLine[] {
	if (source.trim() === "") return [[]];
	const heading = HEADING.exec(source);
	if (heading) return wrapSegments([{ text: heading[1] ?? "", color: "mdHeading", bold: true }], width);
	const item = LIST_ITEM.exec(source);
	if (item) return listItemLines(item[1] ?? "", item[2] ?? "", inlineSegments(item[3] ?? ""), width);
	return wrapSegments(inlineSegments(source), width);
}

/** The marker stands on the first line; the following lines are indented to line up with the text. */
function listItemLines(indent: string, marker: string, content: DetailSegment[], width: number): DetailLine[] {
	const bullet = /^\d/.test(marker) ? marker : "•";
	const prefix = `${indent}${bullet} `;
	const wrapped = wrapSegments(content, Math.max(1, width - prefix.length));
	return wrapped.map((line, index): DetailLine => [
		index === 0
			? { text: prefix, color: "mdListBullet" }
			: { text: " ".repeat(prefix.length), color: "text" },
		...line,
	]);
}

/** Plain text with `code` and **bold** spans styled; the markers themselves are dropped. */
function inlineSegments(text: string): DetailSegment[] {
	return text.split(INLINE_SPAN).flatMap((part): DetailSegment[] => {
		if (part === "") return [];
		if (part.startsWith("`")) return [{ text: part.slice(1, -1), color: "mdCode" }];
		if (part.startsWith("**")) return [{ text: part.slice(2, -2), color: "text", bold: true }];
		return [{ text: part, color: "text" }];
	});
}

/** Wrap styled text: the line breaks are found on the plain text and the styles are cut to match. */
function wrapSegments(segments: readonly DetailSegment[], width: number): DetailLine[] {
	const plain = segments.map((segment) => segment.text).join("");
	let cursor = 0;
	return wrapText(plain, width).map((chunk) => {
		const start = plain.indexOf(chunk, cursor);
		cursor = start + chunk.length;
		return sliceSegments(segments, start, cursor);
	});
}

function sliceSegments(segments: readonly DetailSegment[], from: number, to: number): DetailLine {
	const line: DetailLine = [];
	let offset = 0;
	for (const segment of segments) {
		const text = segment.text.slice(Math.max(0, from - offset), Math.max(0, to - offset));
		if (text) line.push({ ...segment, text });
		offset += segment.text.length;
	}
	return line;
}
