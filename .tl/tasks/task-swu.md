---
id: task-swu
title: Exercise the history-write failure scenario when tests run as root
status: in_progress
priority: medium
type: task
created_at: 2026-12-13T22:22:52Z
updated_at: 2026-12-13T23:18:54Z
created_by: pi:01a27132-ea6b-748d-bfe7-ffa698c04a03
tags:
  - "bdd"
  - "tests"
claim:
  actor: "pi:01a27132-ea6b-748d-bfe7-ffa698c04a03"
  claimed_at: 2026-12-13T23:18:54Z
  heartbeat_at: 2026-12-13T23:18:54Z
  expires_at: 2026-12-14T00:18:54Z
---

## Description

Replace the permission-only failure setup in features/step-definitions/ledger-write-feedback.steps.ts with a deterministic fixture. Verify the same saved-change and no-repeat feedback under privileged and unprivileged test runs without skipping.
