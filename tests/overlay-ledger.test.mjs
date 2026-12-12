import assert from "node:assert/strict";
import { test } from "node:test";
import { createDirectoryFixture, createLedgerFixture, makeInvalidLedger, makeUnsupportedLedger } from "./ledger-fixture.mjs";
import { loadTlModule } from "./helpers.mjs";

const { TaskLedgerOverlay } = loadTlModule("task-summary-overlay.ts");

const theme = {
	fg: (color, text) => `[${color}]${text}[/${color}]`,
};

async function refreshOverlay(t, fixture, pi) {
	const statuses = [];
	const widgets = [];
	const overlay = pi === undefined ? new TaskLedgerOverlay() : new TaskLedgerOverlay(pi);
	t.after(() => overlay.dispose());
	await overlay.refresh({
		cwd: fixture.cwd,
		signal: undefined,
		hasUI: true,
		ui: {
			theme,
			setStatus: (key, value) => statuses.push({ key, value }),
			setWidget: (key, value, options) => widgets.push({ key, value, options }),
		},
	});
	return { overlay, statuses, widgets };
}

test("overlay reports no ledger without probing the CLI", async (t) => {
	const fixture = createDirectoryFixture({ child: true });
	t.after(fixture.cleanup);
	let cliCalls = 0;
	const result = await refreshOverlay(t, fixture, { exec: async () => { cliCalls += 1; } });

	assert.equal(cliCalls, 0);
	assert.deepEqual(result.statuses.at(-1), { key: "pi-tl", value: "[dim]tl: no ledger[/dim]" });
	assert.equal(result.widgets.at(-1).value, undefined);
});

test("overlay discovers a parent SDK ledger and reports section counts", async (t) => {
	const fixture = await createLedgerFixture([
		{ id: "task-ready", title: "Ready task" },
		{ id: "task-active", title: "Active task", status: "in_progress" },
		{ id: "task-blocked", title: "Blocked task", status: "blocked" },
	], { child: true });
	t.after(fixture.cleanup);

	const result = await refreshOverlay(t, fixture);

	assert.equal(result.statuses.at(-1).value,
		"[success]tl:[/success] [accent]○1[/accent] [success]◐1[/success] [error]▲1[/error]");
	assert.equal(typeof result.widgets.find(({ value }) => typeof value === "function")?.value, "function");
	assert.equal(result.overlay.firstReadyTaskId(), "task-ready");
});

test("expired claims remain active and are not exposed as ready shortcuts", async (t) => {
	const fixture = await createLedgerFixture([{ id: "task-stale", title: "Expired claim", status: "stale" }]);
	t.after(fixture.cleanup);

	const result = await refreshOverlay(t, fixture);

	assert.equal(result.statuses.at(-1).value, "[success]tl:[/success] [success]◐1[/success]");
	assert.equal(result.overlay.firstReadyTaskId(), undefined);
});

test("empty SDK ledger reports zero ready tasks and hides the widget", async (t) => {
	const fixture = await createLedgerFixture();
	t.after(fixture.cleanup);

	const result = await refreshOverlay(t, fixture);

	assert.deepEqual(result.statuses.at(-1), { key: "pi-tl", value: "[dim]tl: 0r[/dim]" });
	assert.equal(result.widgets.at(-1).value, undefined);
});

for (const [label, arrange, pattern] of [
	["invalid", makeInvalidLedger, /invalid ledger/i],
	["unsupported", makeUnsupportedLedger, /unsupported ledger/i],
]) {
	test(`overlay distinguishes an ${label} SDK ledger in its error widget`, async (t) => {
		const fixture = createDirectoryFixture();
		t.after(fixture.cleanup);
		arrange(fixture.cwd);

		const result = await refreshOverlay(t, fixture);
		assert.deepEqual(result.statuses.at(-1), { key: "pi-tl", value: "[error]tl: ![/error]" });
		const factory = result.widgets.find(({ value }) => typeof value === "function")?.value;
		assert.ok(factory);
		const component = factory({ requestRender() {} }, theme);
		assert.match(component.render(100).join("\n"), pattern);
	});
}

test("noninteractive overlay does not read the ledger", async () => {
	const overlay = new TaskLedgerOverlay({ exec: () => assert.fail("unexpected CLI call") });
	await overlay.refresh({ hasUI: false });
});
