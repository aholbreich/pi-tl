import assert from "node:assert/strict";
import { test } from "node:test";
import { visibleWidth } from "@earendil-works/pi-tui";
import { loadTlModule } from "./helpers.mjs";

function loadOverlay() { return loadTlModule("pi/overlay/view.ts"); }
const ALT = loadTlModule("pi/shared/keys.ts").altPrefix();

const theme = {
	fg: (_c, t) => t,
	bg: (_c, t) => t,
	bold: (t) => t,
};

function task(id, title, priority = "medium", tags = []) {
	return { id, title, status: "open", priority, tags };
}

function pending(id, question = "Which provider?") {
	return { id, title: "Choose a login provider", status: "pending_human", pending: { question } };
}

function render(snapshot, width = 80) {
	const { renderOverlayLines } = loadOverlay();
	return renderOverlayLines(snapshot, theme, width);
}

const EMPTY = { ready: [], inProgress: [], blocked: [], pendingHuman: [], stale: [] };

// ---------------------------------------------------------------------------
// Status formatting
// ---------------------------------------------------------------------------

test("formats status counts in shortcut-first order", () => {
	const { overlayStatus } = loadOverlay();
	const markedTheme = { ...theme, fg: (color, text) => `<${color}>${text}</${color}>` };
	const status = overlayStatus({
		ready: [task("r1", "Ready")],
		inProgress: [task("a1", "Active")],
		blocked: [task("b1", "Blocked")],
		pendingHuman: [task("p1", "Pending")],
		stale: [task("s1", "Stale")],
	}, markedTheme);
	assert.equal(
		status,
		`<success>tasks:</success> <accent>1 ready</accent> <success>◐1</success> <error>⊘1</error> <warning>?1</warning> <warning>◇1</warning> <dim>· ${ALT}</dim> <text>l</text> <dim>ledger</dim><dim> · </dim><text>n</text> <dim>new</dim>`,
	);
});

test("status line leads with ready work, then waiting and progress", () => {
	const { overlayStatus } = loadOverlay();
	const progress = { waiting: 3, done: 12, total: 20 };
	assert.equal(
		overlayStatus({ ...EMPTY, ready: [task("r1", "A"), task("r2", "B")], blocked: [task("b1", "C")], progress }, theme),
		`tasks: 2 ready ◌3 ⊘1 · 12/20 done · ${ALT} l ledger · n new`,
	);
	assert.equal(
		overlayStatus({ ...EMPTY, progress: { waiting: 0, done: 20, total: 20 } }, theme),
		`tasks: ✓ 20/20 done · ${ALT} l ledger · n new`,
	);
	assert.equal(overlayStatus({ ...EMPTY, progress: { waiting: 0, done: 0, total: 0 } }, theme), `tasks: none · ${ALT} l ledger · n new`);
});

test("formats empty and error statuses", () => {
	const { overlayStatus } = loadOverlay();
	const markedTheme = { ...theme, fg: (color, text) => `<${color}>${text}</${color}>` };
	assert.equal(overlayStatus(EMPTY, markedTheme), `<dim>tasks: none</dim> <dim>· ${ALT}</dim> <text>l</text> <dim>ledger</dim><dim> · </dim><text>n</text> <dim>new</dim>`);
	assert.equal(overlayStatus({ ...EMPTY, error: "broken" }, markedTheme), "<error>tasks: !</error>");
});

// ---------------------------------------------------------------------------
// Empty / error state
// ---------------------------------------------------------------------------

test("empty snapshot renders empty array", () => {
	assert.deepEqual(render(EMPTY), []);
});

test("error snapshot renders error message", () => {
	const lines = render({ ...EMPTY, error: "tl command not found" });
	assert.equal(lines.length, 1);
	assert.match(lines[0], /tl command not found/);
});

// ---------------------------------------------------------------------------
// Focus line: idle
// ---------------------------------------------------------------------------

const NOW = Date.parse("2026-01-01T12:00:00Z");

function renderAt(snapshot, width = 80) {
	const { renderOverlayLines } = loadOverlay();
	return renderOverlayLines(snapshot, theme, width, NOW);
}

test("idle: the first ready task with right-aligned shortcuts, then the next ready ids", () => {
	const lines = renderAt({
		...EMPTY,
		ready: [task("task-e4r", "Board layout presets"), task("task-5fa", "Editor status"), task("task-f9u", "Ledger context")],
	});
	assert.equal(lines.length, 2);
	assert.equal(lines[0], `next: task-e4r Board layout presets   ${ALT} i implement · r refine`);
	assert.equal(lines[1], "then: task-5fa, task-f9u");
});

test("idle: a single ready task is one row", () => {
	assert.equal(renderAt({ ...EMPTY, ready: [task("task-a", "Only one")] }).length, 1);
});

test("the next ready ids end with +N when they do not fit", () => {
	const ready = Array.from({ length: 12 }, (_, i) => task(`task-n${i}`, `Task ${i}`));
	const [, next] = renderAt({ ...EMPTY, ready }, 50);
	assert.ok(next.length <= 50, next);
	assert.match(next, /^then: task-n1, task-n2, .* \+\d+$/);
});

test("on wide terminals the shortcuts stay a short gap after the title, not at the far edge", () => {
	const [row] = renderAt({ ...EMPTY, ready: [task("task-a", "Short title")] }, 200);
	assert.equal(row, `next: task-a Short title   ${ALT} i implement · r refine`);
});

test("titles never wrap; long titles are cut, then the shortcuts make way", () => {
	const long = "A very long title that keeps going and going well past the edge of any terminal";
	const [wide] = renderAt({ ...EMPTY, ready: [task("task-a", long)] }, 80);
	assert.equal(wide.length, 80);
	assert.match(wide, /…/);
	assert.ok(wide.endsWith("r refine"));
	const narrow = renderAt({ ...EMPTY, ready: [task("task-a", long)] }, 40);
	assert.equal(narrow.length, 1);
	assert.ok(narrow[0].length <= 40);
	assert.doesNotMatch(narrow[0], /implement/);
});

test("the priority mark appears only when ready tasks differ in priority", () => {
	const same = renderAt({ ...EMPTY, ready: [task("task-a", "A", "high"), task("task-b", "B", "high")] });
	assert.doesNotMatch(same[0], /▲/);
	const mixed = renderAt({ ...EMPTY, ready: [task("task-a", "A", "high"), task("task-b", "B", "low")] });
	assert.match(mixed[0], /^next: task-a ▲ A/);
});

// ---------------------------------------------------------------------------
// Focus line: needs you and working
// ---------------------------------------------------------------------------

test("the question replaces the next ready ids without counting blocked or stale tasks", () => {
	const lines = renderAt({
		...EMPTY,
		ready: [task("task-a", "Ready A"), task("task-b", "Ready B")],
		pendingHuman: [pending("task-q", "  Which\r\n\t\x1b[31mprovider?\x1b[0m  ")],
		blocked: [task("task-x", "Blocked work")],
		stale: [task("task-s", "Stale")],
	});
	assert.deepEqual(lines, [
		`next: task-a Ready A   ${ALT} i implement · r refine`,
		`? task-q Which provider?   ${ALT} a answer`,
	]);
});

test("without ready work, up to two attention rows show; the last counts the rest", () => {
	const lines = renderAt({
		...EMPTY,
		pendingHuman: [pending("task-q")],
		stale: [task("task-s", "Stale")],
		blocked: [task("task-x", "Blocked")],
	});
	assert.deepEqual(lines, [`? task-q Which provider?   ${ALT} a answer`, "◇ task-s claim expired · Stale +1"]);
	for (const line of lines) assert.doesNotMatch(line, /implement/);
});

test("working: this session's task with the time since the claim, then the shortcut target", () => {
	const lines = renderAt({
		...EMPTY,
		ready: [task("task-a", "Ready A"), task("task-b", "Ready B")],
		inProgress: [task("task-w", "Working on it")],
		working: [{ task: task("task-w", "Working on it"), since: "2026-01-01T11:56:00Z" }],
	});
	assert.deepEqual(lines, [
		"now:  task-w Working on it   working 4m",
		`next: task-a Ready A         ${ALT} i implement · r refine`,
	]);
});

test("working: what needs the developer takes the second row before the shortcut target", () => {
	const lines = renderAt({
		...EMPTY,
		ready: [task("task-a", "Ready A")],
		pendingHuman: [pending("task-q"), pending("task-b"), pending("task-c")],
		blocked: [task("task-x", "Blocked work")],
		working: [{ task: task("task-w", "Working on it") }],
	});
	assert.deepEqual(lines, ["now:  task-w Working on it   working", `? task-q Which provider? +2   ${ALT} a answer`]);
});

test("working without ready work is a single row", () => {
	assert.equal(renderAt({ ...EMPTY, working: [{ task: task("task-w", "Working on it") }] }).length, 1);
});

test("working time reads in minutes, hours and days", () => {
	const label = (since) => renderAt({ ...EMPTY, working: [{ task: task("task-w", "W"), ...(since ? { since } : {}) }] })[0].replace(/^.* {2,}/, "");
	assert.equal(label(undefined), "working");
	assert.equal(label("2026-01-01T11:59:30Z"), "working <1m");
	assert.equal(label("2026-01-01T10:55:00Z"), "working 1h 5m");
	assert.equal(label("2025-12-29T12:00:00Z"), "working 3d");
});

test("other sessions' active tasks alone show no summary", () => {
	const { hasVisibleContent } = loadOverlay();
	assert.equal(hasVisibleContent({ ...EMPTY, inProgress: [task("task-o", "Other session")] }), false);
	assert.deepEqual(renderAt({ ...EMPTY, inProgress: [task("task-o", "Other session")] }), []);
});

test("only the first visible question has an answer hint; +N counts only hidden questions", () => {
	const pendingHuman = [pending("task-one"), pending("task-two", "Use SSO?"), pending("task-three")];
	const lines = renderAt({ ...EMPTY, pendingHuman, stale: [task("task-s", "Stale")] });
	assert.deepEqual(lines, [`? task-one Which provider?   ${ALT} a answer`, "? task-two Use SSO? +1"]);
});

test("the amber question marker and answer hint frame a one-line preview", () => {
	const marked = { fg: (color, text) => `<${color}>${text}</${color}>` };
	const [line] = loadOverlay().renderOverlayLines({ ...EMPTY, pendingHuman: [pending("task-q")] }, marked, 100);
	assert.ok(line.startsWith("<warning>? </warning><dim>task-q</dim>"), line);
	assert.ok(line.endsWith(`<dim>${ALT} </dim><text>a</text><dim> answer</dim>`), line);
});

test("long questions give way to the count and answer hint even with wide characters", () => {
	const question = "Which 方式 should we use for authentication in the production environment?";
	const snapshot = { ...EMPTY, ready: [task("task-a", "Ready")], pendingHuman: [pending("task-one", question), pending("task-two")] };
	for (const width of [32, 40, 55, 80, 160]) {
		const [, line] = renderAt(snapshot, width);
		assert.ok(line.startsWith("? task-one W"), line);
		assert.ok(line.endsWith(` +1   ${ALT} a answer`), line);
		assert.ok(visibleWidth(line) <= width, line);
		assert.ok(line.includes(width === 160 ? question : "…"), line);
	}
});

test("very narrow terminals still show the answer key when its label won't fit", () => {
	const [line] = renderAt({ ...EMPTY, pendingHuman: [pending("task-one")] }, 20);
	assert.ok(line.startsWith("? task-one W"), line);
	assert.ok(line.endsWith(`… ${ALT} a`), line);
	assert.ok(visibleWidth(line) <= 20);
});

test("rows stay within narrow widths", () => {
	const snapshot = {
		...EMPTY,
		ready: [task("task-a", "Deploy staging environment"), task("task-b", "B")],
		pendingHuman: [pending("task-q", "A long question about many things")],
	};
	for (const width of [20, 30, 40, 60]) {
		for (const line of renderAt(snapshot, width)) assert.ok(line.length <= width, `${width}: "${line}"`);
	}
});
