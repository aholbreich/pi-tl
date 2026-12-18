import { After, Given, Then, When, type DataTable } from "@cucumber/cucumber";
import { openLedger } from "@aholbreich/tl-sdk";
import { Editor, TuiMainScreen, stripTerminalSequences, visibleWidth, type Terminal } from "@earendil-works/pi-tui";
import { getSelectListTheme, type ExtensionAPI, type ExtensionContext } from "@earendil-works/pi-coding-agent";
import assert from "node:assert/strict";
import taskLedgerExtension from "../../src/index.js";
import { createLedgerFixture, recordFixtureEvent } from "../../tests/ledger-fixture.mjs";
import { sessionManager } from "../support/agent-fixture.js";

const OTHER_ACTOR = "pi:another-session";
const CTRL_ENTER = "\x1b[13;5u";

const theme = {
	fg: (_color: string, text: string) => text,
	bg: (_color: string, text: string) => text,
	bold: (text: string) => text,
};

type Handler = (event: unknown, ctx: ExtensionContext) => Promise<void>;
type Notification = { message: string; level: string };
type BoardSelection = { action: "cancel" | "remove" | "edit" | "edit-body" | "edit-metadata" | "edit-raw" | "implement"; id: string } | undefined;
type BoardFactory = (tui: { requestRender(): void; terminal?: { rows: number; columns: number } }, theme: unknown, keys: unknown, done: (result: unknown) => void) => { render(width: number): string[]; handleInput(data: string): void };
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
		answerPanel?: string;
		answerKey?: string;
		inbox?: Record<string, string>[];
		boardReopened?: boolean;
		boardKeys?: string[];
		beforeAnswer?: string;
		afterAnswer?: string;
		sendError?: Error;
		delivery?: string;
		mainEditor?: Editor;
		footer?: string;
		menus: Array<{ title: string; options: string[] }>;
		editor: { prefilled: string[]; text: string | undefined; texts: string[]; rewrites: Array<(prefill: string) => string> };
	};
}

type FixtureTask = { id: string; status?: string; priority?: string; question?: string; tags?: string[]; depends_on?: string[] };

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
		on: (event: string, handler: Handler) => {
			if (event === "session_start") state.sessionStart = handler;
			if (event === "session_shutdown") state.cleanup = () => { void handler({}, state.ctx); fixture.cleanup(); };
		},
		registerTool: () => {},
		registerCommand: (name: string, command: never) => state.commands.set(name, command),
		registerShortcut: (key: string, shortcut: never) => state.shortcuts.set(key, shortcut),
		sendUserMessage: (message: string, options?: { deliverAs: string }) => {
			if (state.sendError) throw state.sendError;
			state.delivery = options?.deliverAs ?? "immediate";
			state.sentMessages.push(message);
		},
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
			setStatus: (_key: string, text: string) => { state.footer = text; },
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

Given("the task {string} awaits {string} and depends on unfinished {string}", async function (this: ActionsWorld, id: string, question: string, dependency: string) {
	await setUp(this, { id: dependency }, { id, status: "pending_human", question, depends_on: [dependency] });
});

Given("the agent is busy", function (this: ActionsWorld) {
	actions(this).ctx.isIdle = () => false;
});

Given("Pi cannot send requests to the agent", function (this: ActionsWorld) {
	actions(this).sendError = new Error("Session unavailable");
});

Given("the following tasks need answers:", async function (this: ActionsWorld, table: DataTable) {
	await setUp(this, ...table.hashes().map(({ id, priority, question }) => ({ id, priority, question, status: "pending_human" })));
});

Given("the task {string} has a supporting note {string}", async function (this: ActionsWorld, id: string, message: string) {
	await (await openLedger(actions(this).cwd)).appendNote(id, { actor: OTHER_ACTOR, message });
});

Given("the developer is drafting {string} in Pi", async function (this: ActionsWorld, draft: string) {
	await showSummary(this);
	const state = actions(this);
	const tui = new TuiMainScreen({ columns: 100, rows: 24, hideCursor() {} } as Terminal);
	tui.requestRender = () => {};
	const editor = new Editor(tui, { borderColor: text => text, selectList: getSelectListTheme() });
	editor.setText(draft);
	tui.addChild(editor);
	tui.setFocus(editor);
	state.mainEditor = editor;
	state.ctx.ui.getEditorText = () => editor.getText();
	state.ctx.ui.setEditorText = text => editor.setText(text);
	state.ctx.ui.custom = async (factory, options) => {
		assert.equal(options?.overlay, true);
		assert.equal(state.answerPanel, undefined, "expected just the answer panel");
		const results: unknown[] = [];
		const panel = await factory(tui, state.ctx.ui.theme, {} as never, value => results.push(value));
		const layout = options.overlayOptions;
		const handle = tui.showOverlay(panel, typeof layout === "function" ? layout() : layout);
		assert.equal(editor.focused, false);
		if (state.inbox) await workThroughInbox(state, panel, results);
		else {
			for (const char of state.decision.reason) panel.handleInput!(char);
			state.answerPanel = panel.render(80).map(stripTerminalSequences).join("\n");
			await panel.handleInput!(state.decision.confirm ? state.answerKey ?? "\r" : "\x1b");
		}
		assert.equal(results.length, 1, "the answer panel should close");
		handle.hide();
		return results[0] as never;
	};
});

Given("the developer hides the task summary", async function (this: ActionsWorld) {
	const state = actions(this);
	await state.shortcuts.get("alt+t")!.handler(state.ctx);
});

const inboxKeys: Record<string, string> = { F3: "\x1bOR", F4: "\x1bOS", Enter: "\r", "Ctrl+Enter": CTRL_ENTER, Esc: "\x1b" };

async function workThroughInbox(state: ActionsWorld["ledgerActions"], panel: { render(width: number): string[]; handleInput?(data: string): void }, results: unknown[]) {
	for (const row of state.inbox!) {
		assert.equal(results.length, 0, "the inbox should still be open");
		const view = panel.render(80).map(stripTerminalSequences).join("\n");
		state.answerPanel ??= view;
		assert.ok(view.includes(row.question!), view);
		if (row.draft) assert.ok(view.includes(row.draft), view);
		for (const char of row.type ?? "") panel.handleInput!(char);
		const other = row["answered elsewhere"];
		if (other) await (await openLedger(state.cwd)).resolve(other, { actor: OTHER_ACTOR, message: "Already decided" });
		const key = inboxKeys[row.key!];
		assert.ok(key, `unknown inbox key ${row.key}`);
		await panel.handleInput!(key);
	}
	assert.equal(results.length, 1, "the inbox should close");
}

When("the developer opens the inbox from the {word} and works through these questions:", async function (this: ActionsWorld, origin: string, table: DataTable) {
	const state = actions(this);
	state.inbox = table.hashes();
	if (origin === "editor") await state.shortcuts.get("alt+a")!.handler(state.ctx);
	else {
		assert.equal(origin, "board");
		await selectedQuestion(this, 140, "a");
		if (state.sentMessages.length) assert.equal(state.afterAnswer, undefined, "handoff should leave the board closed");
	}
});

When(/^the developer uses Alt\+A to answer "([^"]+)" with (Ctrl\+Enter|F2)$/, async function (this: ActionsWorld, text: string, key: string) {
	const state = actions(this);
	state.decision.reason = text;
	state.answerKey = key === "F2" ? "\x1bOQ" : CTRL_ENTER;
	await state.shortcuts.get("alt+a")!.handler(state.ctx);
});

When("the developer uses Alt+A and reveals the task context with Tab while answering {string}", async function (this: ActionsWorld, text: string) {
	const state = actions(this);
	state.decision.reason = `${text}\t`;
	await state.shortcuts.get("alt+a")!.handler(state.ctx);
});

When("the developer opens the question with Alt+A and presses Esc", async function (this: ActionsWorld) {
	const state = actions(this);
	state.decision.confirm = false;
	await state.shortcuts.get("alt+a")!.handler(state.ctx);
});

Then("the answer panel showed {string}", function (this: ActionsWorld, question: string) {
	assert.ok(actions(this).answerPanel?.includes(question));
});

Then("the task summary offers the answer shortcut for {string}", function (this: ActionsWorld, id: string) {
	const lines = actions(this).widget!({ requestRender() {} }, theme).render(100);
	assert.ok(lines.some(line => line.startsWith(`? ${id} `) && line.endsWith("a answer")), lines.join("\n"));
});

Then("the footer status counts one pending question", function (this: ActionsWorld) {
	assert.match(actions(this).footer ?? "", /\?1\b/);
});

Then("the task summary remains hidden", function (this: ActionsWorld) {
	assert.equal(actions(this).widget, undefined);
});

Then("the developer returns to the draft {string}", function (this: ActionsWorld, text: string) {
	const editor = actions(this).mainEditor!;
	assert.equal(editor.focused, true);
	assert.equal(editor.getText(), text);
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

When("the developer answers {string} for {string} on the board", async function (this: ActionsWorld, answer: string, _id: string) {
	actions(this).decision.choices = ["Answer"];
	await answerOnBoard(this, answer, { key: "o" });
});

/** Open the board, open the details of the only task, press `key` there and let the board command act on the selection. */
async function pressInDetails(world: ActionsWorld, key: string, answer?: (factory: BoardFactory) => Promise<unknown>) {
	const state = actions(world);
	let opened = 0;
	(state.ctx.ui as unknown as { custom: (factory: BoardFactory) => Promise<unknown> }).custom = async (factory) => {
		if (opened++) {
			state.boardReopened = opened > 2;
			return opened === 2 ? answer?.(factory) : undefined;
		}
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

async function answerOnBoard(world: ActionsWorld, text: string, options: {
	key?: string; columns?: number; cancel?: boolean; beforeSave?: () => Promise<void>;
} = {}) {
	const columns = options.columns ?? 80;
	await pressInDetails(world, options.key ?? "a", async factory => {
		let result: unknown;
		const panel = factory({ requestRender() {}, terminal: { columns, rows: 24 } }, theme, {}, value => { result = value; });
		for (const char of text) panel.handleInput(char);
		await options.beforeSave?.();
		if (!options.cancel) await panel.handleInput(actions(world).answerKey ?? "\r");
		if (result === undefined) {
			const lines = panel.render(columns);
			assert.ok(lines.every(line => visibleWidth(line) <= columns));
			actions(world).answerPanel = lines.map(stripTerminalSequences).join("\n");
			panel.handleInput("\x1b");
		}
		assert.notEqual(result, undefined);
		return result;
	});
}

When("the developer answers {string} for {string} from its details on the board", async function (this: ActionsWorld, answer: string, _id: string) {
	await answerOnBoard(this, answer);
});

/** Drive the real board, answer panel and refreshed board in command order. */
async function selectedQuestion(world: ActionsWorld, columns: number, answerKey?: string) {
	const state = actions(world);
	const terminal = { columns, rows: 40 };
	let opened = 0;
	state.ctx.ui.custom = async (factory, options) => {
		const index = opened++;
		const results: unknown[] = [];
		const panel = await factory({ terminal, requestRender() {} } as never, state.ctx.ui.theme, {} as never, value => results.push(value));
		const snapshot = async () => {
			const width = Math.min(columns, Number(options?.overlayOptions?.width));
			for (let i = 0; i < 50 && panel.render(width).join(" ").includes("Loading task details"); i++) {
				await new Promise(resolve => setTimeout(resolve, 5));
			}
			const lines = panel.render(width);
			assert.ok(lines.every(line => visibleWidth(line) <= width));
			return lines.map(stripTerminalSequences).join("\n");
		};
		if (index === 0) {
			for (const key of state.boardKeys ?? ["\x1b[B"]) panel.handleInput!(key);
			state.beforeAnswer = await snapshot();
			if (!answerKey) return undefined as never;
			panel.handleInput!(answerKey);
			assert.equal(results.length, 1, "expected the selected question to open");
		} else if (index === 1) {
			state.answerPanel = await snapshot();
			if (state.inbox) await workThroughInbox(state, panel, results);
			else await panel.handleInput!("\x1b");
		} else {
			state.afterAnswer = await snapshot();
		}
		return results[0] as never;
	};
	await state.commands.get("tl-board")!.handler("", state.ctx);
}

When("the developer moves down one task on the board at {int} columns", async function (this: ActionsWorld, columns: number) {
	await selectedQuestion(this, columns);
});

Then("the board previews only {string} with the {string} hint", function (this: ActionsWorld, question: string, hint: string) {
	const lines = actions(this).beforeAnswer!.split("\n");
	const previews = lines.filter(line => line.includes(`  ${hint}`));
	assert.equal(previews.length, 1);
	const prefix = previews[0]!.split(`  ${hint}`)[0]!.replace(/^│ +/, "").replace(/…$/, "");
	assert.ok(prefix.length > 0 && question.startsWith(prefix), previews[0]);
	assert.ok(!lines.some(line => line.includes("Use SSO?")));
});

When("the developer selects the second task in the board list", function (this: ActionsWorld) {
	actions(this).boardKeys = ["j"];
});

When("the developer selects the second task in the {word} on the compact board showing all tasks", function (this: ActionsWorld, view: string) {
	actions(this).boardKeys = ["w", "f", "j", ...(view === "details" ? ["\r", "h"] : [])];
});

When("the developer opens the selected question with Alt+A and presses Esc", async function (this: ActionsWorld) {
	await selectedQuestion(this, 140, "\x1b[97;3u");
});

Then("the board returns to the same {word} for {string}", function (this: ActionsWorld, view: string, id: string) {
	const { beforeAnswer, afterAnswer } = actions(this);
	assert.ok(beforeAnswer?.includes(`Board - ${id}`));
	assert.ok(beforeAnswer.includes("w Compact"));
	assert.ok(beforeAnswer.includes(view === "details" ? "esc/b back" : "f focused"));
	assert.equal(afterAnswer, beforeAnswer);
});

Then("the board selects {string} as ready", function (this: ActionsWorld, id: string) {
	const { afterAnswer } = actions(this);
	assert.ok(afterAnswer?.includes(`▸ ○ ${id}`), afterAnswer);
	assert.ok(!afterAnswer.includes("Which log level?"));
});

When("the developer answers {string} with Ctrl+Enter from the board", async function (this: ActionsWorld, answer: string) {
	actions(this).answerKey = CTRL_ENTER;
	await answerOnBoard(this, answer);
});

Then("the board stays closed", function (this: ActionsWorld) {
	assert.equal(actions(this).boardReopened, false);
});

Then("the agent is asked to read the history and latest answer before continuing {string}", function (this: ActionsWorld, id: string) {
	const { sentMessages, delivery, ctx } = actions(this);
	assert.equal(sentMessages.length, 1);
	assert.ok(sentMessages[0]!.includes(`Pi already claimed ${id} for this session`));
	assert.match(sentMessages[0]!, /tl_task \(history: true\).*latest answer.*before continuing/i);
	if (ctx.isIdle()) assert.equal(delivery, "immediate");
});

Then("Pi queues the request as a follow-up", function (this: ActionsWorld) {
	assert.equal(actions(this).delivery, "followUp");
});

Then("the task {string} has exactly one answer {string}", async function (this: ActionsWorld, id: string, text: string) {
	const answers = (await readTask(this, id)).notes.filter(note => note.kind === "resolved");
	assert.deepEqual(answers.map(note => note.message), [text]);
});

Then("the developer is told the answer was saved but unfinished dependencies prevented continuation", function (this: ActionsWorld) {
	assert.match(actions(this).notifications.at(-1)!.message, /answer saved.*cannot claim.*unfinished dependencies/i);
});

Then("the developer is told the answer was saved but Pi could not send the request", function (this: ActionsWorld) {
	assert.match(actions(this).notifications.at(-1)!.message, /answer saved.*claimed.*could not send.*session unavailable/i);
});

When("the developer drafts {string} in the answer panel at {int} columns", async function (this: ActionsWorld, text: string, columns: number) {
	await answerOnBoard(this, text, { columns, cancel: true });
});

When("the developer cancels the draft answer {string}", async function (this: ActionsWorld, text: string) {
	await answerOnBoard(this, text, { cancel: true });
});

When("the developer submits {string} with Ctrl+Enter after {string} changes its question to {string}", async function (this: ActionsWorld, text: string, id: string, question: string) {
	actions(this).answerKey = CTRL_ENTER;
	await answerOnBoard(this, text, { beforeSave: async () => {
		const ledger = await openLedger(actions(this).cwd);
		await ledger.resolve(id, { actor: OTHER_ACTOR, message: "Use Okta" });
		await ledger.ask(id, { actor: OTHER_ACTOR, question });
	} });
});

Then("the answer panel shows the full question {string}", function (this: ActionsWorld, question: string) {
	assert.ok(actions(this).answerPanel?.replace(/[│\s]+/g, " ").includes(question));
});

Then("the answer panel shows the draft {string}", function (this: ActionsWorld, draft: string) {
	assert.ok(actions(this).answerPanel?.includes(draft));
});

Then("the task {string} still awaits {string}", async function (this: ActionsWorld, id: string, question: string) {
	const task = await readTask(this, id);
	assert.equal(task.status, "pending_human");
	assert.equal(task.pending?.question, question);
});

Then("the task {string} has no answer notes", async function (this: ActionsWorld, id: string) {
	assert.ok(!(await readTask(this, id)).notes.some(note => note.kind === "resolved"));
});

Then("the answer panel warns that the question changed", function (this: ActionsWorld) {
	assert.match(actions(this).answerPanel ?? "", /question changed/i);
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
