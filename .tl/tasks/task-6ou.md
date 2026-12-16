---
id: task-6ou
title: Show both ledger and new-task key hints in tl status line (Option A)
status: "done"
priority: medium
type: feature
created_at: 2026-12-16T00:02:21Z
updated_at: 2026-12-16T00:04:09Z
created_by: pi:01a27c18-0aea-71ba-8553-701526640053
tags:
  - "overlay"
  - "shortcuts"
  - "ux"
references:
  - src/pi/overlay/view.ts
  - src/pi/shared/keys.ts
  - features/tl-overlay-status.feature
---

## Description

Follow-up to task-ofy. Replace the single key hint with a shared-prefix legend matching the overlay's `Alt: i implement · r refine` style.

| State | Status |
|---|---|
| tasks | `tl: ○2 ◐1 · alt: l ledger · n new` |
| empty ledger | `tl: 0r · alt: l ledger · n new` |
| no ledger | `tl: no ledger · alt: n new` |
| error | `tl: !` |

- macOS: the prefix is the Option symbol: `· ⌥ l ledger · n new`.
- Counts keep colours; hint text dim, key letters in `text` colour.

### Acceptance criteria
- Gherkin scenarios cover each row; steps platform-independent.
- Unit tests and smoke script updated; README footer example updated.
- check, test:all, test:package green.


## Notes

- 2026-12-16T00:04:09Z [pi:01a27c18-0aea-71ba-8553-701526640053] note: keys.ts now exports altPrefix (⌥ on darwin, alt: elsewhere) and keyLetter; view.ts renders `· alt: l ledger · n new` (no ledger: `· alt: n new`), key letters in text colour. Unit and BDD tests compute the prefix via altPrefix, so they pass on macOS too (smoke script stays Linux-literal). README updated. check, 334 unit, 85 scenarios, test:package green.
