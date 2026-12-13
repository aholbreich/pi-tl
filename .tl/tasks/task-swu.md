---
id: task-swu
title: Exercise the history-write failure scenario when tests run as root
status: "done"
priority: medium
type: task
created_at: 2026-12-13T22:22:52Z
updated_at: 2026-12-13T23:19:57Z
created_by: pi:01a27132-ea6b-748d-bfe7-ffa698c04a03
tags:
  - "bdd"
  - "tests"
---

## Description

Replace the permission-only failure setup in features/step-definitions/ledger-write-feedback.steps.ts with a deterministic fixture. Verify the same saved-change and no-repeat feedback under privileged and unprivileged test runs without skipping.

## Notes

- 2026-12-13T23:19:57Z [pi:01a27132-ea6b-748d-bfe7-ffa698c04a03] note: In features/step-definitions/ledger-write-feedback.steps.ts, replaced the chmod 0444 setup and its root skip with a deterministic fixture: .tl/events.jsonl is replaced by a directory. The SDK's appendEvent opens it with 'a+', which fails with EISDIR even for root. Task files stay writable, and the update/note path never reads the journal, so the scenario still hits EVENT_APPEND_FAILED after the change is saved. Removed the chmod restore from After; the fixture cleanup deletes the directory. Verified that the scenario "history event could not be recorded" passes all 7 steps, none skipped, as uid 1000 and as uid 0 (unshare -r). npm run verify passes: 271 Node tests, 64 BDD scenarios, packed smoke test. Not changed: tests/ledger-feedback.test.mjs ("partial creates…") and tests/agent-tools.test.mjs (createLedgerWithReadOnlyEvents) still skip under root. Creating a task reads events.jsonl to allocate the ID, so the directory approach would break the read too. These tests need a journal that can be read but not appended to, which only file permissions provide. Not committed; waiting for review.
