import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdir, rm } from "node:fs/promises";
import { join } from "node:path";
import { LedgerError, openLedger } from "@aholbreich/tl-sdk";
import { createLedgerFixture } from "./ledger-fixture.mjs";
import { loadTlModule } from "./helpers.mjs";

const { ledgerErrorMessage, LedgerWriteFeedback } = loadTlModule("ledger-feedback.ts");
for (const [code, expected] of Object.entries({
	INVALID_INPUT: /check the task ID and arguments/i,
	LEDGER_ALREADY_EXISTS: /already exists.*open it with \/tl-board/i,
	LEDGER_NOT_FOUND: /no task ledger.*\/tl-init/i,
	UNSUPPORTED_LEDGER: /unsupported ledger.*supports this ledger format/i,
	INVALID_LEDGER: /invalid ledger.*inspect the ledger files/i,
	TASK_NOT_FOUND: /not found.*refresh \/tl-board/i,
	IO_ERROR: /check the path, permissions, and disk space/i,
	LOCK_TIMEOUT: /busy.*nothing changed.*try again/i,
	UNSUPPORTED_PLATFORM: /unsupported platform.*supported writer/i,
	EVENT_APPEND_FAILED: /saved.*event was not.*do not repeat.*inspect/i,
})) {
	test(`${code} gives actionable guidance and retains the SDK diagnostic`, () => {
		const message = ledgerErrorMessage(new LedgerError(code, "diagnostic"));
		assert.match(message, expected);
		assert.match(message, /diagnostic/);
	});
}

test("a real SDK partial write is read back and not replayed", async t => {
	const fixture = await createLedgerFixture([{ id: "task-alpha" }]);
	t.after(fixture.cleanup);
	const ledger = await openLedger(fixture.cwd);
	const journal = join(fixture.cwd, ".tl/events.jsonl");
	await rm(journal);
	await mkdir(journal);
	const writer = new LedgerWriteFeedback();
	let attempts = 0;
	await assert.rejects(writer.run(ledger, "task-alpha", () => {}, () => {
		attempts++;
		return ledger.block("task-alpha", { actor: "tester", message: "Missing release notes" });
	}), error => {
		assert.equal(error.cause.code, "EVENT_APPEND_FAILED");
		assert.match(error.message, /task-alpha: blocked/);
		return true;
	});
	assert.equal(attempts, 1);
});

test("partial creates can reread the generated ID and partial removals report absence", async () => {
	for (const creating of [true, false]) {
		const writer = new LedgerWriteFeedback();
		const id = "task-a12";
		const ledger = { lockMode: async () => "native", readTask: async key => {
			assert.equal(key, id);
			if (creating) return { id, status: "open" };
			throw new LedgerError("TASK_NOT_FOUND", "missing");
		} };
		await assert.rejects(writer.run(ledger, creating ? undefined : id, assert.fail, async () => {
			throw new LedgerError("EVENT_APPEND_FAILED", `${id} was ${creating ? "stored" : "removed"}; inspect history before retrying`);
		}), creating ? /task-a12: open/ : /task-a12 is no longer present/);
	}
});
