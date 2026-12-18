---
id: task-p2x
title: Preview and answer the selected board question with Alt+A
status: "done"
priority: high
type: feature
created_at: 2026-12-16T22:35:41Z
updated_at: 2026-12-17T23:12:28Z
created_by: pi:01a280a4-3bb3-7523-a8bd-0ddbcec237dc
tags:
  - "board"
  - "questions"
  - "shortcuts"
references:
  - src/pi/board/view.ts
  - src/pi/board/controller.ts
  - src/pi/board/state.ts
  - src/pi/commands/board.ts
depends_on:
  - "task-8bg"
  - "task-5rz"
---

## Description

Expand only the selected pending task with a single indented question preview and Alt+A answer hint. Open the shared panel for that exact task from the board list or task details, not the first question in the summary.

### Acceptance
- Preserve a for show all in the list, Enter for details, and a for answer in pending task details.
- Cancel returns to the same selection, view and layout. On save refresh the board and keep focus on the task where possible.
- Cover multiple pending tasks, narrow layouts and keyboard navigation in tests and feature scenarios.

## Notes

- 2026-12-17T23:07:13Z [pi:01a2861d-26b6-706c-9542-6904fc1d062f] note: Confirmed the board inventory includes pending questions and Pi's global shortcut runs in the editor, not the board. Board actions currently close and reopen the board, losing the view and selection. Plan: use the selected ID for Alt+A, restore the board position on return, reuse the session layout and the existing guarded answer panel. Verified Pi matches raw Alt+A, Kitty CSI-u and xterm modifyOtherKeys sequences.
- 2026-12-17T23:10:34Z [pi:01a2861d-26b6-706c-9542-6904fc1d062f] note: Added six component tests and four Cucumber examples that failed before the change. Board-local Alt+A now opens the guarded answer panel for the selected pending ID, and the board restores selection, mode, details and scrolling on return. The selected row and preview stay visible when titles wrap. Focused 135 tests and all 121 BDD scenarios passed; addressing a lint finding on starting detail loading in the constructor before final verification.
- 2026-12-17T23:12:28Z [pi:01a2861d-26b6-706c-9542-6904fc1d062f] note: Implemented the selected-only indented question preview with a width-aware Alt+A hint. Board list and details use the selected task, while plain a and Enter retain their meanings. Esc restores the selected ID, list/all mode, details position and layout; save reloads inventory and follows the task across sections. Added keyboard protocol, narrow/short viewport, scroll restoration, reordered selection and real-ledger BDD coverage, plus README guidance. Final npm run test:all passed 368 tests and 121 Cucumber scenarios (572 steps). npm run check (typecheck, lint, architecture, knip) and whitespace checks passed.
