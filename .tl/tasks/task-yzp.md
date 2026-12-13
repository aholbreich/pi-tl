---
id: task-yzp
title: "Board detail: visual identity for the header, status badge and pending question"
status: "done"
priority: "medium"
type: task
created_at: 2026-12-13T22:18:30Z
updated_at: 2026-12-13T23:09:28Z
created_by: pi:01a27178-a5aa-77dd-897a-eb05530c57ff
tags:
  - "ux"
  - "board"
references:
  - src/pi/board/view.ts
depends_on:
  - "task-bed"
---

## Description

Give the details header more colour, identity and structure, using only theme roles (no hard-coded colours).

- Status as a badge with a background (pending_human → toolPendingBg, in_progress → toolSuccessBg, blocked → toolErrorBg, open → selectedBg; done/cancelled dim, no background), with the same icons as the board sections
- Priority as bold `▲ HIGH` in the priority colour; type as `⌁ task`
- Each tag in its own chip colour, chosen from syntax/markdown theme roles by a stable hash so a tag always has the same colour
- Claim right-aligned: `◷ pi:01a27132… →23:44` in accent, warning when it runs out within 15 min, error when it has expired; dim `unclaimed`
- Aligned line labels: `⇠ needs` / `⧉ refs`; deps progress `▰▱▱ 1/3` right-aligned (success when all are done)
- Refs: directory dim, file name in mdLink; `.feature` refs marked with ◆ instead of "(spec)"
- A dotted ┄ rule (borderMuted) separates the header from the body
- Pending question in a framed box (warning border, `? QUESTION … asked by X`), with `a answer` in its bottom border
- `a` in the details answers the pending question directly (the resolve form); shown first in the key hints when the task is pending_human
- Narrow (<60 cols): still at most 2 header lines
- Inner backgrounds must not break the panel background

## Notes

- 2026-12-13T22:58:22Z [human] note: Reviewd the editing
- 2026-12-13T23:09:28Z [pi:01a27178-a5aa-77dd-897a-eb05530c57ff] note: Implemented in src/pi/board/details.ts and view.ts. - Status badge on its theme background; priority as bold `▲ HIGH`; type as `⌁ task`. - Each tag gets a stable colour from the syntax and markdown theme roles, chosen by a hash of the tag. - Claim right-aligned (`◷ pi:01a27132… →23:44`): accent, warning in its last 15 min, error once expired. - `⇠ needs` line ends with a progress bar (`▰▱▱ 1/3`). The `⧉ refs` line shows dim directories and file names in mdLink, falls back to file names alone when more fit, and marks .feature refs with ◆. - A ┄ rule separates the header from the body. - The pending question sits in a framed box (warning colour) with the asker in the top border and `a answer` in the bottom border. - Inner backgrounds switch the panel background back on afterwards. - `a` in the details opens the answer form directly through LifecycleAction "answer" and editTask(…, "resolve"). It comes first in the key hints for pending_human tasks. - Checked in rendered screenshots with the dark and light themes. - BDD: new scenarios "A pending question stands out above the description" and "The developer answers a pending question straight from its details". The step for "at most 4 lines" now ignores rule lines. - npm run verify: 270 tests and 64/64 scenarios pass.
