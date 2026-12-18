import { stripTerminalSequences, truncateToWidth, visibleWidth } from "@earendil-works/pi-tui";

/** Pi's truncation respects grapheme widths but adds ANSI resets. Apply theme colors afterwards. */
export function fitPlainText(text: string, width: number): string {
	return visibleWidth(text) <= width ? text : stripTerminalSequences(truncateToWidth(text, width, "…"));
}

/** A question always occupies one terminal row in the board list and task summary. */
export function questionPreview(question: string, width: number): string {
	return fitPlainText(stripTerminalSequences(question).replace(/[\s\p{Cc}]+/gu, " ").trim(), width);
}

/** Shorten plain text to the width, marking the cut with an ellipsis. */
export function truncateText(text: string, width: number): string {
	if (width <= 0) return "";
	if (text.length <= width) return text;
	if (width === 1) return "…";
	return `${text.slice(0, width - 1)}…`;
}

/**
 * Split text into chunks of at most `width` characters, preferring word
 * boundaries. A space is only used when it lies within the last `lookback`
 * characters of a chunk; otherwise the word is split.
 */
export function wrapText(text: string, width: number, lookback = width): string[] {
	const chunks: string[] = [];
	let remaining = text;
	while (remaining.length > width) {
		const breakAt = lastSpace(remaining, width, Math.max(0, width - lookback)) ?? width;
		chunks.push(remaining.slice(0, breakAt).trimEnd());
		remaining = remaining.slice(breakAt).trimStart();
	}
	if (remaining.length > 0) chunks.push(remaining);
	return chunks;
}

function lastSpace(text: string, from: number, downTo: number): number | undefined {
	for (let i = from; i > downTo; i--) {
		if (text[i] === " ") return i;
	}
	return undefined;
}
