import { Given, When, Then, type DataTable } from "@cucumber/cucumber";
import type { Theme } from "@earendil-works/pi-coding-agent";
import assert from "node:assert/strict";
import { renderOverlayLines } from "../../src/pi/overlay/view.js";

type Snapshot = Parameters<typeof renderOverlayLines>[0];
interface ActionWorld {
  taskSummary: { snapshot: Snapshot; lines: string[] };
}

const theme = { fg: (_color: string, text: string) => text, bold: (text: string) => text } as Theme;

Given("the task summary contains these tasks:", function (this: ActionWorld, table: DataTable) {
  const tasks = table.hashes();
  for (const task of tasks) assert.ok(["Ready", "Pending"].includes(task.section));
  this.taskSummary = {
    snapshot: {
      ready: tasks.filter(task => task.section === "Ready"),
      pendingHuman: tasks.filter(task => task.section === "Pending"),
      inProgress: [], blocked: [], stale: [],
    },
    lines: [],
  };
});

When("the developer views the task summary", function (this: ActionWorld) {
  this.taskSummary.lines = renderOverlayLines(this.taskSummary.snapshot, theme, 100);
});

Then("only {string} shows the implement, refine and plan shortcuts", function (this: ActionWorld, id: string) {
  const { lines } = this.taskSummary;
  const legends = lines.filter(line => line.includes("Alt:"));
  assert.equal(legends.length, 1);
  assert.ok(legends[0].includes("Alt: i implement · r refine · p plan"));
  assert.ok(lines[lines.indexOf(legends[0]) - 1]?.includes(id), `expected shortcuts beneath ${id}`);
});

Then("the task summary shows no action legend", function (this: ActionWorld) {
  const { snapshot, lines } = this.taskSummary;
  for (const task of snapshot.pendingHuman) assert.ok(lines.some(line => line.includes(`${task.id} `)), `missing ${task.id}`);
  assert.ok(lines.every(line => !line.includes("Alt:")));
});
