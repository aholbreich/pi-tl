---
id: task-u20
title: 'Migration: Add explicit ledger initialization to SDK'
status: done
priority: medium
type: task
created_at: 2026-12-11T00:43:21Z
updated_at: 2026-12-11T23:26:25Z
created_by: pi-agent
assignee: null
depends_on:
  - task-3ag
claim:
  actor: null
  claimed_at: null
  expires_at: null
  heartbeat_at: null
tags:
  - migration
references:
  - ../tl-sdk-typescript/src/index.ts
  - ../tl-spec/spec/project-ledger.md
---

## Description

Target: ../tl-sdk-typescript/src/index.ts and SDK tests. Expose an explicit initializer that creates a spec-valid ledger at the requested root. openLedger must never create data. Test repeated, conflicting and concurrent initialization without overwriting data.

## Notes

- 2026-12-11T23:26:25Z [pi-agent] note: Implemented initLedger(root) in local SDK migration/sdk commit c8f99dd. Exclusive mkdir rejects existing entries and competing initializers; openLedger unchanged. Covered explicit nested root, format and empty journal, repeated/conflicting/concurrent calls. npm run check and npm test passed (38/38).
