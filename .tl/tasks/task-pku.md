---
id: task-pku
title: "Expressive tasks status line: ready first, waiting, progress, ⊘ for blocked"
status: "done"
priority: medium
type: feature
created_at: 2026-12-16T00:14:23Z
updated_at: 2026-12-16T00:16:47Z
created_by: pi:01a27c18-0aea-71ba-8553-701526640053
tags:
  - "overlay"
  - "ux"
references:
  - src/pi/overlay/view.ts
  - src/pi/overlay/controller.ts
  - src/pi/shared/task-row.ts
  - features/tl-overlay-status.feature
---

## Description

Follow-up to task-6ou. `tl: ○2` hides most of the state and the `tl` label is cryptic.

### Design
- Label `tasks:` instead of `tl:`.
- `N ready` spelled out first (accent; dim when 0, always shown), then non-zero icon counts: `◐` active, `◌` waiting (open, prerequisites unmet), `⊘` blocked, `?` pending human, `◇` stale. Then `· done/total done` (total excludes cancelled), then key hints.
- Blocked icon changes from `▲` to `⊘` everywhere (SECTION_STYLES), because `▲` is the priority marker.

| Situation | Status |
|---|---|
| typical | `tasks: 2 ready ◐1 ◌3 ⊘1 · 12/20 done · alt: l ledger · n new` |
| all finished | `tasks: ✓ 20/20 done · alt: l ledger · n new` |
| empty ledger | `tasks: none · alt: l ledger · n new` |
| no ledger | `tasks: no ledger · alt: n new` |
| error | `tasks: !` |

### Acceptance criteria
- Gherkin scenarios for each row; existing status assertions updated.
- README footer description and icon mention updated; screenshot noted as stale.
- check, test:all, test:package green.

## Notes

- 2026-12-16T00:16:47Z [pi:01a27c18-0aea-71ba-8553-701526640053] note: Status line now `tasks: N ready ◐ ◌ ⊘ ? ◇ · done/total done · hints`; `tasks: ✓ n/n done` when finished, `tasks: none` when empty, `tasks: no ledger · alt: n new`, `tasks: !`. Progress (waiting/done/total, cancelled excluded) computed in controller.ledgerProgress. Blocked icon ▲→⊘ in SECTION_STYLES and board details. New Gherkin scenarios for progress and finished ledger; tests, smoke, README updated. check, 335 unit, 87 scenarios, test:package green. docs/images/tl-summary.png still shows ▲ for blocked and needs a re-capture; docs/upgrade-1.0.md left as historical.
