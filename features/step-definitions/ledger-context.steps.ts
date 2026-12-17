import { After, Given, When, Then } from "@cucumber/cucumber";
import assert from "node:assert/strict";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import taskLedgerExtension from "../../src/index.js";
import { createDirectoryFixture, createLedgerFixture, makeInvalidLedger } from "../../tests/ledger-fixture.mjs";
import { registerAgentTools, SESSION_ACTOR, sessionManager } from "../support/agent-fixture.js";

const BASE = "Base prompt";
const GUIDANCE = `${BASE}\n\nA task ledger exists in this repository. Use the tl_* tools for ledger work. `;
type Fixture = { cwd: string; cleanup(): void };
type Turn = (event: { systemPrompt: string }, ctx: unknown) => Promise<{ systemPrompt: string } | undefined>;
type ContextWorld = { repo: Fixture; prompt: string; id: string; turn?: Turn };

async function startTurn(world: ContextWorld) {
	if (!world.turn) {
		taskLedgerExtension({
			registerTool() {}, registerCommand() {}, registerShortcut() {},
			on(event: string, handler: Turn) { if (event === "before_agent_start") world.turn = handler; },
		} as unknown as ExtensionAPI);
	}
	assert.ok(world.turn);
	const result = await world.turn({ systemPrompt: BASE }, { cwd: world.repo.cwd, sessionManager });
	world.prompt = result?.systemPrompt ?? BASE;
}

Given("the task ledger contains a ready task {string} titled {string}", async function (this: ContextWorld, id: string, title: string) {
	this.repo = await createLedgerFixture([{ id, title }]);
	this.id = id;
});

Given("this session has an expired claim and another session has an active claim", async function (this: ContextWorld) {
	this.repo = await createLedgerFixture([
		{ id: "task-old", status: "stale", actor: SESSION_ACTOR },
		{ id: "task-other", status: "in_progress", actor: "pi:other" },
	]);
});

Given("this session holds five active claims", async function (this: ContextWorld) {
	this.repo = await createLedgerFixture(Array.from({ length: 5 }, (_, i) => ({
		id: `task-${i + 1}`, status: "in_progress", actor: SESSION_ACTOR,
	})));
});

Given("the task ledger cannot be read", function (this: ContextWorld) {
	this.repo = createDirectoryFixture();
	makeInvalidLedger(this.repo.cwd);
});

Given("the repository has no task ledger for the agent", function (this: ContextWorld) {
	this.repo = createDirectoryFixture();
});

When("the agent claims the task between turns", async function (this: ContextWorld) {
	await startTurn(this);
	assert.equal(this.prompt, GUIDANCE);
	const result = await registerAgentTools(this.repo.cwd)("tl_claim", { id: this.id });
	assert.ok(!result.isError);
	await startTurn(this);
});

When("the agent starts a turn", async function (this: ContextWorld) { await startTurn(this); });

Then("the next turn names {string} with the title {string} and its lease expiry", function (this: ContextWorld, id: string, title: string) {
	assert.ok(this.prompt.startsWith(`${GUIDANCE}\nThis session holds the claim on ${id} ("${title}", lease expires at `));
	assert.match(this.prompt, /\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ\)\.$/);
});

Then("the agent sees only the usual ledger guidance", function (this: ContextWorld) { assert.equal(this.prompt, GUIDANCE); });
Then("the agent sees three claim reminders", function (this: ContextWorld) {
	assert.equal(this.prompt.match(/^This session holds the claim on /gm)?.length, 3);
});
Then("the agent sees that two more claims are not shown", function (this: ContextWorld) {
	assert.ok(this.prompt.endsWith("2 more active claims not shown."));
});
Then("the turn proceeds without ledger context", function (this: ContextWorld) { assert.equal(this.prompt, BASE); });

After({ tags: "@ledger-context" }, function (this: ContextWorld) { this.repo?.cleanup(); });
