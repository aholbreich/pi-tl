---
id: task-gn8
title: Share ledger queries between board and overlay
status: done
priority: medium
type: task
created_at: 2026-12-10T23:56:42Z
updated_at: 2026-12-11T00:02:07Z
created_by: claude-code
assignee: null
depends_on: []
claim:
  actor: null
  claimed_at: null
  expires_at: null
  heartbeat_at: null
tags: []
references:
  - extensions/tl/board.ts
  - extensions/tl/task-summary-overlay.ts
---

## Description

Board and overlay each load task lists with different error handling. The overlay ignores invalid JSON and shows an empty ledger. Extract ledger-queries.ts with one error policy; cover the overlay behaviour with a scenario.

## Notes

- 2026-12-11T00:02:07Z [claude-code] note: Added ledger-queries.ts (listTasks, showTask), used by board and overlay. Unreadable JSON now shows an error status in the overlay; null still means empty. Covered by a new scenario that failed before the change, plus unit tests.
