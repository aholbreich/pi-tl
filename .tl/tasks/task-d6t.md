---
id: task-d6t
title: Show the pending question and answer shortcut in the task summary
status: "done"
priority: high
type: feature
created_at: 2026-12-16T22:35:41Z
updated_at: 2026-12-17T22:33:34Z
created_by: pi:01a280a4-3bb3-7523-a8bd-0ddbcec237dc
tags:
  - "summary"
  - "questions"
  - "ux"
references:
  - src/pi/overlay/view.ts
  - src/pi/overlay/controller.ts
  - features/overlay-live-refresh.feature
---

## Description

Replace the generic waiting-for-answer label and title with the actual pending question. Use an amber question marker, task ID and readable one-line preview. Show the Alt+A answer hint when the shortcut is available, using the platform's existing shortcut style.

### Acceptance
- Keep the summary at most two rows and preserve the current work or next ready task and its action hints.
- Truncate long questions gracefully, keeping the action discoverable. Show +N for additional pending questions, not unrelated blocked or stale tasks.
- Use the same question ordering as the answer shortcut. Test narrow and wide terminals, multiple questions and live refresh.

## Notes

- 2026-12-17T22:29:45Z [pi:01a2861d-26b6-706c-9542-6904fc1d062f] note: Confirmed that the summary and Alt+A already use the same priority-then-ID inventory and watcher. The current renderer discards the question and counts blocked/stale tasks in the question overflow. Keeping the existing two-row focus and shortcut behavior while fixing those display issues.
- 2026-12-17T22:32:25Z [pi:01a2861d-26b6-706c-9542-6904fc1d062f] note: Added failing examples for the old label and mixed overflow count, then implemented one-line question previews using terminal cell widths and the platform Alt hint. Separate overflow counts preserve stale/blocked rows when space allows. Focused verification passed: 34 overlay tests, 38 BDD scenarios including external ask/refresh and Alt+A, plus npm run check.
- 2026-12-17T22:33:34Z [pi:01a2861d-26b6-706c-9542-6904fc1d062f] note: Verified the completed summary, including compact answer keys on very narrow terminals, Unicode truncation, multiple pending questions mixed with stale/blocked tasks, priority/ID alignment with Alt+A, and live refresh. Updated the README example. npm run check passed (typecheck, lint, architecture, knip); npm run test:all passed all 354 unit/integration tests and 113 Cucumber scenarios (516 steps). git diff --check passed for the touched files.
