---
id: task-5fa
title: or checking if the "working" staurt in edito   can be replaced with current taks id  or conflicting with others.
status: "done"
priority: medium
type: task
created_at: 2026-12-16T00:18:44Z
updated_at: 2026-12-16T22:01:35Z
created_by: human
---

## Notes

- 2026-12-16T22:01:28Z [pi:01a280a4-3bb3-7523-a8bd-0ddbcec237dc] note: Feasibility check (Pi 1.8.0): ctx.ui.setWorkingMessage("task-5fa") replaces the streaming Working label in the editor border without changing the spinner, replacing the editor, or overriding retry/compaction messages. Omarchy’s PlaceEditor enables embedWorkingStatus and delegates to Pi’s border renderer. No direct working-message writer found in the inspected local extensions (Omarchy, pi-vcc, pi-quota, pi-subagents, pi-tl). This is separate from pi-tl’s own `now:` row.
- 2026-12-16T22:01:35Z [pi:01a280a4-3bb3-7523-a8bd-0ddbcec237dc] note: Verified with a Node rendering probe using Pi 1.8.0 InteractiveMode, CustomEditor and two extension UI contexts: Working → task-5fa → Other extension → Working after reset. A set message also survived recreating the working indicator. This is a shared last-writer-wins slot with no public getter or ownership token; reset restores Pi’s default, not another extension’s text. Recommendation: leave default behavior unchanged; if enabled later, make this opt-in, use only this session’s live claim(s) from TaskSummaryController, write on changes and clear on claim loss or shutdown. Investigation complete; no runtime change.
