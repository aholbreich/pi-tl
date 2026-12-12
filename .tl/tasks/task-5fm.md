---
id: task-5fm
title: 'Migration: Make SDK writes portable'
status: done
priority: medium
type: task
created_at: 2026-12-11T00:50:37Z
updated_at: 2026-12-12T00:56:32Z
created_by: claude-code
assignee: null
depends_on:
  - task-3ag
  - task-ss5
claim:
  actor: null
  claimed_at: null
  expires_at: null
  heartbeat_at: null
tags: []
references:
  - ../tl-sdk-typescript/src/lock.ts
  - ../tl-sdk-typescript/docs/linux-lock.md
  - ../tl-sdk-typescript/docs/first-api.md
  - ../tl-spec/spec/project-ledger.md
---

## Description

Target: ../tl-sdk-typescript/src/lock.ts, package.json, CI, README.md, AGENTS.md and docs. Writes currently require Linux x64, Node 26 and a compiled fs-ext, so they fail on other platforms, on older Node and whenever install scripts are skipped.

Decided by the user on 2026-12-11: writes must work on all major platforms and older Node versions, even if locking gets weaker there.

- Remove the hard platform and Node checks. Prefer the native OS lock that the Go CLI also takes; prefer a prebuilt binding over compiling during install.
- Use a weaker lock only when the native lock is unavailable. Let callers see which lock is active.
- A weaker lock does not exclude the Go CLI or an SDK process using the native lock. Document this and keep the risk of lost updates as small as possible. A stale lock left by a crash must not block writes forever.
- This departs from the lock rule in project-ledger.md section 6 and from the 'no weaker locking' rules in the SDK's AGENTS.md, README.md and first-api.md. Update the SDK documents and record the spec deviation.

Test on the platform matrix from task-ss5, with and without install scripts: two competing SDK writers leave one winner and one matching event, also when both use the weaker lock. Keep the Go lock test on Linux x64.

## Notes

- 2026-12-12T00:56:32Z [pi-agent] note: SDK commit c2e0ccc (migration/sdk). Native lock now uses fs-ext-extra-prebuilt 2.2.17 (flock on POSIX; LockFileEx 0..0xFFFF0000 on Windows, overlapping Go's byte 0). Prebuilt load works with install scripts disabled. Without native lock: .tl/.lock.fallback directory lock with owner token, 1s heartbeat, 10s stale recovery, TL_SDK_FALLBACK_LOCK warning. ledger.lockMode() reports mode. TL_SDK_LOCK=native refuses fallback (UNSUPPORTED_PLATFORM); =fallback forces it. Spec deviation recorded in docs/feature-parity.md; README, AGENTS.md, first-api.md, linux-lock.md updated. CI run 48909139071 passed: package, go-interop (Linux x64 Go race with new binding), and all 18 packed-installs cells (Linux/macOS/Windows x64+ARM64, Node 22.19/24/26), each with scripts on/off, running 4-process races under native and fallback: one claim winner, one claimed event, all 20 notes and events. Locally npm run check, 46 tests, and Go writers interop passed.
