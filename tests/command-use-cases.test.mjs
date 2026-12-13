import assert from "node:assert/strict";
import { test } from "node:test";
import { loadTlModule } from "./helpers.mjs";

const { claimThenPrompt } = loadTlModule("application/use-cases/claim-then-prompt.ts");
const { cancellationEligibility, cancelTask, removalEligibility, removeTask } = loadTlModule("application/use-cases/task-lifecycle.ts");
const { availableEdits, executeEdit } = loadTlModule("application/use-cases/task-edits.ts");

const NOW = Date.parse("2026-01-01T00:00:00Z");
const SESSION_ID = "session-7f3a";
const SELF = "pi:session-7f3a";
const OTHER = "pi:other-session";

function task(overrides = {}) {
	return {
		id: "task-a",
		title: "Task",
		status: "open",
		priority: "medium",
		references: [],
		body: "Body",
		description: "Body",
		...overrides,
	};
}

function recorder() {
	const notices = [];
	return { notices, notify: (message, level) => notices.push({ message, level }) };
}

test("claimThenPrompt claims, then invokes the prompt callback and reports success", async () => {
	const notices = recorder();
	const calls = [];
	const ledger = {
		claim: async (cwd, id, actor, notify) => {
			calls.push({ cwd, id, actor, notify });
			return true;
		},
	};
	let prompted = false;

	assert.equal(await claimThenPrompt(ledger, "/repo", "task-a", "pi:session", notices.notify, () => { prompted = true; }), true);
	assert.equal(prompted, true);
	assert.deepEqual(calls, [{ cwd: "/repo", id: "task-a", actor: "pi:session", notify: notices.notify }]);
});

test("claimThenPrompt skips the prompt and reports false when the claim is rejected", async () => {
	const ledger = { claim: async () => false };
	let prompted = false;

	assert.equal(await claimThenPrompt(ledger, "/repo", "task-a", "pi:session", () => {}, () => { prompted = true; }), false);
	assert.equal(prompted, false);
});

test("cancellationEligibility lets the human cancel an unclaimed task", async () => {
	const ledger = { readTask: async () => task({ status: "open" }) };

	assert.deepEqual(await cancellationEligibility(ledger, "/repo", "task-a", SESSION_ID, NOW), { kind: "allowed", actor: "human" });
});

test("cancellationEligibility lets the session agent cancel its own claim", async () => {
	const claimed = task({ status: "in_progress", claim: { actor: SELF, expires_at: "2099-01-01T00:00:00Z" } });
	const ledger = { readTask: async () => claimed };

	assert.deepEqual(await cancellationEligibility(ledger, "/repo", "task-a", SESSION_ID, NOW), { kind: "allowed", actor: SELF });
});

test("cancellationEligibility refuses a task claimed by another actor", async () => {
	const claimed = task({ status: "in_progress", claim: { actor: OTHER, expires_at: "2099-01-01T00:00:00Z" } });
	const ledger = { readTask: async () => claimed };

	assert.deepEqual(await cancellationEligibility(ledger, "/repo", "task-a", SESSION_ID, NOW), {
		kind: "held_by_other",
		task: claimed,
		holder: OTHER,
	});
});

test("cancellationEligibility turns a read failure into an error result", async () => {
	const ledger = { readTask: async () => { throw new Error("boom"); } };

	assert.deepEqual(await cancellationEligibility(ledger, "/repo", "task-a", SESSION_ID, NOW), { kind: "error", message: "boom" });
});

test("removalEligibility only allows cancelled tasks", async () => {
	assert.deepEqual(await removalEligibility({ readTask: async () => task({ status: "cancelled" }) }, "/repo", "task-a"), { kind: "allowed" });
	assert.deepEqual(await removalEligibility({ readTask: async () => task({ status: "open" }) }, "/repo", "task-a"), {
		kind: "not_cancelled",
		id: "task-a",
		status: "open",
	});
	assert.deepEqual(await removalEligibility({ readTask: async () => { throw new Error("boom"); } }, "/repo", "task-a"), {
		kind: "error",
		message: "boom",
	});
});

test("cancelTask and removeTask delegate to the ledger", async () => {
	const calls = [];
	const ledger = {
		cancel: async (...args) => { calls.push(["cancel", ...args]); return true; },
		remove: async (...args) => { calls.push(["remove", ...args]); return false; },
	};
	const notify = () => {};

	assert.equal(await cancelTask(ledger, "/repo", "task-a", "reason", notify, "pi:session"), true);
	assert.equal(await removeTask(ledger, "/repo", "task-a", "reason", notify), false);
	assert.deepEqual(calls.map((call) => call.slice(0, 5)), [
		["cancel", "/repo", "task-a", "reason", notify],
		["remove", "/repo", "task-a", "reason", notify],
	]);
});

function editKinds(edits) {
	return edits.map((edit) => edit.kind);
}

test("availableEdits offers resolve, note and priority for a pending task", () => {
	const edits = availableEdits(task({ status: "pending_human", pending: { question: "Which provider?", requester: SELF } }), SESSION_ID, NOW);
	assert.deepEqual(editKinds(edits), ["resolve", "edit-body", "append-note", "change-priority"]);
	assert.equal(edits[0].question, "Which provider?");
});

test("availableEdits omits claim-guarded edits when another actor holds the claim", () => {
	const edits = availableEdits(task({ status: "in_progress", claim: { actor: OTHER, expires_at: "2099-01-01T00:00:00Z" } }), SESSION_ID, NOW);
	assert.deepEqual(editKinds(edits), ["edit-body", "append-note", "change-priority", "block"]);
});

test("availableEdits offers close and release when this session holds the claim", () => {
	const edits = availableEdits(task({ status: "in_progress", claim: { actor: SELF, expires_at: "2099-01-01T00:00:00Z" } }), SESSION_ID, NOW);
	assert.deepEqual(editKinds(edits), ["edit-body", "append-note", "change-priority", "close", "block", "release"]);
	assert.equal(edits.find((edit) => edit.kind === "close").actor, SELF);
});

test("availableEdits offers nothing for a final task", () => {
	assert.deepEqual(availableEdits(task({ status: "done" }), SESSION_ID, NOW), []);
});

test("edit change builders run the matching ledger mutation with the collected value", async () => {
	const operations = availableEdits(task({ status: "open" }), SESSION_ID, NOW);
	const calls = [];
	const ledger = {
		appendNote: async (id, options) => calls.push(["appendNote", id, options]),
		refine: async (id, options) => calls.push(["refine", id, options]),
		close: async (id, options) => calls.push(["close", id, options]),
		block: async (id, options) => calls.push(["block", id, options]),
	};

	const body = operations.find((edit) => edit.kind === "edit-body");
	const note = operations.find((edit) => edit.kind === "append-note");
	const priority = operations.find((edit) => edit.kind === "change-priority");
	const close = operations.find((edit) => edit.kind === "close");
	const block = operations.find((edit) => edit.kind === "block");

	assert.equal(body.change(undefined), undefined);
	assert.equal(body.change(` ${body.description} `), undefined);
	await body.change("New body")(ledger, "human");
	assert.equal(note.change("  "), undefined);
	await note.change(" hello ")(ledger, "human");
	assert.equal(priority.change("medium"), undefined);
	await priority.change("high")(ledger, "human");
	assert.equal(close.change(false), undefined);
	await close.change(true)(ledger, "human");
	await block.change("stuck")(ledger, "human");

	assert.deepEqual(calls, [
		["refine", "task-a", { actor: "human", description: "New body" }],
		["appendNote", "task-a", { actor: "human", message: "hello" }],
		["refine", "task-a", { actor: "human", priority: "high" }],
		["close", "task-a", { actor: "human" }],
		["block", "task-a", { actor: "human", message: "stuck" }],
	]);
});

test("executeEdit records the change through changeAs", async () => {
	const calls = [];
	const change = async (ledger, actor) => calls.push(["change", actor]);
	const ledger = { changeAs: async (actor, cwd, id, notify, run) => {
		calls.push(["changeAs", actor, cwd, id, run]);
		return true;
	} };
	const notify = () => {};

	assert.equal(await executeEdit(ledger, "/repo", "task-a", "human", notify, change), true);
	assert.equal(calls.length, 1);
	assert.equal(calls[0][0], "changeAs");
	assert.deepEqual(calls[0].slice(1, 4), ["human", "/repo", "task-a"]);
	assert.equal(typeof calls[0][4], "function");
});
