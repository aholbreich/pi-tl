---
id: task-bed
title: "Board detail: compact metadata header"
status: "done"
priority: high
type: task
created_at: 2026-12-13T22:18:30Z
updated_at: 2026-12-13T23:01:01Z
created_by: pi:01a27178-a5aa-77dd-897a-eb05530c57ff
tags:
  - "ux"
  - "board"
references:
  - src/pi/board/view.ts
  - src/pi/shared/task-details.ts
---

## Description

Detail view wastes ~17/18 lines on metadata; body not visible.

- Drop ID/Title duplicates (already in header)
- Join scalar fields on one line: `status · priority · type · #tags · claim`
- Omit empty fields (no `Claim: none`; dim `unclaimed`)
- Deps on one line with status markers (✓ done, ● open)
- Refs on one line, truncate with `+N`
- Narrow width: metadata max 2 lines, never truncate body
- Keep `formatTask` (tool output) unchanged or separate board renderer

Acceptance: Gherkin scenario showing header ≤4 lines for a task with 3 deps + 6 refs.

## Notes

- 2026-12-13T22:49:20Z [pi:01a27132-ea6b-748d-bfe7-ffa698c04a03] note: Implemented the compact board details header in the new src/pi/board/details.ts. formatTask (tool output) is unchanged; the board renders its own lines. - Leaves out ID and Title, which the heading already shows. - Puts status · priority · type · #tags · claim on one line with per-field colours. An unclaimed task shows "unclaimed" in dim. When the line is too long it is cut with …, so with real pi actor IDs the claim expiry is usually cut off at 80 columns. - Shows "depends on ✓ done ● open ? unknown/✗ cancelled" on one line, using statuses from the board inventory. - Shows references on one line, cut with +N. - Below 60 columns the dependencies and references collapse into one line, "deps 1/3 done · 6 refs", so the metadata takes at most 2 lines. The body only wraps and is never cut. - Shows a pending question as the first body paragraph; task-yzp will style it later. BDD (features/board-task-details.feature): new scenario "Task facts fit above the description" (3 deps + 6 refs, at most 4 lines before the description) and new scenario "The details mark which prerequisites are done". The scroll scenarios now expect 48 lines instead of 55. Unit tests are in tests/board-details.test.mjs. Also updated three tests for prompt wording already committed in b1dc735 ("Implement or do task", shorter LEDGER_CONTEXT). npm run verify passes: 263 Node tests, 62 BDD scenarios, packed smoke test. Not committed yet; waiting for developer review.
- 2026-12-13T22:58:12Z [pi:01a27178-a5aa-77dd-897a-eb05530c57ff] note: Verified: npm run verify passes (Node tests, 62/62 BDD scenarios, packed smoke test). I rendered task-ccv-like data at widths 76 and 50; the output matches the spec (facts on 1 line, deps with ✓/●/?, refs with +N; narrow: 2 lines). formatTask is unchanged. Small follow-ups: (1) Long pi actor IDs push the claim expiry off the line; shorten the actor, e.g. pi:01a2…. (2) The board no longer shows the "(spec)" marker on .feature refs. (3) Changes are not committed yet.
- 2026-12-13T23:01:01Z [pi:01a27178-a5aa-77dd-897a-eb05530c57ff] note: Fixed the follow-ups. The claim now reads "held by pi:01a27132… until 23:44": the actor ID is cut to 8 characters, and the expiry shows only HH:MM when it is later today (UTC). A pending_human task with tags and a claim now fits in 76 columns. The board refs show "(spec)" again, using the shared referenceLabel. Added unit tests. npm run verify: 265/265 tests and 62/62 scenarios pass.
