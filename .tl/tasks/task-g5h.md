---
id: task-g5h
title: Optional Kanban view on the board (status columns side by side)
status: open
priority: low
type: feature
created_at: 2026-12-15T22:51:39Z
updated_at: 2026-12-15T22:51:39Z
created_by: pi:01a27bd2-6fbf-711f-9a4c-80857c63e177
tags:
  - "board"
  - "ux"
  - "layout"
  - "kanban"
references:
  - src/pi/board/view.ts
  - src/pi/board/state.ts
depends_on:
  - "task-e4r"
---

## Description

As a toggle on wide presets, show In progress, Ready, Waiting and Done as side-by-side columns for a quick overview.

### Open points
- Key for the toggle (must not clash with existing board keys; `w` is taken by presets).
- Done (100+ tasks) and Cancelled collapsed to a count or the most recent few.
- Navigation: ←/→ between columns, ↑/↓ within a column; actions apply to the selected card.
- Titles are short in narrow columns; decide truncation rules.

### Acceptance criteria
- Only available when the preset is wide enough; Compact is unaffected.
- Toggling back returns to the list view with the same task selected.
- Feature scenarios cover toggling, column navigation and the collapsed Done column; `npm run verify` passes.
