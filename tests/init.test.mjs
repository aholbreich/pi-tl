import assert from "node:assert/strict";
import { test } from "node:test";
import { createInitFixture } from "./init-fixture.mjs";

test("/tl-init confirms the exact directory and creates .tl/ there without running a process", async (t) => {
	const f = createInitFixture();
	t.after(f.cleanup);
	await f.run(true);
	assert.equal(f.confirmations.length, 1);
	assert.equal(f.confirmations[0].message, `Create .tl/ in ${f.cwd}?`);
	assert.equal(f.initialized(), true);
	assert.deepEqual(f.execCalls, []);
	assert.deepEqual(f.notifications, [{ message: `Initialized task ledger in ${f.cwd}.`, level: "info" }]);
});
