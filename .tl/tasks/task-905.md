---
id: task-905
title: Refresh the summary when the ledger changes on disk
status: done
priority: low
type: task
created_at: 2026-12-12T15:07:04Z
updated_at: 2026-12-12T15:33:49Z
created_by: pi-agent
assignee: null
depends_on:
  - task-n31
claim:
  actor: null
  claimed_at: null
  expires_at: null
  heartbeat_at: null
tags:
  - migration
  - overlay
---

## Description

Target: src/task-summary-overlay.ts and the session ledger service from task-n31. Start with BDD scenarios.

SDK reads are cheap and in-process, so watch the discovered .tl/ directory (debounced) and refresh the summary on external changes, e.g. another terminal or a git pull, instead of only after agent turns. Stop the watcher on session shutdown and when the cwd ledger changes; fall back to the current refresh points if watching is unsupported. Update the README statement that external edits are not watched.

## Notes

- 2026-12-12T15:33:49Z [pi-agent] note: Done: LedgerService.ledgerDir/watch (fs.watch on .tl and .tl/tasks, non-persistent, 250ms debounce); overlay keeps one watcher per discovered ledger dir, replaces it when the dir changes, drops it when the ledger is gone, stops on dispose. Falls back silently where watching fails. npm run verify: 238 tests, 60 BDD scenarios (incl. external claim updates summary, no refresh after dispose), package smoke.
