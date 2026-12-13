---
id: task-1bk
title: 'Tests: Remove outdated, duplicate and low-value Node unit tests'
status: "done"
priority: medium
type: chore
created_at: 2026-12-12T15:38:25Z
updated_at: 2026-12-13T21:22:35Z
created_by: claude-code
assignee: null
depends_on:
  - task-9x9
  - task-ijp
  - task-kb0
tags:
  - tests
  - cleanup
references:
  - tests/
---

## Description

Review tests/*.test.mjs (about 3,000 lines; largest: board-component 693, extension 611, keys 282, tasks 272).
- Find tests for behavior that no longer exists or still assumes the CLI-era runtime, and tests that only snapshot implementation details.
- Find unit tests that duplicate BDD scenarios with nothing extra. Keep the cheaper or clearer one and record the decision.
- Check fixtures (helpers.mjs, ledger-fixture.mjs, init-fixture.mjs) for unused exports. Knip may miss .mjs test files.
- Take styling and rendering checks moved out of features by the BDD cleanup tasks.

Acceptance: npm run verify passes. Each removed or merged test is recorded in a note with the reason. Coverage of current behavior is unchanged.

## Notes

- 2026-12-13T21:21:03Z [pi:01a27132-ea6b-748d-bfe7-ffa698c04a03] note: This is test maintenance with no new product behavior: use the existing BDD specs rather than duplicate them. All seven named exports across helpers.mjs, ledger-fixture.mjs and init-fixture.mjs have consumers. Keep footer dim/error colors, nested legend connectors and board marker/geometry checks at unit level: those provide coverage beyond the features.
- 2026-12-13T21:22:03Z [pi:01a27132-ea6b-748d-bfe7-ffa698c04a03] note: Removal/merge register: board-component: “board renders title line with 'Task Ledger Board'” and “board renders top and bottom borders” are subsumed by “board is a rounded frame with a centered title…”; “summary includes Done and Cancelled counts in focused mode” and “summary line is unaffected by the focused/all toggle” duplicate tl-board.feature’s closed-count and all-count scenarios; overflow/geometry tests remain. init: merged “/tl-init gives no CLI warnings” into “/tl-init confirms the exact directory…”: same successful init; check its actual notification list. extension: merged the bodies (both cases still run) of “Alt+r sends refine request for top ready task without claiming” and “Alt+p sends plan request for top ready task without claiming”; read the persisted task rather than assuming no CLI claim call means no claim. Removed unused init fixture result property ctx.
- 2026-12-13T21:22:10Z [pi:01a27132-ea6b-748d-bfe7-ffa698c04a03] note: keys.test.mjs removal/merge register: the standalone byte-value tests for BYTE_ESC, KITTY_ESC, KITTY_ESC_MOD1, MODIFY_OTHER_KEYS_ESC, KITTY_ENTER, KITTY_ENTER_MOD1, CSI_UP, SS3_UP, KITTY_ARROW_UP, CSI_DOWN, SS3_DOWN and KITTY_ARROW_DOWN only checked implementation constants. Their literal sequences now exercise the four matchers directly. Merged each matcher’s old cases into a classification matrix: isEscape (legacy raw ESC; Kitty without/with modifier; xterm modifyOtherKeys; printable/unrelated/empty rejection); isEnter (CR, LF, Kitty without/with modifier; printable/escape sequence/empty rejection); isArrowUp and isArrowDown (each: CSI, SS3, Kitty shorthand, event type, modifier+event type; opposite arrows, printable/escape and empty rejection); and “no input matches more than one matcher”. Each original input is checked against every matcher, preserving negative cases and exclusivity without snapshots of exported constants.
- 2026-12-13T21:22:35Z [pi:01a27132-ea6b-748d-bfe7-ffa698c04a03] note: Verification: npm run verify passed (256 Node tests, 60 BDD scenarios / 259 steps, packed extension smoke). git diff --check -- tests passed. Wrapped selection accent, frame geometry, legend rendering and footer state colors remain covered. No production changes.
