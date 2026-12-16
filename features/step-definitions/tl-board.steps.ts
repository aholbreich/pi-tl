/**
 * Step definitions for tl-board.feature
 *
 * Uses Cucumber's World pattern so each scenario gets its own isolated
 * fixture, command registrations, and component state.
 */
import { After, Given, When, Then, setWorldConstructor, World } from "@cucumber/cucumber";
import assert from "node:assert/strict";
import { sessionManager } from "../support/agent-fixture.js";
import taskLedgerExtension from "../../src/index.js";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { createLedgerFixture, recordFixtureEvent } from "../../tests/ledger-fixture.mjs";

class BoardWorld extends World {
  closed = false;
  terminal = { columns: 80, rows: 40 };
  overlay!: { width: number };
  cwd!: string;
  component!: { render(w: number): string[]; handleInput(d: string): void } | null;
  commands!: Map<string, unknown>;
  shortcuts!: Map<string, unknown>;
  ctx!: Record<string, unknown>;
  cleanup: (() => void) | undefined;
}

setWorldConstructor(BoardWorld);

const testTheme = {
  fg: (_c: string, t: string) => t,
  bg: (_c: string, t: string) => t,
  bold: (t: string) => t,
};

function sectionIcon(section: string): string {
  const icons: Record<string, string> = {
    "Ready": "○",
    "Waiting": "◌",
    "In progress": "◐",
    "Blocked": "⊘",
    "Pending human": "?",
    "Stale claims": "◇",
    "Done": "✓",
    "Cancelled": "✗",
  };
  return icons[section] ?? section;
}

// -----------------------------------------------------------------------
// Register extension + open board
// -----------------------------------------------------------------------

async function registerInto(
  world: BoardWorld,
  tasks: Array<Record<string, unknown>>,
  options: { child?: boolean } = {},
) {
  const fixture = await createLedgerFixture(tasks, { child: options.child });
  world.cleanup?.();
  world.cleanup = fixture.cleanup;
  world.cwd = fixture.cwd;
  world.component = null;
  world.closed = false;

  const tools = new Map<string, unknown>();
  const commands = new Map<string, unknown>();
  const shortcuts = new Map<string, unknown>();

  const pi = {
    registerTool: (tool: Record<string, unknown>) => tools.set(tool.name as string, tool),
    registerCommand: (name: string, cmd: unknown) => commands.set(name, cmd),
    registerShortcut: (key: string, shortcut: unknown) => shortcuts.set(key, shortcut),
    on: () => {},
  };

  taskLedgerExtension(pi as unknown as ExtensionAPI);

  world.commands = commands;
  world.shortcuts = shortcuts;
  world.ctx = {
    cwd: world.cwd,
    signal: undefined,
    hasUI: true,
    isIdle: () => true,
    sessionManager,
    ui: {
      custom: (factory: unknown, options: { overlayOptions: { width: number } }) => {
        world.overlay = options.overlayOptions;
        const component = (factory as (
          tui: unknown, theme: unknown, kb: unknown, done: (r: unknown) => void,
        ) => {
          render: (w: number) => string[];
          handleInput: (d: string) => void;
        })({ terminal: world.terminal, requestRender: () => {} }, testTheme, {}, () => { world.closed = true; });
        world.component = component;
        // Return immediately so the board stays open for interaction.
        return undefined;
      },
      select: async () => "first-option",
      editor: async () => "captured text",
      input: async (_title: string, _placeholder?: string) => "lifecycle reason from board",
      confirm: async () => true,
      notify: () => {},
      setStatus: () => {},
      setWidget: () => {},
      theme: testTheme,
    },
  };

  return { shortcuts };
}

Given("the terminal has {int} columns", function (this: BoardWorld, columns: number) {
  this.terminal.columns = columns;
});

When("the developer narrows the terminal to {int} columns", function (this: BoardWorld, columns: number) {
  this.terminal.columns = columns;
});

When("the developer presses {string} on the board", function (this: BoardWorld, key: string) {
  board(this).handleInput(key);
});

Then("the board shows the {string} preset at {int} columns", function (this: BoardWorld, preset: string, width: number) {
  assert.equal(this.overlay.width, width);
  assert.ok(rendered(this).includes(`w ${preset}`));
});

Then("the details of task {string} remain open", function (this: BoardWorld, id: string) {
  assert.ok(rendered(this).includes(`Board - ${id}`));
  assert.ok(rendered(this).includes("esc/b back"));
});

const DESCRIPTION = "Tag the release and publish the package";

function checklist(steps: number): string {
  return Array.from({ length: steps }, (_, i) => `Step ${i + 1} of the release checklist`).join("\n");
}

function board(world: BoardWorld) {
  assert.ok(world.component, "expected the board to be open");
  return world.component;
}

function rendered(world: BoardWorld): string {
  return board(world).render(world.overlay.width).join("\n");
}

function taskRows(world: BoardWorld) {
  return rendered(world).split("\n").flatMap(line => {
    const match = /^│ [▸ ] (\S+) (\S+) /.exec(line);
    return match ? [{ icon: match[1], id: match[2] }] : [];
  });
}

async function runCommand(world: BoardWorld, command: string) {
  const cmd = world.commands.get(command.replace(/^\//, "")) as { handler(args: string, ctx: unknown): Promise<void> } | undefined;
  assert.ok(cmd, `command ${command} not registered`);
  await cmd.handler("", world.ctx);
}

async function openDetails(world: BoardWorld, taskId: string) {
  const component = board(world);
  for (let i = 0; i < 50; i++) {
    const selected = component.render(world.overlay.width).find((line) => line.includes("▸"));
    if (selected?.includes(taskId)) {
      component.handleInput("\r");
      await waitForTaskDetails(world);
      return;
    }
    component.handleInput("j");
  }
  assert.fail(`Task ${taskId} is not reachable`);
}

async function waitForTaskDetails(world: BoardWorld) {
  for (let attempt = 0; attempt < 20; attempt++) {
    await new Promise((resolve) => setTimeout(resolve, 5));
    if (!world.component?.render(world.overlay.width).join("\n").includes("Loading task details")) return;
  }
  assert.fail("task details did not finish loading");
}

// -----------------------------------------------------------------------
// Given
// -----------------------------------------------------------------------

Given("a task ledger has a ready task {string}", async function (this: BoardWorld, taskId: string) {
  await registerInto(this, [{ id: taskId, title: "Open the board from the keyboard", status: "open", priority: "medium" }]);
});

Given("a task ledger has the following tasks:", async function (this: BoardWorld, dataTable: { raw(): string[][] }) {
  const tasks = dataTable.raw().slice(1).map(([id, title, status, priority, dependencies]) => ({
    id,
    title,
    status: status || "open",
    priority: priority || "medium",
    tags: ["test"],
    depends_on: dependencies ? dependencies.split(",").map((dependency) => dependency.trim()) : [],
  }));
  await registerInto(this, tasks);
});

Given("a task ledger in a parent directory has a ready task {string}", async function (this: BoardWorld, taskId: string) {
  await registerInto(this, [{ id: taskId, title: "Parent task", status: "open", priority: "medium" }], { child: true });
});

Given("a task ledger has the task {string} waiting for the answer to {string}", async function (this: BoardWorld, taskId: string, question: string) {
  await registerInto(this, [{ id: taskId, title: "Sign in with SSO", status: "pending_human", question, description: DESCRIPTION }]);
});

Given("a task ledger has the task {string} with a {int}-step checklist waiting for the answer to {string}", async function (this: BoardWorld, taskId: string, steps: number, question: string) {
  await registerInto(this, [{ id: taskId, title: "Sign in with SSO", status: "pending_human", question, description: checklist(steps) }]);
});

Given("the history of task {string} records {string}", function (this: BoardWorld, taskId: string, event: string) {
  recordFixtureEvent(this.cwd, taskId, event);
});

Given("a task ledger has the ready task {string} with a {int}-step checklist", async function (this: BoardWorld, taskId: string, steps: number) {
  await registerInto(this, [{ id: taskId, title: "Publish the release", description: checklist(steps) }]);
});

Given("a task ledger has the ready task {string} described as {string}", async function (this: BoardWorld, taskId: string, description: string) {
  await registerInto(this, [{ id: taskId, title: "Secure the release", description }]);
});

Given("a task ledger has the ready task {string} with {int} prerequisites and {int} references", async function (this: BoardWorld, taskId: string, prerequisites: number, references: number) {
  const dependencies = Array.from({ length: prerequisites }, (_, i) => ({ id: `task-prep${i + 1}`, title: `Prepare step ${i + 1}`, status: "done" }));
  await registerInto(this, [
    ...dependencies,
    {
      id: taskId,
      title: "Publish the release",
      tags: ["release"],
      depends_on: dependencies.map((dependency) => dependency.id),
      references: Array.from({ length: references }, (_, i) => `docs/release/step-${i + 1}.md`),
      description: DESCRIPTION,
    },
  ]);
});

Given("the developer has run {string}", async function (this: BoardWorld, command: string) {
  await runCommand(this, command);
});

Given("the developer has opened the details of task {string}", async function (this: BoardWorld, taskId: string) {
  await runCommand(this, "/tl-board");
  await openDetails(this, taskId);
});

// -----------------------------------------------------------------------
// When
// -----------------------------------------------------------------------

When("the developer runs {string}", async function (this: BoardWorld, command: string) {
  await runCommand(this, command);
});

When("the developer runs {string} from a child directory", async function (this: BoardWorld, command: string) {
  assert.match(this.cwd, /[\\/]packages[\\/]/, "the fixture must start in a child directory");
  await runCommand(this, command);
});

When("the developer shows all tasks", function (this: BoardWorld) {
  board(this).handleInput("a");
});

When("the developer presses the {string} shortcut", async function (this: BoardWorld, shortcut: string) {
  // The focused board receives terminal input instead of the editor's shortcuts.
  if (this.component && !this.closed && shortcut === "Alt+L") {
    this.component.handleInput("\x1b[108;3u");
    return;
  }
  const handler = this.shortcuts.get(shortcut.toLowerCase()) as { handler(ctx: unknown): Promise<void> } | undefined;
  assert.ok(handler, `shortcut handler for "${shortcut}" not found`);
  await handler.handler(this.ctx);
});

Then("the board is closed", function (this: BoardWorld) {
  assert.equal(this.closed, true);
});

When("the developer opens the details of task {string}", async function (this: BoardWorld, taskId: string) {
  await openDetails(this, taskId);
});

When("the developer scrolls the details down one line", function (this: BoardWorld) {
  board(this).handleInput("j");
});

When("the developer scrolls the details down {int} lines", function (this: BoardWorld, lines: number) {
  for (let i = 0; i < lines; i++) board(this).handleInput("j");
});

When("the developer toggles the task history", function (this: BoardWorld) {
  board(this).handleInput("h");
});

When("the developer toggles the references", function (this: BoardWorld) {
  board(this).handleInput("\t");
});

When("the developer leaves the details", function (this: BoardWorld) {
  // "q" closes the board from the list, so it is the key that must not close it here.
  board(this).handleInput("q");
});

// -----------------------------------------------------------------------
// Then
// -----------------------------------------------------------------------

Then("the board displays the task {string} under section {string}", function (this: BoardWorld, taskId: string, section: string) {
  assert.equal(taskRows(this).find(row => row.id === taskId)?.icon, sectionIcon(section), `expected ${taskId} under ${section}`);
});

Then("the board does not display the task {string}", function (this: BoardWorld, taskId: string) {
  const rows = taskRows(this);
  assert.ok(rows.length, "expected a populated board");
  assert.ok(!rows.some(row => row.id === taskId));
});

Then("the board lists tasks in this order:", function (this: BoardWorld, dataTable: { raw(): string[][] }) {
  assert.deepEqual(taskRows(this).map(row => row.id), dataTable.raw().slice(1).map(([id]) => id));
});

Then("the board shows a {string} count of {int}", function (this: BoardWorld, label: string, count: number) {
  const icon = sectionIcon(label);
  assert.ok(rendered(this).includes(`${icon} ${label} ${count}`), `expected summary to include "${icon} ${label} ${count}"`);
});

Then("the board stays open", function (this: BoardWorld) {
  assert.equal(this.closed, false);
});

Then("the board does not show {string}", function (this: BoardWorld, text: string) {
  assert.ok(!rendered(this).includes(text));
});

Then("the details show {string}", function (this: BoardWorld, text: string) {
  assert.ok(rendered(this).includes(text), `expected the details to show "${text}"`);
});

Then("the details do not show {string}", function (this: BoardWorld, text: string) {
  assert.ok(!rendered(this).includes(text), `expected the details not to show "${text}"`);
});

Then("the details scroll indicator reads {string}", function (this: BoardWorld, text: string) {
  assert.ok(rendered(this).includes(` ${text} ┄`), `expected the details rule to read "${text}"`);
});

Then("the details show no scroll indicator", function (this: BoardWorld) {
  assert.doesNotMatch(rendered(this), / body \d+-\d+\/\d+ ┄/);
});

Then("the details show at most {int} lines before the description", function (this: BoardWorld, limit: number) {
  const lines = board(this).render(this.overlay.width);
  const detailsStart = lines.findIndex((line) => /^│ ─+ │$/.test(line)) + 1;
  const descriptionAt = lines.findIndex((line) => line.includes(DESCRIPTION));
  assert.ok(descriptionAt > 0, "expected the description to be visible");
  // Rules only separate parts of the details; they carry no task facts.
  const before = lines.slice(detailsStart, descriptionAt).filter((line) => /^│ +[^\s│┄]/.test(line) && !line.includes("Description"));
  assert.ok(before.length <= limit, `expected at most ${limit} lines before the description, got:\n${before.join("\n")}`);
});

Then("the details show the question {string} above the description", function (this: BoardWorld, question: string) {
  const lines = board(this).render(this.overlay.width);
  const questionAt = lines.findIndex((line) => line.includes(question));
  assert.ok(questionAt > 0, `expected the details to show "${question}"`);
  assert.ok(questionAt < lines.findIndex((line) => line.includes(DESCRIPTION)), "expected the question before the description");
});

Then("the details offer to answer the question", function (this: BoardWorld) {
  assert.match(rendered(this), /│ a answer /);
});

After({ tags: "@tl-board" }, function (this: BoardWorld) {
  this.cleanup?.();
});
