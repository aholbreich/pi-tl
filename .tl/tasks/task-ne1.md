---
id: task-ne1
title: 'Migration: Switch prompts and retire CLI runtime code'
status: done
priority: medium
type: task
created_at: 2026-12-11T00:43:21Z
updated_at: 2026-12-12T15:29:36Z
created_by: pi-agent
assignee: null
depends_on:
  - task-n31
  - task-ibg
claim:
  actor: null
  claimed_at: null
  expires_at: null
  heartbeat_at: null
tags:
  - migration
references:
  - src/prompts.ts
  - src/cli.ts
  - README.md
---

## Description

Target: src/prompts.ts, src/index.ts, src/cli.ts, README.md, agent guidance and affected features. Switch all workflows to native tools; retire obsolete CLI probes, argument builders and runtime installation instructions.

## Notes

- 2026-12-12T15:29:36Z [pi-agent] note: Done: system prompt and all workflow/capture/triage prompts use tl_* tools and tell the agent not to run the tl CLI for ledger changes; --actor bridge removed (tools set pi:<session-id>). Deleted src/cli.ts, CLI version probes and their tests/features (/tl-init now SDK-only, new features/tl-init.feature). README rewritten for no-CLI use with the lock caveat. npm run verify: 234 tests (60 CLI-version tests removed), 52 BDD scenarios, package smoke.
