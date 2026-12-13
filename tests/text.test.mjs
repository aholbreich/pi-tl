import assert from "node:assert/strict";
import { test } from "node:test";
import { loadTlModule } from "./helpers.mjs";

const { truncateText, wrapText } = loadTlModule("pi/shared/text.ts");

test("truncateText keeps fitting text and marks shortened text", () => {
	assert.equal(truncateText("Deploy", 6), "Deploy");
	assert.equal(truncateText("Deploy staging", 8), "Deploy …");
	assert.equal(truncateText("Deploy", 1), "…");
	assert.equal(truncateText("Deploy", 0), "");
});

test("wrapText breaks at words and splits words that are too long", () => {
	assert.deepEqual(wrapText("Fix the login bug", 8), ["Fix the", "login", "bug"]);
	assert.deepEqual(wrapText("reconfigure", 5), ["recon", "figur", "e"]);
	assert.deepEqual(wrapText("", 5), []);
});

test("wrapText splits a word when the last space is beyond the lookback", () => {
	assert.deepEqual(wrapText("a reconfiguration", 10, 3), ["a reconfig", "uration"]);
	assert.deepEqual(wrapText("a reconfiguration", 10), ["a", "reconfigur", "ation"]);
});
