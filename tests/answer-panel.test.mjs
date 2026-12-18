import assert from "node:assert/strict";
import { test } from "node:test";
import { CURSOR_MARKER, stripTerminalSequences, visibleWidth } from "@earendil-works/pi-tui";
import { loadTlModule } from "./helpers.mjs";

const { editTask } = loadTlModule("pi/commands/task-edit-forms.ts");
const theme = { fg: (_, text) => text, bg: (_, text) => text, bold: text => text };
const pending = { question: "Which provider?", requester: "pi:other", requested_at: "2026-01-01T00:00:00Z" };
const task = { id: "task-login", title: "Choose a provider", status: "pending_human", priority: "high", pending };
const release = { ...task, id: "task-release", title: "Release", pending: { ...pending, question: "Ship today?" } };
const audit = { ...task, id: "task-audit", priority: "low", title: "Audit", pending: { ...pending, question: "Which log level?" } };
const previous = "\x1bOR";
const next = "\x1bOS";

async function open({ question = pending.question, body, save, rows = 24, others = [], start = task.id } = {}) {
	const writes = [];
	const notices = [];
	const state = { current: { ...task, body, pending: { ...pending, question } }, others };
	const tasks = () => [state.current, ...state.others];
	const resolved = new Set();
	const ledger = {
		readPendingQuestions: async () => {
			if (state.readError) throw state.readError;
			return tasks().filter(item => item.pending && !resolved.has(item.id));
		},
		readTask: async (_, id) => tasks().find(item => item.id === id),
		changeAs: async (actor, _cwd, id, notify, change) => {
			await change({ resolve: async (target, options) => writes.push({ id: target, ...options }) }, actor);
			const saved = save ? save(notify) : true;
			if (saved) resolved.add(id);
			return saved;
		},
	};
	const tui = { terminal: { rows, columns: 100 }, requestRender() {} };
	const ctx = {
		cwd: "/", sessionManager: { getSessionId: () => "session" },
		ui: {
			notify: (message, level) => notices.push({ message, level }),
			custom(factory, options) {
				state.options = options;
				return new Promise(done => {
					state.panel = factory(tui, theme, {}, done);
					state.panel.focused = true;
				});
			},
		},
	};
	const result = editTask(ledger, ctx, start, "resolve");
	await new Promise(resolve => setImmediate(resolve));
	assert.ok(state.panel);
	const input = data => state.panel.handleInput(data);
	const lines = (width = 80) => state.panel.render(width);
	const text = width => lines(width).map(stripTerminalSequences).join("\n");
	return { state, writes, notices, input, result, lines, text };
}

test("the focused answer panel edits multiple lines and submits once as the developer", async () => {
	const { state, writes, input, result, text, lines } = await open();
	assert.equal(state.options.overlay, true);
	assert.deepEqual(state.options.overlayOptions, { width: 80, anchor: "center" });
	assert.ok(lines().some(line => line.includes(CURSOR_MARKER)));
	assert.match(text(), /\? task-login · Choose a provider/);
	assert.match(text(), /Shift\+Enter/);
	input("Use Keycloak.");
	input("\x1b[13;2u");
	input("Start in staging.");
	assert.match(text(), /Which provider\?[\s\S]*Use Keycloak\..*\n.*Start in staging\./);
	assert.deepEqual(writes, []);
	const saving = input("\r");
	input("\r");
	input("\x1b");
	await saving;
	assert.equal(await result, true);
	assert.deepEqual(writes, [{ id: task.id, actor: "human", message: "Use Keycloak.\nStart in staging." }]);
});

test("a legacy line feed adds a newline and unmodified CSI-u Enter only saves", async () => {
	const { input, result, writes } = await open();
	input("Use Keycloak.");
	input("\n");
	input("Try staging first.");
	assert.deepEqual(writes, []);
	await input("\x1b[13u");
	assert.equal(await result, true);
	assert.equal(writes[0].message, "Use Keycloak.\nTry staging first.");
});

test("the panel shows separate save and resume hints, including the fallback", async () => {
	const { input, text } = await open();
	for (const width of [80, 40, 32, 24]) {
		assert.match(text(width), /Enter save/);
		assert.match(text(width), /Ctrl\+Enter/);
		assert.match(text(width), /F2.*resume/);
	}
	input("\x1b");
});

for (const [label, key] of [
	["Kitty CSI-u", "\x1b[13;5u"], ["Kitty keypad", "\x1b[57414;5u"],
	["xterm modifyOtherKeys", "\x1b[27;5;13~"], ["SS3 F2", "\x1bOQ"], ["CSI F2", "\x1b[12~"],
]) {
	test(`${label} saves once and requests continuation`, async () => {
		const { input, result, writes } = await open();
		input("Use Keycloak");
		const saving = input(key);
		input(key);
		await saving;
		assert.equal(writes.length, 1);
		assert.deepEqual(await result, { resume: task.id });
	});
}

test("single questions have no inbox controls; multiple questions fit even on short screens", async () => {
	const single = await open();
	assert.doesNotMatch(single.text(), /F3|F4|1 of 1|save & next/);
	single.input("\x1b");
	for (const rows of [8, 16, 24]) {
		const { text, lines, input } = await open({ rows, others: [release, audit], start: release.id });
		for (const width of [20, 24, 32, 40, 80]) {
			assert.match(text(width), /F3 ‹ 2 of 3 › F4/);
			assert.ok(lines(width).every(line => visibleWidth(line) <= width));
			assert.ok(lines(width).length <= rows);
		}
		assert.match(text(), /Enter save & next/);
		input("\x1b");
	}
});

test("navigation isolates drafts, carets and context while keeping normal editing keys", async () => {
	const { text, lines, input, result, writes } = await open({ body: "Login details", others: [{ ...release, body: "Release notes" }] });
	input("Use!");
	input("\x1b[D");
	input("\t");
	assert.match(text(), /Login details/);
	await input("\x1b[14~");
	assert.match(text(), /2 of 2[\s\S]*Release notes/);
	assert.doesNotMatch(text(), /Login details|Use!/);
	input("Tomorrow");
	await input("\x1b[13~");
	assert.ok(lines().some(line => line.includes(`Use${CURSOR_MARKER}`)));
	input(" Keycloak");
	assert.match(text(), /Use Keycloak!/);
	assert.doesNotMatch(text(), /Tomorrow/);
	await input("\r");
	assert.match(text(), /Ship today\?[\s\S]*Tomorrow/);
	assert.doesNotMatch(text(), /F3|F4|1 of 1/);
	input("\x1b");
	assert.equal(await result, true);
	assert.deepEqual(writes, [{ id: task.id, actor: "human", message: "Use Keycloak!" }]);
});

test("refresh skips removed questions and starts a fresh draft for a repeated request", async () => {
	const { state, input, text, writes } = await open({ others: [release, audit] });
	input("Old answer");
	state.others = [audit];
	await input(next);
	assert.match(text(), /2 of 2[\s\S]*Which log level/);
	state.current = { ...task, pending: { ...pending, requested_at: "2026-02-02T00:00:00Z" } };
	await input(previous);
	assert.match(text(), /1 of 2[\s\S]*Which provider/);
	assert.doesNotMatch(text(), /Old answer/);
	input("\x1b");
	assert.deepEqual(writes, []);
});

test("even a single question advances to newly pending work after a save", async () => {
	const { state, input, text, result, writes } = await open();
	state.others = [audit];
	input("Keycloak");
	await input("\r");
	assert.match(text(), /Which log level/);
	assert.doesNotMatch(text(), /Keycloak/);
	input("Warnings");
	await input("\r");
	assert.equal(await result, true);
	assert.deepEqual(writes.map(write => write.id), [task.id, audit.id]);
});

test("failed navigation leaves a draft editable but a failed refresh after saving never retries the write", async () => {
	const { state, input, text, result, notices, writes } = await open({ others: [release] });
	input("Use");
	state.readError = new Error("Cannot list tasks");
	await input(next);
	assert.match(text(), /Use[\s\S]*Cannot list tasks/);
	input(" Keycloak");
	await input("\r");
	assert.equal(await result, true);
	assert.deepEqual(writes.map(write => write.message), ["Use Keycloak"]);
	assert.match(notices.at(-1).message, /Could not refresh questions/);
});

test("blank answers are rejected and Escape cancels without a write", async () => {
	const { writes, input, result, text } = await open();
	input("  ");
	await input("\x1b[13u");
	assert.match(text(), /Enter an answer first/);
	input("draft");
	input("\x1b[27u");
	assert.equal(await result, false);
	assert.deepEqual(writes, []);
});

test("a long question scrolls independently of the draft and fits after a resize", async () => {
	const question = Array.from({ length: 40 }, (_, i) => `Choice ${i + 1}: 東京 or Paris?`).join("\n");
	const { lines, input, text } = await open({ question, rows: 16 });
	input("Paris");
	for (const width of [80, 36, 24, 20, 80]) {
		const rendered = lines(width);
		assert.ok(rendered.every(line => visibleWidth(line) <= width));
		assert.ok(rendered.length <= 16);
		assert.match(text(width), /Choice 1:/);
		assert.match(text(width), /PgUp\/PgDn/);
		assert.match(text(width), /Paris/);
	}
	for (let i = 0; i < 40 && !text().includes("Choice 40:"); i++) input("\x1b[6~");
	assert.match(text(), /Choice 40:/);
	assert.doesNotMatch(text(), /Choice 1:/);
	input("\x1b[5~");
	assert.doesNotMatch(text(), /Choice 40:/);
	assert.match(text(), /│ Paris +│/);
	input("\x1b");
});

test("Tab reveals read-only Markdown without moving the answer caret or losing focus", async () => {
	const body = "## Description\nUse **SSO** for `login`.\n\n## Notes\n- Staging uses Keycloak";
	const { input, text, lines, writes, result } = await open({ body });
	input("Use!");
	input("\x1b[D");
	assert.match(text(), /Tab context/);
	assert.doesNotMatch(text(), /Staging/);
	input("\t");
	assert.match(text(), /Which provider\?[\s\S]*Use SSO for login\.[\s\S]*Staging uses Keycloak/);
	assert.match(text(), /Tab hide/);
	assert.ok(lines().some(line => line.includes(`Use${CURSOR_MARKER}`)));
	input(" Keycloak");
	assert.match(text(), /Use Keycloak!/);
	input("\x1b[9u");
	assert.doesNotMatch(text(), /Staging/);
	input(" now");
	await input("\r");
	assert.equal(await result, true);
	assert.equal(writes[0].message, "Use Keycloak now!");
});

test("context paging is separate from the question and fits narrow terminals", async () => {
	const body = Array.from({ length: 45 }, (_, i) => `Decision ${i + 1}: 東京`).join("\n");
	const question = Array.from({ length: 30 }, (_, i) => `Choice ${i + 1}?`).join("\n");
	const { input, lines, text } = await open({ question, body, rows: 16 });
	input("draft");
	text(32);
	input("\x1b[6~");
	const before = text(32);
	const first = before.match(/Choice \d+\?/)[0];
	input("\t");
	assert.match(text(32), /Decision 1:/);
	assert.match(text(32), /PgUp\/PgDn/);
	for (let i = 0; i < 45 && !text(32).includes("Decision 45:"); i++) input("\x1b[6~");
	assert.match(text(32), /Decision 45:/);
	assert.ok(text(32).includes(first));
	input("\x1b[5~");
	assert.doesNotMatch(text(32), /Decision 45:/);
	for (const width of [20, 24, 32, 80]) {
		const rendered = lines(width);
		assert.ok(rendered.length <= 16);
		assert.ok(rendered.every(line => visibleWidth(line) <= width));
		assert.match(text(width), /draft/);
		assert.match(text(width), /Tab/);
	}
	input("\t");
	assert.equal(text(32), before);
	input("\x1b");
});

test("missing context on a short screen leaves the editor usable", async () => {
	const { input, text, lines, result, writes } = await open({ rows: 8 });
	input("draft");
	input("\t");
	assert.match(text(24), /No description or notes/);
	assert.match(text(24), /F2 resume/);
	assert.match(text(24), /Which provider\?/);
	assert.ok(lines(24).length <= 8);
	assert.ok(lines(24).some(line => line.includes(CURSOR_MARKER)));
	input(" intact");
	await input("\r");
	assert.equal(await result, true);
	assert.equal(writes[0].message, "draft intact");
});

test("a short terminal keeps the question and active line visible in a long draft", async () => {
	const { lines, input, text } = await open({ rows: 8 });
	for (let i = 0; i < 10; i++) {
		input(`Line ${i}`);
		input("\x1b[13;2u");
	}
	input("Last line");
	assert.ok(lines(30).length <= 8);
	assert.ok(lines(30).some(line => line.includes(CURSOR_MARKER)));
	assert.match(text(30), /Which provider\?[\s\S]*Last line/);
	input("\x1b");
});

for (const [label, current] of [
	["already answered", { ...task, status: "open", pending: undefined }],
	["replaced", { ...task, pending: { ...pending, question: "Which region?" } }],
	["asked again", { ...task, pending: { ...pending, requested_at: "2026-02-01T00:00:00Z" } }],
]) {
	test(`a question that was ${label} cannot receive the old draft`, async () => {
		const { state, input, writes, text } = await open();
		input("Use Keycloak");
		state.current = current;
		await input("\r");
		assert.deepEqual(writes, []);
		assert.match(text(), /Question changed|No longer awaiting/);
		assert.match(text(), /Use Keycloak/);
		input("\x1b");
	});
}

test("a failed save retains the editable answer for a retry", async () => {
	let busy = true;
	const { input, text, result, writes } = await open({ save(notify) {
		if (busy) notify("Ledger busy", "error");
		return !busy;
	} });
	input("Try staging");
	await input("\x1b[13;5u");
	assert.match(text(), /Try staging[\s\S]*Ledger busy/);
	busy = false;
	input(" first");
	await input("\r");
	assert.equal(await result, true);
	assert.deepEqual(writes.map(write => write.message), ["Try staging", "Try staging first"]);
});
