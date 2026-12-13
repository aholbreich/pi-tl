---
id: task-hl0
title: 'Architecture: Define the target layers and folder layout'
status: "done"
priority: high
type: task
created_at: 2026-12-12T15:43:25Z
updated_at: 2026-12-13T00:23:37Z
created_by: claude-code
assignee: null
depends_on: []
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

## Notes

- 2026-12-13T00:20:22Z [pi:01a26cc3-6cac-75a4-824c-730fb04c8ed7] note: Reviewed all 15 source files' responsibilities, the four dependent refactor scopes, dependency rules and package/knip entries. Added an approval-handoff BDD example first. Suite also exposed an unrelated existing batch-create assertion under fallback locking; will verify the new example separately.
- 2026-12-13T00:21:21Z [pi:01a26cc3-6cac-75a4-824c-730fb04c8ed7] note: Committed f9a5aea: docs/architecture.md maps all 15 current modules, split symbols, boundaries, SOLID findings and follow-ups; no runtime or packaging changes. Focused approval BDD (1 scenario/3 steps), arch, knip, mapping coverage and diff check passed. Full BDD: 60/61 passed; existing partial-batch assertion expects the task ID immediately after the title, but the fallback-lock warning intervenes.
- 2026-12-13T00:23:32Z [pi:01a26cc3-6cac-75a4-824c-730fb04c8ed7] resolved: Maintainer approved the layout in docs/architecture.md at f9a5aea, retaining src/index.ts as the composition root.
- 2026-12-13T00:23:37Z [pi:01a26cc3-6cac-75a4-824c-730fb04c8ed7] note: Approval gate satisfied for the committed architecture. No source moves in this task.
