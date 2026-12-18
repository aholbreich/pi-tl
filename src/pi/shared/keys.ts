/** Global Task Ledger shortcuts; hints in the status line read these too. */
export const BOARD_KEY = "alt+l";
export const ANSWER_KEY = "alt+a";
export const NEW_TASK_KEY = "alt+n";

/** The Alt modifier the way the developer's platform names it: `⌥` on macOS, `alt:` elsewhere. */
export function altPrefix(platform: string = globalThis.process?.platform ?? ""): string {
	return platform === "darwin" ? "⌥" : "alt:";
}

/** The letter pressed together with Alt, e.g. `l` for `alt+l`. */
export function keyLetter(key: string): string {
	return key.replace(/^alt\+/, "");
}
