---
id: task-mt0
title: Release with beatutiful description and Images about this new functionaity (eg. in Releae page. )
status: "done"
priority: medium
type: task
created_at: 2026-12-15T15:35:04Z
updated_at: 2026-12-15T15:59:36Z
created_by: human
---

## Notes

- 2026-12-15T15:39:02Z [pi:01a279f2-e18d-7777-ba5b-891234f8d7c9] note: Committed Smart Capture (25c1099). Prepared 1.2.0 per user preference, with three illustrated release examples rendered from the real Pi components using demo data, plus a refreshed board image. Checked images visually. Upgrade notes cover /tl-init removal.
- 2026-12-15T15:41:30Z [pi:01a279f2-e18d-7777-ba5b-891234f8d7c9] note: Pushed 1f43a51 and tag v1.2.0. Verified 335 tests, 82 scenarios, CLI interop, Pi runtime, npm pack, CI Checks and CodeQL. Release job 49578808517 reported signed provenance and + @aholbreich/pi-tl@1.2.0. GitHub release publicly visible with three images verified against tag. Checking registry propagation (initial npm view still shows 1.1.0).
- 2026-12-15T15:44:44Z [pi:01a279f2-e18d-7777-ba5b-891234f8d7c9] blocked: GitHub release and illustrated notes are live and verified. npm accepted 1.2.0 (CI shasum matches local pack: 5f987c5461e38afa83b2a6ffc813cb53a250c251) but registry still serves 1.1.0 as latest. Waiting on npm processing. Recheck npm view @aholbreich/pi-tl@latest version dist.shasum; do not republish.
- 2026-12-15T15:59:30Z [pi:01a279f2-e18d-7777-ba5b-891234f8d7c9] note: npm now serves 1.2.0 as latest.
- 2026-12-15T15:59:36Z [pi:01a279f2-e18d-7777-ba5b-891234f8d7c9] note: Verified npm latest 1.2.0, registry shasum 5f987c5461e38afa83b2a6ffc813cb53a250c251 matches CI and local build.
