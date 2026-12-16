import { After, Given, Then, When } from "@cucumber/cucumber";
import assert from "node:assert/strict";
import { createInitFixture } from "../../tests/init-fixture.mjs";

import { captureDriver } from "../../tests/capture-fixture.mjs";

interface InitWorld {
  driver: ReturnType<typeof captureDriver>;
  idea: string;
  initFixture: ReturnType<typeof createInitFixture>;
}

Given("a repository without a task ledger", function (this: InitWorld) {
  this.initFixture = createInitFixture();
});

Given("a package directory inside a repository with a task ledger", async function (this: InitWorld) {
  this.initFixture = createInitFixture({ child: true });
  await this.initFixture.makeParentLedger();
});

Given("a repository whose ledger path is taken by a file", function (this: InitWorld) {
  this.initFixture = createInitFixture();
  this.initFixture.blockLedgerPath();
});

Given("a repository with an empty task ledger", async function (this: InitWorld) {
  this.initFixture = createInitFixture();
  await this.initFixture.makeParentLedger();
});

When("the developer accepts the task ledger invitation at startup", async function (this: InitWorld) {
  await this.initFixture.start();
  assert.equal(this.initFixture.prompts.length, 1);
});

When("the developer creates {string} from the board with n", async function (this: InitWorld, title: string) {
  this.driver = captureDriver(this.initFixture);
  await this.driver.play("n", title + "\r");
});

When("the developer creates {string} with Alt+N", async function (this: InitWorld, title: string) {
  this.driver = captureDriver(this.initFixture);
  await this.driver.playShortcut("alt+n", title + "\r");
  assert.equal(this.initFixture.confirmations.length, 0);
});

When("the developer creates {string} with Alt+N and confirms task ledger initialization", async function (this: InitWorld, title: string) {
  this.driver = captureDriver(this.initFixture);
  await this.driver.playShortcut("alt+n", title + "\r");
  assert.equal(this.initFixture.confirmations.length, 1);
});

When("the developer requests suggestions for {string}", function (this: InitWorld, idea: string) {
  this.idea = idea;
  this.driver = captureDriver(this.initFixture, { drafts: [{ title: "Fix login" }, { title: "Update documentation" }] });
});

When("the developer approves only the first suggestion", async function (this: InitWorld) {
  await this.driver.play("n", this.idea + "\t", ["\x1b[B", " ", "\r"]);
  assert.equal(this.driver.calls.length, 1);
});

When("the developer presses Alt+L and confirms task ledger initialization", async function (this: InitWorld) {
  await this.initFixture.run(true);
  assert.equal(this.initFixture.confirmations.length, 1);
});

When("the developer confirms task ledger initialization", async function (this: InitWorld) {
  await this.initFixture.run(true);
});

When("the developer declines task ledger initialization", async function (this: InitWorld) {
  await this.initFixture.run(false);
});

When("the developer opens the board from the package directory", async function (this: InitWorld) {
  await this.initFixture.run();
});

Then("a task ledger exists in the repository", function (this: InitWorld) {
  assert.equal(this.initFixture.initialized(), true);
});

Then("no task ledger exists in the repository", function (this: InitWorld) {
  assert.equal(this.initFixture.initialized(), false);
});

Then("no task ledger exists in the package directory", function (this: InitWorld) {
  assert.equal(this.initFixture.initialized(), false);
});

Then("the task summary is refreshed", function (this: InitWorld) {
  assert.equal(this.initFixture.refreshCount(), 1);
});

Then("the task summary is not refreshed", function (this: InitWorld) {
  assert.equal(this.initFixture.refreshCount(), 0);
});

Then("the empty board offers task capture", function (this: InitWorld) {
  assert.match(this.initFixture.boards[0], /Press n to create your first task/);
});

Then("the board selects the new task {string}", async function (this: InitWorld, title: string) {
  const task = (await this.driver.tasks()).find(task => task.title === title);
  assert.ok(task);
  assert.ok(this.driver.screens.at(-1)?.includes(`Task Ledger Board - ${task.id}`));
});

Then("no model is called", function (this: InitWorld) {
  assert.equal(this.driver.calls.length, 0);
});

Then("the ledger contains {string}", async function (this: InitWorld, title: string) {
  assert.ok((await this.driver.tasks()).some(task => task.title === title));
});

Then("no board is opened", function (this: InitWorld) {
  assert.ok(!this.driver.screens.some(screen => screen.includes("Task Ledger Board")));
});

Then("the ledger does not contain {string}", async function (this: InitWorld, title: string) {
  assert.ok(!(await this.driver.tasks()).some(task => task.title === title));
});

Then("the developer is not asked to confirm initialization", function (this: InitWorld) {
  assert.equal(this.initFixture.confirmations.length, 0);
});

Then("the developer is told that initialization failed", function (this: InitWorld) {
  assert.ok(this.initFixture.notifications.some(({ message, level }) => level === "error" && /initialization failed/i.test(message)));
  assert.ok(!this.initFixture.notifications.some(({ message }) => /Initialized task ledger/.test(message)));
});

After({ tags: "@ledger-onboarding" }, function (this: InitWorld) {
  this.initFixture?.cleanup();
});
