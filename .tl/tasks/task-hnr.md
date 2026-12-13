---
id: task-hnr
title: 'Architecture: Break up the overlay, command and agent tool modules'
status: "done"
priority: medium
type: task
created_at: 2026-12-12T15:43:25Z
updated_at: 2026-12-13T01:07:02Z
created_by: claude-code
assignee: null
depends_on:
  - task-hl0
  - task-n80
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

## Notes

- 2026-12-13T01:07:02Z [pi:01a26cc3-6cac-75a4-824c-730fb04c8ed7] note: Split commands, agent tools, and overlay into small Pi modules with registration lists (src/commands.ts 36 lines, src/agent-tools.ts 30, src/index.ts 54; overlay controller/view/shortcuts each <200; board-state.ts at 201 is outside scope and is left for task-w3m). Claim-then-prompt, lifecycle/edit guards, find, transitions, refine and batch create/links are Pi-free application use cases with unit tests. Board and Alt+i share claimThenPrompt; board refreshes before sending the prompt as before. Added BDD: board implementation respects another session's claim. npm run verify passed: 295 unit tests, 64 BDD scenarios, arch/knip/lint/types, packed smoke. Commits f5c01bb, 9691a50, 8cee0cd, 7f9f3d8.
