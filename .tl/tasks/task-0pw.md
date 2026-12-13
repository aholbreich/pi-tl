---
id: task-0pw
title: "Board detail: sticky header, body-only scroll, markdown rendering"
status: open
priority: medium
type: task
created_at: 2026-12-13T22:18:30Z
updated_at: 2026-12-13T22:18:30Z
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
