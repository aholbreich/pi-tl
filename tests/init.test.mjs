import assert from "node:assert/strict";
import { test } from "node:test";
import { createInitFixture } from "./init-fixture.mjs";

function fixture(t, options) {
	const f = createInitFixture(options);
	t.after(f.cleanup);
	return f;
}

test("Alt+L confirms the exact directory even outside Git and opens the board", async t => {
	const f = fixture(t, { nonGit: true });
	await f.start();
	assert.equal(f.prompts.length, 0);
	await f.run(true);
	assert.equal(f.confirmations[0].message, `Create .tl/ in ${f.cwd}?`);
	assert.equal(f.initialized(), true);
	assert.match(f.boards[0], /No tasks yet/);
	assert.equal(f.editors.length, 0);
});

test("interactive startup initializes the Git root once from a nested directory", async t => {
	const f = fixture(t, { child: true });
	await f.start();
	assert.ok(f.prompts[0].title.includes(f.root));
	assert.ok(f.initialized(f.root));
	assert.ok(!f.initialized());
	await f.start();
	assert.equal(f.prompts.length, 1);
});

test("Not now skips reload and allows a later startup offer", async t => {
	const f = fixture(t, { choice: 1 });
	await f.start();
	await f.start("reload");
	assert.equal(f.prompts.length, 1);
	f.load();
	await f.start();
	assert.equal(f.prompts.length, 2);
	assert.ok(!f.initialized());
});

test("persistent dismissal survives a restart but explicit capture resumes with its arguments", async t => {
	const f = fixture(t, { choice: 2 });
	await f.start();
	f.load();
	await f.start();
	assert.equal(f.prompts.length, 1);
	assert.ok(!f.initialized());
	await f.commands.get("tl-capture").handler("Fix login", f.ctx);
	assert.equal(f.confirmations.length, 1);
	assert.deepEqual(f.editors, ["Fix login"]);
	assert.match(f.messages[0], /Fix login/);
});

test("non-interactive startup never asks or creates a ledger", async t => {
	const f = fixture(t);
	for (const mode of ["rpc", "json", "print"]) {
		f.ctx.mode = mode;
		f.ctx.hasUI = mode === "rpc";
		await f.start();
	}
	assert.equal(f.prompts.length, 0);
	assert.ok(!f.initialized());
});

test("declining any explicit action stops before opening a UI or sending work", async t => {
	const f = fixture(t, { confirm: false });
	for (const command of f.commands.values()) await command.handler("", f.ctx);
	for (const [key, shortcut] of f.shortcuts) {
		if (key !== "alt+a") await shortcut.handler(f.ctx);
	}
	assert.equal(f.confirmations.length, 9);
	assert.ok(!f.initialized());
	assert.deepEqual([...f.boards, ...f.editors, ...f.messages, ...f.notifications], []);
});

test("Alt+A without a ledger never offers setup or opens another workflow", async t => {
	const f = fixture(t);
	await f.run(true, undefined, "alt+a");
	assert.ok(!f.initialized());
	assert.deepEqual([...f.confirmations, ...f.boards, ...f.editors, ...f.messages], []);
	assert.deepEqual(f.notifications, [{ message: "No pending questions.", level: "info" }]);
});
