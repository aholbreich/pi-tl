---
id: task-mia
title: Move to TypeScript 6 and test against current Pi
status: done
priority: medium
type: task
created_at: 2026-12-10T23:56:42Z
updated_at: 2026-12-11T00:02:07Z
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
  - package.json
  - .github/dependabot.yml
---

## Description

Use TypeScript 6.0, hold back TypeScript 7 in Dependabot while typescript-eslint requires <6.1, and run the suite and package smoke test against Pi 1.8.0.

## Notes

- 2026-12-10T23:57:53Z [claude-code] note: TypeScript ~6.0.3, Pi 1.8.0 and typebox 1.3.27 in the lockfile; Dependabot ignores TypeScript >=6.1. Full verify passed against Pi 1.8.0 in a disposable copy.
