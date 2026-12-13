---
id: task-1cn
title: "Board and overlay: crisper task rows and a background for the selected row"
status: "done"
priority: medium
type: task
created_at: 2026-12-13T23:16:24Z
updated_at: 2026-12-13T23:18:57Z
created_by: pi:01a27178-a5aa-77dd-897a-eb05530c57ff
tags:
  - "ux"
  - "board"
  - "overlay"
references:
  - src/pi/board/view.ts
  - src/pi/overlay/view.ts
  - src/pi/shared/task-row.ts
---

## Description

- The selected board row (all its wrapped lines) is drawn on selectedBg across the full panel width, with an accent ▌ bar and a bold title
- Rows are calmer: only the section icon carries the section colour, the id is dim, the title uses the text colour (done/cancelled dim)
- The passive overlay uses the same row colours
- Fewer empty lines in the board frame
- Check with the dark and light themes

## Notes

- 2026-12-13T23:18:57Z [pi:01a27178-a5aa-77dd-897a-eb05530c57ff] note: Done. - Board list: the selected row and its wrapped lines sit on selectedBg across the full width (Panel.highlighted switches the panel background back on afterwards), with an accent ▸ and a bold title. Kept ▸ instead of ▌ so the feature examples stay valid. - Other rows: no pointer, section icon in the section colour, dim id, title in the text colour (dim for Done/Cancelled). - The passive overlay uses the same id and title colours. renderTaskLine has new idColor/titleColor options that default to primaryColor. - Removed the empty lines around the summary and the key hints. - Checked in rendered screenshots with the dark and light themes. - Tests and step regexes updated for the missing "·" pointer; new unit tests cover the row colours and the selection background. - npm run verify: 271 tests and 64/64 scenarios pass.
