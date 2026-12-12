---
id: task-ccv
title: Final review of the BDD, test and architecture cleanup
status: open
priority: high
type: task
created_at: 2026-09-08T17:58:38Z
updated_at: 2026-12-12T15:44:14Z
created_by: pi-agent
assignee: null
depends_on:
  - task-vnx
  - task-1bk
  - task-78z
claim:
  actor: null
  claimed_at: null
  expires_at: null
  heartbeat_at: null
tags:
  - review
  - qa
references:
  - docs/gherkin-guidelines.md
  - docs/architecture.md
  - .dependency-cruiser.cjs
  - features/
  - tests/
  - src/
---

## Description

Final human review after the BDD, test and architecture cleanup is done. Replaces the old open-ended review from 2026-09-08.

Check:
- Features: every feature file follows docs/gherkin-guidelines.md and uses the vocabulary from task-say. No scenario describes behavior that no longer exists. Unused steps and the stubs that fake a missing tl CLI are gone (task-ijp, task-9x9, task-kb0, task-ky8, task-vnx).
- Tests: the removed or merged unit tests were justified in notes, and no current behavior lost coverage (task-1bk).
- Architecture: src matches docs/architecture.md. Only the infrastructure layer imports tl-sdk and node:fs. npm run arch rejects an import in the wrong direction (task-hl0, task-n80, task-qez, task-hnr, task-w3m).
- Code quality: error handling and naming are consistent, the new lint rules block in npm run check, and no file is oversized without a recorded reason (task-78z).
- User-visible flows still work end to end in Pi: /tl-init, the board (Alt+L), the task summary, and the agent tools. npm run verify passes.
- Nothing changed outside these tasks: no settings changes, installs or stray edits.

When done: close with a verdict. File follow-up tasks for any problems found.

## Notes

- 2026-12-12T15:44:14Z [claude-code] note: Rescoped 2026-12-12 on the developer's request: the old session-wide review predates the SDK migration. It is now the final gate for the BDD, test, architecture and code-quality tasks.
