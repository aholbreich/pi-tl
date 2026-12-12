---
id: task-say
title: 'BDD: Fix one vocabulary for roles, views and the missing CLI'
status: open
priority: medium
type: chore
created_at: 2026-12-12T15:38:25Z
updated_at: 2026-12-12T15:38:25Z
created_by: claude-code
assignee: null
depends_on: []
claim:
  actor: null
  claimed_at: null
  expires_at: null
  heartbeat_at: null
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
