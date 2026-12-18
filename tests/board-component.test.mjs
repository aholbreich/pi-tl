import assert from "node:assert/strict";
import { test } from "node:test";
import { setImmediate } from "node:timers/promises";
import { loadTlModule } from "./helpers.mjs";
import { visibleWidth } from "@earendil-works/pi-tui";

function loadBoard() { return loadTlModule("pi/board/controller.ts"); }

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function task(id, overrides = {}) {
	return { id, title: `Task ${id}`, status: "open", priority: "medium", tags: ["test"], ...overrides };
}

function section(label, icon, ids) {
	return { label, icon, args: [], tasks: ids.map((id) => task(id)) };
}

const theme = {
	fg: (_c, t) => t,
	bg: (_c, t) => t,
	bold: (t) => t,
};

function tui() {
	let renders = 0;
	return { requestRender: () => { renders++; }, renders: () => renders };
}

function createComponent({ sections, loadDetails, done }) {
	const t = tui();
	const { TaskLedgerBoardComponent } = loadBoard();
	const c = new TaskLedgerBoardComponent(
		t,
		theme,
		sections,
		loadDetails ?? (async () => "(no details)"),
		done ?? (() => {}),
	);
	// Attach tui for assertion
	c._tui = t;
	return c;
}

/** Collect all rendered lines as a single string for pattern matching. */
function renderLines(component, width = 80) {
	return component.render(width).join("\n");
}

// ---------------------------------------------------------------------------
// Initial state
// ---------------------------------------------------------------------------

test("board renders help line with navigation hints in list mode", () => {
	const c = createComponent({ sections: [section("Ready", "○", ["t1"])] });
	assert.match(renderLines(c), /↑.*↓.*nav/);
});

test("first task is selected in list mode", () => {
	const c = createComponent({ sections: [section("Ready", "○", ["t1", "t2"])] });
	assert.match(renderLines(c), /▸.*t1/);
});

test("unselected tasks have no pointer", () => {
	const c = createComponent({ sections: [section("Ready", "○", ["t1", "t2"])] });
	assert.match(renderLines(c), /│ {3}○ t2/);
});

// ---------------------------------------------------------------------------
// Navigation — arrow down / j
// ---------------------------------------------------------------------------

test("arrow down moves selection to next task", () => {
	const c = createComponent({ sections: [section("Ready", "○", ["t1", "t2", "t3"])] });
	c.handleInput("\x1b[B"); // legacy CSI down
	const lines = renderLines(c);
	assert.match(lines, /▸.*t2/);
	assert.match(lines, /│ {3}○ t1/);
});

test("\"j\" key moves selection to next task", () => {
	const c = createComponent({ sections: [section("Ready", "○", ["t1", "t2"])] });
	c.handleInput("j");
	assert.match(renderLines(c), /▸.*t2/);
});

test("arrow down clamped at last task", () => {
	const c = createComponent({ sections: [section("Ready", "○", ["t1", "t2"])] });
	c.handleInput("\x1b[B");
	c.handleInput("\x1b[B");
	c.handleInput("\x1b[B");
	assert.match(renderLines(c), /▸.*t2/);
});

// ---------------------------------------------------------------------------
// Navigation — arrow up / k
// ---------------------------------------------------------------------------

test("arrow up moves selection to previous task", () => {
	const c = createComponent({ sections: [section("Ready", "○", ["t1", "t2"])] });
	c.handleInput("\x1b[B");
	c.handleInput("\x1b[A");
	assert.match(renderLines(c), /▸.*t1/);
});

test("\"k\" key moves selection to previous task", () => {
	const c = createComponent({ sections: [section("Ready", "○", ["t1", "t2"])] });
	c.handleInput("j");
	c.handleInput("k");
	assert.match(renderLines(c), /▸.*t1/);
});

test("arrow up clamped at first task", () => {
	const c = createComponent({ sections: [section("Ready", "○", ["t1", "t2"])] });
	c.handleInput("\x1b[A");
	assert.match(renderLines(c), /▸.*t1/);
});

// ---------------------------------------------------------------------------
// Scroll behavior
// ---------------------------------------------------------------------------

test("scroll offset tracks selection past visible window", () => {
	// BOARD_MAX_VISIBLE_TASKS = 8, create 10 tasks
	const ids = Array.from({ length: 10 }, (_, i) => `t${i + 1}`);
	const c = createComponent({ sections: [section("Ready", "○", ids)] });
	// Move to task 9 (index 8)
	for (let i = 0; i < 8; i++) c.handleInput("j");
	const lines = renderLines(c);
	assert.match(lines, /Showing 2-9 of 10/);
	assert.match(lines, /▸.*t9/);
});

test("scroll resets when moving back to top", () => {
	const ids = Array.from({ length: 10 }, (_, i) => `t${i + 1}`);
	const c = createComponent({ sections: [section("Ready", "○", ids)] });
	// Move down 8 times: selection at index 8 (t9), scroll shows 2-9
	for (let i = 0; i < 8; i++) c.handleInput("j");
	assert.match(renderLines(c), /Showing 2-9 of 10/);
	assert.match(renderLines(c), /▸.*t9/);
	// Move back up 8 times
	for (let i = 0; i < 8; i++) c.handleInput("k");
	// Back at top: selection=t1, scroll at 0
	assert.match(renderLines(c), /Showing 1-8 of 10/);
	assert.match(renderLines(c), /▸.*t1/);
});

// ---------------------------------------------------------------------------
// Enter / d — open details
// ---------------------------------------------------------------------------

test("Enter key opens details mode", async () => {
	const c = createComponent({ sections: [section("Ready", "○", ["t1"])] });
	c.handleInput("\r");
	await setImmediate();
	// Details mode shows the task row as header (when a task is selected) + loaded content
	assert.match(renderLines(c), /\(no details\)/);
	assert.match(renderLines(c), /esc\/b back/); // details help line
});

test("\"d\" key opens details mode", async () => {
	const c = createComponent({ sections: [section("Ready", "○", ["t1"])] });
	c.handleInput("d");
	await setImmediate();
	assert.match(renderLines(c), /\(no details\)/);
	assert.match(renderLines(c), /esc\/b back/);
});

test("details mode shows loading state initially", () => {
	const c = createComponent({ sections: [section("Ready", "○", ["t1"])] });
	c.handleInput("\r");
	assert.match(renderLines(c), /Loading task details/);
});

test("details mode shows loaded content after async resolve", async () => {
	let resolveLoad;
	const loadDetails = () => new Promise((r) => { resolveLoad = r; });
	const c = createComponent({ sections: [section("Ready", "○", ["t1"])], loadDetails });
	c.handleInput("\r");
	// still loading
	assert.match(renderLines(c), /Loading/);
	// resolve
	resolveLoad("t1 full details here");
	await setImmediate();
	assert.match(renderLines(c), /t1 full details here/);
});

/** Open the details of the only task, which has the given status. */
async function detailsHints(status, details = async () => "(no details)") {
	const sections = [{ label: "Ready", icon: "○", args: [], tasks: [task("t1", { status })] }];
	const c = createComponent({ sections, loadDetails: details });
	c.handleInput("\r");
	await setImmediate();
	return renderLines(c).split("\n").slice(-4, -1);
}

test("details mode help line shows back, body edit, actions and cancel hints for an open task", async () => {
	const hints = (await detailsHints("open")).join("\n");
	for (const hint of ["esc/b back", "e edit body", "o actions", "m meta", "E raw", "c cancel", "i impl"]) assert.ok(hints.includes(hint), hint);
	assert.ok(!hints.includes("x remove"));
});

test("details hints lay out in aligned columns", async () => {
	const [first, second] = await detailsHints("open");
	assert.equal(first.indexOf("e edit body"), second.indexOf("r refine"));
});

test("details hints leave out what a done or cancelled task cannot do", async () => {
	const done = (await detailsHints("done")).join("\n");
	for (const hint of ["c cancel", "x remove", "i impl", "e edit body", "o actions", "m meta", "E raw"]) assert.ok(!done.includes(hint), hint);
	const cancelled = (await detailsHints("cancelled")).join("\n");
	assert.ok(cancelled.includes("x remove"));
	assert.ok(!cancelled.includes("c cancel"));
});

test("details hints leave out implementing a blocked or pending task", async () => {
	for (const status of ["blocked", "pending_human"]) assert.ok(!(await detailsHints(status)).join("\n").includes("i impl"), status);
});

test("details hints offer tab only for a task with references", async () => {
	const withDetails = (references) => async () => ({
		task: { ...task("t1"), references, body: "", description: "" }, events: [], dependencyStatuses: new Map(),
	});
	assert.ok((await detailsHints("open", withDetails(["docs/a.md"]))).join("\n").includes("tab refs"));
	assert.ok(!(await detailsHints("open", withDetails([]))).join("\n").includes("tab refs"));
});

// ---------------------------------------------------------------------------
// Details mode scrolling
// ---------------------------------------------------------------------------

function longDetails(lineCount = 40) {
	return Array.from({ length: lineCount }, (_, i) => `DETAIL-LINE-${i + 1}`).join("\n");
}

test("live overlay dimensions follow the session choice and recover after a narrow resize", async () => {
	const { openTaskLedgerBoard } = loadBoard();
	const terminal = { columns: 180, rows: 40 };
	const ready = [task("task-a"), task("task-b")];
	const ledger = { readInventory: async () => ({ inventory: ready, ready, stale: [] }) };
	let component, options;
	async function open(sessionId) {
		await openTaskLedgerBoard(ledger, {
			sessionManager: { getSessionId: () => sessionId },
			ui: { custom(factory, config) {
				component = factory({ ...tui(), terminal }, theme, {}, () => {});
				options = config.overlayOptions;
			} },
		});
	}
	await open("first");
	assert.equal(options.width, 160);
	component.handleInput("j");
	component.handleInput("w");
	assert.equal(options.width, 80);
	assert.equal(options.maxHeight, "80%");
	assert.match(component.render(options.width)[0], /task-b/);
	component.handleInput("w");
	assert.equal(options.width, 120);
	assert.equal(options.maxHeight, "90%");
	const header = component.render(options.width).slice(2, 4).join(" ");
	assert.doesNotMatch(header, /…/);
	assert.match(header, /Pending human.*In progress.*Ready.*Waiting.*Blocked.*Stale claims.*Other.*Cancelled/);
	await open("first");
	assert.equal(options.width, 120);
	terminal.columns = 80;
	component.handleInput("w");
	assert.equal(options.width, 80);
	terminal.columns = 180;
	assert.equal(options.width, 120);
	await open("second");
	assert.equal(options.width, 160);
});

test("Wide uses the taller viewport and wraps body text at 100 columns", async () => {
	const { TaskLedgerBoardComponent } = loadBoard();
	const terminal = { columns: 140, rows: 40 };
	const c = new TaskLedgerBoardComponent({ ...tui(), terminal }, theme, [section("Ready", "○", ["t1"])],
		async () => `${"word ".repeat(22)}\n${longDetails()}`, () => {});
	c.handleInput("\r");
	await setImmediate();
	const lines = c.render(120);
	assert.equal(lines.length, 36);
	assert.equal(lines.filter(line => line.includes("word")).length, 2);
	assert.match(lines.join("\n"), /DETAIL-LINE-20/);
	c.handleInput("w");
	assert.doesNotMatch(renderLines(c), /DETAIL-LINE-20/);
});

test("long details are clipped with a position indicator", async () => {
	const c = createComponent({ sections: [section("Ready", "○", ["t1"])], loadDetails: async () => longDetails() });
	c.handleInput("\r");
	await setImmediate();
	const lines = renderLines(c);
	assert.match(lines, /DETAIL-LINE-1/);
	assert.doesNotMatch(lines, /DETAIL-LINE-40/);
	assert.match(lines, /┄ body 1-17\/40 ┄/);
});

test("\"j\" scrolls long details down", async () => {
	const c = createComponent({ sections: [section("Ready", "○", ["t1"])], loadDetails: async () => longDetails() });
	c.handleInput("\r");
	await setImmediate();
	c.handleInput("j");
	const lines = renderLines(c);
	assert.match(lines, /DETAIL-LINE-18/);
	assert.match(lines, /┄ body 2-18\/40 ┄/);
});

test("arrow down scrolls long details down", async () => {
	const c = createComponent({ sections: [section("Ready", "○", ["t1"])], loadDetails: async () => longDetails() });
	c.handleInput("\r");
	await setImmediate();
	c.handleInput("\x1b[B");
	const lines = renderLines(c);
	assert.match(lines, /DETAIL-LINE-18/);
	assert.match(lines, /┄ body 2-18\/40 ┄/);
});

test("\"k\" and arrow up scroll back toward the top", async () => {
	const c = createComponent({ sections: [section("Ready", "○", ["t1"])], loadDetails: async () => longDetails() });
	c.handleInput("\r");
	await setImmediate();
	c.handleInput("j");
	c.handleInput("j");
	c.handleInput("k");
	assert.match(renderLines(c), /┄ body 2-18\/40 ┄/);
	c.handleInput("\x1b[A");
	assert.match(renderLines(c), /┄ body 1-17\/40 ┄/);
});

test("details scroll clamps at the last line", async () => {
	const c = createComponent({ sections: [section("Ready", "○", ["t1"])], loadDetails: async () => longDetails() });
	c.handleInput("\r");
	await setImmediate();
	for (let i = 0; i < 100; i++) c.handleInput("j");
	const lines = renderLines(c);
	assert.match(lines, /DETAIL-LINE-40/);
	assert.match(lines, /┄ body 24-40\/40 ┄/);
});

test("short details show no scroll indicator", async () => {
	const c = createComponent({ sections: [section("Ready", "○", ["t1"])], loadDetails: async () => "short details" });
	c.handleInput("\r");
	await setImmediate();
	const lines = renderLines(c);
	assert.match(lines, /short details/);
	assert.doesNotMatch(lines, /body \d+-\d+\/\d+/);
});

test("long detail lines wrap to view width instead of truncating", async () => {
	const longLine = "word ".repeat(50).trim(); // 249 chars, single source line
	const c = createComponent({ sections: [section("Ready", "○", ["t1"])], loadDetails: async () => longLine });
	c.handleInput("\r");
	await setImmediate();
	const lines = renderLines(c);
	assert.doesNotMatch(lines, /…/);
	const wordLines = lines.split("\n").filter((l) => l.includes("word"));
	assert.ok(wordLines.length >= 3, "expected the long line to wrap onto multiple lines");
});

test("details scroll window counts wrapped lines", async () => {
	const longLine = "word ".repeat(50).trim();
	const details = Array.from({ length: 8 }, () => longLine).join("\n");
	const c = createComponent({ sections: [section("Ready", "○", ["t1"])], loadDetails: async () => details });
	c.handleInput("\r");
	await setImmediate();
	const lines = renderLines(c);
	assert.match(lines, /body 1-17\/\d+/);
	assert.doesNotMatch(lines, /body 1-17\/8 /);
});

// ---------------------------------------------------------------------------
// Escape — back to list / close
// ---------------------------------------------------------------------------

test("Escape in list mode calls done with undefined", () => {
	let result = "not-called";
	const c = createComponent({
		sections: [section("Ready", "○", ["t1"])],
		done: (r) => { result = r; },
	});
	c.handleInput("\x1b");
	assert.equal(result, undefined);
});

test("Escape in details mode returns to list", async () => {
	let result = "not-called";
	const c = createComponent({
		sections: [section("Ready", "○", ["t1"])],
		done: (r) => { result = r; },
	});
	c.handleInput("\r");
	await setImmediate();
	c.handleInput("\x1b");
	assert.match(renderLines(c), /↑.*↓.*nav/); // back in list mode
	assert.equal(result, "not-called"); // done was NOT called
});

// ---------------------------------------------------------------------------
// q — back to list / close
// ---------------------------------------------------------------------------

test("\"q\" in list mode calls done with undefined", () => {
	let result = "not-called";
	const c = createComponent({
		sections: [section("Ready", "○", ["t1"])],
		done: (r) => { result = r; },
	});
	c.handleInput("q");
	assert.equal(result, undefined);
});

test("\"q\" in details mode returns to list, does not close", async () => {
	let result = "not-called";
	const c = createComponent({
		sections: [section("Ready", "○", ["t1"])],
		done: (r) => { result = r; },
	});
	c.handleInput("\r");
	await setImmediate();
	c.handleInput("q");
	assert.match(renderLines(c), /↑.*↓.*nav/);
	assert.equal(result, "not-called");
});

// ---------------------------------------------------------------------------
// b — back to list (details only)
// ---------------------------------------------------------------------------

test("\"b\" in details mode returns to list", async () => {
	const c = createComponent({ sections: [section("Ready", "○", ["t1"])] });
	c.handleInput("\r");
	await setImmediate();
	c.handleInput("b");
	assert.match(renderLines(c), /↑.*↓.*nav/);
});

test("\"b\" in list mode has no effect", () => {
	let result = "not-called";
	const c = createComponent({
		sections: [section("Ready", "○", ["t1"])],
		done: (r) => { result = r; },
	});
	c.handleInput("b");
	assert.equal(result, "not-called");
	assert.match(renderLines(c), /↑.*↓.*nav/);
});

// ---------------------------------------------------------------------------
// Answer questions and filter the list
// ---------------------------------------------------------------------------

function questions(...texts) {
	return { label: "Pending human", tasks: texts.map((question, i) => task(`task-q${i}`, {
		status: "pending_human", pending: { question }, title: "Decision",
	})) };
}

test("one indented preview follows keyboard selection and leaves the list shortcuts alone", () => {
	const sections = [section("Ready", "○", ["t1"]), questions("Release now?", "Which\n\tregion?")];
	const c = createComponent({ sections, done: () => assert.fail("unexpected board action") });
	c.handleInput("\x1ba");
	c.handleInput("a");
	assert.match(renderLines(c), /f show all/);
	assert.doesNotMatch(renderLines(c), /Release now|Which|a answer/);
	c.handleInput("j");
	assert.match(renderLines(c), /▸ \? task-q0.*\n│ {5}Release now\?/);
	c.handleInput("\x1b[B");
	const lines = c.render(80);
	assert.equal(lines.filter(line => line.includes("a answer")).length, 1);
	const selected = lines.findIndex(line => line.includes("▸ ? task-q1"));
	assert.ok(lines[selected + 1].includes("Which region?  a answer"));
	assert.doesNotMatch(lines.join("\n"), /Release now/);
	c.handleInput("k");
	assert.match(renderLines(c), /Release now/);
	c.handleInput("f");
	assert.match(renderLines(c), /f focused/);
	assert.doesNotMatch(renderLines(c), /a answer/);
});

test("a long question fits one row with a usable hint on narrow boards", () => {
	const c = createComponent({ sections: [questions("Use \x1b[31m東京\x1b[0m for the production deployment?")] });
	for (const width of [24, 32, 40, 80, 120]) {
		const lines = c.render(width);
		assert.ok(lines.every(line => visibleWidth(line) <= width), lines.join("\n"));
		const preview = lines.find(line => line.includes("  a answer"));
		assert.ok(preview?.includes("Use"), preview);
		assert.doesNotMatch(preview, /\x1b|\n/);
		if (width < 80) assert.match(preview, /…/);
		else assert.match(preview, /東京 for the production deployment\?/);
	}
});

test("a short, narrow board keeps the selected task and preview in the visible window", () => {
	const { TaskLedgerBoardComponent } = loadBoard();
	const terminal = { rows: 24, columns: 32 };
	const pending = questions(...Array.from({ length: 10 }, (_, i) => `Q${i} for the developer?`));
	for (const item of pending.tasks) item.title = "Review the sign-in flow";
	const board = new TaskLedgerBoardComponent({ ...tui(), terminal }, theme, [pending], async () => "", () => {});
	for (let i = 0; i < 9; i++) board.handleInput("j");
	const lines = board.render(32);
	assert.ok(lines.length <= 19, lines.join("\n"));
	assert.match(lines.join("\n"), /▸ \? task-q9/);
	assert.match(lines.join("\n"), /Q9 .*a answer/);
	board.handleInput("k");
	assert.match(renderLines(board, 32), /Q8 .*a answer/);
});

for (const key of ["a", "\x1ba", "\x1b[97;3u", "\x1b[27;3;97~"]) {
	test(`Answer shortcut ${JSON.stringify(key)} targets the selected task in the list and details`, () => {
		for (const details of [false, true]) {
			const chosen = [];
			const c = createComponent({ sections: [questions("One?", "Two?")], done: result => chosen.push(result) });
			c.handleInput("j");
			if (details) c.handleInput("\r");
			assert.deepEqual(chosen, []);
			c.handleInput(key);
			assert.equal(chosen.length, 1);
			assert.equal(chosen[0].action, "answer");
			assert.equal(chosen[0].id, "task-q1");
		}
	});
}

test("\"f\" toggles from focused to all-mode", () => {
	const c = createComponent({
		sections: [
			section("Ready", "○", ["t1", "t3"]),
			section("Done", "✓", ["t2"]),
		],
	});
	c.handleInput("f");
	assert.match(renderLines(c), /f focused/);
	assert.match(renderLines(c), /✓/); // Done section icon visible
});

test("\"f\" toggles back from all-mode to focused", () => {
	const c = createComponent({
		sections: [
			section("Ready", "○", ["t1", "t3"]),
			section("Done", "✓", ["t2"]),
		],
	});
	c.handleInput("f");
	c.handleInput("f");
	assert.match(renderLines(c), /f show all/); // help line indicates focused mode
});

test("mode toggle resets selection to first task", () => {
	const c = createComponent({
		sections: [
			section("Ready", "○", ["t1", "t2", "t3"]),
			section("Done", "✓", ["t4"]),
		],
	});
	// Select t2
	c.handleInput("j");
	assert.match(renderLines(c), /▸.*t2/);
	// Toggle to all-mode
	c.handleInput("f");
	assert.match(renderLines(c), /▸.*t1/); // reset to first
});

// ---------------------------------------------------------------------------
// Action dispatch — i, r, v, p
// ---------------------------------------------------------------------------

test("\"i\" dispatches implement action for selected task", () => {
	let selection;
	const c = createComponent({
		sections: [section("Ready", "○", ["task-abc"])],
		done: (r) => { selection = r; },
	});
	c.handleInput("i");
	assert.deepEqual(selection, { action: "implement", id: "task-abc" });
});

test("\"r\" dispatches refine action", () => {
	let selection;
	const c = createComponent({
		sections: [section("Ready", "○", ["task-xyz"])],
		done: (r) => { selection = r; },
	});
	c.handleInput("r");
	assert.deepEqual(selection, { action: "refine", id: "task-xyz" });
});

test("action dispatches the currently selected task after navigation", () => {
	let selection;
	const c = createComponent({
		sections: [section("Ready", "○", ["t1", "t2", "t3"])],
		done: (r) => { selection = r; },
	});
	c.handleInput("j"); // select t2
	c.handleInput("j"); // select t3
	c.handleInput("i");
	assert.deepEqual(selection, { action: "implement", id: "t3" });
});

// ---------------------------------------------------------------------------
// Details mode lifecycle — cancel / remove in details view
// ---------------------------------------------------------------------------

test("\"c\" in details dispatches cancel action via done", async () => {
	let selection;
	const c = createComponent({
		sections: [section("Ready", "○", ["t1"])],
		done: (r) => { selection = r; },
	});
	c.handleInput("\r");
	await setImmediate();
	c.handleInput("c");
	assert.deepEqual(selection, { action: "cancel", id: "t1" });
});

test("\"x\" in details dispatches remove action via done", async () => {
	let selection;
	const c = createComponent({
		sections: [section("Ready", "○", ["t1"])],
		done: (r) => { selection = r; },
	});
	c.handleInput("\r");
	await setImmediate();
	c.handleInput("x");
	assert.deepEqual(selection, { action: "remove", id: "t1" });
});

test("\"o\" in details dispatches the actions menu via done", async () => {
	let selection;
	const c = createComponent({
		sections: [section("Ready", "○", ["t1"])],
		done: (r) => { selection = r; },
	});
	c.handleInput("\r");
	await setImmediate();
	c.handleInput("o");
	assert.deepEqual(selection, { action: "edit", id: "t1" });
});

test("\"e\" in details dispatches the body edit via done", async () => {
	let selection;
	const c = createComponent({
		sections: [section("Ready", "○", ["t1"])],
		done: (r) => { selection = r; },
	});
	c.handleInput("\r");
	await setImmediate();
	c.handleInput("e");
	assert.deepEqual(selection, { action: "edit-body", id: "t1" });
});

test("\"m\" in details dispatches the metadata edit via done", async () => {
	let selection;
	const c = createComponent({
		sections: [section("Ready", "○", ["t1"])],
		done: (r) => { selection = r; },
	});
	c.handleInput("\r");
	await setImmediate();
	c.handleInput("m");
	assert.deepEqual(selection, { action: "edit-metadata", id: "t1" });
});

test("\"E\" in details dispatches the raw edit via done", async () => {
	let selection;
	const c = createComponent({
		sections: [section("Ready", "○", ["t1"])],
		done: (r) => { selection = r; },
	});
	c.handleInput("\r");
	await setImmediate();
	c.handleInput("E");
	assert.deepEqual(selection, { action: "edit-raw", id: "t1" });
});

test("\"e\" in the list does not dispatch an edit", () => {
	let selection;
	const c = createComponent({
		sections: [section("Ready", "○", ["t1"])],
		done: (r) => { selection = r; },
	});
	c.handleInput("e");
	assert.equal(selection, undefined);
});

test("\"c\" and \"x\" have no effect in list mode", () => {
	let selection;
	const c = createComponent({
		sections: [section("Ready", "○", ["t1"])],
		done: (r) => { selection = r; },
	});
	c.handleInput("c");
	c.handleInput("x");
	assert.equal(selection, undefined);
});

// ---------------------------------------------------------------------------
// All-mode shows Done/Cancelled sections
// ---------------------------------------------------------------------------

test("focused view includes waiting and stale sections but excludes closed tasks", () => {
	// Filtering is by section meaning, not a fixed number of sections.
	const c = createComponent({
		sections: [
			section("Ready", "○", ["t1"]),
			section("Waiting", "◌", ["t8"]),
			section("In progress", "◐", ["t2"]),
			section("Blocked", "▲", ["t3"]),
			section("Pending human", "?", ["t4"]),
			section("Stale claims", "◇", ["t5"]),
			section("Done", "✓", ["t6"]),
			section("Cancelled", "✗", ["t7"]),
		],
	});
	assert.match(renderLines(c), /◌.*t8/);
	assert.match(renderLines(c), /◇.*t5/);
	assert.doesNotMatch(renderLines(c), /✓.*t6/);
	assert.doesNotMatch(renderLines(c), /✗.*t7/);
	// Toggle to all-mode
	c.handleInput("f");
	assert.match(renderLines(c), /✓.*t6/);
	assert.match(renderLines(c), /✗.*t7/);
});

// ---------------------------------------------------------------------------
// Summary line
// ---------------------------------------------------------------------------

test("overflowing summary keeps Done and Cancelled and elides the middle", () => {
	const c = createComponent({
		sections: [
			section("In progress", "◐", ["t1"]),
			section("Ready", "○", ["t2"]),
			section("Waiting", "◌", ["t3"]),
			section("Blocked", "▲", ["t4"]),
			section("Pending human", "?", ["t5"]),
			section("Stale claims", "◇", ["t6"]),
			section("Other", "·", ["t7"]),
			section("Done", "✓", ["t8"]),
			section("Cancelled", "✗", ["t9"]),
		],
	});
	const summary = c.render(80)[2];
	assert.match(summary, /…/);
	assert.match(summary, /✓ Done 1/);
	assert.match(summary, /✗ Cancelled 1/);
});

// ---------------------------------------------------------------------------
// Empty sections
// ---------------------------------------------------------------------------

test("board with no tasks renders empty state gracefully", () => {
	const c = createComponent({ sections: [] });
	assert.match(renderLines(c), /Task Ledger Board/);
	assert.match(renderLines(c), /No tasks yet/);
});

test("board with only a zero-task section offers capture", () => {
	const c = createComponent({ sections: [section("Ready", "○", [])] });
	assert.match(renderLines(c), /n new/);
});

// ---------------------------------------------------------------------------
// Narrow terminal widths
// ---------------------------------------------------------------------------

test("render at width 60 does not exceed line width", () => {
	const c = createComponent({ sections: [section("Ready", "○", ["t1", "t2"])] });
	const lines = c.render(60);
	for (const line of lines) {
		assert.ok(line.length <= 60, `line exceeds width 60: ${line.length} chars`);
	}
});

test("render at width 60 still shows selected task pointer", () => {
	const c = createComponent({ sections: [section("Ready", "○", ["t1", "t2"])] });
	const lines = c.render(60).join("\n");
	assert.match(lines, /▸/);
	assert.match(lines, /t1/);
});

test("render at width 40 does not exceed line width", () => {
	const c = createComponent({ sections: [section("Ready", "○", ["t1"])] });
	const lines = c.render(40);
	for (const line of lines) {
		assert.ok(line.length <= 40, `line exceeds width 40: ${line.length} chars`);
	}
});

test("render at width 40 still shows borders and title", () => {
	const c = createComponent({ sections: [section("Ready", "○", ["t1"])] });
	const lines = c.render(40).join("\n");
	assert.match(lines, /╭/);
	assert.match(lines, /╰/);
	assert.match(lines, /Task Ledger Board/);
});

test("long title wraps instead of truncating at narrow width", () => {
	const ids = ["task-with-very-long-id"];
	const c = createComponent({
		sections: [section("Ready", "○", ids)],
	});
	const lines = c.render(50).join("\n");
	// Task ID appears verbatim; title wraps to multiple lines without ellipsis.
	assert.match(lines, /task-with-very-long-id/);
	assert.doesNotMatch(lines, /…/); // no truncation ellipsis
});

test("details mode key footer rows align to the exact right edge even with fewer items", async () => {
	const c = createComponent({ sections: [section("Ready", "○", ["t1"])] });
	c.handleInput("\r");
	await setImmediate();
	const lines = c.render(80);
	
	const keyLine1 = lines[lines.length - 3];
	const keyLine2 = lines[lines.length - 2];
	
	const stripTags = (s) => s.replace(/\[\/?.*?\]/g, "").replace(/<\/?.*?>/g, "");
	assert.equal(stripTags(keyLine1).length, 80);
	assert.equal(stripTags(keyLine2).length, 80);
	assert.ok(stripTags(keyLine1).endsWith(" │"));
	assert.ok(stripTags(keyLine2).endsWith(" │"));
});

test("selected task with a wrapped title keeps every line bold on the selection background", () => {
	const marked = { fg: (c, t) => `<${c}>${t}</${c}>`, bg: (c, t) => c === "selectedBg" ? `<sel>${t}</sel>` : t, bold: (t) => `<b>${t}</b>` };
	const { TaskLedgerBoardComponent } = loadBoard();
	const title = "Show blocked prerequisites on the board so developers can see why a task waits before they start it";
	const c = new TaskLedgerBoardComponent(tui(), marked, [{ label: "Ready", icon: "○", args: [], tasks: [task("task-deps", { title })] }], async () => "", () => {});
	const rows = c.render(80).filter((line) => /Show blocked|before they start/.test(line));
	assert.equal(rows.length, 2);
	assert.ok(rows[0].includes("<text><b>Show blocked prerequisites on the board so developers can</b></text>"));
	assert.ok(rows[1].includes("<text><b>see why a task waits before they start it</b></text>"));
	for (const row of rows) assert.match(row, /^<text>│<\/text><sel> .* <\/sel><text>│<\/text>$/, "the whole row is on the selection background");
});

test("unselected rows colour only the section icon; ids are dim and closed titles too", () => {
	const marked = { fg: (c, t) => `<${c}>${t}</${c}>`, bg: (_c, t) => t, bold: (t) => t };
	const { TaskLedgerBoardComponent } = loadBoard();
	const sections = [
		{ label: "Ready", icon: "○", args: [], tasks: [task("task-top"), task("task-next")] },
		{ label: "Done", icon: "✓", args: [], tasks: [task("task-old")] },
	];
	const c = new TaskLedgerBoardComponent(tui(), marked, sections, async () => "", () => {});
	c.handleInput("f");
	const row = (id) => c.render(80).find((line) => line.includes(`${id} `) && !line.includes("Board"));
	assert.match(row("task-next"), /<accent>○ <\/accent><dim>task-next <\/dim>.*<text>Task task-next<\/text>/);
	assert.match(row("task-old"), /<dim>task-old <\/dim>.*<dim>Task task-old<\/dim>/);
});

test("board is a rounded frame with a centered title, padded rows and a compact pointer", () => {
	const c = createComponent({ sections: [section("Ready", "○", ["task-borders"])] });
	const lines = c.render(80);
	const top = lines[0];
	const title = " Task Ledger Board - task-borders ";
	assert.ok(top.startsWith("╭") && top.endsWith("╮"));
	const left = top.indexOf(title) - 1, right = top.length - top.indexOf(title) - title.length - 1;
	assert.ok(Math.abs(left - right) <= 1, `title is centered (${left} vs ${right})`);
	assert.match(lines.at(-1), /^╰─+╯$/);
	for (const line of lines.slice(1, -1)) assert.match(line, /^│ .* │$/, "inner rows are framed and padded");
	assert.match(lines.find((line) => line.includes("task-borders") && !line.includes("Board")), /^│ ▸ ○ task-borders /);
});

test("tab in details expands the references one per line and tab again collapses them", async () => {
	const references = Array.from({ length: 6 }, (_, i) => `docs/release/checklist-step-${i + 1}.md`);
	const loadDetails = async () => ({
		task: { ...task("t1"), references, body: "", description: "" }, events: [], dependencyStatuses: new Map(),
	});
	const c = createComponent({ sections: [section("Ready", "○", ["t1"])], loadDetails });
	c.handleInput("\r");
	await setImmediate();
	assert.doesNotMatch(renderLines(c), /checklist-step-6/);
	c.handleInput("\t");
	assert.match(renderLines(c), /checklist-step-6/);
	c.handleInput("\t");
	assert.doesNotMatch(renderLines(c), /checklist-step-6/);
});
