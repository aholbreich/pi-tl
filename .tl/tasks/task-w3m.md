---
id: task-w3m
title: 'Architecture: Move src into layer folders and enforce the dependency rule'
status: "done"
priority: medium
type: chore
created_at: 2026-12-12T15:43:25Z
updated_at: 2026-12-13T01:20:04Z
created_by: claude-code
assignee: null
depends_on:
  - task-n80
  - task-qez
  - task-hnr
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

## Notes

- 2026-12-13T01:20:04Z [pi:01a26cc3-6cac-75a4-824c-730fb04c8ed7] note: Moved remaining root modules into layers (pi/board/{controller,view,state,input}, pi/commands/register, pi/tools/register, pi/shared/{prompts,text}); WorkflowAction/LifecycleAction now in domain/actions.ts. .dependency-cruiser.cjs uses folder rules: only index.ts at src root; domain→domain; application→application/domain; pi and infrastructure don't import each other; SDK only in sdk-adapter; Node built-ins only in infrastructure; type-only imports count. Verified temp domain→infrastructure import (runtime and type-only) and a stray root module fail npm run arch. Deviation recorded in docs/architecture.md: board state still decodes keys so it stays in pi/board. package.json files/pi.extensions and knip.json need no change; eslint override path and docs/development.md updated. npm run verify (295 tests, 64 scenarios, arch, knip, package smoke) and test:pi-runtime pass. Commit abbbcf9.
