import assert from "node:assert/strict";
import { test } from "node:test";
import { createDirectoryFixture, createLedgerFixture, makeInvalidLedger, makeUnsupportedLedger } from "./ledger-fixture.mjs";
import { loadTlModule } from "./helpers.mjs";

const { readInventory, showTask } = loadTlModule("ledger-queries.ts");

const tasks = [
	{ id: "task-zlow", title: "Polish help text", priority: "low" },
	{ id: "task-zhigh", title: "Repair deployment", priority: "high" },
	{ id: "task-ahigh", title: "Restore backups", priority: "high" },
	{ id: "task-medium", title: "Review metrics", priority: "medium" },
	{ id: "task-stale", title: "Resume expired work", priority: "high", status: "stale" },
	{ id: "task-active", title: "Current work", priority: "medium", status: "in_progress" },
	{ id: "task-done", title: "Finished prerequisite", priority: "low", status: "done" },
	{ id: "task-waiting", title: "Wait for active work", priority: "high", depends_on: ["task-active"] },
];

function ids(entries) {
	return entries.map((entry) => entry.id);
}

test("readInventory reads a real SDK ledger and sorts priority then ID", async (t) => {
	const fixture = await createLedgerFixture(tasks);
	t.after(fixture.cleanup);

	const result = await readInventory(fixture.cwd);

	assert.deepEqual(ids(result.inventory), [
		"task-ahigh", "task-stale", "task-waiting", "task-zhigh",
		"task-active", "task-medium", "task-done", "task-zlow",
	]);
	assert.deepEqual(ids(result.ready), ["task-ahigh", "task-stale", "task-zhigh", "task-medium", "task-zlow"]);
	assert.deepEqual(ids(result.stale), ["task-stale"]);
});

test("readInventory discovers a real SDK ledger from a child directory", async (t) => {
	const fixture = await createLedgerFixture([{ id: "task-parent", title: "Parent task", priority: "high" }], { child: true });
	t.after(fixture.cleanup);

	const result = await readInventory(fixture.cwd);

	assert.deepEqual(ids(result.inventory), ["task-parent"]);
	assert.deepEqual(ids(result.ready), ["task-parent"]);
});

test("showTask formats stable task details from the SDK", async (t) => {
	const fixture = await createLedgerFixture([
		{
			id: "task-details",
			title: "Inspect dependency details",
			priority: "high",
			depends_on: ["task-prerequisite"],
			references: ["docs/design.md"],
			description: "Explain the dependency before implementation.",
		},
		{ id: "task-prerequisite", title: "Prepare design", status: "done" },
	]);
	t.after(fixture.cleanup);

	const text = await showTask(fixture.cwd, "task-details");

	assert.match(text, /^ID: task-details$/m);
	assert.match(text, /^Title: Inspect dependency details$/m);
	assert.match(text, /^Priority: high$/m);
	assert.match(text, /^Depends On:\n  - task-prerequisite$/m);
	assert.match(text, /^References:\n  - docs\/design\.md$/m);
	assert.match(text, /Explain the dependency before implementation\./);
});

test("showTask reports an empty dependency list explicitly", async (t) => {
	const fixture = await createLedgerFixture([{ id: "task-independent", title: "Independent task" }]);
	t.after(fixture.cleanup);

	assert.match(await showTask(fixture.cwd, "task-independent"), /^Depends On: none$/m);
});

for (const [label, arrange, code] of [
	["missing", () => {}, "LEDGER_NOT_FOUND"],
	["invalid", makeInvalidLedger, "INVALID_LEDGER"],
	["unsupported", makeUnsupportedLedger, "UNSUPPORTED_LEDGER"],
]) {
	test(`readInventory preserves the SDK ${label} ledger error`, async (t) => {
		const fixture = createDirectoryFixture();
		t.after(fixture.cleanup);
		arrange(fixture.cwd);

		await assert.rejects(readInventory(fixture.cwd), { code });
	});
}
