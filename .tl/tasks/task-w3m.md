---
id: task-w3m
title: 'Architecture: Move src into layer folders and enforce the dependency rule'
status: open
priority: medium
type: chore
created_at: 2026-12-12T15:43:25Z
updated_at: 2026-12-12T15:43:25Z
created_by: claude-code
assignee: null
depends_on:
  - task-n80
  - task-qez
  - task-hnr
claim:
  actor: null
  claimed_at: null
  expires_at: null
  heartbeat_at: null
tags:
  - architecture
  - refactor
references:
  - src/
  - .dependency-cruiser.cjs
  - knip.json
  - package.json
  - tests/
---

## Description

After the refactors, move the files into the folder layout approved in docs/architecture.md.

Do:
- git mv the files into the layer folders and update all imports in src, tests, step definitions and the package smoke test.
- Replace the filename regexes in .dependency-cruiser.cjs with folder rules: inner layers never import outer ones, the domain imports no Pi, Node or SDK code, and only infrastructure imports tl-sdk and node:fs.
- Check package.json (files, pi.extensions), knip.json and README developer notes.

Acceptance: npm run verify passes, including arch, knip and test:package. A deliberately wrong import (domain → infrastructure) fails npm run arch.
