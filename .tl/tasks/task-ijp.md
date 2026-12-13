---
id: task-ijp
title: 'BDD: Rewrite task-title-wrap.feature with concrete examples'
status: "done"
priority: high
type: chore
created_at: 2026-12-12T15:38:25Z
updated_at: 2026-12-13T01:28:03Z
created_by: claude-code
assignee: null
depends_on:
  - task-say
tags:
  - bdd
  - cleanup
references:
  - features/task-title-wrap.feature
  - features/step-definitions/task-title-wrap.steps.ts
  - src/board-view.ts
---

## Description

Lowest quality feature in the suite. Problems:
- Background has an abstract Given ("at least one task has a title longer than the available line width"). Most scenarios don't need it.
- The When steps are conditions, not actions ("When a task title exceeds...").
- No concrete data: no titles, widths or IDs.
- Steps describe implementation ("scroll offset is entry-based, not line-based", "prefix (icon, id, priority)", ellipsis character, accent color).
- Conjunctions and capitals in steps ("do NOT"). The user story is written as one comma sentence and uses "user".

Do: rewrite with real task titles and a fixed board width, one behavior per scenario. Drop scenarios that belong in unit tests (selection styling) or that tests/board-component.test.mjs already covers. Update the step definitions to match and delete unused ones.

Acceptance: follows docs/gherkin-guidelines.md and the vocabulary from task-say. npm run test:bdd passes.

## Notes

- 2026-12-13T01:28:03Z [pi:01a26cc3-6cac-75a4-824c-730fb04c8ed7] note: Rewrote features/task-title-wrap.feature: Background only fixes an 80-column board; 4 scenarios with real IDs/titles: short title on one line and long title continuing below (both as exact doc-string rows), 10 two-line tasks still list 8 with "Showing 1-8 of 10", moving down 8 scrolls by one whole task (task-02..task-09, "Showing 2-9 of 10"). Dropped implementation-worded scenarios; selection styling moved to a unit test in tests/board-component.test.mjs. Step definitions rewritten, unused ones removed. npm run verify passes (296 tests, 63 scenarios). Commit 711e6f3.
