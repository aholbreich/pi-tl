---
id: task-zet
title: Reveal supporting task context with Tab while answering
status: "done"
priority: medium
type: feature
created_at: 2026-12-16T22:35:41Z
updated_at: 2026-12-16T23:32:01Z
created_by: pi:01a280a4-3bb3-7523-a8bd-0ddbcec237dc
tags:
  - "questions"
  - "ux"
references:
  - src/pi/board/details.ts
  - src/pi/board/markdown.ts
depends_on:
  - "task-8bg"
---

## Description

Keep the answer panel focused by default. Tab shows or hides a scrollable, read-only view of the task description and relevant notes so the developer can review context without leaving the question.

### Acceptance
- Preserve question, draft, caret and editor access across toggles. Show the Tab hint and a clear way to scroll context.
- Reuse task detail rendering where practical. Handle long content, narrow terminals and unavailable context without losing input. Add focused tests.

## Notes

- 2026-12-16T23:29:49Z [pi:01a280a4-3bb3-7523-a8bd-0ddbcec237dc] note: Added a failing Alt+A scenario using an SDK task with a description and supporting note, plus three focused tests covering Tab, caret preservation, independent paging, and missing context. The shared panel can use the task body already loaded for resolution, with no extra ledger read.
- 2026-12-16T23:32:01Z [pi:01a280a4-3bb3-7523-a8bd-0ddbcec237dc] note: Implemented Tab show/hide for a read-only task description and notes using the board Markdown renderer and the already loaded task body. PgUp/PgDn scroll the context separately from the question. The same editor stays focused and retains its caret and draft. Added the shortcut hint and README guidance. Checked actual renderings from 80×24 down to 22×8. npm run verify passed: 350 unit tests, 112 scenarios (511 steps), static checks and package smoke tests. git diff --check passed.
