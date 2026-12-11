import assert from "node:assert/strict";
import { test } from "node:test";
import { loadTlModule } from "./helpers.mjs";

const { listTasks, showTask } = loadTlModule("ledger-queries.ts");
const ctx = { cwd: "/repo", signal: undefined };
const tl = (result) => ({ exec: async () => ({ code: 0, stdout: "", stderr: "", ...result }) });

test("listTasks returns the tasks tl prints, including incomplete ones", async () => {
	const tasks = [{ id: "task-a01", title: "Deploy staging" }, { title: "Only title" }, {}];
	assert.deepEqual(await listTasks(tl({ stdout: JSON.stringify(tasks) }), ctx, ["ready", "--json"]), tasks);
});

for (const stdout of ["[]", "null", "null\n"]) {
	test(`listTasks treats ${JSON.stringify(stdout)} as an empty list`, async () => {
		assert.deepEqual(await listTasks(tl({ stdout }), ctx, ["stale", "--json"]), []);
	});
}

for (const stdout of ["", "not JSON", "[{\"id\":", "{}", "42", "\"text\""]) {
	test(`listTasks rejects ${JSON.stringify(stdout)} instead of reporting an empty ledger`, async () => {
		await assert.rejects(listTasks(tl({ stdout }), ctx, ["ready", "--json"]), /^Error: tl ready --json returned invalid task JSON$/);
	});
}

for (const [result, message] of [
	[{ code: 1, stderr: "Ledger unavailable\n", stdout: "ignored" }, "Ledger unavailable"],
	[{ code: 1, stdout: "Ledger locked\n" }, "Ledger locked"],
	[{ code: 3 }, "tl ready --json failed with exit code 3"],
]) {
	test(`listTasks reports a failed query as "${message}"`, async () => {
		await assert.rejects(listTasks(tl(result), ctx, ["ready", "--json"]), { message });
	});
}

test("listTasks passes a custom timeout to tl", async () => {
	let options;
	await listTasks({ exec: async (_cmd, _args, o) => { options = o; return { code: 0, stdout: "[]" }; } }, ctx, ["ready", "--json"], { timeoutMs: 10_000 });
	assert.equal(options.timeout, 10_000);
});

test("showTask falls back to the error when tl prints no details", async () => {
	assert.equal(await showTask(tl({ stdout: "ID: task-a01\n" }), ctx, "task-a01"), "ID: task-a01");
	assert.equal(await showTask(tl({ code: 1, stderr: "Not found\n" }), ctx, "task-a01"), "Not found");
	assert.equal(await showTask(tl({ code: 1 }), ctx, "task-a01"), "tl show task-a01 exited with 1");
});
