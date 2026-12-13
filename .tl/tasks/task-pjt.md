---
id: task-pjt
title: "Plan a dependency view for the selected board task"
status: "done"
priority: medium
type: task
created_at: 2026-09-08T18:20:17Z
updated_at: 2026-12-13T21:53:04Z
created_by: human
assignee: null
depends_on: []
tags:
  - "planning"
  - "tree"
---

## Description

Define the interaction for a dependency view in the `Alt+l` board. The user can toggle from the list to a view centered on the selected task. Show its direct prerequisites (`depends_on`) above it under “Depends on” and tasks that directly depend on it below it under “Needed by”. Show each related task’s status.

Selecting a neighbor recenters the view on that task so the user can follow a dependency chain. Returning to the board restores the original list selection.

This is a planning task only; implementation is out of scope.

## Notes

- 2026-12-12T15:06:57Z [pi-agent] note: SDK review 2026-12-12: the SDK has no dependency-graph/tree API (feature-parity lists tree graph access as an API gap). A tree view in pi-tl would build the graph from list() depends_on, or needs an SDK addition first.
- 2026-12-13T01:08:08Z [pi:01a26ced-a946-75ac-9b77-b0e593abfbd2] resolved: User approved the task dependency view centered on the selected task in the Alt+l board. Scope is recorded in the refined description; implementation remains out of scope.
- 2026-12-13T21:52:53Z [pi:01a27132-ea6b-748d-bfe7-ffa698c04a03] note: Drafted docs/plans/board-dependencies.feature first, then documented controls, direct/reverse lookup, neighbor status and list restoration in docs/plans/board-dependencies.md. Kept examples outside features/ because the task is planning-only.
- 2026-12-13T21:53:04Z [pi:01a27132-ea6b-748d-bfe7-ffa698c04a03] note: Verified all three planned scenarios parse with Cucumber's Gherkin parser; the current BDD suite passes (60 scenarios, 257 steps). No runtime behavior or runnable step definitions added.
