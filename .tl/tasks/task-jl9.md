---
id: task-jl9
title: Direct task actions on the board via the SDK
status: done
priority: medium
type: task
created_at: 2026-12-12T15:07:04Z
updated_at: 2026-12-12T15:32:04Z
created_by: pi-agent
assignee: null
depends_on:
  - task-n31
claim:
  actor: null
  claimed_at: null
  expires_at: null
  heartbeat_at: null
tags:
  - migration
  - board
---

## Description

Target: src/board-state.ts, src/board-view.ts, src/commands.ts, using the session ledger service from task-n31. Start with BDD scenarios.

With the SDK, the board can change tasks itself instead of only cancelling/removing or prompting the agent:
- Answer a pending_human question from task details (resolve with the answer as note).
- Close, block/unblock, release, add a note, change priority.
- Show task history in details.
- Make board "i" and Alt+I consistent (both claim as pi:<session-id> before delegating, or neither).

All as actor human, with confirmation for destructive or final changes and the error messages from task-4fl. Keep the key legend readable.

## Notes

- 2026-12-12T15:32:04Z [pi-agent] note: Done: details key e opens an edit menu offered by status (answer pending question, note, priority, close after confirm, block, unblock, release) applied via LedgerService.changeAsHuman as human; details include history; board i claims as pi:<session-id> before delegating like Alt+I and keeps the board open if rejected. npm run verify: 236 tests, 58 BDD scenarios, package smoke.
