import assert from "node:assert/strict";
import { test } from "node:test";
import { loadTlModule } from "./helpers.mjs";

const { isEscape, isEnter, isArrowUp, isArrowDown, isTab } = loadTlModule("pi/board/input.ts");
const matchers = { escape: isEscape, enter: isEnter, up: isArrowUp, down: isArrowDown, tab: isTab };

// Kitty reports Caps Lock as 65, Num Lock as 129, and an explicit press with :1.
for (const [key, sequences] of Object.entries({
	escape: ["\x1b", "\x1b[27u", "\x1b[27;1u", "\x1b[27;1;27~", "\x1b[27;129u", "\x1b[27;65u", "\x1b[27;1:1u"],
	enter: ["\r", "\n", "\x1b[13u", "\x1b[13;1u", "\x1b[13;129:1u", "\x1b[57414u"],
	up: ["\x1b[A", "\x1bOA", "\x1b[1;1A", "\x1b[1;1:1A", "\x1b[1;5:1A"],
	down: ["\x1b[B", "\x1bOB", "\x1b[1;1B", "\x1b[1;1:1B", "\x1b[1;5:1B"],
	tab: ["\t", "\x1b[9u", "\x1b[9;1u", "\x1b[9;65:1u"],
	unrecognized: ["", "q", "a", "i", " ", "1", "d", "k", "j", "\x1b[27;2u", "\x1b[13;5u", "\x1b[9;2u"],
})) {
	test(`board key matchers classify ${key} input unambiguously`, () => {
		for (const input of sequences) {
			const matched = Object.keys(matchers).filter(name => matchers[name](input));
			assert.deepEqual(matched, key === "unrecognized" ? [] : [key], JSON.stringify(input));
		}
	});
}

test("shortcut hints use the Option symbol on macOS and alt: elsewhere", () => {
	const { altPrefix, keyLetter } = loadTlModule("pi/shared/keys.ts");
	assert.equal(altPrefix("darwin"), "⌥");
	assert.equal(altPrefix("linux"), "alt:");
	assert.equal(altPrefix("win32"), "alt:");
	assert.equal(keyLetter("alt+l"), "l");
	assert.equal(keyLetter("alt+n"), "n");
});
