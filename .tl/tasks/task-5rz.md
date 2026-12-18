---
id: task-5rz
title: Open the first pending question from the main editor with Alt+A
status: "done"
priority: high
type: feature
created_at: 2026-12-16T22:35:41Z
updated_at: 2026-12-16T22:56:18Z
created_by: pi:01a280a4-3bb3-7523-a8bd-0ddbcec237dc
tags:
  - "shortcuts"
  - "questions"
references:
  - src/pi/shared/keys.ts
  - src/pi/overlay/shortcuts.ts
  - src/pi/overlay/controller.ts
depends_on:
  - "task-8bg"
---

## Description

Register Alt+A to open the shared answer panel directly from Pi's main editor, without opening the board. Target the first pending question in summary order, even if the summary is hidden. Wire the summary hint to the registered shortcut.

### Acceptance
- Preserve the developer's main editor draft and focus on return. Esc leaves the ledger unchanged; submission refreshes the summary and footer.
- Handle an empty queue, a missing ledger or a question answered elsewhere without starting unrelated work.
- Document the shortcut and cover target selection and return behavior in feature scenarios.

## Notes

- 2026-12-16T22:52:37Z [pi:01a280a4-3bb3-7523-a8bd-0ddbcec237dc] note: Confirmed the summary keeps priority/ID-ordered pending tasks while hidden. The shared resolve edit rechecks pending status and question identity. Alt+A will use this edit directly and skip onboarding so an empty or missing ledger never triggers setup or a workflow.
- 2026-12-16T22:56:18Z [pi:01a280a4-3bb3-7523-a8bd-0ddbcec237dc] note: Registered Alt+A for the main editor, linked the platform-specific hint to the first pending task only, and reused the shared answer panel. It skips onboarding, avoids redirecting stale hints, and refreshes the summary/footer on return without starting agent work. Documented the key in README.md. Verified priority selection, focus and draft restoration on submit and Esc using Pi's TuiMainScreen and Editor, hidden summary, narrow hints, no ledger, empty queue, and external answers. npm run verify passed: 347 unit tests, 111 scenarios (502 steps), static checks and package smoke tests. git diff --check passed.
