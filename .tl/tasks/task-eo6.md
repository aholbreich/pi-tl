---
id: task-eo6
title: "Board detail: context-aware key hints and edit semantics"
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
  - "task-yzp"
---

## Description

- `e` = edit body (label explicitly `edit body`), metadata stays visible
- Key hints filtered by status (e.g. no cancel on done)
- `tab` expands/focuses refs list

## Notes

- 2026-12-13T23:39:56Z [pi:01a27178-a5aa-77dd-897a-eb05530c57ff] note: Merged as ff30987. e edits the body, and the old edit menu moved to o "actions". Key hints follow the task status (cancel, remove, impl and answer only where allowed), and tab expands the references. Verified on main.
