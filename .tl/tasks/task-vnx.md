---
id: task-vnx
title: 'BDD: Audit step definitions for weak assertions and dead steps'
status: "done"
priority: medium
type: chore
created_at: 2026-12-12T15:38:25Z
updated_at: 2026-12-13T21:58:29Z
created_by: claude-code
assignee: null
depends_on:
  - task-ijp
  - task-9x9
  - task-kb0
  - task-ky8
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

## Notes

- 2026-12-13T21:57:13Z [pi:01a27132-ea6b-748d-bfe7-ffa698c04a03] note: Initial dry-run usage matched all 157 registered steps. A new scenario reproduced a faulty board assertion: a hidden task's ID in another task's title was treated as a visible row. Replaced substring-based identity/order checks, shared tool registration and session setup, and removed the obsolete board CLI spy. The scoped PATH change still serves the explicit no-CLI initialization scenario.
- 2026-12-13T21:58:29Z [pi:01a27132-ea6b-748d-bfe7-ffa698c04a03] note: Final dry-run with usage and usage-json matched all 157 definitions (zero unused). Reviewed 77 Then definitions; tightened board identity, section and order, confirmation wording, title counts/ranges, lookup snapshots, and summary visibility/absence. Shared history seeding in the ledger fixture. npm run verify passed: 256 Node tests, 61 BDD scenarios / 261 steps, and packed extension smoke tests. No production code changed.
