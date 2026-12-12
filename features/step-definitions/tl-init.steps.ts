import { After, Given, Then, When } from "@cucumber/cucumber";
import assert from "node:assert/strict";
import { createInitFixture } from "../../tests/init-fixture.mjs";

interface InitWorld {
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

When("the developer confirms task ledger initialization", async function (this: InitWorld) {
  await this.initFixture.run(true);
});

When("the developer declines task ledger initialization", async function (this: InitWorld) {
  await this.initFixture.run(false);
});

When("the developer requests task ledger initialization", async function (this: InitWorld) {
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

Then("the developer is told that a task ledger already exists", function (this: InitWorld) {
  assert.ok(this.initFixture.notifications.some(({ message, level }) => level === "info" && /already exists/.test(message)));
});

Then("the developer is not asked to confirm initialization", function (this: InitWorld) {
  assert.equal(this.initFixture.confirmations.length, 0);
});

Then("the developer is told that initialization failed", function (this: InitWorld) {
  assert.ok(this.initFixture.notifications.some(({ message, level }) => level === "error" && /initialization failed/i.test(message)));
  assert.ok(!this.initFixture.notifications.some(({ message }) => /Initialized task ledger/.test(message)));
});

After({ tags: "@tl-init" }, function (this: InitWorld) {
  assert.deepEqual(this.initFixture?.execCalls ?? [], [], "initialization must not run any process");
  this.initFixture?.cleanup();
});
