---
id: task-fb2
title: Navigate a pending-question inbox and advance after answering
status: "done"
priority: medium
type: feature
created_at: 2026-12-16T22:35:41Z
updated_at: 2026-12-17T23:40:56Z
created_by: pi:01a280a4-3bb3-7523-a8bd-0ddbcec237dc
tags:
  - "questions"
  - "inbox"
  - "ux"
depends_on:
  - "task-d6t"
  - "task-5rz"
  - "task-p2x"
  - "task-lfk"
---

## Description

When multiple questions are pending, show a compact position indicator such as ‹ 1 of 3 › and keyboard navigation that does not interfere with editing. Start at the question targeted by the main editor or board. Use the summary's ordering.

### Acceptance
- Preserve unsent drafts when navigating. After save-only submission, refresh the queue and advance to the next pending question. Skip questions resolved elsewhere.
- After the last answer or Esc, return to the originating view. Answer-and-continue hands off to the agent instead of advancing.
- Keep the single-question experience uncluttered. Test queue updates, draft isolation and return behavior from both views.

## Notes

- 2026-12-17T23:35:46Z [pi:01a2861d-26b6-706c-9542-6904fc1d062f] note: Traced editor and board entry points, including the edit menu. Added inbox scenarios covering summary order, drafts, external resolution, board restoration and handoff after navigation. Confirmed the expected red baseline: 7 affected scenarios fail because the current panel cannot navigate or stay open after saving; 119 unaffected scenarios pass.
- 2026-12-17T23:40:19Z [pi:01a2861d-26b6-706c-9542-6904fc1d062f] note: Implemented the shared F3/F4 inbox with request-scoped editors, summary ordering, fresh reads on navigation and save, and continuation by displayed task ID. Added coverage for cursor/context isolation, newly pending and replaced questions, narrow terminals, and refresh failure after a committed write. npm run verify passed: 373 unit tests, 126 scenarios / 608 steps, static checks and both package smoke flows. Independent review requested.
- 2026-12-17T23:40:56Z [pi:01a2861d-26b6-706c-9542-6904fc1d062f] note: Independent review found no correctness issues. After final fixture cleanup, all 42 ledger-action scenarios (230 steps) passed again and git diff --check passed for src, tests, features and README. Inbox keys and return behavior are documented in README.md.
