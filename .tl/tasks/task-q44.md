---
id: task-q44
title: 'Migration: Add tag creation and refinement to SDK'
status: done
priority: medium
type: task
created_at: 2026-12-11T00:43:21Z
updated_at: 2026-12-11T23:31:42Z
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
  - ../tl-sdk-typescript/src/create.ts
  - ../tl-sdk-typescript/src/update.ts
---

## Description

Target: ../tl-sdk-typescript/src/types.ts, create.ts, update.ts and SDK tests. Support tags on create and add/remove on refine. Test round trip, no-op edits, preservation of unrelated content and correct events.

## Notes

- 2026-12-11T23:31:42Z [pi-agent] note: SDK commit a6d8540 on local migration/sdk. Tests cover ordered tag round trips, combined edits and event ordering, unchanged task/journal bytes for no-ops and rejections, final-task guard, and preservation of body and extension fields. npm run check and all 40 tests passed on Linux x64 Node 26.
