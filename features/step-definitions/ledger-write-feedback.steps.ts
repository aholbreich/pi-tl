import { After, Given, Then, When } from "@cucumber/cucumber";
import { openLedger } from "@aholbreich/tl-sdk";
import { registerAgentTools, type Notice, type ToolResult } from "../support/agent-fixture.js";
import assert from "node:assert/strict";
import { mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { createLedgerFixture } from "../../tests/ledger-fixture.mjs";

interface FeedbackWorld {
	feedback?: {
		cwd: string;
		cleanup: () => void;
		execute: ReturnType<typeof registerAgentTools>;
		results: ToolResult[];
		notices: Notice[];
		lockBefore?: { saved: boolean; value: string | undefined };
	};
}

function feedback(world: FeedbackWorld) {
	assert.ok(world.feedback, "the ledger exists");
	return world.feedback;
}

function lastText(world: FeedbackWorld): string {
	const result = feedback(world).results.at(-1);
	assert.ok(result, "the agent called a tool");
	return result.content.map((part) => part.text).join("\n");
}

async function updateTask(world: FeedbackWorld, params: Record<string, unknown>) {
	const { execute, results } = feedback(world);
	results.push(await execute("tl_update", params));
}

Given("the ledger holds the task {string}", async function (this: FeedbackWorld, id: string) {
	const fixture = await createLedgerFixture([{ id, title: "Roll out the new release" }]);
	const notices: Notice[] = [];
	this.feedback = { cwd: fixture.cwd, cleanup: fixture.cleanup, execute: registerAgentTools(fixture.cwd, notices), results: [], notices };
});

Given("the ledger cannot record history events", function (this: FeedbackWorld) {
	// A directory in place of the journal makes every append fail with EISDIR,
	// for root too, while task files stay writable.
	const journal = join(feedback(this).cwd, ".tl", "events.jsonl");
	rmSync(journal);
	mkdirSync(journal);
});

Given("the ledger cannot prevent other tools from writing at the same time", function (this: FeedbackWorld) {
	const state = feedback(this);
	state.lockBefore = { saved: true, value: process.env.TL_SDK_LOCK };
	process.env.TL_SDK_LOCK = "fallback";
});

When("the agent blocks {string} because {string}", async function (this: FeedbackWorld, id: string, reason: string) {
	await updateTask(this, { id, status: "blocked", reason });
});

When("the agent adds the note {string} to {string}", async function (this: FeedbackWorld, note: string, id: string) {
	await updateTask(this, { id, note });
});

Then("the agent is told the change to {string} was saved", function (this: FeedbackWorld, id: string) {
	assert.equal(feedback(this).results.at(-1)?.isError, true);
	assert.ok(lastText(this).includes(id), lastText(this));
	assert.match(lastText(this), /change was saved, but its history event was not/i);
});

Then("the agent is told {string} is now blocked", function (this: FeedbackWorld, id: string) {
	assert.match(lastText(this), new RegExp(`Current status of ${id}: blocked`));
});

Then("the agent is told not to repeat the change", function (this: FeedbackWorld) {
	assert.match(lastText(this), /do not repeat the write/i);
});

Then("{string} has the reason {string} recorded exactly once", async function (this: FeedbackWorld, id: string, reason: string) {
	const task = await (await openLedger(feedback(this).cwd)).readTask(id);
	assert.equal(task.status, "blocked");
	assert.equal(feedback(this).results.length, 1);
	assert.equal(task.notes.filter((note) => note.message === reason).length, 1);
});

Then("the developer sees one notice to avoid simultaneous changes from other tools", function (this: FeedbackWorld) {
	const { results, notices } = feedback(this);
	assert.equal(results.length, 2);
	assert.ok(results.every((result) => !result.isError), "both notes were saved");
	const lock = notices.filter(({ message }) => /avoid concurrent writes.*CLI/.test(message));
	assert.deepEqual(lock.map(({ level }) => level), ["info"]);
});

Then("the agent's replies do not mention simultaneous changes", function (this: FeedbackWorld) {
	for (const result of feedback(this).results) {
		assert.doesNotMatch(result.content.map((part) => part.text).join("\n"), /concurrent|lock/i);
	}
});

After({ tags: "@ledger-write-feedback" }, function (this: FeedbackWorld) {
	const state = this.feedback;
	if (!state) return;
	if (state.lockBefore) {
		if (state.lockBefore.value === undefined) delete process.env.TL_SDK_LOCK;
		else process.env.TL_SDK_LOCK = state.lockBefore.value;
	}
	state.cleanup();
});
