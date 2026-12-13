---
id: task-0pw
title: "Board detail: sticky header, body-only scroll, markdown rendering"
status: "done"
priority: medium
type: task
created_at: 2026-12-13T22:18:30Z
updated_at: 2026-12-13T23:39:56Z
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

- Metadata header stays fixed; only body scrolls
- Separator line between header and body with `body a-b/N` scroll indicator (body lines only)
- Render body markdown via theme (headings, lists, code)
- `h` toggles history instead of appending it

## Notes

- 2026-12-13T23:39:56Z [pi:01a27178-a5aa-77dd-897a-eb05530c57ff] note: Merged as 3e91264. The header stays fixed and only the body scrolls; the rule shows "body a-b/N". The body is rendered as markdown with theme roles (src/pi/board/markdown.ts), and h toggles the history. npm run verify passes on main after the merge (321 tests, 79 scenarios). Checked screenshots with the dark and light themes.
