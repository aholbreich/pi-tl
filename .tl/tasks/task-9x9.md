---
id: task-9x9
title: 'BDD: Clean up tl-board.feature'
status: open
priority: medium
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
