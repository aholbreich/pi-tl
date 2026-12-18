---
id: task-lfk
title: Save an answer and resume the agent with Ctrl+Enter
status: "done"
priority: high
type: feature
created_at: 2026-12-16T22:35:41Z
updated_at: 2026-12-17T23:04:51Z
created_by: pi:01a280a4-3bb3-7523-a8bd-0ddbcec237dc
tags:
  - "questions"
  - "workflow"
  - "agent"
references:
  - src/pi/commands/board.ts
  - src/pi/commands/workflow.ts
  - src/application/use-cases/claim-then-prompt.ts
  - src/pi/context/workflows.ts
depends_on:
  - "task-8bg"
---

## Description

Add an explicit answer-and-continue action to the shared answer panel. Enter remains save only. Ctrl+Enter saves the answer, then uses the normal claim and handoff workflow for that task. Ask the agent to read the task history and latest answer before continuing. Make the distinction visible in the key hints.

### Acceptance
- Verify key handling in supported terminals and offer a discoverable alternative if Ctrl+Enter cannot be distinguished from Enter.
- Never send a prompt on cancellation, failed resolution or rejected claim. If the answer was saved but continuation fails, explain that outcome without duplicating the answer.
- Follow existing busy-session handling. Cover both entry points, save-only behavior and failed handoffs in tests.

## Notes

- 2026-12-17T23:00:32Z [pi:01a2861d-26b6-706c-9542-6904fc1d062f] note: Traced board details/actions and Alt+A to the shared panel. Confirmed Pi TUI matches Kitty/CSI-u and xterm modifyOtherKeys Ctrl+Enter separately from plain Enter, and matches SS3/CSI F2 as a fallback. Will keep saving separate from the post-save claim/prompt so failed handoffs cannot retry the answer.
- 2026-12-17T23:03:24Z [pi:01a2861d-26b6-706c-9542-6904fc1d062f] note: Reproduced missing key handling in 4 new failing BDD scenarios and 7 panel checks. The panel now returns a resume request only after the guarded human resolution succeeds. Both entry points use claimThenPrompt for that ID and the normal immediate/followUp dispatch. Verified 17 panel tests, 33 ledger-action scenarios (171 steps), and npm run check. Failure examples confirm one saved answer on dependency rejection and on synchronous send failure.
- 2026-12-17T23:04:51Z [pi:01a2861d-26b6-706c-9542-6904fc1d062f] note: Completed shared Ctrl+Enter/F2 save-and-resume, preserved Enter save-only and Esc, added responsive hints and README instructions. Tested Pi TUI against Kitty CSI-u (including keypad), xterm modifyOtherKeys, F2 SS3/CSI, plain Enter and LF. Board and Alt+A coverage includes no prompt on cancellation or changed question, immediate and queued handoff, board closure on success, claim rejection, and dispatch failure without duplicate answers. Pi's sendUserMessage API is fire-and-forget; the extension catches synchronous dispatch errors, while Pi reports later runtime errors. Final npm run test:all passed 361 tests and 117 Cucumber scenarios (549 steps); npm run check and whitespace checks passed.
