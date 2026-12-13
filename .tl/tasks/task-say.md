---
id: task-say
title: 'BDD: Fix one vocabulary for roles, views and the missing CLI'
status: "done"
priority: medium
type: chore
created_at: 2026-12-12T15:38:25Z
updated_at: 2026-12-13T01:24:59Z
created_by: claude-code
assignee: null
depends_on: []
tags:
  - bdd
  - cleanup
references:
  - docs/gherkin-guidelines.md
  - features/
---

## Description

Features use different words for the same things, which the Gherkin guidelines forbid. Decide one term for each and write them down (short glossary in docs/gherkin-guidelines.md or docs/bdd-vocabulary.md).

Synonyms found:
- Role: "developer" vs "user" (tl-board, task-title-wrap).
- Views: "task summary", "task ledger overlay", "action overlay", "summary overlay", "footer status", "task ledger board overlay", "board".
- Missing CLI: "the tl CLI is unavailable", "...is not on the PATH", "...is unavailable to the overlay".
- Ledger: "task ledger repository", "a repository with a task ledger", "the ledger".

Acceptance: glossary agreed and committed. The feature cleanup tasks use it.

## Notes

- 2026-12-13T01:24:59Z [pi:01a26cc3-6cac-75a4-824c-730fb04c8ed7] note: Glossary added to docs/gherkin-guidelines.md (developer, agent, task ledger, repository, board, task summary, footer status, "the tl CLI is not installed"). Applied it to all features and step definitions: user/maintainer→developer; board overlay→board; action/task ledger overlay and error widget→task summary; "task ledger repository"→"a task ledger"; "board summary"→"the board shows a ... count". The two missing-CLI steps are merged into features/step-definitions/tl-cli.steps.ts, which shadows tl on PATH with a failing stub for the scenario. npm run verify passes (295 tests, 64 scenarios). Commit 747ca0c. Glossary written without a separate approval round; the developer can revise any term.
