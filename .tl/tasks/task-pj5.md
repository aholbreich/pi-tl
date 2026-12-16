---
id: task-pj5
title: Implement all ready tasks in one run, started from the board
status: open
priority: medium
type: feature
created_at: 2026-12-16T01:20:57Z
updated_at: 2026-12-16T01:20:57Z
created_by: pi:01a27c18-0aea-71ba-8553-701526640053
tags:
  - "workflow"
  - "board"
  - "agent"
references:
  - src/pi/board
  - src/pi/overlay/shortcuts.ts
  - src/pi/context/workflows.ts
  - src/pi/shared/keys.ts
  - src/pi/overlay/view.ts
depends_on:
  - "task-f9u"
---

## Description

Let the developer start one agent run that implements ready tasks one after another, instead of pressing Alt+I per task.

### Decided
- Started from the board (Alt+L) as a board action; the footer keeps its `l ledger` hint as the way in. No new global shortcut.
- Depends on task-f9u: the agent needs this session's claims in its context and the rule for stopping before a task is done.

### Open questions (settle in refine, with the developer)
- **Scope:** all ready tasks, or a subset (by tag, priority, or selected on the board)?
- **Order:** one at a time by priority: claim → implement → verify → done → next. Do tasks that become ready when a prerequisite finishes join the run?
- **Stopping:** after a failed verification, after blocked or pending_human, after N tasks, or on Esc?
- **Review:** pause for the developer after each task, or run straight through?
- **Board key:** which letter (e.g. `a`), and how the board shows that a run is in progress.

### Acceptance criteria (draft)
- From the board the developer can start a run over the chosen ready tasks; the agent claims and finishes them one at a time, in the agreed order.
- The run stops by the agreed rules and reports which tasks it finished, which it handed off and why.
- Never claims a task held by someone else; each task's status and notes are recorded as with Alt+I.
- BDD scenarios cover start, normal completion, stop on failure or handoff, and cancel; `npm run verify` passes.
