import { After, Given, Then, When } from "@cucumber/cucumber";
import type { ExtensionUIContext } from "@earendil-works/pi-coding-agent";
import assert from "node:assert/strict";
import { createDirectoryFixture, createLedgerFixture, makeInvalidLedger, makeUnsupportedLedger } from "../../tests/ledger-fixture.mjs";
import { createLedgerPort } from "../../src/infrastructure/create-ledger-port.js";
import { TaskSummaryController } from "../../src/pi/overlay/controller.js";
import { altPrefix } from "../../src/pi/shared/keys.js";

const NEW_TASK_HINT = `· ${altPrefix()} n new`;
const LEDGER_AND_NEW_HINTS = `· ${altPrefix()} l ledger · n new`;

const theme = {
	fg: (_color: string, text: string) => text,
};

type Fixture = Awaited<ReturnType<typeof createLedgerFixture>> | ReturnType<typeof createDirectoryFixture>;

interface OverlayStatusWorld {
	overlayStatus: {
		fixture: Fixture;
		statuses: Array<{ key: string; value: string }>;
		widgets: unknown[];
		overlay?: TaskSummaryController;
	};
}

function state(world: OverlayStatusWorld) {
	assert.ok(world.overlayStatus, "expected an overlay status fixture");
	return world.overlayStatus;
}

function setFixture(world: OverlayStatusWorld, fixture: Fixture) {
	world.overlayStatus = {
		fixture,
		statuses: [],
		widgets: [],
	};
}

Given("no task ledger exists in the working directory or its parents", function (this: OverlayStatusWorld) {
	setFixture(this, createDirectoryFixture({ child: true }));
});

Given("an empty task ledger exists in the working directory", async function (this: OverlayStatusWorld) {
	setFixture(this, await createLedgerFixture());
});

Given("a parent directory task ledger contains one ready task", async function (this: OverlayStatusWorld) {
	setFixture(this, await createLedgerFixture([{ id: "task-parent", title: "Parent task" }], { child: true }));
});

Given("a task ledger with a done task, a ready task, a task waiting on it and a cancelled task", async function (this: OverlayStatusWorld) {
	setFixture(this, await createLedgerFixture([
		{ id: "task-done", status: "done" },
		{ id: "task-ready" },
		{ id: "task-waiting", depends_on: ["task-ready"] },
		{ id: "task-dropped", status: "cancelled" },
	]));
});

Given("a task ledger where every task is done", async function (this: OverlayStatusWorld) {
	setFixture(this, await createLedgerFixture([{ id: "task-a", status: "done" }, { id: "task-b", status: "done" }]));
});

Given("an invalid task ledger exists in the working directory", function (this: OverlayStatusWorld) {
	const fixture = createDirectoryFixture();
	makeInvalidLedger(fixture.cwd);
	setFixture(this, fixture);
});

Given("an unsupported task ledger exists in the working directory", function (this: OverlayStatusWorld) {
	const fixture = createDirectoryFixture();
	makeUnsupportedLedger(fixture.cwd);
	setFixture(this, fixture);
});

async function refresh(world: OverlayStatusWorld, cwd: string) {
	const current = state(world);
	const overlay = new TaskSummaryController(createLedgerPort());
	current.overlay = overlay;
	await overlay.refresh({
		cwd,
		signal: undefined,
		hasUI: true,
		ui: {
			theme,
			notify() {},
			setStatus: (key: string, value: string) => current.statuses.push({ key, value }),
			setWidget: (_key: string, value: unknown) => current.widgets.push(value),
		} as ExtensionUIContext,
	} as Parameters<TaskSummaryController["refresh"]>[0]);
}

When("the task summary refreshes", async function (this: OverlayStatusWorld) {
	await refresh(this, state(this).fixture.cwd);
});

When("the task summary refreshes from its child directory", async function (this: OverlayStatusWorld) {
	await refresh(this, state(this).fixture.cwd);
});

Then("the footer status shows {string}", function (this: OverlayStatusWorld, text: string) {
	assert.equal(state(this).statuses.at(-1)?.value, text);
});

Then("the footer status shows {string} followed by the new task hint", function (this: OverlayStatusWorld, text: string) {
	assert.equal(state(this).statuses.at(-1)?.value, `${text} ${NEW_TASK_HINT}`);
});

Then("the footer status shows {string} followed by the ledger and new task hints", function (this: OverlayStatusWorld, text: string) {
	assert.equal(state(this).statuses.at(-1)?.value, `${text} ${LEDGER_AND_NEW_HINTS}`);
});

Then("the footer status shows one ready task", function (this: OverlayStatusWorld) {
	assert.match(state(this).statuses.at(-1)?.value ?? "", /^tasks: 1 ready\b/);
});

Then("the footer status ends with the ledger and new task hints", function (this: OverlayStatusWorld) {
	const status = state(this).statuses.at(-1)?.value ?? "";
	assert.ok(status.endsWith(` ${LEDGER_AND_NEW_HINTS}`), status);
});

Then("the task summary is hidden", function (this: OverlayStatusWorld) {
	const { widgets } = state(this);
	assert.ok(widgets.length, "expected the refresh to update the task summary");
	assert.equal(widgets.at(-1), undefined);
});

Then("the task summary is visible", function (this: OverlayStatusWorld) {
	assert.equal(typeof state(this).widgets.at(-1), "function");
});

function errorWidgetText(world: OverlayStatusWorld): string {
	const factory = state(world).widgets.at(-1) as
		| ((tui: { requestRender(): void }, theme: typeof theme) => { render(width: number): string[] })
		| undefined;
	assert.ok(factory, "expected an error widget");
	return factory({ requestRender() {} }, theme).render(100).join("\n");
}

Then("the task summary identifies an invalid task ledger", function (this: OverlayStatusWorld) {
	assert.match(errorWidgetText(this), /invalid ledger/i);
});

Then("the task summary identifies an unsupported task ledger", function (this: OverlayStatusWorld) {
	assert.match(errorWidgetText(this), /unsupported ledger/i);
});

After({ tags: "@overlay-status" }, function (this: OverlayStatusWorld) {
	this.overlayStatus?.overlay?.dispose();
	this.overlayStatus?.fixture.cleanup();
});
