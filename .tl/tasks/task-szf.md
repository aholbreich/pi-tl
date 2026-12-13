---
id: task-szf
title: "Board detail: metadata edit form"
status: open
priority: medium
type: feature
created_at: 2026-12-13T22:18:30Z
updated_at: 2026-12-13T22:18:30Z
created_by: pi:01a27178-a5aa-77dd-897a-eb05530c57ff
tags:
  - "ux"
  - "board"
  - "edit"
references:
  - src/pi/board/view.ts
depends_on:
  - "task-eo6"
---

## Description

`m` opens a form: one row per field, ↑↓ select, enter edit.

- priority/type: picker
- tags/deps: token input, deps autocomplete task IDs, reject cycles/unknown IDs
- Saves via existing refine use case
