---
id: task-ibg
title: 'Migration: Design and implement the pi-tl agent tool surface'
status: done
priority: medium
type: task
created_at: 2026-12-11T00:43:21Z
updated_at: 2026-12-12T15:27:07Z
created_by: pi-agent
assignee: null
depends_on:
  - task-qgv
  - task-2iw
  - task-4fl
claim:
  actor: null
  claimed_at: null
  expires_at: null
  heartbeat_at: null
tags:
  - migration
references:
  - src/agent-tools.ts
  - src/schemas.ts
---

## Description

Design the agent tool surface in pi-tl, not the general SDK. Target: src/agent-tools.ts and src/schemas.ts, built on the session ledger service from task-n31.

1. Start with BDD workflows: find and inspect ready work without changing it; claim, record progress and hand off (release, block, ask a human, close, cancel); capture approved single tasks and batches; triage: refine fields and tags, add/remove dependencies.
2. Compare workflow-oriented tools with fine-grained operations on those same scenarios. Show registered prompt size, tool calls required, and recovery from a rejected claim or partially successful batch. Do not assume names or a tool count. Decide whether tl_bulk_create survives or becomes a create tool that accepts several tasks.
3. Tools set the actor from the Pi session (pi:<session-id>); the agent never supplies or guesses it.
4. Get human approval of the proposed surface before implementation. Identify which SDK operations the agent needs and which should remain UI-only. Keep tool names and schemas in pi-tl.
5. Implement the approved design without invoking the CLI. Verify that reads never mutate state, failed claims do not start work, and approved sequential batches preserve tags and report each item’s outcome without recreating successes. Use error reporting from task-4fl.

Priority: follow task-n31 directly. While the UI writes via the SDK and the agent via the CLI, the SDK fallback lock does not exclude the CLI.

## Notes

- 2026-12-12T15:15:52Z [pi-agent] note: Proposal in docs/agent-tool-surface.md, workflows in features/agent-ledger-tools.feature (@wip, excluded from cucumber until implemented). Recommends 6 workflow tools (tl_find, tl_task, tl_claim, tl_update, tl_create, tl_refine) over 17 fine-grained ones: ~730 vs ~1300-1600 schema tokens, 1-2 vs 2-7 calls per workflow. Awaiting human decisions 1-4 in the doc.
- 2026-12-12T15:21:43Z [human] resolved: Approved 2026-12-12: all four decisions as proposed (6 workflow tools; tl_create replaces tl_bulk_create; agent may resolve/cancel only with user answer/agreement in conversation; no CLI fallback for the agent).
- 2026-12-12T15:24:17Z [pi-agent] note: Implemented the approved 6 tools in src/agent-tools.ts on LedgerService.read/writeSteps; tl_bulk_create, args.ts removed; README agent section rewritten. Tests delegated to worker; system prompt/workflow prompts still mention CLI commands (task-ne1).
- 2026-12-12T15:27:07Z [pi-agent] note: Done: 6 tools per approved docs/agent-tool-surface.md, actor pi:<session-id>, stepwise writes stop at first failure and report saved steps. npm run verify: 294 tests, 64 BDD scenarios (10 agent-tool workflows incl. no tl on PATH), package smoke.
