import assert from "node:assert/strict";
import { openLedger } from "@aholbreich/tl-sdk";
import { test } from "node:test";
import { loadTlModule } from "./helpers.mjs";
import { loadJiti } from "./helpers.mjs";
import { join } from "node:path";
import { createDirectoryFixture, createLedgerFixture, makeUnsupportedLedger } from "./ledger-fixture.mjs";
const ALT = loadTlModule("pi/shared/keys.ts").altPrefix();

function loadExtension() {
	const { createJiti } = loadJiti();
	const jiti = createJiti(join(process.cwd(), "tests/extension.test.mjs"));
	return jiti("../src/index.ts").default;
}

function loadTlTasks() { return loadTlModule("pi/shared/task-row.ts"); }

function registerExtension(overrides = {}) {
	const tools = new Map();
	const commands = new Map();
	const handlers = [];
	const shortcuts = new Map();
	const pi = {
		on: (event, handler) => handlers.push({ event, handler }),
		registerTool: (tool) => tools.set(tool.name, tool),
		registerCommand: (name, command) => commands.set(name, command),
		registerShortcut: (key, shortcut) => shortcuts.set(key, shortcut),
		...overrides,
	};

	loadExtension()(pi);
	return { tools, commands, handlers, shortcuts };
}

const testTheme = {
	fg: (_color, text) => text,
	bg: (_color, text) => text,
	bold: (text) => text,
};

const markedTheme = {
	fg: (color, text) => `[${color}]${text}[/${color}]`,
	bg: (_color, text) => text,
	bold: (text) => `<b>${text}</b>`,
};

function makeCommandContext({ hasUI = true, selectChoice, selectChoices, editorText = "- rough todo" } = {}) {
	const choices = [...(selectChoices ?? [])];
	const widgets = new Map();
	const notifications = [];
	return {
		ctx: {
			cwd: "/repo",
			signal: undefined,
			hasUI,
			isIdle: () => true,
			sessionManager: { getSessionId: () => "session-7f3a" },
			ui: {
				theme: testTheme,
				select: async (_title, labels) => choices.shift() ?? selectChoice ?? labels[0],
				editor: async () => editorText,
				confirm: async () => true,
				notify: (message, level) => notifications.push({ message, level }),
				setStatus: () => {},
				setWidget: (key, value) => widgets.set(key, value),
			},
		},
		widgets,
		notifications,
	};
}

test("extension registers current tools, slash commands, and shortcuts", () => {
	const { tools, commands, handlers, shortcuts } = registerExtension();

	assert.deepEqual([...commands.keys()], ["tl-capture", "tl-triage", "tl-board", "tl-new"]);
	assert.ok(!commands.has("tl-ready"));
	assert.ok(!commands.has("tl-show"));
	assert.ok(!commands.has("tl-list-all"));
	assert.ok(!commands.has("tl-dashboard"));
	assert.ok(!commands.has("tl-clear"));
	assert.ok(!commands.has("tl-clean"));
	assert.ok(!commands.has("tl-history"));

	assert.deepEqual([...tools.keys()], ["tl_find", "tl_task", "tl_claim", "tl_update", "tl_create", "tl_refine"]);
	assert.deepEqual([...tools.values()].map((tool) => tool.label), ["tl:find", "tl:task", "tl:claim", "tl:update", "tl:create", "tl:refine"]);
	assert.ok(!tools.has("tl_bulk_create"));
	assert.equal(shortcuts.size, 6);
	assert.equal(shortcuts.get("alt+a").description, "Answer first pending Task Ledger question");
	assert.equal(shortcuts.get("alt+l").description, "Open Task Ledger board");
	assert.equal(shortcuts.get("alt+n").description, "New Task Ledger task");
	assert.equal(shortcuts.get("alt+t").description, "Toggle task summary");
	assert.equal(shortcuts.get("alt+i").description, "Implement top ready Task Ledger task");
	assert.equal(shortcuts.get("alt+r").description, "Refine top ready Task Ledger task");
	assert.deepEqual(handlers.map((h) => h.event), [
		"session_start",
		"before_agent_start",
		"turn_end",
		"session_compact",
		"session_tree",
		"session_shutdown",
	]);
});

test("before_agent_start discovers a parent ledger asynchronously", async (t) => {
	const fixture = await createLedgerFixture([], { child: true });
	t.after(fixture.cleanup);
	const { handlers } = registerExtension();
	const handler = handlers.find(({ event }) => event === "before_agent_start").handler;

	const result = await handler({ systemPrompt: "Base prompt" }, { cwd: fixture.cwd, sessionManager: { getSessionId: () => "test" } });

	assert.match(result.systemPrompt, /^Base prompt/);
	assert.match(result.systemPrompt, /task ledger exists/i);
	assert.match(result.systemPrompt, /Use the tl_\* tools/);
});

test("claim reminders prioritize expiring leases and keep quoted titles on one bounded line", () => {
	const { ledgerContext } = loadTlModule("pi/context/system.ts");
	const claim = (id, expires_at, title = id) => ({ id, title, claim: { expires_at } });
	const lines = ledgerContext([
		claim("task-later", "2030-05-01T13:00:00Z", "a".repeat(150)),
		claim("task-unknown", null),
		claim("task-soon", "2030-05-01T12:00:00Z", 'Fix\n"login"'),
	]).split("\n");
	assert.equal(lines.length, 4);
	assert.equal(lines[1], `This session holds the claim on task-soon (${JSON.stringify('Fix "login"')}, lease expires at 2030-05-01T12:00:00Z).`);
	assert.match(lines[2], /task-later \("a{99}…",/);
	assert.match(lines[3], /no recorded lease expiry/);
});

test("Alt+T toggles the live task ledger overlay", async (t) => {
	const fixture = await createLedgerFixture([{ id: "task-ready", title: "Example task", tags: ["ux"] }]);
	t.after(fixture.cleanup);
	const { handlers, shortcuts } = registerExtension({
		exec: async () => assert.fail("overlay reads must not invoke the CLI"),
	});
	const widgets = new Map();
	const notifications = [];
	const ctx = {
		cwd: fixture.cwd,
		signal: undefined,
		hasUI: true,
		ui: {
			theme: testTheme,
			setStatus: () => {},
			notify: (message, level) => notifications.push({ message, level }),
			setWidget: (key, value, options) => widgets.set(key, { value, options }),
		},
	};

	await handlers.find((h) => h.event === "session_start").handler({}, ctx);
	assert.notEqual(widgets.get("pi-tl-overlay").value, undefined);
	const component = widgets.get("pi-tl-overlay").value({ requestRender: () => {} }, testTheme);
	component.invalidate();

	await shortcuts.get("alt+t").handler(ctx);
	assert.equal(widgets.get("pi-tl-overlay").value, undefined);
	assert.deepEqual(notifications.at(-1), { message: "Task summary hidden", level: "info" });

	await handlers.find((h) => h.event === "session_compact").handler({}, ctx);
	assert.equal(widgets.get("pi-tl-overlay").value, undefined);

	await shortcuts.get("alt+t").handler(ctx);
	assert.notEqual(widgets.get("pi-tl-overlay").value, undefined);
	assert.deepEqual(notifications.at(-1), { message: "Task summary shown", level: "info" });
});

test("Alt+A with no pending questions never starts ready work", async t => {
	const fixture = await createLedgerFixture([{ id: "task-ready" }]);
	t.after(fixture.cleanup);
	const { handlers, shortcuts } = registerExtension({ sendUserMessage: () => assert.fail("unexpected agent request") });
	const { ctx, notifications } = makeCommandContext();
	ctx.cwd = fixture.cwd;
	ctx.ui.custom = () => assert.fail("unexpected panel");
	t.after(() => handlers.find(h => h.event === "session_shutdown").handler({}, ctx));
	await shortcuts.get("alt+a").handler(ctx);
	assert.deepEqual(notifications, [{ message: "No pending questions.", level: "info" }]);
	assert.equal((await (await openLedger(ctx.cwd)).readTask("task-ready")).status, "open");
});

test("Alt+A does not redirect a stale hint to an unrelated pending question", async t => {
	const fixture = await createLedgerFixture([
		{ id: "task-first", status: "pending_human" }, { id: "task-second", status: "pending_human" },
	]);
	t.after(fixture.cleanup);
	const ledger = await openLedger(fixture.cwd);
	const { ctx, notifications } = makeCommandContext();
	ctx.cwd = fixture.cwd;
	ctx.ui.custom = () => assert.fail("the hinted question was already answered");
	const { registerOverlayShortcuts } = loadTlModule("pi/overlay/shortcuts.ts");
	const shortcuts = new Map();
	let refreshed = false;
	registerOverlayShortcuts({
		pi: { registerShortcut: (key, handler) => shortcuts.set(key, handler) },
		ledger: loadTlModule("infrastructure/create-ledger-port.ts").createLedgerPort(),
		overlay: { firstPendingTaskId: () => "task-first", refresh: async () => { refreshed = true; } },
	});
	await ledger.resolve("task-first", { actor: "human", message: "Already handled" });
	await shortcuts.get("alt+a").handler(ctx);
	assert.match(notifications.at(-1).message, /task-first is no longer awaiting an answer/);
	assert.equal(refreshed, true);
	assert.equal((await ledger.readTask("task-second")).status, "pending_human");
});

test("Alt+i claims the top ready task as this session's agent and sends the implement request without the CLI", async (t) => {
	const fixture = await createLedgerFixture([{ id: "task-top", title: "Example task" }]);
	t.after(fixture.cleanup);
	const sentMessages = [];
	const { handlers, shortcuts } = registerExtension({
		exec: async (_cmd, args) => assert.fail(`unexpected CLI call: ${args.join(" ")}`),
		sendUserMessage: (message, options) => sentMessages.push({ message, options }),
	});
	const { ctx, notifications } = makeCommandContext();
	ctx.cwd = fixture.cwd;

	await handlers.find((h) => h.event === "session_start").handler({}, ctx);
	await shortcuts.get("alt+i").handler(ctx);

	const task = await (await openLedger(fixture.cwd)).readTask("task-top");
	assert.equal(task.status, "in_progress");
	assert.equal(task.claim.actor, "pi:session-7f3a");
	assert.equal(sentMessages.length, 1);
	assert.match(sentMessages[0].message, /Implement or do task task-top/);
	assert.match(sentMessages[0].message, /Pi already claimed task-top for this session/);
	assert.doesNotMatch(sentMessages[0].message, /\btl (claim|show|note|close)\b/);
	assert.deepEqual(notifications.at(-1), { message: "Claimed task-top and sent implement request to the agent.", level: "info" });
});

for (const [key, action, prompt] of [
	["alt+r", "refine", /Refine task task-refine/],
]) {
	test(`${key} sends ${action} request for top ready task without claiming`, async (t) => {
		const id = `task-${action}`;
		const fixture = await createLedgerFixture([{ id, title: "Example task" }]);
		t.after(fixture.cleanup);
		const sentMessages = [];
		const { handlers, shortcuts } = registerExtension({ sendUserMessage: message => sentMessages.push(message) });
		const { ctx, notifications } = makeCommandContext();
		ctx.cwd = fixture.cwd;
		await handlers.find(h => h.event === "session_start").handler({}, ctx);
		t.after(() => handlers.find(h => h.event === "session_shutdown").handler({}, ctx));
		await shortcuts.get(key).handler(ctx);

		const task = await (await openLedger(fixture.cwd)).readTask(id);
		assert.equal(task.status, "open");
		assert.ok(!task.claim);
		assert.equal(sentMessages.length, 1);
		assert.match(sentMessages[0], prompt);
		assert.deepEqual(notifications.at(-1), { message: `Sent ${action} request for ${id} to the agent.`, level: "info" });
	});
}

test("Alt+i notifies when cached overlay snapshot has no ready task", async (t) => {
	const fixture = await createLedgerFixture();
	t.after(fixture.cleanup);
	const sentMessages = [];
	const { handlers, shortcuts } = registerExtension({
		exec: async () => assert.fail("empty-ledger reads must not invoke the CLI"),
		sendUserMessage: (message, options) => sentMessages.push({ message, options }),
	});
	const { ctx, notifications } = makeCommandContext();
	ctx.cwd = fixture.cwd;

	await handlers.find((h) => h.event === "session_start").handler({}, ctx);
	await shortcuts.get("alt+i").handler(ctx);

	assert.equal(sentMessages.length, 0);
	assert.deepEqual(notifications.at(-1), { message: "No ready task available for Alt+i.", level: "info" });
});

test("Alt+i reports a claim rejected by another actor, sends no agent request and refreshes the overlay", async (t) => {
	const fixture = await createLedgerFixture([{ id: "task-top", title: "Example task" }]);
	t.after(fixture.cleanup);
	const sentMessages = [];
	const { handlers, shortcuts } = registerExtension({
		exec: async (_cmd, args) => assert.fail(`unexpected CLI call: ${args.join(" ")}`),
		sendUserMessage: (message, options) => sentMessages.push({ message, options }),
	});
	const { ctx, notifications } = makeCommandContext();
	ctx.cwd = fixture.cwd;
	const statuses = [];
	ctx.ui.setStatus = (key, value) => statuses.push({ key, value });

	await handlers.find((handler) => handler.event === "session_start").handler({}, ctx);
	assert.equal(statuses.at(-1).value, `tasks: 1 ready · 0/1 done · ${ALT} l ledger · n new`);
	await (await openLedger(fixture.cwd)).claim("task-top", { actor: "pi:another-session" });
	await shortcuts.get("alt+i").handler(ctx);

	assert.equal(sentMessages.length, 0);
	assert.equal(notifications.at(-1).level, "error");
	assert.match(notifications.at(-1).message, /^Cannot claim task-top: it is actively claimed by another actor \(by pi:another-session until \S+\)\. Nothing changed\.$/);
	assert.equal(statuses.at(-1).value, `tasks: 0 ready ◐1 · 0/1 done · ${ALT} l ledger · n new`);
	assert.equal((await (await openLedger(fixture.cwd)).readTask("task-top")).claim.actor, "pi:another-session");
});

test("session start renders a live task ledger overlay when a ledger exists", async (t) => {
	const fixture = await createLedgerFixture([
		{ id: "task-ready", title: "Ready task" },
		{ id: "task-active", title: "Active task", status: "in_progress" },
	]);
	t.after(fixture.cleanup);
	const { handlers } = registerExtension({
		exec: async () => assert.fail("overlay reads must not invoke the CLI"),
	});
	const widgets = new Map();
	const statuses = [];
	const ctx = {
		cwd: fixture.cwd,
		signal: undefined,
		hasUI: true,
		ui: {
			theme: testTheme,
			setStatus: (key, value) => statuses.push({ key, value }),
			setWidget: (key, value, options) => widgets.set(key, { value, options }),
		},
	};

	await handlers.find((h) => h.event === "session_start").handler({}, ctx);

	assert.deepEqual(statuses.at(-1), { key: "pi-tl", value: `tasks: 1 ready ◐1 · 0/2 done · ${ALT} l ledger · n new` });
	const widget = widgets.get("pi-tl-overlay");
	assert.equal(widget.options.placement, "aboveEditor");
	const component = widget.value({ requestRender: () => {} }, testTheme);
	const lines = component.render(100);
	assert.equal(lines.length, 1);
	assert.match(lines[0], /^next: task-ready /);
	assert.doesNotMatch(lines[0], /task-active/, "another session's work stays in the footer count");
	assert.doesNotMatch(lines.join("\n"), /\/open/);
});

test("shared task row renderer omits status words and colors tags separately", () => {
	const { renderTaskLine } = loadTlTasks();
	const row = renderTaskLine(markedTheme, {
		leading: "▶ ",
		sectionIcon: "○",
		sectionLabel: undefined,
		task: { id: "task-board", title: "Example task", status: "open", priority: "medium", tags: ["ux"] },
		primaryColor: "accent",
		width: 80,
		showTags: true,
		tagColor: "muted",
	});

	assert.doesNotMatch(row[0].text, /Ready:|\/open/);
	assert.match(row[0].text, /\[accent\]▶ ○ \[\/accent\]\[accent\]task-board /);
	assert.match(row[0].text, /\[warning\]▲\[\/warning\]/);
	assert.match(row[0].text, /\[muted\] #ux\[\/muted\]/);
});

test("tl-capture sends rough todos to the agent without creating tasks", async (t) => {
	const fixture = await createLedgerFixture([]);
	t.after(fixture.cleanup);
	const sentMessages = [];
	const { commands } = registerExtension({
		sendUserMessage: (message, options) => sentMessages.push({ message, options }),
		exec: async () => {
			throw new Error("tl-capture should not run tl commands directly");
		},
	});
	const { ctx, notifications } = makeCommandContext({ editorText: "fix docs\ntriage flaky tests high" });

	ctx.cwd = fixture.cwd;
	await commands.get("tl-capture").handler("", ctx);

	assert.equal(sentMessages.length, 1);
	assert.equal(sentMessages[0].options, undefined);
	assert.match(sentMessages[0].message, /Please turn these rough todos into clean task ledger tasks/);
	assert.match(sentMessages[0].message, /fix docs/);
	assert.match(sentMessages[0].message, /triage flaky tests high/);
	assert.match(sentMessages[0].message, /tl_create/);
	assert.deepEqual(notifications, [{ message: "Sent captured todos to the agent for refinement.", level: "info" }]);
});

test("tl-board opens keyboard navigable overlay, claims the task and sends the implement request", async (t) => {
	const fixture = await createLedgerFixture([{ id: "task-board", title: "Example task", tags: ["ux"] }]);
	t.after(fixture.cleanup);
	const sentMessages = [];
	let rendered = [];
	const { commands } = registerExtension({
		exec: async () => assert.fail("board reads must not invoke the CLI"),
		sendUserMessage: (message, options) => sentMessages.push({ message, options }),
	});
	const { ctx, notifications } = makeCommandContext();
	ctx.cwd = fixture.cwd;
	ctx.ui.custom = async (factory, options) => {
		assert.equal(options.overlay, true);
		const component = factory(
			{ requestRender: () => {} },
			testTheme,
			{},
			(result) => {
				ctx.ui.customResult = result;
			},
		);
		rendered = component.render(100);
		component.handleInput("i");
		return ctx.ui.customResult;
	};

	await commands.get("tl-board").handler("", ctx);

	assert.match(rendered.join("\n"), /Task Ledger Board/);
	assert.match(rendered.join("\n"), /○ task-board ▲ Example task/);
	assert.doesNotMatch(rendered.join("\n"), /#ux/);
	assert.doesNotMatch(rendered.join("\n"), /\/open/);
	assert.equal(sentMessages.length, 1);
	assert.match(sentMessages[0].message, /Implement or do task task-board/);
	assert.match(sentMessages[0].message, /Pi already claimed task-board for this session/);
	const ledger = await openLedger(fixture.cwd);
	const claimed = await ledger.readTask("task-board");
	assert.equal(claimed.claim.actor, "pi:session-7f3a");
	if (await ledger.lockMode() === "fallback") {
		const warning = notifications.shift();
		assert.equal(warning?.level, "info");
		assert.match(warning.message, /Fallback lock/);
	}
	assert.deepEqual(notifications, [{ message: "Sent implement request for task-board to the agent.", level: "info" }]);
});

test("Task Ledger board shortcut opens modal", async (t) => {
	const fixture = await createLedgerFixture([{ id: "task-shortcut", title: "Example task" }]);
	t.after(fixture.cleanup);
	let opened = false;
	const { shortcuts } = registerExtension({
		exec: async () => assert.fail("board reads must not invoke the CLI"),
	});
	const { ctx } = makeCommandContext();
	ctx.cwd = fixture.cwd;
	ctx.ui.custom = async (factory, options) => {
		opened = true;
		assert.equal(options.overlay, true);
		const component = factory(
			{ requestRender: () => {} },
			testTheme,
			{},
			(result) => {
				ctx.ui.customResult = result;
			},
		);
		assert.match(component.render(100).join("\n"), /task-shortcut/);
		component.handleInput("q");
		return ctx.ui.customResult;
	};

	await shortcuts.get("alt+l").handler(ctx);

	assert.equal(opened, true);
});

function boardSelecting(ctx, selection) {
	let opened = 0;
	ctx.ui.custom = async (_factory, options) => {
		assert.equal(options.overlay, true);
		return opened++ === 0 ? selection : undefined;
	};
}

test("tl-board cancel confirms, asks for a reason and cancels through the SDK as the human actor", async (t) => {
	const fixture = await createLedgerFixture([{ id: "task-cancel", title: "Example task" }]);
	t.after(fixture.cleanup);
	const { commands } = registerExtension({ exec: async (_cmd, args) => assert.fail(`unexpected CLI call: ${args.join(" ")}`) });
	const { ctx, notifications } = makeCommandContext();
	ctx.cwd = fixture.cwd;
	boardSelecting(ctx, { action: "cancel", id: "task-cancel" });
	ctx.ui.input = async () => "Superseded by SSO";

	await commands.get("tl-board").handler("", ctx);

	const task = await (await openLedger(fixture.cwd)).readTask("task-cancel");
	assert.equal(task.status, "cancelled");
	assert.ok(task.notes.some((note) => note.actor === "human" && note.message === "Superseded by SSO"));
	assert.deepEqual(notifications.at(-1), { message: "Cancelled task-cancel.", level: "info" });
});

const SESSION_AGENT = "pi:session-7f3a";

/** Opens the board's edit menu for a task, picks `choice` (or nothing) and reports what the menu offered. */
async function editOnBoard(t, tasks, { claimedBy, choice } = {}) {
	const fixture = await createLedgerFixture(tasks);
	t.after(fixture.cleanup);
	const sdk = await openLedger(fixture.cwd);
	if (claimedBy) await sdk.claim("task-edit", { actor: claimedBy });
	const { commands } = registerExtension({ exec: async (_cmd, args) => assert.fail(`unexpected CLI call: ${args.join(" ")}`) });
	const { ctx, notifications } = makeCommandContext();
	ctx.cwd = fixture.cwd;
	const menu = { title: undefined, labels: [] };
	const confirmations = [];
	ctx.ui.select = async (title, labels) => {
		menu.title = title;
		menu.labels = labels;
		return labels.find((label) => label === choice);
	};
	ctx.ui.confirm = async (_title, message) => {
		confirmations.push(message);
		return true;
	};
	ctx.ui.input = async () => "Not needed any more";
	boardSelecting(ctx, { action: choice === "cancel" ? "cancel" : "edit", id: "task-edit" });

	await commands.get("tl-board").handler("", ctx);

	return { sdk, menu, notifications, confirmations, task: () => sdk.readTask("task-edit"), history: () => sdk.history("task-edit") };
}

test("tl-board edit menu on an unclaimed task offers close as the developer", async (t) => {
	const board = await editOnBoard(t, [{ id: "task-edit" }], { choice: "Close as done" });

	assert.ok(board.menu.labels.includes("Close as done"));
	assert.equal(board.menu.title, "Edit task-edit (open)");
	assert.equal((await board.task()).status, "done");
	assert.equal((await board.history()).find((event) => event.event === "closed").actor, "human");
});

test("tl-board edit menu treats an expired claim like no claim and releases it as the developer", async (t) => {
	const board = await editOnBoard(t, [{ id: "task-edit", status: "stale" }], { choice: "Release claim" });

	assert.ok(board.menu.labels.includes("Close as done"));
	assert.equal(board.menu.title, "Edit task-edit (in_progress)");
	assert.equal((await board.task()).status, "open");
	assert.equal((await board.history()).find((event) => event.event === "released").actor, "human");
});

test("tl-board edit menu lets the developer close a task this session's agent holds, recorded as the agent", async (t) => {
	const board = await editOnBoard(t, [{ id: "task-edit" }], { claimedBy: SESSION_AGENT, choice: "Close as done" });

	assert.ok(board.menu.labels.includes("Release claim"));
	assert.equal(board.menu.title, "Edit task-edit (in_progress)");
	assert.equal((await board.task()).status, "done");
	assert.equal((await board.history()).find((event) => event.event === "closed").actor, SESSION_AGENT);
});

test("tl-board edit menu lets the developer release a task this session's agent holds, recorded as the agent", async (t) => {
	const board = await editOnBoard(t, [{ id: "task-edit" }], { claimedBy: SESSION_AGENT, choice: "Release claim" });

	assert.equal((await board.task()).status, "open");
	assert.equal((await board.history()).find((event) => event.event === "released").actor, SESSION_AGENT);
});

test("tl-board edit menu does not offer close or release for a claim held by someone else and explains who holds it", async (t) => {
	const board = await editOnBoard(t, [{ id: "task-edit" }], { claimedBy: "pi:another-session" });
	const { claim } = await board.task();

	assert.equal(board.menu.labels.includes("Close as done"), false);
	assert.equal(board.menu.labels.includes("Release claim"), false);
	assert.ok(board.menu.labels.length > 0, "other edits stay available");
	assert.match(board.menu.title, new RegExp(`claimed by pi:another-session until ${claim.expires_at}`));
	assert.match(board.menu.title, /release it, or wait until the claim expires/);
	assert.equal((await board.task()).status, "in_progress");
});

test("tl-board cancel of a task claimed by someone else is refused with a warning before any confirmation", async (t) => {
	const board = await editOnBoard(t, [{ id: "task-edit" }], { claimedBy: "pi:another-session", choice: "cancel" });
	const { claim } = await board.task();

	assert.deepEqual(board.confirmations, []);
	const warning = board.notifications.find(({ level }) => level === "warning");
	assert.match(warning.message, new RegExp(`^Cannot cancel task-edit: task-edit is claimed by pi:another-session until ${claim.expires_at}\\.`));
	assert.equal((await board.task()).status, "in_progress");
	assert.equal((await board.task()).claim.actor, "pi:another-session");
});

test("tl-board cancel of a task this session's agent holds runs as that agent", async (t) => {
	const board = await editOnBoard(t, [{ id: "task-edit" }], { claimedBy: SESSION_AGENT, choice: "cancel" });

	assert.equal(board.confirmations.length, 1);
	const task = await board.task();
	assert.equal(task.status, "cancelled");
	assert.ok(task.notes.some((note) => note.actor === SESSION_AGENT && note.message === "Not needed any more"));
});

test("tl-board remove refuses a task that is not cancelled before asking for confirmation", async (t) => {
	const fixture = await createLedgerFixture([{ id: "task-remove", title: "Example task" }]);
	t.after(fixture.cleanup);
	const { commands } = registerExtension({ exec: async (_cmd, args) => assert.fail(`unexpected CLI call: ${args.join(" ")}`) });
	const { ctx, notifications } = makeCommandContext();
	ctx.cwd = fixture.cwd;
	boardSelecting(ctx, { action: "remove", id: "task-remove" });
	ctx.ui.confirm = async () => assert.fail("must not ask to confirm a refused removal");

	await commands.get("tl-board").handler("", ctx);

	assert.equal(notifications.at(-1).level, "warning");
	assert.match(notifications.at(-1).message, /Cannot remove task-remove while it is open\. Cancel it first/);
	assert.equal((await (await openLedger(fixture.cwd)).readTask("task-remove")).status, "open");
});

test("tl-board remove deletes a cancelled task through the SDK as the human actor with the entered reason", async (t) => {
	const fixture = await createLedgerFixture([{ id: "task-remove", title: "Example task", status: "cancelled" }]);
	t.after(fixture.cleanup);
	const { commands } = registerExtension({ exec: async (_cmd, args) => assert.fail(`unexpected CLI call: ${args.join(" ")}`) });
	const { ctx, notifications } = makeCommandContext();
	ctx.cwd = fixture.cwd;
	boardSelecting(ctx, { action: "remove", id: "task-remove" });
	const confirmations = [];
	ctx.ui.confirm = async (title, message) => { confirmations.push({ title, message }); return true; };
	ctx.ui.input = async () => "created by mistake";

	await commands.get("tl-board").handler("", ctx);

	assert.equal(confirmations.length, 1);
	const ledger = await openLedger(fixture.cwd);
	await assert.rejects(ledger.readTask("task-remove"), { code: "TASK_NOT_FOUND" });
	const removal = (await ledger.history("task-remove")).find((event) => event.event === "removed");
	assert.equal(removal?.actor, "human");
	assert.match(removal?.value ?? "", /created by mistake/);
	assert.deepEqual(notifications.filter(({ message }) => !/Fallback lock/.test(message)).map(({ message }) => message), ["Removed task-remove."]);
});

test("tl-board remove falls back to the default reason when the entered reason is blank", async (t) => {
	const fixture = await createLedgerFixture([{ id: "task-remove", title: "Example task", status: "cancelled" }]);
	t.after(fixture.cleanup);
	const { commands } = registerExtension();
	const { ctx } = makeCommandContext();
	ctx.cwd = fixture.cwd;
	boardSelecting(ctx, { action: "remove", id: "task-remove" });
	ctx.ui.input = async () => "   ";

	await commands.get("tl-board").handler("", ctx);

	const removal = (await (await openLedger(fixture.cwd)).history("task-remove")).find((event) => event.event === "removed");
	assert.match(removal?.value ?? "", /removed from board/);
});

test("tl-board declining a confirmation leaves the cancelled task in place", async (t) => {
	const fixture = await createLedgerFixture([{ id: "task-remove", title: "Example task", status: "cancelled" }]);
	t.after(fixture.cleanup);
	const { commands } = registerExtension();
	const { ctx } = makeCommandContext();
	ctx.cwd = fixture.cwd;
	boardSelecting(ctx, { action: "remove", id: "task-remove" });
	ctx.ui.confirm = async () => false;
	ctx.ui.input = async () => assert.fail("must not ask for a reason after declining");

	await commands.get("tl-board").handler("", ctx);

	assert.equal((await (await openLedger(fixture.cwd)).readTask("task-remove")).status, "cancelled");
});

test("tl-board shows task details inside the modal", async (t) => {
	const fixture = await createLedgerFixture([
		{ id: "task-detail", title: "Example task", description: "task-detail full details" },
	]);
	t.after(fixture.cleanup);
	let rendered = [];
	const { commands } = registerExtension({
		exec: async () => assert.fail("board detail reads must not invoke the CLI"),
	});
	const { ctx, widgets } = makeCommandContext();
	ctx.cwd = fixture.cwd;
	ctx.ui.custom = async (factory, options) => {
		assert.equal(options.overlay, true);
		const component = factory(
			{ requestRender: () => {} },
			{ ...testTheme, bg: (_color, text) => `[bg]${text}` },
			{},
			(result) => {
				ctx.ui.customResult = result;
			},
		);
		component.handleInput("\r");
		for (let attempt = 0; attempt < 20; attempt++) {
			await new Promise((resolve) => setTimeout(resolve, 5));
			rendered = component.render(100);
			if (!rendered.join("\n").includes("Loading task details")) break;
		}
		return ctx.ui.customResult;
	};

	await commands.get("tl-board").handler("", ctx);

	assert.match(rendered.join("\n"), /task-detail full details/);
	assert.match(rendered.join("\n"), /\[bg\]/);
	assert.equal(widgets.has("pi-tl"), false);
});

function toolContext(cwd) {
	return { cwd, sessionManager: { getSessionId: () => "session-7f3a" } };
}

test("tl_create creates tasks sequentially, reports each item, and a retry hint after a mid-batch failure", async (t) => {
	const { tools } = registerExtension({ exec: async (_cmd, args) => assert.fail(`unexpected CLI call: ${args.join(" ")}`) });
	const fixture = await createLedgerFixture();
	t.after(fixture.cleanup);

	const result = await tools.get("tl_create").execute("tool-call", {
		tasks: [
			{ title: "first", priority: "high", tags: ["a"] },
			{ title: "" },
			{ title: "third", depends_on: ["#1"] },
		],
	}, undefined, undefined, toolContext(fixture.cwd));

	const ledger = await openLedger(fixture.cwd);
	const tasks = await ledger.list();
	assert.deepEqual(tasks.map((task) => task.title).sort(), ["first", "third"]);
	const [first, failed, third] = result.details.created;
	assert.match(first, /^task-/);
	assert.equal(failed, undefined);
	assert.equal(third.startsWith("task-"), true);
	const firstTask = await ledger.readTask(first);
	assert.equal(firstTask.priority, "high");
	assert.deepEqual(firstTask.tags, ["a"]);
	assert.equal(firstTask.created_by, "pi:session-7f3a");
	assert.deepEqual((await ledger.readTask(third)).depends_on, [first]);
	assert.equal(result.isError, true);
	const text = result.content[0].text;
	assert.match(text, /Created 2\/3 task\(s\)\./);
	assert.match(text, new RegExp(`#1 first: ${first} created`));
	assert.match(text, /#2 \(empty title\): not created\./);
	assert.match(text, new RegExp(`#3 third: ${third} created, depends on ${first}`));
	assert.match(text, /Retry only the failed or skipped tasks; do not recreate the others\./);
});

test("unsupported ledgers stop triage and task creation with the same recovery guidance", async t => {
	const fixture = createDirectoryFixture();
	t.after(fixture.cleanup);
	makeUnsupportedLedger(fixture.cwd);
	const { tools, commands } = registerExtension({ exec: assert.fail, sendUserMessage: assert.fail });
	const notices = [];
	const ctx = { ...toolContext(fixture.cwd), ui: { notify: (...args) => notices.push(args) } };
	await commands.get("tl-triage").handler("", ctx);
	const result = await tools.get("tl_create").execute("call", { tasks: [{ title: "Do not create" }] }, undefined, undefined, ctx);
	assert.equal(result.isError, true);
	assert.match(notices[0][0], /unsupported ledger.*do not reinitialize/i);
	assert.equal(notices[0][1], "error");
	assert.match(result.content[0].text, /unsupported ledger.*do not reinitialize/i);
	assert.deepEqual(result.details.created, [undefined]);
});

test("agent prompts guide the agent to the ledger tools, not CLI commands", () => {
	const prompts = loadTlModule("pi/context/workflows.ts");
	const texts = [
		...["implement", "refine"].map((action) => prompts.buildTaskWorkflowPrompt("task-a1b", action)),
		prompts.buildTaskWorkflowPrompt("task-a1b", "implement", { claimed: true }),
		prompts.buildCapturePrompt("- fix login"),
		prompts.buildTriagePrompt(),
	];
	for (const text of texts) {
		assert.match(text, /\btl_(task|create|find)\b/);
		assert.doesNotMatch(text, /\btl (list|ready|show|history|claim|note|close|block|pending|cancel|release|refine|create)\b/);
	}
});

test("refine prompt makes the task implementation-ready without editing code or acting unconfirmed", () => {
	const text = loadTlModule("pi/context/workflows.ts").buildTaskWorkflowPrompt("task-a1b", "refine");
	assert.match(text, /^Refine task task-a1b so it is ready to implement/);
	for (const expected of [/tl_task \(history: true\)/, /do not edit them/, /blockers/, /duplicates/, /tl_find/, /acceptance criteria/, /Approach section/, /splitting/, /apply only accepted changes/, /tl_refine/, /tl_create for splits/]) {
		assert.match(text, expected);
	}
	assert.doesNotMatch(text, /tl_claim/);
});
