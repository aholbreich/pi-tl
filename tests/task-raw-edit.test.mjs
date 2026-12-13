import assert from "node:assert/strict";
import { test } from "node:test";
import { loadTlModule } from "./helpers.mjs";

const { parseRawTaskEdit, rawEditChange, rawTaskDocument, withProblemComments } = loadTlModule("application/use-cases/task-raw-edit.ts");

function task(id, overrides = {}) {
	return { id, title: `${id} title`, status: "open", priority: "medium", references: [], body: "", description: "Original body", ...overrides };
}

const login = task("task-login", { type: "bug", tags: ["auth"], depends_on: ["task-api"], references: ["docs/login.md"] });
const inventory = [login, task("task-api"), task("task-ui", { depends_on: ["task-login"] })];

const parse = (text) => parseRawTaskEdit(text, login, inventory);
const edited = (from, to) => rawTaskDocument(login).replace(from, to);

/** Run a change against a recording ledger and return the calls it made. */
async function runChange(change) {
	const calls = [];
	const record = (name) => async (...args) => { calls.push([name, ...args]); };
	await change({ refine: record("refine"), addDependency: record("addDependency"), removeDependency: record("removeDependency") }, "human");
	return calls;
}

test("the document shows read-only facts as comments, then the fields and the description", () => {
	assert.equal(rawTaskDocument(task("task-a", { claim: { actor: "agent:s1", expires_at: "2030-01-01T00:00:00Z" } })), [
		"---",
		"# Read-only (changing these is rejected):",
		"# id: task-a",
		"# status: open",
		"# claim: agent:s1 until 2030-01-01T00:00:00Z",
		"title: task-a title",
		"priority: medium",
		"type: ",
		"tags: []",
		"depends_on: []",
		"references: []",
		"---",
		"",
		"Original body",
		"",
	].join("\n"));
});

test("an untouched document parses back to the task's own values", () => {
	const parsed = parse(rawTaskDocument(login));
	assert.deepEqual(parsed.edit, {
		metadata: { title: "task-login title", priority: "medium", type: "bug", tags: ["auth"], dependencies: ["task-api"], references: ["docs/login.md"] },
		description: "Original body",
	});
	assert.equal(rawEditChange(login, parsed.edit), undefined);
});

test("list items that contain commas or quotes survive the round trip", () => {
	const odd = task("task-odd", { title: "\"Quoted\" title", tags: ["a, b", "plain"] });
	const parsed = parseRawTaskEdit(rawTaskDocument(odd), odd, [odd]);
	assert.deepEqual([parsed.edit.metadata.title, parsed.edit.metadata.tags], ["\"Quoted\" title", ["a, b", "plain"]]);
});

test("edited fields become one refine plus dependency changes", async () => {
	const text = edited("title: task-login title", "title: Better login")
		.replace("priority: medium", "priority: high")
		.replace("tags: [auth]", "tags: [auth, security]")
		.replace("depends_on: [task-api]", "depends_on: []")
		.replace("Original body", "New body");
	const { edit } = parse(text);
	assert.deepEqual(await runChange(rawEditChange(login, edit)), [
		["refine", "task-login", { actor: "human", title: "Better login", priority: "high", description: "New body", addTags: ["security"] }],
		["removeDependency", "task-login", "task-api", { actor: "human" }],
	]);
});

test("block lists are not part of the format and are reported", () => {
	assert.deepEqual(parse(edited("tags: [auth]", "tags:\n- auth")).errors, ["Cannot read \"- auth\"; expected \"field: value\"."]);
});

test("a document without front matter delimiters is rejected", () => {
	assert.match(parse("title: x").errors[0], /must start with "---"/);
	assert.match(parse("---\ntitle: x\n").errors[0], /closing "---"/);
});

test("every problem is reported at once", () => {
	const text = edited("title: task-login title", "title:")
		.replace("priority: medium", "priority: urgent")
		.replace("type: bug", "type:")
		.replace("tags: [auth]", "tags: [auth")
		.replace("references:", "colour: red\nreferences:");
	assert.deepEqual(parse(text).errors, [
		"Unknown field \"colour\".",
		"The title cannot be empty.",
		"The priority must be one of high, medium, low.",
		"The type cannot be emptied.",
		"The brackets of \"tags\" do not match.",
	]);
});

test("duplicate fields are reported", () => {
	assert.deepEqual(parse(edited("priority: medium", "priority: medium\npriority: high")).errors, ["The field \"priority\" appears twice."]);
});

test("read-only fields may be restored but not changed", () => {
	assert.ok(parse(edited("# status: open", "status: open")).edit);
	assert.deepEqual(parse(edited("# status: open", "status: done")).errors, ["\"status\" is read-only and cannot be changed."]);
	assert.deepEqual(parse(edited("# id: task-login", "id: task-x")).errors, ["\"id\" is read-only and cannot be changed."]);
});

test("new dependencies must exist and may not form a cycle", () => {
	assert.match(parse(edited("depends_on: [task-api]", "depends_on: [task-api, task-ghost]")).errors[0], /^Unknown task ID: task-ghost\./);
	assert.match(parse(edited("depends_on: [task-api]", "depends_on: [task-api, task-ui]")).errors[0], /^Dependency cycle: task-login → task-ui → task-login\./);
});

test("clearing the description is an edit; leaving it alone is not", async () => {
	const { edit } = parse(edited("Original body", ""));
	assert.deepEqual(await runChange(rawEditChange(login, edit)), [["refine", "task-login", { actor: "human", description: "" }]]);
});

test("problem comments replace earlier ones and keep the developer's text", () => {
	const once = withProblemComments(rawTaskDocument(login), ["first"]);
	const twice = withProblemComments(once, ["second", "third"]);
	assert.ok(once.startsWith("# PROBLEM: first\n---\n"));
	assert.ok(twice.startsWith("# PROBLEM: second\n# PROBLEM: third\n---\n") && !twice.includes("first"));
	assert.ok(parse(twice).edit);
});
