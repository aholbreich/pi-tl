import assert from "node:assert/strict";
import { test } from "node:test";
import { createDirectoryFixture, createLedgerFixture, makeInvalidLedger, makeUnsupportedLedger } from "./ledger-fixture.mjs";
import { loadTlModule } from "./helpers.mjs";

const theme = { fg: (_c, text) => text, bg: (_c, text) => text, bold: (text) => text };

async function openBoard(t, tasks, options = {}) {
	const fixture = options.noLedger ? createDirectoryFixture({ child: options.child }) : await createLedgerFixture(tasks, { child: options.child });
	t.after(fixture.cleanup);
	if (options.invalid) makeInvalidLedger(fixture.cwd);
	if (options.unsupported) makeUnsupportedLedger(fixture.cwd);

	let component;
	const notifications = [];
	const { openTaskLedgerBoard } = loadTlModule("pi/board/controller.ts");
	const { createLedgerPort } = loadTlModule("infrastructure/create-ledger-port.ts");
	await openTaskLedgerBoard(createLedgerPort(), {
		cwd: fixture.cwd,
		signal: undefined,
		ui: {
			notify: (message, level) => notifications.push({ message, level }),
			custom: async (factory) => {
				component = factory({ requestRender() {} }, theme, {}, () => {});
			},
		},
	});
	return { component, notifications };
}

function selectedIds(component) {
	const ids = [];
	for (let i = 0; i < 100; i++) {
		const header = component.render(120)[0];
		const id = header.match(/Task Ledger Board - (\S+)/)?.[1];
		if (!id || ids.at(-1) === id) return ids;
		ids.push(id);
		component.handleInput("j");
	}
	assert.fail("Board navigation did not reach its end");
}

test("all board inventory contains all 15 tasks instead of only ready work", async (t) => {
	const ready = Array.from({ length: 6 }, (_, i) => ({ id: `task-ready${i}`, title: `Ready ${i}` }));
	const waiting = Array.from({ length: 4 }, (_, i) => ({
		id: `task-waiting${i}`,
		title: `Waiting ${i}`,
		depends_on: [ready[0].id],
	}));
	const done = Array.from({ length: 5 }, (_, i) => ({ id: `task-done${i}`, title: `Done ${i}`, status: "done" }));
	const inventory = [...ready, ...waiting, ...done];
	const { component } = await openBoard(t, inventory);

	assert.ok(component);
	assert.match(component.render(120).join("\n"), /Waiting 4/);
	assert.match(component.render(120).join("\n"), /of 10/);
	component.handleInput("a");
	assert.match(component.render(120).join("\n"), /of 15/);
	assert.deepEqual(selectedIds(component).sort(), inventory.map((task) => task.id).sort());
});

test("stale tasks appear once in the stale section and remain reachable in all view", async (t) => {
	const { component } = await openBoard(t, [
		{ id: "task-stale", title: "Expired claim", status: "stale" },
		{ id: "task-ready", title: "Ready task" },
	]);

	assert.match(component.render(120).join("\n"), /◇ task-stale/);
	assert.doesNotMatch(component.render(120).join("\n"), /◐ task-stale/);
	component.handleInput("a");
	assert.deepEqual(selectedIds(component).sort(), ["task-ready", "task-stale"]);
});

test("completed prerequisites do not turn a ready task into a waiting task", async (t) => {
	const { component } = await openBoard(t, [
		{ id: "task-completed", title: "Completed", status: "done" },
		{ id: "task-followup", title: "Follow up", depends_on: ["task-completed"] },
		{ id: "task-other", title: "Other" },
	]);

	assert.match(component.render(120).join("\n"), /○ task-followup/);
	assert.doesNotMatch(component.render(120).join("\n"), /◌.*task-followup/);
});

test("tasks are ordered by priority and then ID", async (t) => {
	const { component } = await openBoard(t, [
		{ id: "task-zlow", title: "Low", priority: "low" },
		{ id: "task-zhigh", title: "High Z", priority: "high" },
		{ id: "task-ahigh", title: "High A", priority: "high" },
		{ id: "task-medium", title: "Medium", priority: "medium" },
	]);

	assert.deepEqual(selectedIds(component), ["task-ahigh", "task-zhigh", "task-medium", "task-zlow"]);
});

test("closed-only ledger opens in all view rather than an empty focused board", async (t) => {
	const { component } = await openBoard(t, [{ id: "task-done", title: "Done", status: "done" }]);
	assert.ok(component);
	assert.match(component.render(120).join("\n"), /✓ task-done/);
});

test("board discovers a parent ledger from a child directory", async (t) => {
	const { component } = await openBoard(t, [{ id: "task-parent", title: "Parent task" }], { child: true });
	assert.ok(component);
	assert.match(component.render(120).join("\n"), /○ task-parent/);
});

for (const [label, options, pattern] of [
	["missing", { noLedger: true }, /no task ledger found/i],
	["invalid", { noLedger: true, invalid: true }, /invalid ledger/i],
	["unsupported", { noLedger: true, unsupported: true }, /unsupported ledger/i],
]) {
	test(`${label} ledger reports an error instead of opening a misleading board`, async (t) => {
		const { component, notifications } = await openBoard(t, [], options);
		assert.equal(component, undefined);
		assert.equal(notifications[0]?.level, "error");
		assert.match(notifications[0]?.message, pattern);
	});
}
