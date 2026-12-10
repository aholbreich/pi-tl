---
id: task-kc3
title: Run one shared quality gate on push, PR and release
status: done
priority: medium
type: task
created_at: 2026-12-10T23:26:12Z
updated_at: 2026-12-10T23:27:48Z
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
  - tsconfig.json
  - knip.json
  - .github/workflows
---

## Description

Add npm run verify (types, lint, arch, knip, tests, package smoke test) and use it in all three workflows. Adopt the stricter TypeScript options from tl-sdk-typescript, clear Knip findings and make Knip blocking, and add Dependabot, CodeQL and a runtime dependency audit. Keep changes uncommitted for human review.

## Notes

- 2026-12-10T23:27:48Z [claude-code] note: Added typecheck/check/verify scripts; ci.yml replaces pr.yml and unit.yml, publish.yml uses the same gate; stricter tsconfig; Knip is blocking at 0 findings via dead-code removal (runTlTool, IdParam, addBoolean, addPositional and 9 tests) and @testonly tags; added Dependabot and CodeQL. npm run verify passes locally on Node 26 (264 tests, 50 scenarios). Seeded type, arch and Knip violations fail check. Workflows have not run on GitHub; changes left uncommitted for review.
