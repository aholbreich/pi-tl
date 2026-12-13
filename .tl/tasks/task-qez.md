---
id: task-qez
title: 'Architecture: Move rendering out of the task and section model'
status: "done"
priority: medium
type: task
created_at: 2026-12-12T15:43:25Z
updated_at: 2026-12-13T00:53:37Z
created_by: claude-code
assignee: null
depends_on:
  - task-hl0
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

## Notes

- 2026-12-13T00:49:02Z [pi:01a26cc3-6cac-75a4-824c-730fb04c8ed7] note: Moved task summaries and section grouping into src/domain; board entries no longer carry icons. The board uses the typed shared palette and task-row renderer. All 33 focused row/state tests passed. New cross-view BDD scenario is in place; overlay extraction and full verification are pending.
- 2026-12-13T00:53:37Z [pi:01a26cc3-6cac-75a4-824c-730fb04c8ed7] note: Integrated overlay view/status extraction and verified both views use src/pi/shared/task-row.ts for section styles and task rows. Domain code has no theme/color/icon definitions and the domain dependency rule forbids presentation imports. npm run verify passed, including architecture checks, 263 unit tests, 63 BDD scenarios (including cross-view marker parity) and packed-extension smoke. Local commits 4db394f and 85e92fe.
