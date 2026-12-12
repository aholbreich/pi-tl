---
id: task-ijp
title: 'BDD: Rewrite task-title-wrap.feature with concrete examples'
status: open
priority: high
type: chore
created_at: 2026-12-12T15:38:25Z
updated_at: 2026-12-12T15:38:25Z
created_by: claude-code
assignee: null
depends_on:
  - task-say
claim:
  actor: null
  claimed_at: null
  expires_at: null
  heartbeat_at: null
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
