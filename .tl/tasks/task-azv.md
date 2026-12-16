---
id: task-azv
title: "Overlay focus line: at most 2 rows showing the next task or this session's work"
status: "done"
priority: high
type: feature
created_at: 2026-12-16T00:52:55Z
updated_at: 2026-12-16T01:16:59Z
created_by: pi:01a27c18-0aea-71ba-8553-701526640053
tags:
  - "overlay"
  - "ux"
references:
  - src/pi/overlay/view.ts
  - src/pi/overlay/controller.ts
  - src/infrastructure/sdk-adapter.ts
  - src/domain/task.ts
  - features/tl-overlay-status.feature
  - README.md
---

## Description

Replace the tree overlay (header, connectors, legend row, wrapped titles: 5–6 rows) with a focus line. The footer already carries all counts.

### Acceptance criteria
- **Idle** (no task claimed by this session):
  - Row 1: `▸ task-e4r ▲ <title truncated to one line>` with right-aligned `⌥ i implement · r refine` (Alt hint per platform). It is the first ready task, the Alt shortcut target.
  - Row 2: `then task-5fa, task-f9u` (ids only, `+N` when more do not fit).
  - Only one ready task: one row. No ready task and nothing needing attention: widget hidden.
- **Needs you** takes row 2 instead of `then …`: pending human (`? task-x waiting for your answer`), stale claim (`◇`), blocked (`⊘`).
- **Working** (this session holds an active claim): one row `◐ task-e4r <title…>  working 4m`, elapsed time from the claim's `claimed_at`. Tasks claimed by other sessions appear only as footer counts.
- `▲` priority marks shown only when the listed tasks have differing priorities.
- No header, no tree connectors, no separate legend row, titles never wrap. Max 2 rows.
- Tests, BDD scenarios, README and screenshots text updated; `npm run verify` passes.

### Approach
- Domain/adapter: carry `claimed_at` in `Task.claim` (SDK already exposes it).
- Controller: snapshot gets the session actor's claimed task(s) and attention items; elapsed time rendered from `claimed_at` (refresh at least once a minute while working).
- View: rewrite `renderOverlayLines` around a focus model; keep `overlayStatus` footer unchanged.

## Notes

- 2026-12-16T00:59:40Z [pi:01a27c18-0aea-71ba-8553-701526640053] note: Implemented the focus line. view.ts: renderOverlayLines draws at most 2 rows: idle shows the first ready task with right-aligned `alt: i implement · r refine`, then `then <ids> +N`; while working it shows `◐ <id> <title> working 4m` from claim.claimed_at. Pending (?), stale (◇) and blocked (⊘) tasks take row 2 (with +N). ▲ appears only when the ready tasks differ in priority. Titles never wrap. controller.ts: passes the session actor (sessionManager.getSessionId), splits expired claims from in_progress into stale (the footer now shows ◇ instead of ◐ for them), and runs a 60s tick while a working row is visible. Task.claim carries claimed_at. Kept ○ (not ▸) on the focus row to honour the task-markers contract. Tests: overlay-render was rewritten; added overlay-ledger tests for stale and own-claim; BDD has a new task-summary-focus.feature, an updated overlay-live-refresh (stops offering + own work) and task-markers (priority only when mixed). Updated the glossary in docs/gherkin-guidelines.md. README: the summary section now uses text examples. docs/images/tl-summary.png is outdated and needs recapturing. npm run verify passes (all unit tests, 91 scenarios).
- 2026-12-16T01:03:12Z [pi:01a27c18-0aea-71ba-8553-701526640053] note: Follow-up after developer feedback: in working mode the second row now shows the Alt shortcut target, ` next <id> <title…> alt: i implement · r refine`. A task that needs the developer still takes that row first. Added a BDD scenario in task-summary-focus.feature and updated the unit tests and README. npm run verify passes (330 unit tests, 92 scenarios).
- 2026-12-16T01:11:46Z [pi:01a27c18-0aea-71ba-8553-701526640053] note: Developer feedback: the row labels are now words instead of status icons: `now:` (this session's task, working time), `next:` (the Alt+I/Alt+R target, always with `alt: i implement · r refine`) and `then:` (the ready ids after it). The labels are padded to the same width so the ids line up. Attention rows keep their ?/◇/⊘ icons. The task-markers scenario now expects the board's ○ and the summary's `next:` label. The handoff step now reads "as this session's work". npm run verify passes (330 unit tests, 92 scenarios).
- 2026-12-16T01:16:59Z [pi:01a27c18-0aea-71ba-8553-701526640053] note: Developer feedback: the hint was far from the title on wide terminals. Trailing parts (hint, working time) now start 3 columns after the longest title, in one shared column for the now:/next: rows. They move left only when a row would not fit the width. A title that fits in full is never cut; a long title is cut, and the hint is dropped only if the cut title would get shorter than 12 columns. Added a 200-column test and updated the README examples. npm run verify passes (331 unit tests, 92 scenarios).
