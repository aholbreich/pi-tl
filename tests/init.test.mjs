import assert from "node:assert/strict";
import { test } from "node:test";
import { createInitFixture } from "./init-fixture.mjs";

function fixture(t, options) {
	const result = createInitFixture(options);
	t.after(result.cleanup);
	return result;
}

test("/tl-init confirms the exact directory and creates .tl/ there without running a process", async (t) => {
	const f = fixture(t);
	await f.run(true);
	assert.equal(f.confirmations.length, 1);
	assert.equal(f.confirmations[0].message, `Create .tl/ in ${f.cwd}?`);
	assert.equal(f.initialized(), true);
	assert.deepEqual(f.execCalls, []);
	assert.ok(f.notifications.some(({ message, level }) => level === "info" && message === `Initialized task ledger in ${f.cwd}.`));
});

test("/tl-init gives no CLI warnings", async (t) => {
	const f = fixture(t);
	await f.run(true);
	assert.deepEqual(f.notifications.filter(({ level }) => level !== "info"), []);
});
