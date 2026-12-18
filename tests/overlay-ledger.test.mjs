import assert from "node:assert/strict";
import { test } from "node:test";
import { createDirectoryFixture, createLedgerFixture, makeInvalidLedger, makeUnsupportedLedger } from "./ledger-fixture.mjs";
import { loadTlModule } from "./helpers.mjs";

const { TaskSummaryController } = loadTlModule("pi/overlay/controller.ts");
const { createLedgerPort } = loadTlModule("infrastructure/create-ledger-port.ts");
const ALT = loadTlModule("pi/shared/keys.ts").altPrefix();

const plain = { fg: (_color, text) => text };

const theme = {
	fg: (color, text) => `[${color}]${text}[/${color}]`,
};

async function refreshOverlay(t, fixture, sessionId = "session-7f3a") {
	const statuses = [];
	const widgets = [];
	const notices = [];
	const overlay = new TaskSummaryController(createLedgerPort());
	t.after(() => overlay.dispose());
	await overlay.refresh({
		cwd: fixture.cwd,
		signal: undefined,
		hasUI: true,
		sessionManager: { getSessionId: () => sessionId },
		ui: {
			theme,
			notify: (message, level) => notices.push({ message, level }),
			setStatus: (key, value) => statuses.push({ key, value }),
			setWidget: (key, value, options) => widgets.push({ key, value, options }),
		},
	});
	return { overlay, statuses, widgets, notices };
}

test("overlay reports no ledger", async (t) => {
	const fixture = createDirectoryFixture({ child: true });
	t.after(fixture.cleanup);
	const result = await refreshOverlay(t, fixture);

	assert.deepEqual(result.statuses.at(-1), { key: "pi-tl", value: `[dim]tasks: no ledger[/dim] [dim]· ${ALT}[/dim] [text]n[/text] [dim]new[/dim]` });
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
		`[success]tasks:[/success] [accent]1 ready[/accent] [success]◐1[/success] [error]⊘1[/error] [dim]· 0/3 done[/dim] [dim]· ${ALT}[/dim] [text]l[/text] [dim]ledger[/dim][dim] · [/dim][text]n[/text] [dim]new[/dim]`);
	assert.equal(typeof result.widgets.find(({ value }) => typeof value === "function")?.value, "function");
	assert.equal(result.overlay.firstReadyTaskId(), "task-ready");
});

test("the question preview and Alt+A target the same task in priority then ID order", async t => {
	const fixture = await createLedgerFixture([
		{ id: "task-audit", status: "pending_human", priority: "low", question: "Which log level?" },
		{ id: "task-release", status: "pending_human", priority: "high", question: "Ship today?" },
		{ id: "task-login", status: "pending_human", priority: "high", question: "Which provider?" },
		{ id: "task-ready" },
	]);
	t.after(fixture.cleanup);
	const { overlay, widgets } = await refreshOverlay(t, fixture);
	const lines = widgets.at(-1).value({ requestRender() {} }, plain).render(80);
	assert.equal(overlay.firstPendingTaskId(), "task-login");
	assert.equal(lines[1], `? task-login Which provider? +2   ${ALT} a answer`);
});

test("expired claims count as stale, need the developer and are not exposed as ready shortcuts", async (t) => {
	const fixture = await createLedgerFixture([{ id: "task-stale", title: "Expired claim", status: "stale" }]);
	t.after(fixture.cleanup);

	const result = await refreshOverlay(t, fixture);

	assert.equal(result.statuses.at(-1).value, `[success]tasks:[/success] [dim]0 ready[/dim] [warning]◇1[/warning] [dim]· 0/1 done[/dim] [dim]· ${ALT}[/dim] [text]l[/text] [dim]ledger[/dim][dim] · [/dim][text]n[/text] [dim]new[/dim]`);
	assert.equal(result.overlay.firstReadyTaskId(), undefined);
	const lines = result.widgets.at(-1).value({ requestRender() {} }, plain).render(80);
	assert.deepEqual(lines, ["◇ task-stale claim expired · Expired claim"]);
});

test("this session's claim shows as the working row with the time since the claim", async (t) => {
	const fixture = await createLedgerFixture([
		{ id: "task-mine", title: "My work", status: "in_progress", actor: "pi:session-7f3a" },
		{ id: "task-other", title: "Other work", status: "in_progress" },
		{ id: "task-ready", title: "Next" },
	]);
	t.after(fixture.cleanup);

	const result = await refreshOverlay(t, fixture);

	const [row, next, ...rest] = result.widgets.at(-1).value({ requestRender() {} }, plain).render(80);
	assert.deepEqual(rest, []);
	assert.match(row, /^now: {2}task-mine My work +working \d+d$/);
	assert.match(next, /^next: task-ready Next +.*i implement · r refine$/);
});

test("the editor tracks live claims even with the summary hidden and resets only after our own message", async (t) => {
	const messages = [];
	const task = { id: "task-mine", title: "My work", status: "in_progress", claim: { actor: "pi:mine" } };
	let inventory = [];
	const overlay = new TaskSummaryController({
		readSummary: async () => ({ inventory, ready: [] }),
		ledgerDir: async () => undefined,
	});
	t.after(() => overlay.dispose());
	const ctx = {
		cwd: "/", hasUI: true, sessionManager: { getSessionId: () => "mine" },
		ui: { theme, setWidget() {}, setStatus() {}, notify() {}, setWorkingMessage: id => messages.push(id) },
	};
	await overlay.toggle(ctx);
	await overlay.refresh(ctx);
	assert.deepEqual(messages, []);
	inventory = [task];
	await overlay.refresh(ctx);
	await overlay.refresh(ctx);
	assert.deepEqual(messages, ["task-mine"]);
	inventory = [{ ...task, claim: { ...task.claim, expires_at: "2000-01-01T00:00:00Z" } }];
	await overlay.refresh(ctx);
	inventory = [];
	await overlay.refresh(ctx);
	assert.deepEqual(messages, ["task-mine", undefined]);
	inventory = [task];
	await overlay.refresh(ctx);
	overlay.dispose();
	assert.deepEqual(messages, ["task-mine", undefined, "task-mine", undefined]);
});

test("empty SDK ledger reports zero ready tasks and hides the widget", async (t) => {
	const fixture = await createLedgerFixture();
	t.after(fixture.cleanup);

	const result = await refreshOverlay(t, fixture);

	assert.deepEqual(result.statuses.at(-1), { key: "pi-tl", value: `[dim]tasks: none[/dim] [dim]· ${ALT}[/dim] [text]l[/text] [dim]ledger[/dim][dim] · [/dim][text]n[/text] [dim]new[/dim]` });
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
		assert.deepEqual(result.statuses.at(-1), { key: "pi-tl", value: "[error]tasks: ![/error]" });
		const factory = result.widgets.find(({ value }) => typeof value === "function")?.value;
		assert.ok(factory);
		const component = factory({ requestRender() {} }, theme);
		assert.match(component.render(100).join("\n"), pattern);
	});
}

test("watch failure warns without hiding ready work and the next refresh retries", async (t) => {
	const ready = [{ id: "task-one", status: "open" }];
	let attempts = 0;
	let onError;
	const summary = new TaskSummaryController({
		readSummary: async () => ({ ready, inventory: ready }), ledgerDir: async () => "/ledger",
		watch(_dir, _change, reportError) {
			if (++attempts === 1) throw new Error("watch unavailable");
			onError = reportError;
			return () => {};
		},
	});
	t.after(() => summary.dispose());
	const notices = [];
	const ctx = { cwd: "/", hasUI: true, ui: { theme, setStatus() {}, setWidget() {}, notify: (...args) => notices.push(args) } };
	await summary.refresh(ctx);
	assert.equal(summary.firstReadyTaskId(), "task-one");
	await summary.refresh(ctx);
	onError(new Error("watch stopped"));
	await summary.refresh(ctx);
	assert.equal(attempts, 3);
	assert.deepEqual(notices.map(([, level]) => level), ["warning", "warning"]);
	assert.match(notices[0][0], /watch unavailable/);
	assert.match(notices[1][0], /watch stopped/);
});

test("noninteractive overlay does not read the ledger", async () => {
	const overlay = new TaskSummaryController({ readSummary: () => assert.fail("unexpected ledger read") });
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
	const watchingService = { watch() { watched++; return () => {}; } };
	const lateOverlay = new TaskSummaryController(watchingService);
	lateOverlay.dispose();

	await overlay.refresh({ cwd: fixture.cwd, signal: undefined, hasUI: true, ui: { theme, setStatus: () => assert.fail("status after dispose"), setWidget: () => assert.fail("widget after dispose") } });
	await lateOverlay.refresh({ cwd: fixture.cwd, signal: undefined, hasUI: true, ui: { theme, setStatus: () => assert.fail("status after dispose"), setWidget: () => assert.fail("widget after dispose") } });

	assert.equal(statuses.length, statusCalls);
	assert.equal(widgets.length, widgetCalls);
	assert.equal(watched, 0);
});

test("an older refresh that finishes last does not overwrite the newer snapshot", async (t) => {
	const first = { id: "task-aaa", title: "First", status: "open" };
	const second = { id: "task-bbb", title: "Second", status: "open" };
	let snapshot = { inventory: [first, second], ready: [first, second] };
	let releaseFirstWatch;
	let firstWatchReached;
	const reached = new Promise((resolve) => { firstWatchReached = resolve; });
	let calls = 0;
	const service = {
		readSummary: async () => snapshot,
		async ledgerDir() {
			if (calls++ === 0) {
				firstWatchReached();
				await new Promise((resolve) => { releaseFirstWatch = resolve; });
			}
			return undefined;
		},
	};
	const statuses = [];
	const overlay = new TaskSummaryController(service);
	t.after(() => overlay.dispose());
	const ctx = { cwd: "in-memory", signal: undefined, hasUI: true, ui: { theme, setStatus: (_key, value) => statuses.push(value), setWidget: () => {} } };

	const older = overlay.refresh(ctx);
	await reached;
	snapshot = { inventory: [{ ...first, status: "in_progress" }, second], ready: [second] };
	await overlay.refresh(ctx);
	const newer = statuses.at(-1);
	releaseFirstWatch();
	await older;

	assert.match(newer, /1 ready.*◐1/);
	assert.equal(statuses.at(-1), newer);
	assert.equal(statuses.length, 1);
});
