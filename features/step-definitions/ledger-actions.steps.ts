import { After, Given, Then, When } from "@cucumber/cucumber";
import { openLedger } from "@aholbreich/tl-sdk";
import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import assert from "node:assert/strict";
import taskLedgerExtension from "../../src/index.js";
import { createLedgerFixture } from "../../tests/ledger-fixture.mjs";

const SESSION_ID = "session-7f3a";
const OTHER_ACTOR = "pi:another-session";

const theme = {
	fg: (_color: string, text: string) => text,
	bg: (_color: string, text: string) => text,
	bold: (text: string) => text,
};

type Handler = (event: unknown, ctx: ExtensionContext) => Promise<void>;
type Notification = { message: string; level: string };
type BoardSelection = { action: "cancel" | "remove"; id: string } | undefined;
type WidgetFactory = (tui: { requestRender(): void }, theme: typeof theme) => { render(width: number): string[] };

interface ActionsWorld {
	ledgerActions: {
		cleanup: () => void;
		cwd: string;
		ctx: ExtensionContext;
		started: boolean;
		sessionStart: Handler;
		shortcuts: Map<string, { handler(ctx: ExtensionContext): Promise<void> }>;
		commands: Map<string, { handler(args: string, ctx: ExtensionContext): Promise<void> }>;
		notifications: Notification[];
		confirmations: string[];
		sentMessages: string[];
		cliCalls: string[];
		widget: WidgetFactory | undefined;
		decision: { confirm: boolean; reason: string };
	};
}

async function setUp(world: ActionsWorld, task: { id: string; status?: string }) {
	const fixture = await createLedgerFixture([{ ...task, title: `${task.id} title` }]);
	const state: ActionsWorld["ledgerActions"] = {
		cleanup: fixture.cleanup,
		cwd: fixture.cwd,
		ctx: undefined as unknown as ExtensionContext,
		started: false,
		sessionStart: undefined as unknown as Handler,
		shortcuts: new Map(),
		commands: new Map(),
		notifications: [],
		confirmations: [],
		sentMessages: [],
		cliCalls: [],
		widget: undefined,
		decision: { confirm: true, reason: "" },
	};
	const pi = {
		on: (event: string, handler: Handler) => { if (event === "session_start") state.sessionStart = handler; },
		registerTool: () => {},
		registerCommand: (name: string, command: never) => state.commands.set(name, command),
		registerShortcut: (key: string, shortcut: never) => state.shortcuts.set(key, shortcut),
		sendUserMessage: (message: string) => state.sentMessages.push(message),
		exec: async (command: string, args: string[]) => {
			state.cliCalls.push([command, ...args].join(" "));
			throw new Error("spawn tl ENOENT");
		},
	};
	taskLedgerExtension(pi as unknown as ExtensionAPI);
	state.ctx = {
		cwd: fixture.cwd,
		signal: undefined,
		hasUI: true,
		isIdle: () => true,
		sessionManager: { getSessionId: () => SESSION_ID },
		ui: {
			theme,
			notify: (message: string, level: string) => state.notifications.push({ message, level }),
			setStatus: () => {},
			setWidget: (_key: string, value: unknown) => { state.widget = value as WidgetFactory | undefined; },
			confirm: async (_title: string, message: string) => {
				state.confirmations.push(message);
				return state.decision.confirm;
			},
			input: async () => state.decision.reason,
		},
	} as unknown as ExtensionContext;
	world.ledgerActions = state;
}

function actions(world: ActionsWorld) {
	assert.ok(world.ledgerActions, "expected a ledger fixture");
	return world.ledgerActions;
}

async function showSummary(world: ActionsWorld) {
	const state = actions(world);
	await state.sessionStart({}, state.ctx);
	state.started = true;
}

async function readTask(world: ActionsWorld, id: string) {
	return (await openLedger(actions(world).cwd)).readTask(id);
}

async function chooseOnBoard(world: ActionsWorld, selection: BoardSelection) {
	const state = actions(world);
	let opened = 0;
	(state.ctx.ui as unknown as { custom: () => Promise<BoardSelection> }).custom = async () => opened++ === 0 ? selection : undefined;
	await state.commands.get("tl-board")!.handler("", state.ctx);
}

Given("the ready task {string} exists", async function (this: ActionsWorld, id: string) {
	await setUp(this, { id });
});

Given("the cancelled task {string} exists", async function (this: ActionsWorld, id: string) {
	await setUp(this, { id, status: "cancelled" });
});

Given("the tl CLI is unavailable", function (this: ActionsWorld) {
	assert.deepEqual(actions(this).cliCalls, [], "the unavailable CLI is installed before any action");
});

Given("another actor claims {string} after the summary was shown", async function (this: ActionsWorld, id: string) {
	await showSummary(this);
	await (await openLedger(actions(this).cwd)).claim(id, { actor: OTHER_ACTOR });
});

When("the developer asks the agent to implement the top ready task", async function (this: ActionsWorld) {
	const state = actions(this);
	if (!state.started) await showSummary(this);
	await state.shortcuts.get("alt+i")!.handler(state.ctx);
});

When("the developer cancels {string} with the reason {string}", async function (this: ActionsWorld, id: string, reason: string) {
	actions(this).decision = { confirm: true, reason };
	await chooseOnBoard(this, { action: "cancel", id });
});

When("the developer chooses to remove {string}", async function (this: ActionsWorld, id: string) {
	await chooseOnBoard(this, { action: "remove", id });
});

When("the developer removes {string} with the reason {string}", async function (this: ActionsWorld, id: string, reason: string) {
	actions(this).decision = { confirm: true, reason };
	await chooseOnBoard(this, { action: "remove", id });
});

When("the developer declines removing {string}", async function (this: ActionsWorld, id: string) {
	actions(this).decision = { confirm: false, reason: "" };
	await chooseOnBoard(this, { action: "remove", id });
});

Then("the task {string} is in progress and claimed by {string}", async function (this: ActionsWorld, id: string, actor: string) {
	const task = await readTask(this, id);
	assert.equal(task.status, "in_progress");
	assert.equal(task.claim?.actor, actor);
});

Then("the agent is asked to implement {string} that Pi already claimed", function (this: ActionsWorld, id: string) {
	const { sentMessages } = actions(this);
	assert.equal(sentMessages.length, 1);
	assert.match(sentMessages[0]!, new RegExp(`^Implement task ${id}\\.`));
	assert.ok(sentMessages[0]!.includes(`Pi already claimed ${id} for this session`));
});

Then("the task summary shows {string} as active", function (this: ActionsWorld, id: string) {
	const { widget } = actions(this);
	assert.ok(widget, "expected the task summary to be visible");
	const line = widget({ requestRender() {} }, theme).render(100).find((entry) => entry.includes(id));
	assert.ok(line?.includes("◐"), `expected ${id} in the active section`);
});

Then("the developer is told that {string} is actively claimed by another actor", function (this: ActionsWorld, id: string) {
	const error = actions(this).notifications.find(({ level }) => level === "error");
	assert.ok(error?.message.includes(id));
	assert.match(error.message, /actively claimed by another actor/);
});

Then("the agent receives no request", function (this: ActionsWorld) {
	assert.deepEqual(actions(this).sentMessages, []);
});

Then("the task {string} is cancelled by {string} with the note {string}", async function (this: ActionsWorld, id: string, actor: string, note: string) {
	const task = await readTask(this, id);
	assert.equal(task.status, "cancelled");
	assert.ok(task.notes.some((entry) => entry.actor === actor && entry.message === note));
});

Then("the developer is told to cancel {string} first", function (this: ActionsWorld, id: string) {
	const warning = actions(this).notifications.find(({ level }) => level === "warning");
	assert.ok(warning?.message.includes(id));
	assert.match(warning.message, /Cancel it first/);
});

Then("the developer is not asked to confirm", function (this: ActionsWorld) {
	assert.deepEqual(actions(this).confirmations, []);
});

Then("the developer confirmed removing {string}", function (this: ActionsWorld, id: string) {
	const { confirmations } = actions(this);
	assert.equal(confirmations.length, 1);
	assert.ok(confirmations[0]!.includes(id));
});

Then("the task {string} still exists", async function (this: ActionsWorld, id: string) {
	assert.equal((await readTask(this, id)).id, id);
});

Then("the task {string} no longer exists", async function (this: ActionsWorld, id: string) {
	await assert.rejects(readTask(this, id), { code: "TASK_NOT_FOUND" });
});

Then("the ledger history records {string} removed by {string} with the reason {string}", async function (this: ActionsWorld, id: string, actor: string, reason: string) {
	const events = await (await openLedger(actions(this).cwd)).history(id);
	const removal = events.find((event) => event.event === "removed");
	assert.equal(removal?.actor, actor);
	assert.ok(removal?.value?.includes(reason));
});

After({ tags: "@ledger-actions" }, function (this: ActionsWorld) {
	const state = this.ledgerActions;
	if (!state) return;
	state.cleanup();
	assert.deepEqual(state.cliCalls, [], "ledger actions must not call the tl CLI");
});
