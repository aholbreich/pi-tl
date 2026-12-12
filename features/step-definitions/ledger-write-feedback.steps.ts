import { Given, When, Then } from "@cucumber/cucumber";
import assert from "node:assert/strict";
import { LedgerError } from "@aholbreich/tl-sdk";
import { LedgerWriteFeedback } from "../../src/ledger-feedback.js";

function scenario(mode: "busy" | "partial" | "fallback") {
	const reporter = new LedgerWriteFeedback();
	const warnings: string[] = [];
	const reads: string[] = [];
	let writes = 0;
	return {
		warnings, reads, writes: () => writes,
		update: () => reporter.run({
			lockMode: async () => mode === "fallback" ? "fallback" : "native",
			readTask: async (id) => { reads.push(id); return { id, status: "blocked" }; },
		}, "task-deploy", message => warnings.push(message), async () => {
			writes++;
			if (mode === "busy") throw new LedgerError("LOCK_TIMEOUT", "Ledger is busy");
			if (mode === "partial") throw new LedgerError("EVENT_APPEND_FAILED", "task-deploy was stored; inspect history before retrying");
		}),
	};
}
interface FeedbackWorld { feedback: ReturnType<typeof scenario>; error?: Error }
Given("another writer keeps the ledger busy", function (this: FeedbackWorld) { this.feedback = scenario("busy"); });
Given("the ledger can save the task but cannot record its history event", function (this: FeedbackWorld) { this.feedback = scenario("partial"); });
Given("only the fallback lock is available", function (this: FeedbackWorld) { this.feedback = scenario("fallback"); });
When("the developer attempts to update the task", async function (this: FeedbackWorld) {
	await assert.rejects(this.feedback.update(), error => { this.error = error; return true; });
});
Then("the message says nothing changed and suggests trying again", function (this: FeedbackWorld) {
	assert.match(this.error!.message, /busy.*nothing changed.*try again/i);
	assert.equal(this.feedback.writes(), 1);
	assert.deepEqual(this.feedback.reads, []);
});
Then("the task is read back without repeating the change", function (this: FeedbackWorld) {
	assert.deepEqual(this.feedback.reads, ["task-deploy"]);
	assert.equal(this.feedback.writes(), 1);
});
Then("the message reports the current task status and asks the developer to inspect its history", function (this: FeedbackWorld) {
	assert.match(this.error!.message, /was saved.*event was not.*inspect.*history.*task-deploy: blocked/i);
});
When("the developer makes two task changes in the same session", async function (this: FeedbackWorld) {
	await this.feedback.update();
	await this.feedback.update();
});
Then("the developer receives one warning to avoid concurrent CLI writes", function (this: FeedbackWorld) {
	assert.equal(this.feedback.writes(), 2);
	assert.equal(this.feedback.warnings.length, 1);
	assert.match(this.feedback.warnings[0], /avoid concurrent writes.*CLI/);
});
