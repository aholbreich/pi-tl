---
id: task-vnx
title: 'BDD: Audit step definitions for weak assertions and dead steps'
status: open
priority: medium
type: chore
created_at: 2026-12-12T15:38:25Z
updated_at: 2026-12-12T15:38:25Z
created_by: claude-code
assignee: null
depends_on:
  - task-ijp
  - task-9x9
  - task-kb0
  - task-ky8
claim:
  actor: null
  claimed_at: null
  expires_at: null
  heartbeat_at: null
tags:
  - bdd
  - tests
  - cleanup
references:
  - features/step-definitions/
  - cucumber.mjs
---

## Description

After the feature cleanups, review features/step-definitions/*.ts (about 1,600 lines):
- Every Then must check what its step text says: no assertions that always pass, and no Given steps that end up checked by Then.
- Remove step definitions no scenario uses. Run cucumber-js with dry-run and the usage formatter to find them.
- Share duplicated world/fixture setup across files (ledger fixtures, the pi:session-7f3a actor, stubbing tl spawn) instead of copying it.
- Remove leftover CLI stubs (spawn tl ENOENT, process.env.PATH swaps) that no remaining scenario needs.

Acceptance: no unused steps, shared helpers for common setup, and npm run test:bdd passes.
