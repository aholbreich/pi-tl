import { After, Given, Then, When } from "@cucumber/cucumber";
import assert from "node:assert/strict";
import type { ExtensionContext, Theme } from "@earendil-works/pi-coding-agent";
import { openTaskLedgerBoard, type TaskLedgerBoardComponent } from "../../src/pi/board/controller.js";
import { createLedgerPort } from "../../src/infrastructure/create-ledger-port.js";
import { createLedgerFixture } from "../../tests/ledger-fixture.mjs";

type FixtureTask = { id: string; title: string };

// Each title is too long for one line on an 80-column board and short enough for two.
const TWO_LINE_TITLES = [
  "Show blocked prerequisites on the board so developers can see why a task waits",
  "Explain in the footer status why the task ledger could not be read from disk",
  "Let developers answer a pending question from the board without opening the editor",
  "Keep the task summary in step with ledger changes made by other agents in parallel",
  "Warn the agent before it claims a task that another session is still working on",
  "Record who cancelled a task so the history explains why the work was abandoned",
  "Offer to create a task ledger when the developer opens the board in a new repository",
  "Group finished and cancelled tasks at the bottom of the board behind the show-all key",
  "Describe each agent tool with examples so prompts name the right tool on the first try",
  "Remove cancelled tasks only after the developer confirms the removal on the board",
];

const plain = (line: string) => line.replace(/<\/?(?:fg-[A-Za-z]+|bold)>/g, "");

const theme = {
  fg: (color: string, text: string) => `<fg-${color}>${text}</fg-${color}>`,
  bg: (_color: string, text: string) => text,
  bold: (text: string) => `<bold>${text}</bold>`,
} as Theme;

interface WrapWorld {
  wrap: {
    width: number;
    tasks: FixtureTask[];
    component?: TaskLedgerBoardComponent;
    cleanup?: () => void;
  };
}

type Listing = { entries: Map<string, string[]>; indicator: string };

/** The task rows between the board's two dividers, grouped by task, without the frame. */
function listing(world: WrapWorld): Listing {
  const { component, width } = world.wrap;
  assert.ok(component, "expected the board to be open");
  const lines = component.render(width).map(plain);
  const dividers = lines.flatMap((line, index) => /^│ ─+ │$/.test(line) ? [index] : []);
  assert.equal(dividers.length, 2, "expected the task list between two dividers");
  const entries = new Map<string, string[]>();
  let current: string[] | undefined;
  let indicator = "";
  for (const line of lines.slice(dividers[0] + 1, dividers[1])) {
    assert.equal(line.length, width, "task rows must stay inside the board frame");
    const row = line.slice(2, -2).trimEnd();
    if (row.trimStart().startsWith("Showing ")) {
      indicator = row.trim();
      continue;
    }
    const id = /^[▸·] \S+ (task-[\w-]+) /.exec(row)?.[1];
    if (id) entries.set(id, current = []);
    assert.ok(current, `unexpected row before the first task: ${row}`);
    current.push(row);
  }
  return { entries, indicator };
}

/** The title text of a listed task, joined across its lines. */
function titleOf(rows: string[]): string {
  const column = /^[▸·] \S+ task-[\w-]+ \S+ /.exec(rows[0])?.[0].length;
  assert.ok(column, `expected task metadata before the title: ${rows[0]}`);
  return rows.map((row) => row.slice(column)).join(" ");
}

function assertCompleteTitles(world: WrapWorld, ids: string[]): void {
  const { entries } = listing(world);
  assert.deepEqual([...entries.keys()], ids);
  for (const [id, rows] of entries) {
    assert.equal(rows.length, 2, `expected the title of ${id} on two lines`);
    assert.equal(titleOf(rows), world.wrap.tasks.find((task) => task.id === id)!.title);
  }
}

async function openBoard(world: WrapWorld): Promise<void> {
  const fixture = await createLedgerFixture(world.wrap.tasks);
  world.wrap.cleanup = fixture.cleanup;
  const ctx = {
    cwd: fixture.cwd, signal: undefined,
    ui: {
      custom: async (factory: Function) => {
        world.wrap.component = factory({ requestRender: () => {} }, theme, {}, () => assert.fail("board unexpectedly closed"));
      },
      notify: (message: string) => assert.fail(message),
    },
  } as unknown as ExtensionContext;
  await openTaskLedgerBoard(createLedgerPort(), ctx);
}

Given("the board is {int} columns wide", function (this: WrapWorld, width: number) {
  this.wrap = { width, tasks: [] };
});

Given("a task ledger has the ready task {string} titled {string}", function (this: WrapWorld, id: string, title: string) {
  this.wrap.tasks.push({ id, title });
});

Given("a task ledger has the ready task {string} with the title:", function (this: WrapWorld, id: string, title: string) {
  this.wrap.tasks.push({ id, title: title.trim() });
});

Given("a task ledger has {int} ready tasks whose titles each take two lines", function (this: WrapWorld, count: number) {
  assert.ok(count <= TWO_LINE_TITLES.length);
  this.wrap.tasks.push(...TWO_LINE_TITLES.slice(0, count).map((title, index) => ({
    id: `task-${String(index + 1).padStart(2, "0")}`, title,
  })));
});

Given("the developer has opened the board", async function (this: WrapWorld) {
  await openBoard(this);
});

When("the developer opens the board", async function (this: WrapWorld) {
  await openBoard(this);
});

When("the developer moves the selection down {int} times", function (this: WrapWorld, times: number) {
  for (let i = 0; i < times; i++) this.wrap.component!.handleInput("\x1b[B");
});

Then("the board lists {string} as:", function (this: WrapWorld, id: string, expected: string) {
  assert.deepEqual(listing(this).entries.get(id), expected.split("\n").map((line) => line.trimEnd()));
});

Then("the board lists {int} tasks with complete titles", function (this: WrapWorld, count: number) {
  assert.equal(listing(this).entries.size, count);
  assertCompleteTitles(this, this.wrap.tasks.slice(0, count).map((task) => task.id));
});

Then("the board lists the tasks from {string} to {string} with complete titles", function (this: WrapWorld, first: string, last: string) {
  const ids = this.wrap.tasks.map((task) => task.id);
  const start = ids.indexOf(first), end = ids.indexOf(last);
  assert.ok(start >= 0 && end >= start, `expected task range ${first} to ${last}`);
  assertCompleteTitles(this, ids.slice(start, end + 1));
});

Then("the list scroll indicator reads {string}", function (this: WrapWorld, text: string) {
  assert.equal(listing(this).indicator, text);
});

After({ tags: "@title-wrap" }, function (this: WrapWorld) {
  this.wrap?.cleanup?.();
});
