import { After, Given, Then, When, type DataTable } from "@cucumber/cucumber";
import { openLedger } from "@aholbreich/tl-sdk";
import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import assert from "node:assert/strict";
import taskLedgerExtension from "../../src/index.js";
import { createLedgerFixture, recordFixtureEvent } from "../../tests/ledger-fixture.mjs";
import { sessionManager } from "../support/agent-fixture.js";

const OTHER_ACTOR = "pi:another-session";

const theme = {
	fg: (_color: string, text: string) => text,
	bg: (_color: string, text: string) => text,
	bold: (text: string) => text,
};

type Handler = (event: unknown, ctx: ExtensionContext) => Promise<void>;
type Notification = { message: string; level: string };
type BoardSelection = { action: "cancel" | "remove" | "edit" | "edit-body" | "edit-metadata" | "edit-raw" | "implement"; id: string } | undefined;
type BoardFactory = (tui: { requestRender(): void }, theme: unknown, keys: unknown, done: (result: unknown) => void) => { render(width: number): string[]; handleInput(data: string): void };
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
		widget: WidgetFactory | undefined;
		decision: { confirm: boolean; reason: string; choices: string[] };
		details: string;
		menus: Array<{ title: string; options: string[] }>;
		editor: { prefilled: string[]; text: string | undefined; texts: string[]; rewrites: Array<(prefill: string) => string> };
	};
}

type FixtureTask = { id: string; status?: string; question?: string; tags?: string[]; depends_on?: string[] };

async function setUp(world: ActionsWorld, ...tasks: FixtureTask[]) {
	const fixture = await createLedgerFixture(tasks.map((task) => ({ ...task, title: `${task.id} title` })));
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
		widget: undefined,
		decision: { confirm: true, reason: "", choices: [] },
		details: "",
		menus: [],
		editor: { prefilled: [], text: undefined, texts: [], rewrites: [] },
	};
	const pi = {
		on: (event: string, handler: Handler) => { if (event === "session_start") state.sessionStart = handler; },
		registerTool: () => {},
		registerCommand: (name: string, command: never) => state.commands.set(name, command),
		registerShortcut: (key: string, shortcut: never) => state.shortcuts.set(key, shortcut),
		sendUserMessage: (message: string) => state.sentMessages.push(message),
	};
	taskLedgerExtension(pi as unknown as ExtensionAPI);
	state.ctx = {
		cwd: fixture.cwd,
		signal: undefined,
		hasUI: true,
		isIdle: () => true,
		sessionManager,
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
			editor: async (_title: string, prefill: string) => {
				state.editor.prefilled.push(prefill);
				const rewrite = state.editor.rewrites.shift();
				if (rewrite) return rewrite(prefill);
				return state.editor.texts.length ? state.editor.texts.shift() : state.editor.text;
			},
			// Each select answers with the next scripted choice; menus list the edits on offer.
			select: async (title: string, options: string[]) => {
				state.menus.push({ title, options });
				const wanted = state.decision.choices.shift();
				return options.find((option) => wanted !== undefined && option.startsWith(wanted));
			},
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

Given("the ready task {string} tagged {string} exists", async function (this: ActionsWorld, id: string, tags: string) {
	await setUp(this, { id, tags: tags.split(", ") });
});

Given("the ready tasks {string} and {string} exist, and {string} depends on {string}", async function (this: ActionsWorld, first: string, second: string, dependent: string, target: string) {
	await setUp(this, ...[first, second].map((id) => ({ id, ...(id === dependent ? { depends_on: [target] } : {}) })));
});

Given("the cancelled task {string} exists", async function (this: ActionsWorld, id: string) {
	await setUp(this, { id, status: "cancelled" });
});

Given("the task {string} is waiting for the answer to {string}", async function (this: ActionsWorld, id: string, question: string) {
	await setUp(this, { id, status: "pending_human", question });
});

Given("the task {string} is claimed by {string}", async function (this: ActionsWorld, id: string, actor: string) {
	await setUp(this, { id });
	await (await openLedger(actions(this).cwd)).claim(id, { actor });
});

Given("{string} has a recorded {string} event", function (this: ActionsWorld, id: string, event: string) {
	// Fixture task files carry no history, so record the event a real ledger would hold.
	recordFixtureEvent(actions(this).cwd, id, event);
});

Given("another actor claims {string} after the task summary was shown", async function (this: ActionsWorld, id: string) {
	await showSummary(this);
	await (await openLedger(actions(this).cwd)).claim(id, { actor: OTHER_ACTOR });
});

When("the developer asks the agent to implement the top ready task", async function (this: ActionsWorld) {
	const state = actions(this);
	if (!state.started) await showSummary(this);
	await state.shortcuts.get("alt+i")!.handler(state.ctx);
});

When("the developer asks the agent to implement {string} from the board", async function (this: ActionsWorld, id: string) {
	await chooseOnBoard(this, { action: "implement", id });
});

async function editOnBoard(world: ActionsWorld, id: string, decision: Partial<ActionsWorld["ledgerActions"]["decision"]>) {
	actions(world).decision = { confirm: true, reason: "", choices: [], ...decision };
	await chooseOnBoard(world, { action: "edit", id });
}

When("the developer answers {string} for {string} on the board", async function (this: ActionsWorld, answer: string, id: string) {
	await editOnBoard(this, id, { choices: ["Answer"], reason: answer });
});

/** Open the board, open the details of the only task, press `key` there and let the board command act on the selection. */
async function pressInDetails(world: ActionsWorld, key: string) {
	const state = actions(world);
	let opened = 0;
	(state.ctx.ui as unknown as { custom: (factory: BoardFactory) => Promise<unknown> }).custom = async (factory) => {
		if (opened++) return undefined;
		let selection: unknown;
		const board = factory({ requestRender() {} }, theme, {}, (result) => { selection = result; });
		board.handleInput("\r");
		for (let attempt = 0; attempt < 50 && board.render(100).join("\n").includes("Loading task details"); attempt++) {
			await new Promise((resolve) => setTimeout(resolve, 5));
		}
		board.handleInput(key);
		return selection;
	};
	await state.commands.get("tl-board")!.handler("", state.ctx);
}

When("the developer answers {string} for {string} from its details on the board", async function (this: ActionsWorld, answer: string, _id: string) {
	actions(this).decision = { confirm: true, reason: answer, choices: [] };
	await pressInDetails(this, "a");
});

When("the developer edits the body of {string} to {string} from its details on the board", async function (this: ActionsWorld, _id: string, body: string) {
	actions(this).editor.text = body;
	await pressInDetails(this, "e");
});

When("the developer leaves the body editor of {string} empty-handed", async function (this: ActionsWorld, _id: string) {
	await pressInDetails(this, "e");
});

When("the developer sets the {word} of {string} to {string} in the metadata form", async function (this: ActionsWorld, field: string, _id: string, text: string) {
	const state = actions(this);
	state.decision = { confirm: true, reason: "", choices: [field[0]!.toUpperCase() + field.slice(1)] };
	state.editor.texts = [text];
	await pressInDetails(this, "m");
});

When("the developer edits {string} as a raw document with these replacements:", async function (this: ActionsWorld, _id: string, table: DataTable) {
	const replacements = table.hashes() as Array<{ from: string; to: string }>;
	actions(this).editor.rewrites = [(prefill) => replacements.reduce((text, { from, to }) => text.replace(from, to), prefill)];
	await pressInDetails(this, "E");
});

When("the developer opens the edit menu of {string} on the board", async function (this: ActionsWorld, id: string) {
	await editOnBoard(this, id, {});
});

When("the developer closes {string} on the board", async function (this: ActionsWorld, id: string) {
	await editOnBoard(this, id, { choices: ["Close as done"] });
});

When("the developer sets the priority of {string} to {string} on the board", async function (this: ActionsWorld, id: string, priority: string) {
	await editOnBoard(this, id, { choices: ["Change priority", priority] });
});

When("the developer adds the note {string} to {string} on the board", async function (this: ActionsWorld, note: string, id: string) {
	await editOnBoard(this, id, { choices: ["Add note"], reason: note });
});

async function openDetailsOnBoard(world: ActionsWorld, id: string, extraKeys = "") {
	const state = actions(world);
	(state.ctx.ui as unknown as { custom: (factory: BoardFactory) => Promise<undefined> }).custom = async (factory) => {
		const board = factory({ requestRender() {} }, theme, {}, () => {});
		board.handleInput("\r");
		for (let attempt = 0; attempt < 50; attempt++) {
			state.details = board.render(100).join("\n");
			if (!state.details.includes("Loading task details")) break;
			await new Promise((resolve) => setTimeout(resolve, 5));
		}
		for (const key of extraKeys) board.handleInput(key);
		state.details = board.render(100).join("\n");
		return undefined;
	};
	await state.commands.get("tl-board")!.handler("", state.ctx);
	assert.ok(state.details.includes(id));
}

When("the developer opens the details of {string} on the board", async function (this: ActionsWorld, id: string) {
	await openDetailsOnBoard(this, id);
});

When("the developer opens the details of {string} and shows the history on the board", async function (this: ActionsWorld, id: string) {
	await openDetailsOnBoard(this, id, "h");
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
	assert.match(sentMessages[0]!, new RegExp(`^Implement or do task ${id}\\.`));
	assert.ok(sentMessages[0]!.includes(`Pi already claimed ${id} for this session`));
});

Then("the task summary shows {string} as this session's work", function (this: ActionsWorld, id: string) {
	const { widget } = actions(this);
	assert.ok(widget, "expected the task summary to be visible");
	const line = widget({ requestRender() {} }, theme).render(100).find((entry) => entry.includes(id));
	assert.match(line ?? "", new RegExp(`^now: +${id} `), `expected ${id} on the now: row`);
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
	assert.ok(confirmations[0]!.startsWith(`Remove ${id}?`), confirmations[0]);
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

Then("the developer was not shown the edit menu", function (this: ActionsWorld) {
	assert.deepEqual(actions(this).menus, []);
});

Then("the task {string} is open again", async function (this: ActionsWorld, id: string) {
	const task = await readTask(this, id);
	assert.equal(task.status, "open");
	assert.equal(task.pending, undefined);
});

Then("the task {string} has the note {string} by {string}", async function (this: ActionsWorld, id: string, note: string, actor: string) {
	const task = await readTask(this, id);
	assert.ok(task.notes.some((entry) => entry.actor === actor && entry.message === note), JSON.stringify(task.notes));
});

Then("the developer confirmed closing {string}", function (this: ActionsWorld, id: string) {
	const { confirmations } = actions(this);
	assert.equal(confirmations.length, 1);
	assert.equal(confirmations[0], `Close ${id} as done?`);
});

Then("the task {string} is done", async function (this: ActionsWorld, id: string) {
	assert.equal((await readTask(this, id)).status, "done");
});

Then("the board does not offer to close {string}", function (this: ActionsWorld, id: string) {
	const [menu] = actions(this).menus;
	assert.ok(menu?.title.includes(id), "the edit menu was shown");
	assert.ok(menu.options.length > 0, "other edits stay available");
	assert.ok(!menu.options.some((option) => option.startsWith("Close")), JSON.stringify(menu.options));
});

Then("the board explains that {string} is claimed by {string}", function (this: ActionsWorld, id: string, actor: string) {
	const [menu] = actions(this).menus;
	assert.match(menu!.title, new RegExp(`${id} is claimed by ${actor} until \\S+`));
});

Then("the task {string} is still in progress", async function (this: ActionsWorld, id: string) {
	assert.equal((await readTask(this, id)).status, "in_progress");
});

Then("the editor was opened with the body {string}", function (this: ActionsWorld, body: string) {
	assert.deepEqual(actions(this).editor.prefilled, [body]);
});

Then("the task {string} has the description {string}", async function (this: ActionsWorld, id: string, description: string) {
	assert.equal((await readTask(this, id)).description, description);
});

Then("the task {string} has the title {string}", async function (this: ActionsWorld, id: string, title: string) {
	assert.equal((await readTask(this, id)).title, title);
});

Then("the editor was reopened with {string}", function (this: ActionsWorld, text: string) {
	const { prefilled } = actions(this).editor;
	assert.equal(prefilled.length, 2, "expected the editor to open twice");
	assert.ok(prefilled[1]!.includes(text), prefilled[1]);
});

Then("the task {string} has the tags {string}", async function (this: ActionsWorld, id: string, tags: string) {
	assert.deepEqual([...(await readTask(this, id)).tags].sort(), tags.split(", ").sort());
});

Then("the task {string} has no dependencies", async function (this: ActionsWorld, id: string) {
	assert.deepEqual((await readTask(this, id)).depends_on ?? [], []);
});

Then("the developer is told {string}", function (this: ActionsWorld, message: string) {
	assert.ok(actions(this).notifications.some((entry) => entry.message === message), JSON.stringify(actions(this).notifications));
});

Then("the developer is told an error starting with {string}", function (this: ActionsWorld, start: string) {
	assert.ok(actions(this).notifications.some((entry) => entry.level === "error" && entry.message.startsWith(start)), JSON.stringify(actions(this).notifications));
});

Then("the task {string} has priority {string}", async function (this: ActionsWorld, id: string, priority: string) {
	assert.equal((await readTask(this, id)).priority, priority);
});

Then("the ledger history records {string} closed by {string}", async function (this: ActionsWorld, id: string, actor: string) {
	const events = await (await openLedger(actions(this).cwd)).history(id);
	assert.equal(events.find((event) => event.event === "closed")?.actor, actor);
});

Then("the details show the {string} event of {string}", function (this: ActionsWorld, event: string, id: string) {
	const { details } = actions(this);
	assert.match(details, /History/);
	assert.match(details, new RegExp(`${event} by test-suite`));
	assert.ok(details.includes(id));
});

After({ tags: "@ledger-actions" }, function (this: ActionsWorld) {
	const state = this.ledgerActions;
	if (!state) return;
	state.cleanup();
});
