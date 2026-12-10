---
id: task-lgl
title: Add blocking sonarjs lint rules
status: done
priority: medium
type: task
created_at: 2026-12-10T23:45:59Z
updated_at: 2026-12-10T23:47:48Z
created_by: claude-code
assignee: null
depends_on: []
claim:
  actor: null
  claimed_at: null
  expires_at: null
  heartbeat_at: null
tags: []
references:
  - eslint.config.mjs
---

## Description

Enable eslint-plugin-sonarjs recommended rules as errors for extensions/, as in tl-sdk-typescript, and refactor the functions they flag without changing behaviour. Leave changes uncommitted for review.

## Notes

- 2026-12-10T23:47:48Z [claude-code] note: Enabled sonarjs recommended rules as errors; only no-control-regex is off, for keys.ts. Refactored the 11 other findings. npm run verify passes (264 tests, 50 scenarios); randomized old/new comparison of version parsing, overlay, board input and cancel/remove flow found no differences. Uncommitted for review. tl-sdk-typescript already had the plugin as a blocking check.
