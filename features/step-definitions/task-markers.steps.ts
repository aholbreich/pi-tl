import assert from "node:assert/strict";
import { Given, Then, When } from "@cucumber/cucumber";
import type { Theme } from "@earendil-works/pi-coding-agent";
import { BoardState } from "../../src/pi/board/state.js";
import { renderBoard } from "../../src/pi/board/view.js";
import { groupIntoSections } from "../../src/domain/sections.js";
import { renderOverlayLines } from "../../src/pi/overlay/view.js";

type MarkerTask = { id: string; title: string; priority: string; status: string };

interface MarkerWorld {
  task: MarkerTask;
  others?: MarkerTask[];
  rows: string[];
}

Given("a high priority ready task named {string}", function (this: MarkerWorld, title: string) {
  this.task = { id: "task-login", title, priority: "high", status: "open" };
});

Given("a low priority ready task", function (this: MarkerWorld) {
  this.others = [{ id: "task-later", title: "Tidy up later", priority: "low", status: "open" }];
});

When("the developer views the task on the board and in the task summary", function (this: MarkerWorld) {
  const ready = [this.task, ...(this.others ?? [])];
  const theme = {
    fg: (color: string, text: string) => color === "error" ? `<error>${text}</error>` : text,
    bg: (_color: string, text: string) => text,
    bold: (text: string) => text,
  } as Theme;
  const board = new BoardState(groupIntoSections(ready, ready, []), 76, {
    requestRender() {}, loadDetails: async () => "", done() {},
  });
  this.rows = [renderBoard(board, theme, 80), renderOverlayLines({ ready, inProgress: [], blocked: [], pendingHuman: [], stale: [] }, theme, 80)]
    .map(lines => {
      const row = lines.find(line => line.includes(this.task.title));
      assert.ok(row, `expected a task row for ${this.task.title}`);
      return row;
    });
});

Then("the board row shows the ready circle before the task ID", function (this: MarkerWorld) {
  assert.ok(this.rows[0]?.includes(`○ ${this.task.id} `), this.rows[0]);
});

Then("the task summary row starts with {string} before the task ID", function (this: MarkerWorld, label: string) {
  assert.ok(this.rows[1]?.startsWith(`${label} ${this.task.id} `), this.rows[1]);
});

Then("both task rows show the high priority triangle before the title", function (this: MarkerWorld) {
  for (const row of this.rows) assert.ok(row.includes(`<error>▲</error> ${this.task.title}`), row);
});

Then("only the board row shows the priority triangle", function (this: MarkerWorld) {
  const [board, summary] = this.rows;
  assert.ok(board?.includes(`<error>▲</error> ${this.task.title}`), board);
  assert.ok(summary?.startsWith(`next: ${this.task.id} ${this.task.title}`), summary);
});
