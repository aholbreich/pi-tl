---
id: task-hl0
title: 'Architecture: Define the target layers and folder layout'
status: open
priority: high
type: task
created_at: 2026-12-12T15:43:25Z
updated_at: 2026-12-12T15:43:25Z
created_by: claude-code
assignee: null
depends_on: []
claim:
  actor: null
  claimed_at: null
  expires_at: null
  heartbeat_at: null
tags:
  - architecture
  - refactor
references:
  - src/
  - .dependency-cruiser.cjs
  - docs/
---

## Description

Review the current structure against Clean Architecture / Onion and SOLID. Write the target down in docs/architecture.md and get human approval before any code moves.

Current state:
- src/ is a flat folder of 15 files (2,334 lines). The layers exist only as filename regexes in .dependency-cruiser.cjs (PURE, ledger-*, board-view).
- The dependency direction isn't strict: SDK types (Task, Ledger, LedgerEvent, Priority) leak through ledger-service.ts into commands, agent tools and the UI. The domain has no types of its own.
- Rendering is mixed into "pure" domain modules: tasks.ts has renderTaskLine and TaskVisualColor, and board-sections.ts has sectionColor.

Do:
- Propose the layers and what goes in each: domain (task rules, sections, board state, claim rules), application (use cases and ports such as LedgerPort and Clock), infrastructure (tl-sdk adapter, fs watching, discovery), presentation/Pi adapters (commands, agent tools, board, overlay, index).
- Map each current file, and each symbol that has to move, to a layer.
- Propose a folder layout (e.g. src/domain, src/application, src/infrastructure, src/pi). Check it against package.json (files, pi.extensions) and knip.
- List SOLID problems with file:line references and say which follow-up task handles each.

Acceptance: docs/architecture.md committed with the layers, dependency rule, folder layout and file mapping. Move this task to pending for human approval of the layout before the refactors start.
