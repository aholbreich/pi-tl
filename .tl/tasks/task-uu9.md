---
id: task-uu9
title: "Board split view: task list left, live details of the selected task right"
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
references:
  - src/pi/board/view.ts
  - src/pi/board/state.ts
  - src/pi/board/details.ts
depends_on:
  - "task-e4r"
---

## Description

In the **Split** preset, show the task list on the left (~40%) and the details of the selected task on the right (~60%), like lazygit or k9s.

### Behaviour
- ↑/↓ (and j/k) in the list update the right pane immediately; no Enter/Esc round trip.
- Enter or Tab moves focus to the details pane (scrolling, details keys such as e, o, m, h); Esc returns focus to the list.
- Task actions (i, r, n, c, ...) act on the selected task from either pane.
- Details load asynchronously; fast navigation must not show details of the wrong task (ignore stale loads) and should not flood the ledger with reads (debounce or cache).
- Compact and Wide keep today's list/details switch.

### Acceptance criteria
- Moving through the list shows the matching task's details in the right pane.
- Focus is visible (which pane receives keys) and the key hints follow the focused pane.
- Switching with `w` to Compact keeps the selected task.
- Feature scenarios cover navigation, focus switching and stale-load handling; `npm run verify` passes.
