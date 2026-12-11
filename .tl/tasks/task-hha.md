---
id: task-hha
title: Move the extension from extensions/tl to src
status: done
priority: medium
type: task
created_at: 2026-12-11T00:08:55Z
updated_at: 2026-12-11T00:09:42Z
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
  - README.md
---

## Description

The package ships one extension, so the extensions/tl nesting has no purpose. Move the modules to src/, drop the extensions/tl.ts compatibility wrapper, and update manifest, tooling, tests and docs. No behaviour change.

## Notes

- 2026-12-11T00:09:42Z [claude-code] note: Moved extensions/tl to src and removed the extensions/tl.ts wrapper. npm run verify passes, all architecture rules still detect seeded violations, and Pi loads the extension once. .pi/settings.json excludes the published package under both the old and new path.
