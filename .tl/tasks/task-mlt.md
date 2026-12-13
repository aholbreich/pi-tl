---
id: task-mlt
title: Rework README with updated screenshots
status: done
priority: medium
type: chore
created_at: 2026-09-08T18:26:30Z
updated_at: 2026-12-13T01:16:55Z
created_by: pi-agent
assignee: null
depends_on:
  - task-ne1
claim:
  actor: null
  claimed_at: null
  expires_at: null
  heartbeat_at: null
tags:
  - docs
  - readme
  - screenshots
references:
  - README.md
  - docs/images/tl-board.png
  - package.json
---

## Description

Rework README.md to reflect the current extension and improve the first-time user experience, with fresh screenshots of the current UI.

Scope:
- Review structure, setup guidance, command and shortcut documentation, and developer workflow against current behavior.
- Replace the outdated board screenshot and add current summary/footer and task-details screenshots where useful.
- Show relevant current behavior such as task grouping, version/compatibility states, and wrapped or scrollable task details without cluttering the README.
- Add clear image captions and descriptive alt text; avoid exposing private information in screenshots.
- Keep screenshot assets and the package gallery preview reference consistent if image paths change.
- Capture screenshots if possible; otherwise ask the user to provide them.

Acceptance criteria:
- README is accurate, concise, and easy for a new user to follow.
- Screenshots show the current UI, are legible, and have useful context.
- Links, image references, commands, and examples are verified.
- Relevant checks and any manual verification limitations are recorded in the task.

## Notes

- 2026-12-13T01:15:22Z [claude-code] note: README rewritten for first-time users: tagline, why pi-tl, 4-step quick start, summary/board/agent tools/commands reference, CLI interop and lock note. Developer sections moved verbatim to docs/development.md. Three new 2x screenshots captured from the real pi UI (pi 1.8.0, local checkout, dark theme) on a demo ledger with made-up tasks: docs/images/tl-board.png (same path as pi.image), tl-summary.png, tl-task-details.png; unused docs/images/image.png removed. Footer path in the summary shot was replaced by ~/code/recipe-box. All relative links and images resolve; badges return 200. Not committed: waiting for maintainer review together with the proposed GitHub About description/topics and npm description/keywords.
- 2026-12-13T01:16:55Z [claude-code] note: Approved and applied: README, docs/development.md and screenshots committed (44e10f4, not pushed). GitHub About set (description, npm homepage, 10 topics). npm description/keywords updated in package.json; they reach npm with the next release.
