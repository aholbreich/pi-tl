import { After, Given, Then, When } from "@cucumber/cucumber";
import { openLedger } from "@aholbreich/tl-sdk";
import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import assert from "node:assert/strict";
import { chmodSync } from "node:fs";
import { join } from "node:path";
import taskLedgerExtension from "../../src/index.js";
import { createLedgerFixture } from "../../tests/ledger-fixture.mjs";

type ToolResult = { content: Array<{ type: "text"; text: string }>; details: Record<string, unknown>; isError?: boolean };
type Tool = { execute(id: string, params: unknown, signal: undefined, onUpdate: undefined, ctx: unknown): Promise<ToolResult> };

interface FeedbackWorld {
	feedback?: {
		cwd: string;
		cleanup: () => void;
		tools: Map<string, Tool>;
		results: ToolResult[];
		eventsFile?: string;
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
	const { cwd, tools, results } = feedback(world);
	const ctx = { cwd, sessionManager: { getSessionId: () => "session-7f3a" } } as unknown as ExtensionContext;
	results.push(await tools.get("tl_update")!.execute("call", params, undefined, undefined, ctx));
}

Given("the ledger holds the task {string}", async function (this: FeedbackWorld, id: string) {
	const fixture = await createLedgerFixture([{ id, title: "Roll out the new release" }]);
	const tools = new Map<string, Tool>();
	taskLedgerExtension({
		on: () => {},
		registerTool: (tool: Tool & { name: string }) => tools.set(tool.name, tool),
		registerCommand: () => {},
		registerShortcut: () => {},
		exec: async () => assert.fail("agent tools must not invoke the CLI"),
	} as unknown as ExtensionAPI);
	this.feedback = { cwd: fixture.cwd, cleanup: fixture.cleanup, tools, results: [] };
});

Given("the ledger cannot record history events", function (this: FeedbackWorld) {
	if (process.getuid?.() === 0) return "skipped"; // file permissions are not enforced for root
	const state = feedback(this);
	state.eventsFile = join(state.cwd, ".tl", "events.jsonl");
	chmodSync(state.eventsFile, 0o444);
});

Given("the ledger can only use the fallback lock", function (this: FeedbackWorld) {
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

Then("the agent received one warning to avoid concurrent writes from the tl CLI", function (this: FeedbackWorld) {
	const { results } = feedback(this);
	assert.equal(results.length, 2);
	assert.ok(results.every((result) => !result.isError), "both notes were saved");
	const warnings = results.flatMap((result) => result.content.flatMap((part) => part.text.split("\n"))).filter((line) => /avoid concurrent writes/.test(line));
	assert.equal(warnings.length, 1);
	assert.match(warnings[0]!, /avoid concurrent writes.*CLI/);
});

After({ tags: "@ledger-write-feedback" }, function (this: FeedbackWorld) {
	const state = this.feedback;
	if (!state) return;
	if (state.lockBefore) {
		if (state.lockBefore.value === undefined) delete process.env.TL_SDK_LOCK;
		else process.env.TL_SDK_LOCK = state.lockBefore.value;
	}
	if (state.eventsFile) chmodSync(state.eventsFile, 0o644);
	state.cleanup();
});
