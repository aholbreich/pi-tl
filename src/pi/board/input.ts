import { matchesKey } from "@earendil-works/pi-tui";

export function isEscape(data: string): boolean {
	return matchesKey(data, "escape");
}

export function isEnter(data: string): boolean {
	// The board and capture dialogs also accept a bare line feed in Kitty mode.
	return data === "\n" || matchesKey(data, "enter");
}

export function isTab(data: string): boolean {
	return matchesKey(data, "tab");
}

// Unlike matchesKey(data, "up" / "down"), navigation also accepts modified arrows.
export function isArrowUp(data: string): boolean {
	return /^\x1b\[A$|^\x1bOA$|^\x1b\[1;\d+(?::\d+)?A$/.test(data);
}

export function isArrowDown(data: string): boolean {
	return /^\x1b\[B$|^\x1bOB$|^\x1b\[1;\d+(?::\d+)?B$/.test(data);
}
