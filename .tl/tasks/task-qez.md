---
id: task-qez
title: 'Architecture: Move rendering out of the task and section model'
status: open
priority: medium
type: task
created_at: 2026-12-12T15:43:25Z
updated_at: 2026-12-12T15:43:25Z
created_by: claude-code
assignee: null
depends_on:
  - task-hl0
claim:
  actor: null
  claimed_at: null
  expires_at: null
  heartbeat_at: null
tags:
  - architecture
  - refactor
  - solid
references:
  - src/tasks.ts
  - src/board-sections.ts
  - src/board-view.ts
  - src/task-summary-overlay.ts
---

## Description

The modules marked PURE mix domain rules with presentation (SRP):
- tasks.ts has TaskVisualColor, TaskLineTheme, RenderedLine and renderTaskLine.
- board-sections.ts has sectionColor.
- task-summary-overlay.ts exports renderOverlayLines next to the overlay's lifecycle class.

Do: keep task and section rules (grouping, ordering, priority, closed sections) in the domain. Move theme colors, icons and line rendering into one shared presentation module that the board view and the overlay both use. Remove any duplicated rendering between the two.

Acceptance: domain modules contain no colors, icons or theme types, and the dependency rules enforce this. npm run verify passes.
