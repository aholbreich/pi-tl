---
id: task-9x9
title: 'BDD: Clean up tl-board.feature'
status: "done"
priority: medium
type: chore
created_at: 2026-12-12T15:38:25Z
updated_at: 2026-12-13T01:32:46Z
created_by: claude-code
assignee: null
depends_on:
  - task-say
tags:
  - bdd
  - cleanup
references:
  - features/tl-board.feature
  - features/step-definitions/tl-board.steps.ts
---

## Description

135 lines, 15 scenarios. Problems:
- Key presses as UI mechanics ("presses the \"a\" key", "\"q\" key"). Say what the developer does instead ("shows all tasks", "leaves the details"). Keep exact keys only in the shortcut scenario.
- Styling scenarios with no When that check characters ("rounded top border", "vertical border characters", "compact pointer"). Move these to board-component unit tests or remove.
- Summary-count scenarios go straight from Given to Then.
- Data tables are misaligned (task-stale row, depends-on tables). Scenario title "Press q in details view returns to list not close the board" doesn't read well.
- The three details-scrolling scenarios may fit better in their own feature file.

Acceptance: follows the guidelines and the vocabulary from task-say. No behavior loses coverage (BDD or unit). npm run test:bdd passes.

## Notes

- 2026-12-13T01:32:46Z [pi:01a26cc3-6cac-75a4-824c-730fb04c8ed7] note: tl-board.feature: 9 scenarios with aligned tables, actions instead of keys (runs "/tl-board", shows all tasks; only Alt+L keeps its key), counts scenarios now have a When. Found the old "focused mode" counts scenario actually ran in all mode (board auto-shows all with ≤1 focused task); added a second ready task so it really tests focused mode. New features/board-task-details.feature: prerequisites, first 18 lines of a 40-step checklist ("Showing 1-18 of 55 lines"), scrolling one line, short details without indicator, leaving details keeps the board open. Frame styling scenario moved to a unit test in tests/board-component.test.mjs. Unused steps removed. npm run verify passes (297 tests, 62 scenarios). Commit 7e2ece3.
