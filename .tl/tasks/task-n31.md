---
id: task-n31
title: 'Migration: Move Pi commands and shortcuts to SDK'
status: done
priority: medium
type: task
created_at: 2026-12-11T00:43:21Z
updated_at: 2026-12-12T15:14:43Z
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
  - src/commands.ts
  - src/index.ts
---

## Description

Target: src/commands.ts, src/index.ts and a new session-scoped ledger service. Start with BDD scenarios. Use SDK for /tl-init, claim, cancel and remove. Follow the remove behavior and actor names decided in task-3ag (human for direct UI actions, pi:<session-id> for delegated agent work); the board must no longer force removal past the spec rules. Use the messages from task-4fl. Test stable actor identity, explicit confirmation for destructive actions, rejection without follow-on implementation, and successful refresh without CLI.

Architecture (added after SDK review 2026-12-12): consolidate ledger.ts, ledger-queries.ts, ledger-feedback.ts and ledger-writes.ts behind one ledger service per Pi session (discovery, typed reads, writes, actor, one-time fallback-lock warning). Board, summary, commands and later the agent tools (task-ibg) use only this service. Interim: implement prompts tell the agent to pass --actor pi:<session-id> to the CLI so its own claim is not rejected; task-ne1 removes this bridge.

## Notes

- 2026-12-12T15:05:45Z [pi-agent] note: Paused at user request for architecture review. Uncommitted WIP: src/ledger-writes.ts (session LedgerWriter: init/claim/cancel/remove via SDK, actor human / pi:<session-id>), commands.ts (/tl-init via initLedger, CLI only as non-blocking warning; remove refuses non-cancelled tasks before confirmation), index.ts (Alt+I claims via SDK), prompts.ts (interim --actor guidance for CLI), features/ledger-actions.feature (steps not yet written), board cancel/remove fake-CLI scenarios removed. Tests not yet updated; verify not run.
- 2026-12-12T15:14:43Z [pi-agent] note: Done: LedgerService (src/ledger-service.ts) is the only SDK entry besides ledger-feedback (enforced by depcruise rule ledger-only-through-service). /tl-init via initLedger (CLI probe only as non-blocking warning), Alt+I claim as pi:<session-id> with rejection stopping delegation, board cancel/remove as human, remove refused until cancelled. Interim prompt --actor bridge remains for task-ne1. npm run verify: 295 tests, 54 BDD scenarios, package smoke. Commit in migration/sdk.
