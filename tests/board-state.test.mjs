import assert from "node:assert/strict";
import { test } from "node:test";
import { setImmediate } from "node:timers/promises";
import { loadTlModule } from "./helpers.mjs";

const { BoardState } = loadTlModule("pi/board/state.ts");

/** Visible details as plain text, one string per line. */
function detailTexts(state) {
	return state.visibleDetails().items.map((line) => line.map((segment) => segment.text).join(""));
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
