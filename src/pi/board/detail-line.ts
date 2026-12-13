import type { ThemeBg, ThemeColor } from "@earendil-works/pi-coding-agent";

/** A run of text in one style. `bg` and `bold` are optional extras on top of the colour. */
export type DetailSegment = { text: string; color: ThemeColor; bg?: ThemeBg; bold?: boolean };
/** One display line of task details; its text never exceeds the width it was built for. */
export type DetailLine = DetailSegment[];

/** Plain-text length of a line; used by tests and the view. */
export function lineLength(line: readonly DetailSegment[]): number {
	return line.reduce((sum, segment) => sum + segment.text.length, 0);
}
