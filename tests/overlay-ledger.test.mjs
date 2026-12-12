import assert from "node:assert/strict";
import { openLedger } from "@aholbreich/tl-sdk";
import { test } from "node:test";
import { createDirectoryFixture, createLedgerFixture, makeInvalidLedger, makeUnsupportedLedger } from "./ledger-fixture.mjs";
import { loadTlModule } from "./helpers.mjs";

const { TaskLedgerOverlay } = loadTlModule("task-summary-overlay.ts");
const { LedgerService } = loadTlModule("ledger-service.ts");

const theme = {
	fg: (color, text) => `[${color}]${text}[/${color}]`,
};

async function refreshOverlay(t, fixture) {
	const statuses = [];
	const widgets = [];
	const overlay = new TaskLedgerOverlay(new LedgerService());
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

test("overlay reports no ledger", async (t) => {
	const fixture = createDirectoryFixture({ child: true });
	t.after(fixture.cleanup);
	const result = await refreshOverlay(t, fixture);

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
	const overlay = new TaskLedgerOverlay({ readSummary: () => assert.fail("unexpected ledger read") });
	await overlay.refresh({ hasUI: false });
});

test("a disposed overlay ignores later refreshes and starts no watcher", async (t) => {
	const fixture = await createLedgerFixture([{ id: "task-ready", title: "Ready task" }]);
	t.after(fixture.cleanup);
	const { overlay, statuses, widgets } = await refreshOverlay(t, fixture);
	overlay.dispose();
	const statusCalls = statuses.length;
	const widgetCalls = widgets.length;
	let watched = 0;
	const watchingService = new LedgerService();
	watchingService.watch = () => { watched++; return () => {}; };
	const lateOverlay = new TaskLedgerOverlay(watchingService);
	lateOverlay.dispose();

	await overlay.refresh({ cwd: fixture.cwd, signal: undefined, hasUI: true, ui: { theme, setStatus: () => assert.fail("status after dispose"), setWidget: () => assert.fail("widget after dispose") } });
	await lateOverlay.refresh({ cwd: fixture.cwd, signal: undefined, hasUI: true, ui: { theme, setStatus: () => assert.fail("status after dispose"), setWidget: () => assert.fail("widget after dispose") } });

	assert.equal(statuses.length, statusCalls);
	assert.equal(widgets.length, widgetCalls);
	assert.equal(watched, 0);
});

test("an older refresh that finishes last does not overwrite the newer snapshot", async (t) => {
	const fixture = await createLedgerFixture([{ id: "task-aaa", title: "First" }, { id: "task-bbb", title: "Second" }]);
	t.after(fixture.cleanup);
	let releaseFirstWatch;
	let firstWatchReached;
	const reached = new Promise((resolve) => { firstWatchReached = resolve; });
	const service = new LedgerService();
	const ledgerDir = service.ledgerDir.bind(service);
	let calls = 0;
	service.ledgerDir = async (cwd) => {
		if (calls++ === 0) {
			firstWatchReached();
			await new Promise((resolve) => { releaseFirstWatch = resolve; });
		}
		return ledgerDir(cwd);
	};
	const statuses = [];
	const overlay = new TaskLedgerOverlay(service);
	t.after(() => overlay.dispose());
	const ctx = { cwd: fixture.cwd, signal: undefined, hasUI: true, ui: { theme, setStatus: (_key, value) => statuses.push(value), setWidget: () => {} } };

	const older = overlay.refresh(ctx);
	await reached;
	await (await openLedger(fixture.cwd)).claim("task-aaa", { actor: "terminal:alice" });
	await overlay.refresh(ctx);
	const newer = statuses.at(-1);
	releaseFirstWatch();
	await older;

	assert.match(newer, /○1.*◐1/);
	assert.equal(statuses.at(-1), newer);
	assert.equal(statuses.length, 1);
});
