---
id: task-78z
title: 'Code quality: Review the codebase and tighten lint rules'
status: open
priority: medium
type: task
created_at: 2026-12-12T15:43:25Z
updated_at: 2026-12-12T15:43:25Z
created_by: claude-code
assignee: null
depends_on:
  - task-w3m
  - task-say
claim:
  actor: null
  claimed_at: null
  expires_at: null
  heartbeat_at: null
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
