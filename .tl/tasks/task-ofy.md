---
id: task-ofy
title: Add Alt+n new-task shortcut and key hints in tl status line
status: "done"
priority: medium
type: feature
created_at: 2026-12-15T23:54:37Z
updated_at: 2026-12-15T23:58:29Z
created_by: pi:01a27c18-0aea-71ba-8553-701526640053
tags:
  - "overlay"
  - "shortcuts"
  - "ux"
references:
  - src/pi/overlay/view.ts
  - src/pi/overlay/controller.ts
  - src/pi/overlay/shortcuts.ts
  - src/pi/commands/board.ts
  - src/pi/commands/register.ts
  - src/pi/commands/onboarding.ts
  - src/pi/capture/new-tasks.ts
  - features/tl-overlay-status.feature
---

## Description

### Context
Alt+n was never registered globally; only `n` inside the board (`src/pi/board/state.ts`) opens the new-task flow. Alt+l (board) exists but isn't discoverable.

### Scope
1. **Global Alt+n → new task**: add a `tl-new` slash command with `shortcut: alt+n` in `src/pi/commands/`, reusing `newTasks(deps, ctx)`. It goes through the existing `ensure()` wrapper, so with no ledger it offers to initialize `.tl/` first, then continues to create the task.
2. **Status line hints** (dim, `·` separator):
   | State | Status |
   |---|---|
   | tasks | `tl: ○2 ◐1 · alt+l` |
   | empty ledger | `tl: 0r · alt+n` |
   | no ledger | `tl: no ledger · alt+n` |
   | error | `tl: !` (no hint) |
3. **Platform key label**: new `src/pi/shared/keys.ts` holding key constants (`alt+l`, `alt+n`) used by both shortcut registration and hints, plus `keyLabel(key)` that renders `⌥l` on `process.platform === "darwin"`, else `alt+l`.

### Acceptance criteria
- Gherkin scenarios (per docs/gherkin-guidelines.md) for each status row, for Alt+n with a ledger, and for Alt+n without a ledger accepting the init offer.
- Unit test for `keyLabel` on darwin vs other platforms.
- Existing exact-status assertions updated (tests/overlay-render, overlay-ledger, extension tests, features steps, scripts/smoke-package.sh).
- Overlay does not import from `commands/` (dependency-cruiser passes); lint, knip and tests are green.
- README shortcut list mentions Alt+n.

## Notes

- 2026-12-15T23:58:29Z [pi:01a27c18-0aea-71ba-8553-701526640053] note: Implemented: src/pi/shared/keys.ts (BOARD_KEY, NEW_TASK_KEY, keyLabel ⌥ on darwin), src/pi/commands/new-task.ts (/tl-new + Alt+n via ensure → init offer), status hints in overlay/view.ts + controller.ts. Gherkin: Alt+N with ledger, Alt+N with init, board hint, new-task hint for empty/no ledger. Tests/smoke/README updated. npm run check, test:all (334 unit, 85 scenarios) and test:package all green.
