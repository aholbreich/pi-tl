import assert from "node:assert/strict";
import { test } from "node:test";
import { setImmediate } from "node:timers/promises";
import { loadTlModule } from "./helpers.mjs";

const { BoardState } = loadTlModule("pi/board/state.ts");

/** Visible details as plain text, one string per line. */
function detailTexts(state) {
	return state.visibleDetails().body.items.map((line) => line.map((segment) => segment.text).join(""));
}

function openState(loadDetails) {
	const tasks = ["task-a01", "task-b02"].map((id) => ({ id, title: id, status: "open" }));
	return new BoardState([{ label: "Ready", tasks }], 76, { requestRender() {}, loadDetails, done() {} });
}

test("a late failure for one task does not replace the details of another", async () => {
	let failFirst;
	const state = openState((id) => id === "task-a01"
		? new Promise((_resolve, reject) => { failFirst = reject; })
		: Promise.resolve("Details of task-b02"));
	for (const key of ["d", "b", "j", "d"]) state.handleInput(key);
	await setImmediate();
	failFirst(new Error("tl timed out"));
	await setImmediate();
	assert.deepEqual(detailTexts(state), ["Details of task-b02"]);
	assert.equal(state.isLoadingDetails, false);
});

test("a failure to load details is shown in place of the details", async () => {
	const state = openState(async () => { throw new Error("tl timed out"); });
	state.handleInput("d");
	assert.equal(state.isLoadingDetails, true);
	await setImmediate();
	assert.deepEqual(detailTexts(state), ["tl timed out"]);
	assert.equal(state.isLoadingDetails, false);
});

test("the details answer key only works for a task waiting for an answer", () => {
	const chosen = [];
	const board = (status) => new BoardState([{ label: "Ready", tasks: [{ id: "task-a01", title: "a", status }] }], 76, {
		requestRender() {}, loadDetails: async () => "details", done: (selection) => chosen.push(selection),
	});
	for (const status of ["open", "pending_human"]) {
		const state = board(status);
		state.handleInput("d");
		assert.equal(state.canAnswer, status === "pending_human");
		state.handleInput("a");
	}
	assert.deepEqual(chosen, [{ action: "answer", id: "task-a01" }]);
});

test("returning from an answer restores the scroll window and follows a reordered task by ID", () => {
	const tasks = Array.from({ length: 12 }, (_, i) => ({ id: `task-${i}`, status: "pending_human" }));
	let focus;
	const callbacks = { requestRender() {}, loadDetails: async () => "details", done: (_, position) => { focus = position; } };
	const board = () => new BoardState([{ label: "Pending human", tasks }], 76, callbacks);
	const original = board();
	for (let i = 0; i < 10; i++) original.handleInput("j");
	original.handleInput("k");
	original.answerSelected();
	const restored = board();
	restored.restoreFocus(focus);
	assert.equal(restored.selected.id, "task-9");
	assert.equal(restored.visibleEntries().offset, 3);
	const answered = { id: "task-9", status: "open" };
	const refreshed = new BoardState([
		{ label: "Ready", tasks: [{ id: "task-first" }, answered] },
		{ label: "Pending human", tasks: tasks.filter(task => task.id !== answered.id) },
	], 76, callbacks);
	refreshed.restoreFocus(focus);
	assert.equal(refreshed.selected.id, answered.id);
	assert.equal(refreshed.canAnswer, false);
	assert.equal(refreshed.visibleEntries().offset, 1);
});

function taskDetails(steps, events = []) {
	const task = {
		id: "task-a01", title: "a", status: "open", priority: "high", tags: [], references: [],
		body: `## Description\n\n${Array.from({ length: steps }, (_, i) => `Step ${i + 1}`).join("\n")}`,
	};
	return { task, events, dependencyStatuses: new Map() };
}

async function openTask(details) {
	const state = openState(async () => details);
	state.handleInput("d");
	await setImmediate();
	return state;
}

test("scrolling moves the body and keeps the header in place", async () => {
	const state = await openTask(taskDetails(40));
	const { metadata, body } = state.visibleDetails();
	assert.equal(metadata.length, 1);
	assert.equal(body.items.length, 16, "header, rule and body share the 18 detail lines");
	for (let i = 0; i < 100; i++) state.handleInput("j");
	const scrolled = state.visibleDetails();
	assert.deepEqual(scrolled.metadata, metadata);
	assert.equal(scrolled.body.offset, 42 - 16);
	assert.equal(scrolled.body.total, 42);
	assert.equal(scrolled.body.items.at(-1).map((segment) => segment.text).join(""), "Step 40");
});

test("the history is hidden until h shows it, and hidden again by a second h", async () => {
	const events = [{ time: "2026-01-01T10:00:00Z", event: "created", actor: "alice" }];
	const state = await openTask(taskDetails(3, events));
	const shown = () => state.visibleDetails().body.items.map((line) => line.map((segment) => segment.text).join(""));
	assert.ok(!shown().some((line) => line.includes("created")));
	state.handleInput("h");
	assert.ok(shown().some((line) => line.includes("created")));
	state.handleInput("h");
	assert.ok(!shown().some((line) => line.includes("created")));
});

test("hiding the history brings a scrolled-past body back into view", async () => {
	const events = Array.from({ length: 30 }, (_, i) => ({ time: `2026-01-01T10:00:${String(i).padStart(2, "0")}Z`, event: "noted" }));
	const state = await openTask(taskDetails(3, events));
	state.handleInput("h");
	for (let i = 0; i < 100; i++) state.handleInput("j");
	state.handleInput("h");
	assert.equal(state.visibleDetails().body.offset, 0);
	state.handleInput("j");
	assert.equal(state.visibleDetails().body.offset, 0);
});
