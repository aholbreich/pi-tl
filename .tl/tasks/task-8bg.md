---
id: task-8bg
title: Build a focused question and answer overlay for pending tasks
status: "done"
priority: high
type: feature
created_at: 2026-12-16T22:35:41Z
updated_at: 2026-12-16T22:43:44Z
created_by: pi:01a280a4-3bb3-7523-a8bd-0ddbcec237dc
tags:
  - "board"
  - "questions"
  - "ux"
references:
  - src/pi/commands/task-edit-forms.ts
  - src/application/use-cases/task-edits.ts
  - src/pi/board/details.ts
---

## Description

Replace the single-line Answer input with a shared centered 80-column panel that fits narrower terminals. Show the amber question marker, muted task ID and title, and the full wrapped question above an immediately focused multiline editor. Keep the question visible while typing; allow long questions to scroll. Omit unrelated metadata.

### Acceptance
- The existing answer action in task details opens the panel. Enter saves a nonblank answer and reopens the task; Shift+Enter inserts a newline. Esc returns without writing.
- Reuse the existing resolution workflow. If the question changed or was already answered, do not apply a stale response. Preserve the draft on write failure.
- Cover submission, cancellation, narrow layouts and stale questions with automated tests and feature scenarios.

## Notes

- 2026-12-16T22:38:18Z [pi:01a280a4-3bb3-7523-a8bd-0ddbcec237dc] note: Reviewed both entry points (details and edit menu), the SDK resolution path and Pi’s multiline Editor. Plan: share one focused overlay, keep the editor mounted while saving, re-read and compare question, requester and request timestamp before resolution, and use the existing human-attributed edit workflow. The SDK checks pending status on write but does not expose an atomic question/version precondition.
- 2026-12-16T22:43:13Z [pi:01a280a4-3bb3-7523-a8bd-0ddbcec237dc] note: Both the pending-details shortcut and the edit menu now open the same focused panel. Added independent question paging, multiline editing, nonblank validation, duplicate-submit protection, stale-question checks and retry without losing the draft. Eight focused unit tests passed. The board scenarios also pass through the real SDK including replacement of a pending question while the panel is open.
- 2026-12-16T22:43:44Z [pi:01a280a4-3bb3-7523-a8bd-0ddbcec237dc] note: Verified npm run verify: 343 unit tests and 109 scenarios (484 steps) passed, including static checks and package smoke tests. git diff --check passed. Inspected rendered panels at 80, 32 and 20 columns and tested an 8-row terminal. Documented controls in README.md. The existing SDK normalizes multiline replies into one resolution note; global Alt+A, context and continuation remain separate tasks.
