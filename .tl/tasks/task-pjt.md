---
id: task-pjt
title: Plan new tree feature support
status: pending_human
priority: medium
type: task
created_at: 2026-09-08T18:20:17Z
updated_at: 2026-12-12T15:06:57Z
created_by: human
assignee: null
depends_on: []
claim:
  actor: null
  claimed_at: null
  expires_at: null
  heartbeat_at: null
pending:
  question: 'Define the scope before implementation: what should the ''tree'' represent (e.g. task dependency hierarchy via depends_on) and where should it live (Alt+l board / passive overlay / footer / a new command)? Then refine this task with the answers.'
  requester: agent-name
  requested_at: 2026-09-08T18:20:22Z
tags:
  - planning
  - needs-refinement
  - tree
---

## Description

Plan the new "tree" feature for the tl extension. Scope is intentionally undefined and MUST be refined with a human before implementation.

Open questions for the human:
- What should the "tree" represent? (task dependency hierarchy via depends_on, a new tl tree command, a session/conversation tree view, or something else?)
- Where should it live? (the Alt+l board, the passive overlay, the footer status, or a new command?)

Do not implement yet — this is a planning/refinement placeholder until the human defines the scope.

## Notes

- 2026-12-12T15:06:57Z [pi-agent] note: SDK review 2026-12-12: the SDK has no dependency-graph/tree API (feature-parity lists tree graph access as an API gap). A tree view in pi-tl would build the graph from list() depends_on, or needs an SDK addition first.
