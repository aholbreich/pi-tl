---
id: task-bed
title: "Board detail: compact metadata header"
status: open
priority: high
type: task
created_at: 2026-12-13T22:18:30Z
updated_at: 2026-12-13T22:18:30Z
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
