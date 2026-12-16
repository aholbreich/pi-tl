---
id: task-e4r
title: Board layout presets with a key to switch between them (compact, wide, split)
status: open
priority: high
type: feature
created_at: 2026-12-15T22:51:39Z
updated_at: 2026-12-15T22:51:39Z
created_by: pi:01a27bd2-6fbf-711f-9a4c-80857c63e177
tags:
  - "board"
  - "ux"
  - "layout"
references:
  - src/pi/board/controller.ts
  - src/pi/board/view.ts
  - src/pi/board/state.ts
  - /usr/lib/pi-coding-agent/docs/tui.md
---

## Description

The board overlay has a fixed width of 80 columns (`BOARD_OVERLAY_WIDTH`), so on wide terminals most space stays empty, the section header is cut off with `…` and the details show only ~16 body lines.

Use a few **fixed size presets** instead of fluid responsive sizing: easier to build, test and troubleshoot.

### Presets
- **Compact**: 80 columns, maxHeight 80% (today's board, unchanged).
- **Wide**: 120 columns, maxHeight 90%; body text still wraps at ~100 columns for readability.
- **Split**: 160 columns, maxHeight 90%; foundation for the list + details layout (separate task). Until that lands it behaves like Wide with more room.

### Behaviour
- The board opens in the widest preset that fits the terminal; presets that do not fit are skipped.
- `w` cycles through the fitting presets, so the developer can always go back to Compact (e.g. for testing). `w` is free in list and details views today.
- The chosen preset is remembered for the rest of the session; a terminal resize falls back to the widest fitting preset if the chosen one no longer fits.
- Key hints show `w` with the current preset name.

### Approach notes
- Check whether overlay width can change while the overlay is open (overlayOptions, `examples/extensions/overlay-qa-tests.ts`). If not, either reopen the board keeping selection and view, or open a full-width overlay and let the panel render itself at the preset width.
- Keep the preset table in one place so each preset is a single entry.

### Acceptance criteria
- On an 80-column terminal the board looks exactly like today and `w` does nothing harmful.
- On a wide terminal the header shows all sections without `…`, and details show more body lines.
- `w` switches presets without losing the selected task or the open details view.
- Scenarios in a feature file cover default preset selection, cycling back to Compact and fallback when the terminal is too narrow; `npm run verify` passes.
