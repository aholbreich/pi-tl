import { After, Given, Then, When } from "@cucumber/cucumber";
import type { ExtensionUIContext } from "@earendil-works/pi-coding-agent";
import assert from "node:assert/strict";
import { chmodSync, existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { createDirectoryFixture, createLedgerFixture, makeInvalidLedger, makeUnsupportedLedger } from "../../tests/ledger-fixture.mjs";
import { createLedgerPort } from "../../src/infrastructure/create-ledger-port.js";
import { TaskLedgerOverlay } from "../../src/pi/overlay/controller.js";

const theme = {
	fg: (color: string, text: string) => `[${color}]${text}[/${color}]`,
};

type Fixture = Awaited<ReturnType<typeof createLedgerFixture>> | ReturnType<typeof createDirectoryFixture>;

interface OverlayStatusWorld {
	overlayStatus: {
		fixture: Fixture;
		statuses: Array<{ key: string; value: string }>;
		widgets: unknown[];
		brokenCli?: { directory: string; invocationMarker: string };
		overlay?: TaskLedgerOverlay;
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

Given("a task ledger contains one ready task", async function (this: OverlayStatusWorld) {
	setFixture(this, await createLedgerFixture([{ id: "task-ready", title: "Ready task" }]));
});

Given("the tl CLI is unavailable to the overlay", function (this: OverlayStatusWorld) {
	const directory = mkdtempSync(join(tmpdir(), "pi-tl-broken-cli-"));
	const invocationMarker = join(directory, "invoked");
	writeFileSync(join(directory, "tl"), `#!/bin/sh\ntouch "${invocationMarker}"\nexit 1\n`);
	chmodSync(join(directory, "tl"), 0o755);
	state(this).brokenCli = { directory, invocationMarker };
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
	const overlay = new TaskLedgerOverlay(createLedgerPort());
	current.overlay = overlay;
	const path = process.env.PATH;
	if (current.brokenCli) process.env.PATH = [current.brokenCli.directory, path].join(delimiter);
	try {
		await overlay.refresh({
			cwd,
			signal: undefined,
			hasUI: true,
			ui: {
				theme,
				setStatus: (key: string, value: string) => current.statuses.push({ key, value }),
				setWidget: (_key: string, value: unknown) => current.widgets.push(value),
			} as ExtensionUIContext,
		} as Parameters<TaskLedgerOverlay["refresh"]>[0]);
	} finally {
		process.env.PATH = path;
	}
}

When("the task ledger overlay refreshes", async function (this: OverlayStatusWorld) {
	await refresh(this, state(this).fixture.cwd);
});

When("the task ledger overlay refreshes from its child directory", async function (this: OverlayStatusWorld) {
	await refresh(this, state(this).fixture.cwd);
});

Then("the footer status shows {string} in {string} color", function (this: OverlayStatusWorld, text: string, color: string) {
	assert.equal(state(this).statuses.at(-1)?.value, `[${color}]${text}[/${color}]`);
});

Then("the footer status shows one ready task", function (this: OverlayStatusWorld) {
	assert.equal(state(this).statuses.at(-1)?.value, "[success]tl:[/success] [accent]○1[/accent]");
});

Then("the task ledger overlay widget is hidden", function (this: OverlayStatusWorld) {
	assert.equal(state(this).widgets.at(-1), undefined);
});

Then("the task ledger overlay widget is visible", function (this: OverlayStatusWorld) {
	assert.equal(typeof state(this).widgets.find((widget) => typeof widget === "function"), "function");
});

Then("the overlay does not invoke the tl CLI", function (this: OverlayStatusWorld) {
	assert.ok(state(this).brokenCli, "expected the unavailable CLI to be installed on PATH");
	assert.equal(existsSync(state(this).brokenCli!.invocationMarker), false);
});

function errorWidgetText(world: OverlayStatusWorld): string {
	const factory = state(world).widgets.find((widget) => typeof widget === "function") as
		| ((tui: { requestRender(): void }, theme: typeof theme) => { render(width: number): string[] })
		| undefined;
	assert.ok(factory, "expected an error widget");
	return factory({ requestRender() {} }, theme).render(100).join("\n");
}

Then("the error widget identifies an invalid task ledger", function (this: OverlayStatusWorld) {
	assert.match(errorWidgetText(this), /invalid ledger/i);
});

Then("the error widget identifies an unsupported task ledger", function (this: OverlayStatusWorld) {
	assert.match(errorWidgetText(this), /unsupported ledger/i);
});

After({ tags: "@overlay-status" }, function (this: OverlayStatusWorld) {
	this.overlayStatus?.overlay?.dispose();
	if (this.overlayStatus?.brokenCli) rmSync(this.overlayStatus.brokenCli.directory, { recursive: true, force: true });
	this.overlayStatus?.fixture.cleanup();
});
