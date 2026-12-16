import { After, Given, Then, When } from "@cucumber/cucumber";
import { openLedger } from "@aholbreich/tl-sdk";
import type { ExtensionUIContext } from "@earendil-works/pi-coding-agent";
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import { createLedgerPort } from "../../src/infrastructure/create-ledger-port.js";
import { TaskSummaryController } from "../../src/pi/overlay/controller.js";
import { createLedgerFixture } from "../../tests/ledger-fixture.mjs";

/** Longer than the watcher's debounce, so a missing refresh is not just a late one. */
const SETTLE_MS = 600;

const theme = { fg: (_color: string, text: string) => text, bold: (text: string) => text };

type Live = {
	cwd: string;
	cleanup: () => void;
	overlay: TaskSummaryController;
	statuses: string[];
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
		ui: {
			theme,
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

When("another program claims {string}", async function (this: LiveWorld, id: string) {
	const result = await (await openLedger(this.live.cwd)).claim(id, { actor: "terminal:alice" });
	assert.notEqual(result.kind, "rejected");
});

/** The rendered summary line that mentions the task, or undefined when the task is not shown. */
function summaryLine(live: Live, id: string): string | undefined {
	return live.widget.current?.({ requestRender() {} }, theme).render(100).find((line) => line.includes(id));
}

Then("the task summary automatically shows {string} as active", async function (this: LiveWorld, id: string) {
	const deadline = Date.now() + 5_000;
	while (!summaryLine(this.live, id)?.includes("◐") && Date.now() < deadline) await delay(25);
	assert.ok(summaryLine(this.live, id)?.includes("◐"), `expected ${id} in the active section: ${summaryLine(this.live, id)}`);
	assert.match(this.live.statuses.at(-1) ?? "", /^tasks: 0 ready ◐1 · /);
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
