---
id: task-4fl
title: 'Migration: Report SDK ledger errors to users'
status: done
priority: medium
type: task
created_at: 2026-12-11T00:50:37Z
updated_at: 2026-12-12T15:01:49Z
created_by: claude-code
assignee: null
depends_on:
  - task-qgv
claim:
  actor: null
  claimed_at: null
  expires_at: null
  heartbeat_at: null
tags: []
references:
  - src/ledger-queries.ts
  - ../tl-sdk-typescript/src/errors.ts
---

## Description

Target: a shared pi-tl module used by the board, summary, commands and agent tools. Start with BDD scenarios.

Turn each LedgerError code into a clear message that says what to do next:
- LOCK_TIMEOUT: the ledger is busy and nothing changed; try again.
- EVENT_APPEND_FAILED: the task was saved but its event was not. Never retry automatically; reread the task and tell the user or agent to inspect it.
- UNSUPPORTED_PLATFORM, UNSUPPORTED_LEDGER and INVALID_LEDGER: name the cause and leave the ledger unchanged.
- LEDGER_NOT_FOUND: point to /tl-init.

Test every code. Show a notice when writes use the weaker lock, without repeating it on every action.

## Notes

- 2026-12-12T15:01:49Z [pi-agent] note: All 10 SDK error codes now have recovery messages used by board/details, summary, command discovery and bulk-tool preflight. Session-scoped SDK write wrapper for task-n31/task-ibg warns once on fallback and rereads after partial persistence, never replaying the write. No CLI writes migrated or given misleading SDK lock notices. npm run verify passes (285 tests, 50 BDD scenarios, packed install); includes a real failed journal append after a successful task write.
