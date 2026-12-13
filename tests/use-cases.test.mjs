import assert from "node:assert/strict";
import { test } from "node:test";
import { loadTlModule } from "./helpers.mjs";

const { isView, tasksByView, matchesTaskText, VIEWS } = loadTlModule("application/use-cases/find-tasks.ts");
const { isUpdateStatus, requiresReason, transitionStep, buildUpdateSteps, STATUSES } = loadTlModule("application/use-cases/task-transitions.ts");
const { buildRefineSteps } = loadTlModule("application/use-cases/refine-task.ts");
const { resolveBatchLinks, createOne } = loadTlModule("application/use-cases/create-tasks.ts");
const { LedgerFailure } = loadTlModule("application/ledger-errors.ts");

const task = (id, status = "open", tags = []) => ({ id, title: `Title ${id}`, status, priority: "medium", tags, references: [] });

/** A mutation `Ledger` that records every call and returns a plausible task. */
function fakeMutations() {
	const calls = [];
	const make = (name) => async (...args) => {
		calls.push([name, ...args]);
		return { id: args[0] };
	};
	const ledger = {
		create: make("create"),
		refine: make("refine"),
		claim: make("claim"),
		appendNote: make("appendNote"),
		close: make("close"),
		release: make("release"),
		block: make("block"),
		unblock: make("unblock"),
		ask: make("ask"),
		resolve: make("resolve"),
		cancel: make("cancel"),
		remove: make("remove"),
		addDependency: make("addDependency"),
		removeDependency: make("removeDependency"),
	};
	return { calls, ledger };
}

async function runSteps(steps, ledger) {
	for (const step of steps) await step.run(ledger);
}

test("isView accepts exactly the find views", () => {
	for (const view of VIEWS) assert.equal(isView(view), true);
	assert.equal(isView("nope"), false);
});

test("tasksByView selects the named view", () => {
	const inventory = [
		task("task-a", "open"),
		task("task-b", "in_progress"),
		task("task-c", "blocked"),
		task("task-d", "pending_human"),
		task("task-e", "done"),
		task("task-f", "cancelled"),
	];
	const ready = [inventory[0]];
	const stale = [inventory[1]];
	const view = (name) => tasksByView({ inventory, ready, stale }, name).map((t) => t.id);
	assert.deepEqual(view("ready"), ["task-a"]);
	assert.deepEqual(view("active"), ["task-b"]);
	assert.deepEqual(view("blocked"), ["task-c"]);
	assert.deepEqual(view("pending"), ["task-d"]);
	assert.deepEqual(view("stale"), ["task-b"]);
	assert.deepEqual(view("open"), ["task-a", "task-b", "task-c", "task-d"]);
	assert.deepEqual(view("all"), ["task-a", "task-b", "task-c", "task-d", "task-e", "task-f"]);
});

test("matchesTaskText matches id, title and tags case-insensitively", () => {
	const candidate = task("task-abc", "open", ["Auth"]);
	assert.equal(matchesTaskText(candidate, "TASK-ABC"), true);
	assert.equal(matchesTaskText(candidate, "title task"), true);
	assert.equal(matchesTaskText(candidate, "auth"), true);
	assert.equal(matchesTaskText(candidate, "nope"), false);
});

test("isUpdateStatus accepts exactly the update statuses", () => {
	for (const status of STATUSES) assert.equal(isUpdateStatus(status), true);
	assert.equal(isUpdateStatus("open"), false);
});

test("only blocked, pending_human, resolved and cancelled need a reason", () => {
	assert.equal(requiresReason("blocked"), true);
	assert.equal(requiresReason("pending_human"), true);
	assert.equal(requiresReason("resolved"), true);
	assert.equal(requiresReason("cancelled"), true);
	assert.equal(requiresReason("done"), false);
	assert.equal(requiresReason("released"), false);
	assert.equal(requiresReason("unblocked"), false);
});

test("transitionStep maps each status to the matching ledger mutation", async () => {
	const { calls, ledger } = fakeMutations();
	const cases = [
		["done", "close"],
		["released", "release"],
		["blocked", "block"],
		["unblocked", "unblock"],
		["pending_human", "ask"],
		["resolved", "resolve"],
		["cancelled", "cancel"],
	];
	for (const [status] of cases) {
		const step = transitionStep("task-aaa", status, "pi:session", "reason");
		assert.equal(step.describe, `status set to ${status}`);
		await step.run(ledger);
	}
	assert.deepEqual(calls.map((call) => call[0]), cases.map(([, mutation]) => mutation));
	assert.equal(calls.find((call) => call[0] === "block")[2].message, "reason");
	assert.equal(calls.find((call) => call[0] === "ask")[2].question, "reason");
	assert.equal(calls.find((call) => call[0] === "resolve")[2].message, "reason");
	assert.equal(calls.find((call) => call[0] === "cancel")[2].message, "reason");
});

test("buildUpdateSteps returns no steps for an empty update", () => {
	assert.deepEqual(buildUpdateSteps("task-aaa", { actor: "pi:session" }), []);
});

test("buildUpdateSteps saves the note before the transition and keeps an unused reason in the note", async () => {
	const steps = buildUpdateSteps("task-aaa", { note: "progress", status: "done", actor: "pi:session", reason: "extra" });
	assert.deepEqual(steps.map((step) => step.describe), ["note saved", "status set to done"]);

	const { calls, ledger } = fakeMutations();
	await runSteps(steps, ledger);
	assert.equal(calls.find((call) => call[0] === "appendNote")[2].message, "progress\n\nextra");
	assert.equal(calls.some((call) => call[0] === "close"), true);
});

test("buildUpdateSteps uses the reason for the transition, not the note, when the status needs it", async () => {
	const steps = buildUpdateSteps("task-aaa", { note: "progress", status: "blocked", actor: "pi:session", reason: "waiting" });
	const { calls, ledger } = fakeMutations();
	await runSteps(steps, ledger);
	assert.equal(calls.find((call) => call[0] === "appendNote")[2].message, "progress");
	assert.equal(calls.find((call) => call[0] === "block")[2].message, "waiting");
});

test("buildRefineSteps updates fields first, then dependencies", async () => {
	const steps = buildRefineSteps("task-aaa", { priority: "high" }, ["task-bbb"], ["task-ccc"], "pi:session");
	assert.deepEqual(steps.map((step) => step.describe), ["fields updated", "now depends on task-bbb", "no longer depends on task-ccc"]);

	const { calls, ledger } = fakeMutations();
	await runSteps(steps, ledger);
	assert.deepEqual(calls[0], ["refine", "task-aaa", { actor: "pi:session", priority: "high" }]);
	assert.equal(calls[1][0], "addDependency");
	assert.equal(calls[2][0], "removeDependency");
});

test("buildRefineSteps skips the fields step when nothing changed", () => {
	const steps = buildRefineSteps("task-aaa", {}, ["task-bbb"], [], "pi:session");
	assert.deepEqual(steps.map((step) => step.describe), ["now depends on task-bbb"]);
});

test("resolveBatchLinks resolves #N references and passes plain IDs through", () => {
	assert.deepEqual(resolveBatchLinks(["#1", "task-zzz"], ["task-aaa"]), { kind: "resolved", targets: ["task-aaa", "task-zzz"] });
});

test("resolveBatchLinks skips when a #N reference points at a task that was not created", () => {
	assert.deepEqual(resolveBatchLinks(["#2"], ["task-aaa"]), { kind: "skipped", reference: "#2" });
	assert.deepEqual(resolveBatchLinks(["#1"], [undefined]), { kind: "skipped", reference: "#1" });
});

/** A `writeSteps` port that runs steps against a fake ledger, stopping at the first failure. */
function makeCreatePort({ createId = "task-created", failCreate = false, failLink = false } = {}) {
	const calls = [];
	const ledger = {
		create: async (fields) => {
			calls.push(["create", fields]);
			if (failCreate) throw new Error("create failed");
			return { id: createId };
		},
		addDependency: async (id, target, options) => {
			calls.push(["addDependency", id, target, options]);
			if (failLink) throw new Error("link failed");
			return { id };
		},
	};
	async function writeSteps(_cwd, _id, steps) {
		const done = [];
		const warnings = [];
		let failed;
		for (const step of steps) {
			try {
				await step.run(ledger);
				done.push(step.describe);
			} catch (error) {
				failed = { step: step.describe, message: error.message };
				break;
			}
		}
		return { done, warnings, ...(failed ? { failed } : {}) };
	}
	return { writeSteps, calls, ledger };
}

test("createOne creates the task then links resolved dependencies", async () => {
	const port = makeCreatePort();
	const outcome = await createOne(port, "/repo", "pi:session", { title: "Ship it", depends_on: ["#1", "task-zzz"] }, ["task-aaa"]);

	assert.equal(outcome.kind, "created");
	assert.equal(outcome.id, "task-created");
	assert.deepEqual(outcome.createDone, ["created"]);
	assert.deepEqual(outcome.linkDone, ["depends on task-aaa", "depends on task-zzz"]);
	assert.deepEqual(port.calls.map((call) => call[0]), ["create", "addDependency", "addDependency"]);
});

test("createOne skips a task whose #N reference was not created", async () => {
	const port = makeCreatePort();
	const outcome = await createOne(port, "/repo", "pi:session", { title: "T", depends_on: ["#1"] }, [undefined]);

	assert.deepEqual(outcome, { kind: "skipped", reference: "#1" });
	assert.deepEqual(port.calls, []);
});

test("createOne reports not created when the create writes no id", async () => {
	const port = makeCreatePort({ failCreate: true });
	const outcome = await createOne(port, "/repo", "pi:session", { title: "T" }, []);

	assert.equal(outcome.kind, "not-created");
	assert.equal(outcome.message, "create failed");
});

test("createOne keeps the created task and reports a failed dependency link", async () => {
	const port = makeCreatePort({ failLink: true });
	const outcome = await createOne(port, "/repo", "pi:session", { title: "T", depends_on: ["task-zzz"] }, []);

	assert.equal(outcome.kind, "created");
	assert.equal(outcome.id, "task-created");
	assert.deepEqual(outcome.linkFailure, { step: "depends on task-zzz", message: "link failed" });
});

test("createOne treats a task stored without its history event as created", async () => {
	const port = makeCreatePort();
	port.ledger.create = async () => {
		throw new LedgerFailure("EVENT_APPEND_FAILED", "boom", "task-stored");
	};
	const outcome = await createOne(port, "/repo", "pi:session", { title: "T" }, []);

	assert.equal(outcome.kind, "created");
	assert.equal(outcome.id, "task-stored");
	assert.equal(outcome.historyEventFailed, "boom");
	assert.equal(outcome.linkFailure, undefined);
});
