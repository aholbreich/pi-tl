import assert from "node:assert/strict";
import { test } from "node:test";
import { chmod, mkdir, rm } from "node:fs/promises";
import { join } from "node:path";
import { createLedgerFixture } from "./ledger-fixture.mjs";
import { loadTlModule } from "./helpers.mjs";

const { createLedgerPort } = loadTlModule("infrastructure/create-ledger-port.ts");

const { LedgerFailure, ledgerErrorMessage } = loadTlModule("application/ledger-errors.ts");
for (const [code, expected] of Object.entries({
	INVALID_INPUT: /check the task ID and arguments/i,
	LEDGER_ALREADY_EXISTS: /already exists.*open it with \/tl-board/i,
	LEDGER_NOT_FOUND: /no task ledger.*\/tl-board/i,
	UNSUPPORTED_LEDGER: /unsupported ledger.*supports this ledger format/i,
	INVALID_LEDGER: /invalid ledger.*inspect the ledger files/i,
	TASK_NOT_FOUND: /not found.*refresh \/tl-board/i,
	IO_ERROR: /check the path, permissions, and disk space/i,
	LOCK_TIMEOUT: /busy.*nothing changed.*try again/i,
	UNSUPPORTED_PLATFORM: /unsupported platform.*supported writer/i,
	EVENT_APPEND_FAILED: /saved.*event was not.*do not repeat.*inspect/i,
})) {
	test(`${code} gives actionable guidance and retains the diagnostic`, () => {
		const message = ledgerErrorMessage(new LedgerFailure(code, "diagnostic"));
		assert.match(message, expected);
		assert.match(message, /diagnostic/);
	});
}

// Break only the append-only journal. The task document write should still succeed.
async function brokenJournal(t, tasks = []) {
	const fixture = await createLedgerFixture(tasks);
	t.after(fixture.cleanup);
	const journal = join(fixture.cwd, ".tl/events.jsonl");
	await rm(journal, { force: true });
	await mkdir(journal);
	return fixture.cwd;
}

test("a real partial write is read back and not replayed", async t => {
	const cwd = await brokenJournal(t, [{ id: "task-alpha" }]);
	const port = createLedgerPort();
	let attempts = 0;
	const report = await port.writeSteps(cwd, "task-alpha", [{ describe: "block", run(ledger) {
		attempts++;
		return ledger.block("task-alpha", { actor: "tester", message: "Missing release notes" });
	} }]);
	assert.equal(attempts, 1);
	assert.equal(report.failed.step, "block");
	assert.match(report.failed.message, /do not repeat/i);
	assert.match(report.failed.message, /task-alpha: blocked/);
});

test("partial creates report the saved ID and current status", { skip: process.getuid?.() === 0 || process.platform === "win32" }, async t => {
	// Creating a task reads history to allocate its ID before appending the event.
	const { cwd, cleanup } = await createLedgerFixture();
	t.after(cleanup);
	await chmod(join(cwd, ".tl/events.jsonl"), 0o444);
	const port = createLedgerPort();
	const report = await port.writeSteps(cwd, undefined, [{ describe: "create", run: ledger => ledger.create({ actor: "tester", title: "Saved despite missing event" }) }]);
	assert.match(report.failed.message, /Current status of task-[a-z0-9]+: open/);
});

test("partial removals report absence after checking the task", async t => {
	const cwd = await brokenJournal(t, [{ id: "task-alpha", status: "cancelled" }]);
	const port = createLedgerPort();
	const notices = [];
	assert.equal(await port.remove(cwd, "task-alpha", "No longer needed", message => notices.push(message)), false);
	assert.match(notices.at(-1), /task-alpha is no longer present/);
});
