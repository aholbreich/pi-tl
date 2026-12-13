---
id: task-ky8
title: 'BDD: Review ledger and agent tool features after the SDK migration'
status: "done"
priority: medium
type: chore
created_at: 2026-12-12T15:38:25Z
updated_at: 2026-12-13T21:49:53Z
created_by: claude-code
assignee: null
depends_on:
  - task-say
tags:
  - bdd
  - cleanup
references:
  - features/agent-ledger-tools.feature
  - features/ledger-actions.feature
  - features/ledger-write-feedback.feature
  - features/tl-init.feature
---

## Description

Covers agent-ledger-tools, ledger-actions, ledger-write-feedback and tl-init.
- Now that the CLI runtime is retired, "without the tl CLI" appears everywhere: user stories, extra "tl CLI is unavailable" Givens, a whole scenario ("Agent tools work without the tl CLI"). The steps fake it with spawn ENOENT stubs and PATH swaps. Keep one clear place where this is specified, plus the packaged smoke test, and remove the rest.
- Steps that join two actions with "and": "raises ... to priority \"high\" and makes it depend on ...". Split them or rename the scenario.
- ledger-write-feedback: has no tag. Uses implementation terms ("fallback lock", "CLI writers") and an unnamed "the task". Use concrete task IDs.
- ledger-actions mixes Pi commands and board actions in one 80-line file. Consider splitting it into board actions and agent hand-off.

Acceptance: follows the guidelines and the vocabulary from task-say. No ledger behavior loses coverage. npm run test:bdd passes.

## Notes

- 2026-12-13T21:49:26Z [pi:01a27132-ea6b-748d-bfe7-ffa698c04a03] note: Separated implementation hand-off from developer board changes. Kept the no-CLI precondition only on confirmed initialization, using an empty PATH rather than a fake executable; removed redundant BDD exec spies. Agent triage still exercises one multi-field revision, and write-feedback describes the observable risk rather than the locking mechanism.
- 2026-12-13T21:49:53Z [pi:01a27132-ea6b-748d-bfe7-ffa698c04a03] note: Verified npm run verify: 256 Node tests, all 60 BDD scenarios (257 steps), and the packed no-CLI smoke test passed. git diff --check -- features passed. Exactly one feature scenario now specifies the missing CLI. No production changes.
