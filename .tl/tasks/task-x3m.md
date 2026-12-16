---
id: task-x3m
title: "Board details sidebar: metadata, dependencies, references and latest notes beside the body"
status: open
priority: medium
type: feature
created_at: 2026-12-15T22:51:39Z
updated_at: 2026-12-15T22:51:39Z
created_by: pi:01a27bd2-6fbf-711f-9a4c-80857c63e177
tags:
  - "board"
  - "ux"
  - "layout"
  - "details"
references:
  - src/pi/board/details.ts
  - src/pi/board/view.ts
depends_on:
  - "task-e4r"
---

## Description

When the details area is wide enough (Wide preset, and the details pane of the Split view once it exists), keep the body at a readable width on the left and show a sidebar on the right with:

- Status, priority, type, tags and claim.
- Dependencies: prerequisites and dependents with their status.
- References (no `tab` needed to expand them when they fit).
- The latest notes / history entries.

Today these take vertical space above the body or sit behind `tab` and `h`.

### Acceptance criteria
- In Compact the details look exactly like today.
- In wider layouts the body gets more visible lines because metadata moves to the sidebar.
- Long tags, references and notes are truncated within the sidebar, never wrapping into the body.
- Feature scenarios cover sidebar content and the Compact fallback; `npm run verify` passes.
