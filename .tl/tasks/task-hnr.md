---
id: task-hnr
title: 'Architecture: Break up the overlay, command and agent tool modules'
status: open
priority: medium
type: task
created_at: 2026-12-12T15:43:25Z
updated_at: 2026-12-12T15:43:25Z
created_by: claude-code
assignee: null
depends_on:
  - task-hl0
  - task-n80
claim:
  actor: null
  claimed_at: null
  expires_at: null
  heartbeat_at: null
tags:
  - architecture
  - refactor
  - solid
references:
  - src/task-summary-overlay.ts
  - src/commands.ts
  - src/agent-tools.ts
  - src/index.ts
---

## Description

The three largest files each do several jobs (SRP), and adding a command or tool means editing a central file (OCP):
- task-summary-overlay.ts (369 lines): refresh scheduling, ledger watching, footer status and rendering.
- commands.ts (306 lines): registers every command and holds the workflows (implement, cancel, remove, init, capture, triage).
- agent-tools.ts (308 lines): defines and registers all tl_* tools, including the batch-create logic.

Do:
- Split each file so that every command, tool or overlay concern has its own small module, all sharing the same application use cases.
- Put registration in one list (one entry per command or tool) so a new one doesn't mean editing a long function.
- Move workflow logic (claim-then-prompt, guarded removal, batch create with links) into application use cases that can be tested without Pi.

Acceptance: no source file over about 200 lines without a recorded reason. Use cases have unit tests that don't need Pi. npm run verify passes.
