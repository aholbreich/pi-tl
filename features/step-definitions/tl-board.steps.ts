/**
 * Step definitions for tl-board.feature
 *
 * Uses Cucumber's World pattern so each scenario gets its own isolated
 * fixture, command registrations, and component state.
 */
import { After, Given, When, Then, setWorldConstructor, World } from "@cucumber/cucumber";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { join } from "node:path";
import { createLedgerFixture } from "../../tests/ledger-fixture.mjs";

const require = createRequire(import.meta.url);

// -----------------------------------------------------------------------
// World
// -----------------------------------------------------------------------

interface BoardStepWorld {
  cwd: string;
  calls: Array<{ cmd: string; args: string[] }>;
  sentMessages: Array<{ message: string; options?: Record<string, unknown> }>;
  component: { render(w: number): string[]; handleInput(d: string): void } | null;
  commands: Map<string, unknown>;
  shortcuts: Map<string, unknown>;
  result: unknown;
  ctx: Record<string, unknown>;
  cleanup: (() => void) | undefined;
}

class BoardWorld extends World {
  closed = false;
  cwd!: string;
  calls!: Array<{ cmd: string; args: string[] }>;
  sentMessages!: Array<{ message: string; options?: Record<string, unknown> }>;
  component!: { render(w: number): string[]; handleInput(d: string): void } | null;
  commands!: Map<string, unknown>;
  shortcuts!: Map<string, unknown>;
  result: unknown = undefined;
  ctx!: Record<string, unknown>;
  cleanup: (() => void) | undefined;
}

setWorldConstructor(BoardWorld);

// -----------------------------------------------------------------------
// Extension loader (mirrors tests/extension.test.mjs)
// -----------------------------------------------------------------------

function loadJiti() {
  try {
    return require("jiti");
  } catch {
    return require(join(process.cwd(), "node_modules/@earendil-works/pi-coding-agent/node_modules/jiti/lib/jiti.cjs"));
  }
}

function loadExtension() {
  const { createJiti } = loadJiti();
  const jiti = createJiti(join(process.cwd(), "tests/extension.test.mjs"));
  return jiti("../src/index.ts").default;
}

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
    "Blocked": "▲",
    "Pending human": "\\?",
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
  options: { child?: boolean; exec?: (cmd: string, args: string[]) => Promise<{ code: number; stdout: string; stderr: string }> } = {},
) {
  const fixture = await createLedgerFixture(tasks, { child: options.child });
  world.cleanup?.();
  world.cleanup = fixture.cleanup;
  world.cwd = fixture.cwd;
  world.calls = [];
  world.sentMessages = [];
  world.component = null;
  world.result = undefined;
  world.closed = false;

  const tools = new Map<string, unknown>();
  const commands = new Map<string, unknown>();
  const shortcuts = new Map<string, unknown>();

  const pi = {
    exec: async (cmd: string, args: string[]) => {
      world.calls.push({ cmd, args });
      if (options.exec) return options.exec(cmd, args);
      throw new Error(`unexpected CLI call: ${cmd} ${args.join(" ")}`);
    },
    sendUserMessage: (message: string, options?: Record<string, unknown>) => {
      world.sentMessages.push({ message, options });
    },
    registerTool: (tool: Record<string, unknown>) => tools.set(tool.name as string, tool),
    registerCommand: (name: string, cmd: unknown) => commands.set(name, cmd),
    registerShortcut: (key: string, shortcut: unknown) => shortcuts.set(key, shortcut),
    on: () => {},
  };

  loadExtension()(pi);

  world.commands = commands;
  world.shortcuts = shortcuts;
  world.ctx = {
    cwd: world.cwd,
    signal: undefined,
    hasUI: true,
    isIdle: () => true,
    sessionManager: { getSessionId: () => "session-7f3a" },
    ui: {
      custom: (factory: unknown, _options: unknown) => {
        const component = (factory as (
          tui: unknown, theme: unknown, kb: unknown, done: (r: unknown) => void,
        ) => {
          render: (w: number) => string[];
          handleInput: (d: string) => void;
        })({ requestRender: () => {} }, testTheme, {}, (result: unknown) => {
          world.result = result;
          world.closed = true;
          // Trigger the board's selection flow: openBoardAndHandleSelection
          // calls handleBoardSelection which calls pi.sendUserMessage.
          // Since we resolved immediately, the result is already stored.
          world._onDone?.(result);
        });
        world.component = component;
        // Return immediately so the board stays open for interaction.
        // The done callback stores world.result for assertion and triggers
        // handleBoardSelection via _onDone.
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

const BOARD_WIDTH = 80;

function board(world: BoardWorld) {
  assert.ok(world.component, "expected the board to be open");
  return world.component;
}

function rendered(world: BoardWorld): string {
  return board(world).render(BOARD_WIDTH).join("\n");
}

async function runCommand(world: BoardWorld, command: string) {
  const cmd = world.commands.get(command.replace(/^\//, "")) as { handler(args: string, ctx: unknown): Promise<void> } | undefined;
  assert.ok(cmd, `command ${command} not registered`);
  await cmd.handler("", world.ctx);
}

async function openDetails(world: BoardWorld, taskId: string) {
  const component = board(world);
  for (let i = 0; i < 50; i++) {
    const selected = component.render(BOARD_WIDTH).find((line) => line.includes("▸"));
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
    if (!world.component?.render(100).join("\n").includes("Loading task details")) return;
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

Given("a task ledger has the ready task {string} with a {int}-step checklist", async function (this: BoardWorld, taskId: string, steps: number) {
  const description = Array.from({ length: steps }, (_, i) => `Step ${i + 1} of the release checklist`).join("\n");
  await registerInto(this, [{ id: taskId, title: "Publish the release", description }]);
});

Given("a task ledger has the ready task {string} described as {string}", async function (this: BoardWorld, taskId: string, description: string) {
  await registerInto(this, [{ id: taskId, title: "Secure the release", description }]);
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
  const handler = this.shortcuts.get(shortcut.toLowerCase()) as { handler(ctx: unknown): Promise<void> } | undefined;
  assert.ok(handler, `shortcut handler for "${shortcut}" not found`);
  await handler.handler(this.ctx);
});

When("the developer opens the details of task {string}", async function (this: BoardWorld, taskId: string) {
  await openDetails(this, taskId);
});

When("the developer scrolls the details down one line", function (this: BoardWorld) {
  board(this).handleInput("j");
});

When("the developer leaves the details", function (this: BoardWorld) {
  // "q" closes the board from the list, so it is the key that must not close it here.
  board(this).handleInput("q");
});

// -----------------------------------------------------------------------
// Then
// -----------------------------------------------------------------------

Then("the board displays the task {string} under section {string}", function (this: BoardWorld, taskId: string, section: string) {
  const line = rendered(this).split("\n").find((l: string) => l.includes(taskId) && !l.includes("Task Ledger Board"));
  assert.ok(line, `expected row for ${taskId}`);
  assert.match(line, new RegExp(sectionIcon(section)));
  assert.doesNotMatch(line, new RegExp(`${section}:`));
});

Then("the board does not display the task {string}", function (this: BoardWorld, taskId: string) {
  assert.ok(!rendered(this).includes(taskId));
});

Then("the board lists tasks in this order:", function (this: BoardWorld, dataTable: { raw(): string[][] }) {
  const text = rendered(this);
  const ids = dataTable.raw().slice(1).map(([id]) => id);
  const positions = ids.map((id) => text.indexOf(id));
  assert.ok(positions.every((position) => position >= 0), "expected every task in the rendered board");
  assert.deepEqual([...positions].sort((a, b) => a - b), positions);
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
  assert.match(rendered(this), new RegExp(`│ ${text} +│`));
});

Then("the details show no scroll indicator", function (this: BoardWorld) {
  assert.doesNotMatch(rendered(this), /Showing \d+-\d+ of \d+ lines/);
});

After({ tags: "@tl-board" }, function (this: BoardWorld) {
  this.cleanup?.();
});
