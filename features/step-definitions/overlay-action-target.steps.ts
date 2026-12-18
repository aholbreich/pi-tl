import { Given, When, Then, type DataTable } from "@cucumber/cucumber";
import type { Theme } from "@earendil-works/pi-coding-agent";
import assert from "node:assert/strict";
import { renderOverlayLines } from "../../src/pi/overlay/view.js";

type Snapshot = Parameters<typeof renderOverlayLines>[0];
interface ActionWorld {
  taskSummary: { snapshot: Snapshot; lines: string[] };
}

const SHORTCUTS = "i implement · r refine";

const theme = { fg: (_color: string, text: string) => text, bold: (text: string) => text } as Theme;

Given("the task summary contains these tasks:", function (this: ActionWorld, table: DataTable) {
  const tasks = table.hashes();
  for (const task of tasks) assert.ok(["Ready", "Pending", "Blocked", "Working"].includes(task.section));
  this.taskSummary = {
    snapshot: {
      ready: tasks.filter(task => task.section === "Ready"),
      pendingHuman: tasks.filter(task => task.section === "Pending").map(({ id, question }) => ({ id, pending: { question } })),
      blocked: tasks.filter(task => task.section === "Blocked"),
      working: tasks.filter(task => task.section === "Working").map(task => ({ task })),
      inProgress: tasks.filter(task => task.section === "Working"), stale: [],
    },
    lines: [],
  };
});

When("the developer views the task summary", function (this: ActionWorld) {
  this.taskSummary.lines = renderOverlayLines(this.taskSummary.snapshot, theme, 100);
});

Then("only {string} shows the implement and refine shortcuts", function (this: ActionWorld, id: string) {
  const { lines } = this.taskSummary;
  const legends = lines.filter(line => line.includes(SHORTCUTS));
  assert.equal(legends.length, 1);
  assert.ok(legends[0].startsWith(`next: ${id} `), `expected the shortcuts on the row of ${id}: ${legends[0]}`);
});

Then("only {string} shows the answer shortcut", function (this: ActionWorld, id: string) {
  const hinted = this.taskSummary.lines.filter(line => line.includes("a answer"));
  assert.equal(hinted.length, 1);
  assert.ok(hinted[0]?.startsWith(`? ${id} `));
});

Then("the task summary offers no implement or refine shortcut", function (this: ActionWorld) {
  const { snapshot, lines } = this.taskSummary;
  for (const task of snapshot.pendingHuman) assert.ok(lines.some(line => line.includes(`${task.id} `)), `missing ${task.id}`);
  assert.ok(lines.every(line => !line.includes(SHORTCUTS)));
});

Then("the task summary has {int} row(s)", function (this: ActionWorld, count: number) {
  assert.equal(this.taskSummary.lines.length, count, this.taskSummary.lines.join("\n"));
});

Then("the second row lists {string} as the next ready tasks", function (this: ActionWorld, ids: string) {
  assert.equal(this.taskSummary.lines[1], `then: ${ids}`);
});

Then("the second row shows {string} for {string}", function (this: ActionWorld, question: string, id: string) {
  assert.ok(this.taskSummary.lines[1]?.startsWith(`? ${id} ${question}`));
});
