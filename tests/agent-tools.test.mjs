import assert from "node:assert/strict";
import { openLedger } from "@aholbreich/tl-sdk";
import { chmodSync } from "node:fs";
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

/**
 * A ledger whose events file is read-only: reading works but appending a history event fails.
 * Returns undefined (and skips the test) when permissions are not enforced, as for root.
 */
async function createLedgerWithReadOnlyEvents(t) {
	if (process.getuid?.() === 0) {
		t.skip("file permissions are not enforced for root");
		return undefined;
	}
	const fixture = await createLedgerFixture();
	const events = join(fixture.cwd, ".tl", "events.jsonl");
	chmodSync(events, 0o444);
	t.after(() => {
		chmodSync(events, 0o644);
		fixture.cleanup();
	});
	return fixture;
}

test("tl_create counts a task as created when the SDK stored it but could not record its history event", async (t) => {
	const fixture = await createLedgerWithReadOnlyEvents(t);
	if (!fixture) return;
	const tools = registerTools();
	const ctx = { cwd: fixture.cwd, sessionManager: { getSessionId: () => "session-7f3a" } };

	const result = await tools.get("tl_create").execute("call", {
		tasks: [{ title: "Stored without event" }, { title: "Linked to the first", depends_on: ["#1"] }],
	}, undefined, undefined, ctx);

	const stored = await (await openLedger(fixture.cwd)).list();
	assert.deepEqual(stored.map((task) => task.title).sort(), ["Linked to the first", "Stored without event"]);
	assert.deepEqual(result.details.created.slice().sort(), stored.map((task) => task.id).sort());
	const [first] = result.details.created;
	assert.match(text(result), /Created 2\/2 task\(s\)\./);
	assert.match(text(result), new RegExp(`#1 Stored without event: ${first} created, but its history event was not recorded; do not create it again\\.`));
	assert.doesNotMatch(text(result), /: not created|: skipped,/);
	const second = stored.find((task) => task.title === "Linked to the first");
	assert.deepEqual(second.depends_on, [first]);
});

test("tl_create reports a task stored without its history event as created, not as a failure to retry", async (t) => {
	const fixture = await createLedgerWithReadOnlyEvents(t);
	if (!fixture) return;
	const tools = registerTools();
	const ctx = { cwd: fixture.cwd, sessionManager: { getSessionId: () => "session-7f3a" } };

	const result = await tools.get("tl_create").execute("call", { tasks: [{ title: "Only one" }] }, undefined, undefined, ctx);

	const [task] = await (await openLedger(fixture.cwd)).list();
	assert.deepEqual(result.details.created, [task.id]);
	assert.match(text(result), /Created 1\/1 task\(s\)\./);
	assert.match(text(result), /do not create it again/);
	assert.doesNotMatch(text(result), /Retry only/);
});

test("tl_find view open lists every unfinished task and leaves out done and cancelled ones", async (t) => {
	const { call } = await setUp(t, [
		{ id: "task-aaa", title: "Open work" },
		{ id: "task-bbb", title: "Running", status: "in_progress" },
		{ id: "task-ccc", title: "Waiting", status: "pending_human" },
		{ id: "task-ddd", title: "Finished", status: "done" },
		{ id: "task-eee", title: "Dropped", status: "cancelled" },
	]);

	const open = await call("tl_find", { view: "open" });
	const all = await call("tl_find", { view: "all" });

	assert.deepEqual(open.details.ids.sort(), ["task-aaa", "task-bbb", "task-ccc"]);
	assert.equal(open.details.total, 3);
	assert.equal(all.details.total, 5);
});

test("tl_find pages through long lists 40 at a time and reports the total", async (t) => {
	const many = Array.from({ length: 45 }, (_, index) => ({ id: `task-${String(index).padStart(3, "0")}` }));
	const { call } = await setUp(t, many);

	const first = await call("tl_find", {});
	const second = await call("tl_find", { offset: 40 });
	const beyond = await call("tl_find", { offset: 100 });

	assert.equal(first.details.ids.length, 40);
	assert.equal(first.details.total, 45);
	assert.match(text(first), /… 5 more; call tl_find again with offset 40\./);
	assert.deepEqual(second.details.ids, many.slice(40).map((task) => task.id));
	assert.doesNotMatch(text(second), /more;/);
	assert.deepEqual(beyond.details.ids, []);
	assert.match(text(beyond), /No ready tasks after offset 100; there are 45\./);
});

test("tl_find and tl_update declare view and status as plain string enums", async (t) => {
	await setUp(t);
	const tools = registerTools();

	const view = tools.get("tl_find").parameters.properties.view;
	const status = tools.get("tl_update").parameters.properties.status;

	assert.deepEqual(view.enum, ["ready", "active", "blocked", "pending", "stale", "open", "all"]);
	assert.equal(view.type, "string");
	assert.deepEqual(status.enum, ["done", "released", "blocked", "unblocked", "pending_human", "resolved", "cancelled"]);
	assert.equal(status.type, "string");
});

test("tl_update keeps a reason given for done, released and unblocked as part of the note", async (t) => {
	const { call, ledger } = await setUp(t, [
		{ id: "task-aaa", status: "in_progress" },
		{ id: "task-bbb", status: "in_progress" },
		{ id: "task-ccc", status: "blocked" },
	]);

	await call("tl_update", { id: "task-aaa", status: "done", reason: "Shipped in v1.2" });
	await call("tl_update", { id: "task-bbb", status: "released", note: "Out of time", reason: "Needs the API first" });
	await call("tl_update", { id: "task-ccc", status: "unblocked", reason: "API is available" });

	const messages = async (id) => (await (await ledger()).readTask(id)).notes.map((note) => note.message);
	assert.deepEqual(await messages("task-aaa"), ["Shipped in v1.2"]);
	assert.deepEqual(await messages("task-bbb"), ["Out of time Needs the API first"]);
	assert.deepEqual(await messages("task-ccc"), ["API is available"]);
});

test("tl_update does not turn the question of pending_human into a note as well", async (t) => {
	const { call, ledger } = await setUp(t, [{ id: "task-aaa", status: "in_progress" }]);

	await call("tl_update", { id: "task-aaa", status: "pending_human", reason: "Which provider?" });

	const task = await (await ledger()).readTask("task-aaa");
	assert.equal(task.pending.question, "Which provider?");
	assert.deepEqual(task.notes, []);
});

test("tl_task shows type, tags, the claim with its expiry and a pending question with who asked", async (t) => {
	const { call } = await setUp(t, [
		{ id: "task-aaa", status: "pending_human", question: "Which SSO provider?", tags: ["auth", "ui"] },
		{ id: "task-bbb", status: "in_progress" },
	]);

	const pending = text(await call("tl_task", { id: "task-aaa" }));
	const claimed = text(await call("tl_task", { id: "task-bbb" }));

	assert.match(pending, /^Type: task$/m);
	assert.match(pending, /^Tags: auth, ui$/m);
	assert.match(pending, /^Pending: Which SSO provider\? \(asked by test-suite\)$/m);
	assert.match(claimed, /^Claim: test-suite until 2099-01-01T00:00:00Z$/m);
	assert.doesNotMatch(claimed, /Pending:/);
});

test("tl_claim rejection names who holds the claim and until when", async (t) => {
	const { call, ledger } = await setUp(t, [{ id: "task-aaa" }]);
	await (await ledger()).claim("task-aaa", { actor: "pi:another-session" });
	const { claim } = await (await ledger()).readTask("task-aaa");

	const result = await call("tl_claim", { id: "task-aaa" });

	assert.match(text(result), new RegExp(`actively claimed by another actor \\(by pi:another-session until ${claim.expires_at}\\)`));
});
