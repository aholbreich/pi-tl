---
id: task-kb0
title: 'BDD: Review overlay and footer status features'
status: open
priority: medium
type: chore
created_at: 2026-12-12T15:38:25Z
updated_at: 2026-12-12T15:38:25Z
created_by: claude-code
assignee: null
depends_on:
  - task-say
claim:
  actor: null
  claimed_at: null
  expires_at: null
  heartbeat_at: null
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
