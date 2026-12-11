---
id: task-zoa
title: Split the board into state, view and loading modules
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
  - .dependency-cruiser.cjs
---

## Description

board.ts mixes loading, state, input and rendering. Split it by responsibility without changing behaviour, point prompts.ts away from UI types, share text helpers, and enforce the layers with dependency-cruiser.

## Notes

- 2026-12-11T00:02:07Z [claude-code] note: Split board.ts into board (loading, Pi component), board-state (keys, selection, scrolling), board-view (rendering) and board-sections (one section table); added text.ts; prompts.ts no longer imports UI. New layer rules verified with seeded violations. Randomized old/new comparison equal for widths of 5 and up. Also fixed: a late details failure no longer overwrites another task's details. Uncommitted for review.
