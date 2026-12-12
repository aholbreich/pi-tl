---
id: task-pkg
title: 'Migration: Add guarded task removal to SDK'
status: done
priority: medium
type: task
created_at: 2026-12-11T00:43:21Z
updated_at: 2026-12-12T00:01:12Z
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
  - ../tl-sdk-typescript/src/transaction.ts
  - ../tl-spec/spec/task.md
---

## Description

Target: ../tl-sdk-typescript/src/types.ts, transaction and lifecycle code. Expose removal; under writer lock require status cancelled (task.md 6.2), check incoming dependencies and claim ownership; preserve history and append the specified event with the reason. Test successful removal and unchanged task/journal on rejected requests, including a task that is not cancelled.

## Notes

- 2026-12-12T00:01:12Z [pi-agent] note: SDK commit 0da8f9c on local migration/sdk adds ledger.remove(id, {actor, reason}). Under writer lock it requires cancelled status (cancelled documents cannot hold claims), rejects incoming dependencies, reserved actor and blank reason, deletes the task and appends a removed event with the normalized reason. Tests cover successful removal with retained history and unchanged task files/journal on all rejections. npm run check and all 42 tests passed.
