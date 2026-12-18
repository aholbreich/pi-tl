import { After, Given, Then, When } from "@cucumber/cucumber";
import { openLedger } from "@aholbreich/tl-sdk";
import type { ExtensionUIContext } from "@earendil-works/pi-coding-agent";
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import { createLedgerPort } from "../../src/infrastructure/create-ledger-port.js";
import { TaskSummaryController } from "../../src/pi/overlay/controller.js";
import { altPrefix } from "../../src/pi/shared/keys.js";
import { createLedgerFixture } from "../../tests/ledger-fixture.mjs";

/** Longer than the watcher's debounce, so a missing refresh is not just a late one. */
const SETTLE_MS = 600;
const SESSION_ID = "session-live";

const theme = { fg: (_color: string, text: string) => text, bold: (text: string) => text };

type Live = {
	cwd: string;
	cleanup: () => void;
	overlay: TaskSummaryController;
	statuses: string[];
	workingMessage?: string | undefined;
	widget: { current: WidgetFactory | undefined };
};

type WidgetFactory = (tui: { requestRender(): void }, theme: typeof theme) => { render(width: number): string[] };

interface LiveWorld { live: Live }

Given("the task summary shows the ready task {string}", async function (this: LiveWorld, id: string) {
	const fixture = await createLedgerFixture([{ id, title: "Sign in with SSO" }]);
	const statuses: string[] = [];
	const overlay = new TaskSummaryController(createLedgerPort());
	const widget: Live["widget"] = { current: undefined };
	this.live = { cwd: fixture.cwd, cleanup: fixture.cleanup, overlay, statuses, widget };
	await overlay.refresh({
		cwd: fixture.cwd,
		signal: undefined,
		hasUI: true,
		sessionManager: { getSessionId: () => SESSION_ID },
		ui: {
			theme,
			setWorkingMessage: (message?: string) => { this.live.workingMessage = message; },
			setStatus: (_key: string, value: string) => statuses.push(value),
			setWidget: (_key: string, value: unknown) => { widget.current = value as WidgetFactory | undefined; },
		} as unknown as ExtensionUIContext,
	} as Parameters<TaskSummaryController["refresh"]>[0]);
	assert.match(statuses.at(-1) ?? "", /^tasks: 1 ready · /);
	assert.ok(summaryLine(this.live, id), `expected ${id} in the summary`);
	assert.ok(!summaryLine(this.live, id)?.includes("◐"), `expected ${id} to be ready, not active`);
});

Given("the session has ended", function (this: LiveWorld) {
	this.live.overlay.dispose();
});

async function claimAs(live: Live, id: string, actor: string): Promise<void> {
	const result = await (await openLedger(live.cwd)).claim(id, { actor });
	assert.notEqual(result.kind, "rejected");
}

When("another program claims {string}", async function (this: LiveWorld, id: string) {
	await claimAs(this.live, id, "terminal:alice");
});

When("another program asks {string} on {string}", async function (this: LiveWorld, question: string, id: string) {
	await (await openLedger(this.live.cwd)).ask(id, { actor: "terminal:alice", question });
});

When("this session's agent claims {string}", async function (this: LiveWorld, id: string) {
	await claimAs(this.live, id, `pi:${SESSION_ID}`);
});

/** Wait for the watcher to pick up the change. */
async function eventually(check: () => boolean): Promise<void> {
	const deadline = Date.now() + 5_000;
	while (!check() && Date.now() < deadline) await delay(25);
}

/** The rendered summary line that mentions the task, or undefined when the task is not shown. */
function summaryLine(live: Live, id: string): string | undefined {
	return live.widget.current?.({ requestRender() {} }, theme).render(100).find((line) => line.includes(id));
}

Then("the task summary automatically stops offering {string}", async function (this: LiveWorld, id: string) {
	await eventually(() => summaryLine(this.live, id) === undefined);
	assert.equal(summaryLine(this.live, id), undefined);
});

Then("the task summary automatically shows {string} for {string}", async function (this: LiveWorld, question: string, id: string) {
	const preview = `? ${id} ${question}`;
	await eventually(() => summaryLine(this.live, id)?.startsWith(preview) ?? false);
	assert.ok(summaryLine(this.live, id)?.startsWith(preview), summaryLine(this.live, id));
});

Then("the task summary offers Alt+A for {string}", function (this: LiveWorld, id: string) {
	assert.ok(summaryLine(this.live, id)?.endsWith(`${altPrefix()} a answer`));
	assert.equal(this.live.overlay.firstPendingTaskId(), id);
});

Then("the footer status counts one active task", function (this: LiveWorld) {
	assert.match(this.live.statuses.at(-1) ?? "", /^tasks: 0 ready ◐1 · /);
});

Then("the task summary automatically shows only {string} as this session's work", async function (this: LiveWorld, id: string) {
	const working = new RegExp(`^now: +${id} .* working <1m$`);
	await eventually(() => working.test(summaryLine(this.live, id) ?? ""));
	const lines = this.live.widget.current?.({ requestRender() {} }, theme).render(100) ?? [];
	assert.equal(lines.length, 1, lines.join("\n"));
	assert.match(lines[0] ?? "", working);
});

Then("the editor keeps its default working message", function (this: LiveWorld) {
	assert.equal(this.live.workingMessage, undefined);
});

Then("the editor shows {string} instead of the default working message", function (this: LiveWorld, id: string) {
	assert.equal(this.live.workingMessage, id);
});

Then("the task summary stays hidden", async function (this: LiveWorld) {
	assert.equal(this.live.widget.current, undefined);
	await delay(SETTLE_MS);
	assert.equal(this.live.widget.current, undefined);
});

After({ tags: "@overlay-live-refresh" }, function (this: LiveWorld) {
	this.live?.overlay.dispose();
	this.live?.cleanup();
});
