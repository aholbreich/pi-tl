---
id: task-78z
title: 'Code quality: Review the codebase and tighten lint rules'
status: "done"
priority: medium
type: task
created_at: 2026-12-12T15:43:25Z
updated_at: 2026-12-13T21:03:10Z
created_by: claude-code
assignee: null
depends_on:
  - task-w3m
  - task-say
tags:
  - code-quality
references:
  - src/
  - eslint.config.mjs
---

## Description

A code quality pass over src beyond the architecture work.
- Error handling: one consistent way to report ledger errors to the developer and the agent (ledger-feedback vs ad-hoc try/catch). No swallowed errors.
- Naming: one name for the same concept in code and features (task summary vs overlay, board, actor). Follow the vocabulary from task-say.
- Remove duplication, dead code, magic strings and numbers (key codes, colors, status labels). Mark immutable inputs readonly.
- Look at function complexity and length. Consider adding ESLint limits (complexity, max-lines-per-function, max-params) next to the existing sonarjs rules, with thresholds set to the current code after cleanup.

Acceptance: findings and fixes are recorded in notes, any new lint rules are blocking in npm run check, and npm run verify passes.

## Notes

- 2026-12-13T21:00:08Z [pi:01a27132-ea6b-748d-bfe7-ffa698c04a03] note: Audited catches and measured src ESLint baseline: complexity 13, function length 56 (excluding blank lines/comments), arity 6. Found silent failures in claim-holder lookup, watcher setup/background refresh and directory discovery, plus redundant board-details error formatting.
- 2026-12-13T21:03:10Z [pi:01a27132-ea6b-748d-bfe7-ffa698c04a03] note: Fixed silent claim-holder and watcher failures while preserving the original rejection/usable summary; directory discovery only treats missing paths as absent. Failed watchers close and retry on the next refresh. Consolidated board detail error formatting, Ready filtering and summary visibility; reused final statuses, made snapshot/write-step and grouping inputs readonly, and aligned board/summary UI wording and controller name with the glossary. Added blocking complexity (13), function length (56 nonblank/noncomment), and arity (6) limits to src ESLint. Added regression tests for claim diagnostics and watcher failure/retry. npm run verify passed: 299 unit tests, 62 BDD scenarios, type/lint/architecture/Knip checks and packed extension smoke tests.
