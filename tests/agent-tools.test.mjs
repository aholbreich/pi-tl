import assert from "node:assert/strict";
import { openLedger } from "@aholbreich/tl-sdk";
import { join } from "node:path";
import { test } from "node:test";
import { loadJiti } from "./helpers.mjs";
import { createLedgerFixture } from "./ledger-fixture.mjs";

function registerTools() {
	const { createJiti } = loadJiti();
	const extension = createJiti(join(process.cwd(), "tests/agent-tools.test.mjs"))("../src/index.ts").default;
	const tools = new Map();
	extension({
		on: () => {},
		registerTool: (tool) => tools.set(tool.name, tool),
		registerCommand: () => {},
		registerShortcut: () => {},
		exec: async (_cmd, args) => assert.fail(`agent tools must not invoke the CLI: ${args.join(" ")}`),
	});
	return tools;
}

async function setUp(t, tasks = []) {
	const fixture = await createLedgerFixture(tasks);
	t.after(fixture.cleanup);
	const tools = registerTools();
	const ctx = { cwd: fixture.cwd, sessionManager: { getSessionId: () => "session-7f3a" } };
	return {
		ledger: () => openLedger(fixture.cwd),
		call: (name, params) => tools.get(name).execute("call", params, undefined, undefined, ctx),
	};
}

const text = (result) => result.content[0].text;

test("tl_update needs a note or a status", async (t) => {
	const { call } = await setUp(t, [{ id: "task-aaa" }]);

	const result = await call("tl_update", { id: "task-aaa" });

	assert.equal(result.isError, true);
	assert.match(text(result), /note, a status or both/i);
});

test("tl_update refuses a status that needs a reason without one and changes nothing, not even the note", async (t) => {
	const { call, ledger } = await setUp(t, [{ id: "task-aaa", status: "in_progress" }]);

	for (const status of ["blocked", "pending_human", "resolved", "cancelled"]) {
		const result = await call("tl_update", { id: "task-aaa", note: "progress", status, reason: "  " });
		assert.equal(result.isError, true, status);
		assert.match(text(result), new RegExp(`Status ${status} needs a reason`));
	}

	const task = await (await ledger()).readTask("task-aaa");
	assert.equal(task.status, "in_progress");
	assert.deepEqual(task.notes, []);
});

test("tl_update reports a saved note and a failed status when the transition is invalid, and saves the note once", async (t) => {
	const { call, ledger } = await setUp(t, [{ id: "task-aaa", status: "blocked" }]);

	const result = await call("tl_update", { id: "task-aaa", note: "All done", status: "done" });

	assert.equal(result.isError, true);
	assert.match(text(result), /task-aaa: note saved\./);
	assert.match(text(result), /task-aaa: status set to done failed, nothing after it was attempted\./);
	assert.deepEqual(result.details.done, ["note saved"]);
	assert.equal(result.details.failed.step, "status set to done");
	const task = await (await ledger()).readTask("task-aaa");
	assert.equal(task.status, "blocked");
	assert.deepEqual(task.notes.map(({ actor, message }) => ({ actor, message })), [{ actor: "pi:session-7f3a", message: "All done" }]);
});

test("tl_refine reports updated fields and the failed dependency when addDependsOn creates a cycle", async (t) => {
	const { call, ledger } = await setUp(t, [{ id: "task-aaa" }, { id: "task-bbb", depends_on: ["task-aaa"] }]);

	const result = await call("tl_refine", { id: "task-aaa", priority: "high", addDependsOn: ["task-bbb"] });

	assert.equal(result.isError, true);
	assert.match(text(result), /task-aaa: fields updated\./);
	assert.match(text(result), /task-aaa: now depends on task-bbb failed, nothing after it was attempted\. .*cycle/i);
	const task = await (await ledger()).readTask("task-aaa");
	assert.equal(task.priority, "high");
	assert.deepEqual(task.depends_on ?? [], []);
});

test("tl_refine without any change is an error", async (t) => {
	const { call } = await setUp(t, [{ id: "task-aaa" }]);

	const result = await call("tl_refine", { id: "task-aaa" });

	assert.equal(result.isError, true);
	assert.match(text(result), /Nothing to change/);
});

test("tl_create skips a task that references a failed batch item", async (t) => {
	const { call, ledger } = await setUp(t);

	const result = await call("tl_create", { tasks: [{ title: "" }, { title: "Depends on the failed one", depends_on: ["#1"] }] });

	assert.equal(result.isError, true);
	assert.match(text(result), /Created 0\/2 task\(s\)\./);
	assert.match(text(result), /#2 Depends on the failed one: skipped, because #1 was not created\./);
	assert.match(text(result), /do not recreate the others/);
	assert.deepEqual(await (await ledger()).list(), []);
});

test("tl_create keeps the created task and reports a failed dependency link", async (t) => {
	const { call, ledger } = await setUp(t);

	const result = await call("tl_create", { tasks: [{ title: "Linked wrongly", depends_on: ["task-zzz"] }] });

	assert.equal(result.isError, true);
	const [created] = await (await ledger()).list();
	assert.match(text(result), new RegExp(`${created.id} created, but depends on task-zzz failed`));
	assert.deepEqual(result.details.created, [created.id]);
});

test("tl_find filters by text on id, title and tags", async (t) => {
	const { call } = await setUp(t, [
		{ id: "task-aaa", title: "Fix login", tags: ["auth"] },
		{ id: "task-bbb", title: "Write docs", tags: ["docs"] },
	]);

	const byTitle = await call("tl_find", { text: "LOGIN" });
	assert.deepEqual(byTitle.details.ids, ["task-aaa"]);
	const byTag = await call("tl_find", { text: "docs" });
	assert.deepEqual(byTag.details.ids, ["task-bbb"]);
	const byId = await call("tl_find", { text: "task-bbb" });
	assert.deepEqual(byId.details.ids, ["task-bbb"]);
	const none = await call("tl_find", { text: "nothing" });
	assert.equal(text(none), 'No ready tasks matching "nothing".');
});

test("tl_find lists only expired claims for view stale and leaves the ledger unchanged", async (t) => {
	const { call, ledger } = await setUp(t, [
		{ id: "task-aaa", title: "Abandoned", status: "stale" },
		{ id: "task-bbb", title: "Active", status: "in_progress" },
		{ id: "task-ccc", title: "Ready" },
	]);

	const stale = await call("tl_find", { view: "stale" });
	assert.deepEqual(stale.details.ids, ["task-aaa"]);
	assert.match(text(stale), /^task-aaa \[medium\] in_progress: Abandoned/);
	assert.deepEqual((await call("tl_find", { view: "active" })).details.ids, ["task-aaa", "task-bbb"]);
	assert.deepEqual((await call("tl_find", {})).details.ids, ["task-ccc"]);
	assert.equal((await (await ledger()).readTask("task-aaa")).claim.actor, "test-suite");
});

test("tl_task with history includes the created event of a task made by tl_create", async (t) => {
	const { call } = await setUp(t);
	const created = await call("tl_create", { tasks: [{ title: "Inspect me" }] });
	const [id] = created.details.created;

	const plain = await call("tl_task", { id });
	const withHistory = await call("tl_task", { id, history: true });

	assert.doesNotMatch(text(plain), /## History/);
	assert.match(text(withHistory), /## History/);
	assert.match(text(withHistory), /^- \S+ created by pi:session-7f3a$/m);
});

test("tl_task reports an unknown task as an error instead of throwing", async (t) => {
	const { call } = await setUp(t);

	const result = await call("tl_task", { id: "task-zzz" });

	assert.equal(result.isError, true);
});

test("tl_claim rejection tells the agent not to start the task and keeps the other claim", async (t) => {
	const { call, ledger } = await setUp(t, [{ id: "task-aaa" }]);
	await (await ledger()).claim("task-aaa", { actor: "pi:another-session" });

	const result = await call("tl_claim", { id: "task-aaa" });

	assert.equal(result.isError, true);
	assert.equal(result.details.claimed, false);
	assert.match(text(result), /Cannot claim task-aaa: it is actively claimed by another actor/);
	assert.match(text(result), /Do not start task-aaa/);
	assert.equal((await (await ledger()).readTask("task-aaa")).claim.actor, "pi:another-session");
});
