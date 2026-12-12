---
id: task-1bk
title: 'Tests: Remove outdated, duplicate and low-value Node unit tests'
status: open
priority: medium
type: chore
created_at: 2026-12-12T15:38:25Z
updated_at: 2026-12-12T15:38:25Z
created_by: claude-code
assignee: null
depends_on:
  - task-9x9
  - task-ijp
  - task-kb0
claim:
  actor: null
  claimed_at: null
  expires_at: null
  heartbeat_at: null
tags:
  - tests
  - cleanup
references:
  - tests/
---

## Description

Review tests/*.test.mjs (about 3,000 lines; largest: board-component 693, extension 611, keys 282, tasks 272).
- Find tests for behavior that no longer exists or still assumes the CLI-era runtime, and tests that only snapshot implementation details.
- Find unit tests that duplicate BDD scenarios with nothing extra. Keep the cheaper or clearer one and record the decision.
- Check fixtures (helpers.mjs, ledger-fixture.mjs, init-fixture.mjs) for unused exports. Knip may miss .mjs test files.
- Take styling and rendering checks moved out of features by the BDD cleanup tasks.

Acceptance: npm run verify passes. Each removed or merged test is recorded in a note with the reason. Coverage of current behavior is unchanged.
