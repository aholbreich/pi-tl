---
id: task-oic
title: "Docs: fix the board command in the Gherkin glossary and separate the current architecture from the archived task-hl0 proposal"
status: "done"
priority: medium
type: "docs"
created_at: 2026-12-13T22:22:52Z
updated_at: 2026-12-13T23:53:37Z
created_by: pi:01a27132-ea6b-748d-bfe7-ffa698c04a03
tags:
  - "docs"
  - "architecture"
  - "bdd"
references:
  - "docs/gherkin-guidelines.md"
  - "docs/architecture.md"
  - ".dependency-cruiser.cjs"
  - "docs/development.md"
---

## Description

Two docs mislead agents and BDD authors.

### Problems
- `docs/gherkin-guidelines.md`, line 70: the glossary says the board opens with `/tl`. No such command exists; it is `/tl-board`.
- `docs/architecture.md` contradicts itself. The status says "approved and implemented", while the next paragraph says "Decision requested… proposal, not a completed migration".
- The described layout does not match `src/`:
  - `application/ports/` does not exist; the port files live directly in `application/`.
  - `pi/context/` is missing.
  - The migration map and findings cite deleted files (`src/tasks.ts`, `ledger-service.ts`, …).
  - Newer modules are not mentioned (`pi/board/details.ts`, `markdown.ts`, `use-cases/task-metadata.ts`, `task-raw-edit.ts`).

### Changes
- Glossary row "board": "opened with `/tl-board` or Alt+L".
- Move the task-hl0 proposal (target layout, migration map, findings, implementation order) unchanged to `docs/plans/architecture-proposal-task-hl0.md`, with a header: "Historical. Superseded by docs/architecture.md."
- Rewrite `docs/architecture.md` to describe only the current state:
  - the actual folder layout, including `pi/context`
  - the dependency rule as `.dependency-cruiser.cjs` enforces it
  - the known exceptions: board state in `pi/board/`; `src/index.ts` as the only composition root; tl-sdk only in `infrastructure/sdk-adapter.ts`
  - short guidance on where new use cases, board views, tools and commands belong
  - a link to the archived proposal

### Acceptance
- Every file and folder named in `docs/architecture.md` exists.
- No doc names `/tl` as a command.
- Links (e.g. from `docs/development.md`) resolve.
- `npm run verify` passes.

## Notes

- 2026-12-13T23:50:12Z [human] note: Test
- 2026-12-13T23:53:37Z [pi:01a27178-a5aa-77dd-897a-eb05530c57ff] note: Done. - Gherkin glossary: "board" now opens with `/tl-board` or Alt+L. - docs/architecture.md is rewritten to describe only the current state: the layout including pi/context and the newer board and use-case modules, the dependency rule as .dependency-cruiser.cjs enforces it, the known exceptions, guidance on where new code goes, packaging and verification. - The task-hl0 proposal is unchanged in docs/plans/architecture-proposal-task-hl0.md, with a "Historical. Superseded by" header. - The .dependency-cruiser.cjs comment now reads "described in". - Checks: every path named in architecture.md exists, no doc names /tl as a command, links from development.md and between the two architecture docs resolve, and the commands and tools listed match the source. - npm run verify: 321 tests and 79/79 scenarios pass.
