---
id: task-kb0
title: 'BDD: Review overlay and footer status features'
status: "done"
priority: medium
type: chore
created_at: 2026-12-12T15:38:25Z
updated_at: 2026-12-13T21:17:26Z
created_by: claude-code
assignee: null
depends_on:
  - task-say
tags:
  - bdd
  - cleanup
references:
  - features/tl-overlay-status.feature
  - features/overlay-action-target.feature
  - features/overlay-live-refresh.feature
---

## Description

Covers tl-overlay-status, overlay-action-target and overlay-live-refresh.
- tl-overlay-status: "Task data is read without an installed CLI" and "the overlay does not invoke the tl CLI" date from before the CLI runtime was retired (task-ne1). The steps still put a broken tl on PATH. Decide whether this is still worth specifying or belongs in the package smoke test (task-qt3).
- overlay-action-target: steps describe how the tree is drawn ("dim action legend", "dangling outer tree connector", "final task branch"). Check whether the behavior can be stated in product terms, or move it to overlay-render unit tests.
- Use the same name for the overlay across all three files (see task-say).

Acceptance: each scenario specifies behavior that still exists, the files follow the guidelines, and npm run test:bdd passes.

## Notes

- 2026-12-13T21:16:06Z [pi:01a27132-ea6b-748d-bfe7-ffa698c04a03] note: Reviewed all three specs against the glossary, renderer tests and packed smoke script. Keep action ownership and live updates in BDD; leave dim styling/connector edge cases in existing renderer tests. Verify CLI independence in the packed extension instead of shadowing PATH in the footer scenario.
- 2026-12-13T21:17:26Z [pi:01a27132-ea6b-748d-bfe7-ffa698c04a03] note: Reworked the three specs around observable footer status, first-ready shortcut ownership and automatic updates/session shutdown. Removed footer-only broken-CLI setup and redundant legend layout scenario/steps. Empty-PATH packaged smoke now asserts footer output after initialization; existing renderer tests cover color, connectors, wrapping and last-row cases. Verified npm run test:bdd (60 scenarios/259 steps), npm run test:package and all 23 overlay-render tests.
