import assert from "node:assert/strict";
import { test } from "node:test";
import { loadTlModule } from "./helpers.mjs";

const { dependencyProblem, metadataChange, metadataOf, parseTokens } = loadTlModule("application/use-cases/task-metadata.ts");

function task(id, overrides = {}) {
	return { id, title: id, status: "open", priority: "medium", references: [], body: "", description: "", ...overrides };
}

/** Run a change against a recording ledger and return the calls it made. */
async function runChange(change) {
	const calls = [];
	const record = (name) => async (...args) => { calls.push([name, ...args]); };
	await change({ refine: record("refine"), addDependency: record("addDependency"), removeDependency: record("removeDependency") }, "human");
	return calls;
}

test("parseTokens splits on commas and lines, trims, drops empties and duplicates", () => {
	assert.deepEqual(parseTokens(" auth, backend,,auth\nui ,  "), ["auth", "backend", "ui"]);
	assert.deepEqual(parseTokens(""), []);
});

test("metadataOf copies the editable fields and defaults the optional ones", () => {
	assert.deepEqual(metadataOf(task("task-a", { type: "bug", tags: ["x"], depends_on: ["task-b"], references: ["r.md"] })), {
		title: "task-a", priority: "medium", type: "bug", tags: ["x"], dependencies: ["task-b"], references: ["r.md"],
	});
	const bare = metadataOf(task("task-a"));
	assert.deepEqual([bare.type, bare.tags, bare.dependencies], ["", [], []]);
});

test("metadataChange is undefined when nothing differs", () => {
	const before = metadataOf(task("task-a", { tags: ["x"] }));
	assert.equal(metadataChange("task-a", before, { ...before, tags: ["x"] }), undefined);
});

test("metadataChange refines only the changed fields, adding and removing tags and references as a diff", async () => {
	const before = metadataOf(task("task-a", { tags: ["auth", "backend"], references: ["old.md"] }));
	const after = { ...before, title: "New title", priority: "high", type: "bug", tags: ["backend", "ui"], references: ["old.md", "new.md"] };
	assert.deepEqual(await runChange(metadataChange("task-a", before, after)), [
		["refine", "task-a", {
			actor: "human", title: "New title", priority: "high", type: "bug",
			addTags: ["ui"], removeTags: ["auth"], addReferences: ["new.md"],
		}],
	]);
});

test("metadataChange leaves tag and reference options out when they do not change", async () => {
	const before = metadataOf(task("task-a"));
	assert.deepEqual(await runChange(metadataChange("task-a", before, { ...before, priority: "low" })), [["refine", "task-a", { actor: "human", priority: "low" }]]);
});

test("metadataChange adds and removes dependencies without a refine when only they change", async () => {
	const before = metadataOf(task("task-a", { depends_on: ["task-b", "task-c"] }));
	const after = { ...before, dependencies: ["task-c", "task-d"] };
	assert.deepEqual(await runChange(metadataChange("task-a", before, after)), [
		["removeDependency", "task-a", "task-b", { actor: "human" }],
		["addDependency", "task-a", "task-d", { actor: "human" }],
	]);
});

test("dependencyProblem accepts known tasks that do not lead back", () => {
	const inventory = [task("task-a"), task("task-b", { depends_on: ["task-c"] }), task("task-c")];
	assert.equal(dependencyProblem("task-a", ["task-b", "task-c"], inventory), undefined);
	assert.equal(dependencyProblem("task-a", [], inventory), undefined);
});

test("dependencyProblem names unknown task IDs", () => {
	const inventory = [task("task-a"), task("task-b")];
	assert.match(dependencyProblem("task-a", ["task-b", "task-x"], inventory), /^Unknown task ID: task-x\./);
	assert.match(dependencyProblem("task-a", ["task-x", "task-y"], inventory), /^Unknown task IDs: task-x, task-y\./);
});

test("dependencyProblem rejects a task depending on itself", () => {
	assert.match(dependencyProblem("task-a", ["task-a"], [task("task-a")]), /cannot depend on itself/);
});

test("dependencyProblem rejects a direct cycle", () => {
	const inventory = [task("task-a"), task("task-b", { depends_on: ["task-a"] })];
	assert.match(dependencyProblem("task-a", ["task-b"], inventory), /^Dependency cycle: task-a → task-b → task-a\./);
});

test("dependencyProblem follows dependencies transitively and shows the whole chain", () => {
	const inventory = [
		task("task-a"),
		task("task-b", { depends_on: ["task-c"] }),
		task("task-c", { depends_on: ["task-d"] }),
		task("task-d", { depends_on: ["task-a"] }),
	];
	assert.match(dependencyProblem("task-a", ["task-b"], inventory), /^Dependency cycle: task-a → task-b → task-c → task-d → task-a\./);
});

test("dependencyProblem survives cycles already in the ledger", () => {
	const inventory = [task("task-a"), task("task-b", { depends_on: ["task-c"] }), task("task-c", { depends_on: ["task-b"] })];
	assert.equal(dependencyProblem("task-a", ["task-b"], inventory), undefined);
});
