---
id: task-pj5
title: "Integrate optional pi-takt runs into the pi-tl board and task summary"
status: open
priority: medium
type: feature
created_at: 2026-12-16T01:20:57Z
updated_at: 2026-12-18T01:17:58Z
created_by: pi:01a27c18-0aea-71ba-8553-701526640053
tags:
  - "workflow"
  - "board"
  - "pi-takt"
  - "integration"
references:
  - "src/pi/board"
  - "src/pi/overlay/view.ts"
  - "src/index.ts"
  - "src/pi/commands/board.ts"
  - "src/pi/overlay/controller.ts"
  - "features/tl-board.feature"
  - "README.md"
  - "../pi-takt/docs/architecture.md"
depends_on:
  - "task-f9u"
---

## Description

Let a developer open pi-takt’s execution planner from the pi-tl board and see run progress without leaving Pi. Keep pi-tl fully usable on its own. The developer approves the plan in Takt, not by pressing the board key.

### Integration prerequisite
- Validate the standalone runner first. The current pi-takt scaffold only previews ready work via `/takt`; it cannot launch runs. Before implementing this integration, agree on a small versioned Pi event contract with pi-takt for capability discovery, opening the planner, acknowledgement and progress/termination. A working preview alone is not a compatible runner.
- This is an external prerequisite, not a task ID in this ledger. The original claim-context prerequisite (task-f9u) is complete.

### Acceptance criteria
- Without a compatible pi-takt extension, the board and summary behave as before. No dead shortcut, setup prompt, runtime dependency or startup error. Existing `i`, `Alt+I`, `a`, `Alt+A` and `f` behavior and the `Alt+L` entry point are unchanged.
- With a compatible runner, the board list offers `I run tasks` (Shift+I). No new global shortcut. Pressing it opens Takt’s planner once for the current session and ledger, not an implementation request for the selected row. Repeated keys cannot start duplicate runs.
- Cancelling the planner returns to the same board selection, filter and layout without a claim, ledger change or agent request. A missing or failed handoff gives actionable feedback and leaves the board usable.
- During a run, show the current run state and progress (e.g. `running 2/7`) in the existing task summary, respecting its two-row limit, visibility setting and pending question hints. An active run cannot be started a second time.
- Completion, stop, failure or runner removal clears stale progress. Reloads and session switches do not accumulate handlers or show another session’s run. Both extension load orders work.
- BDD scenarios cover absent/incompatible runner, launch, cancellation, duplicate input, failed handoff, progress and cleanup. Verify with a simulated peer and smoke-test both extensions together against a temporary ledger. Document optional setup and shortcuts in README; `npm run verify` passes.

### Approach
- Wire a small session-scoped adapter at `src/index.ts` using `pi.events`. Follow the agreed contract; do not import pi-takt internals, depend on a sibling checkout at runtime or build a general plugin framework.
- Pass capability state into board rendering and input. Route a board-level action through the board command handler, preserving focus when handing control to Takt. Scope responses by session, ledger and run/request identity; ignore stale events and handle missing acknowledgements.
- Let the existing summary controller render Takt’s progress alongside ledger state. Keep ledger reads authoritative for task status and claims.

### Out of scope
The planner and checkboxes, scheduling and dependency rechecks, claiming and dispatch, verification and question handling policy, compaction, pause/resume, recovery and final reports belong to pi-takt. No changes to tl-spec, tl-sdk or post-done human acceptance (task-hbq).

