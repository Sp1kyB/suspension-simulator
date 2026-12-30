# Agent Handoff Log
<!-- Keep ONLY the latest 5 entries (max 10 lines each); older history lives in git log -->

## [2026-12-30] Agent: Claude (Opus 5.6) | Branch: `claude/project-thread-ryq05l`
- **Completed:** full GitHub audit: docs checked against the code, changelog against every commit, plus releases, issues, PRs and CI.
- **Key files:** `README.md`, `CHANGELOG.md`, `docs/**`, `agent/**`, `index.html` (page icon).
- **Verification:** 239 unit + 8 browser tests, lint, typecheck and build pass locally.
- **Gotchas:** no CI run has passed yet. PR #85 merged after the `v1.1.0` commit, so it is under **Unreleased**.
- **Next:** Ben's review. Open: ISS-038, 071, 072 (`LICENSE`), 073, 074, 075.

## [2026-12-30] Agent: Claude remediation lead | Branch: `claude/project-thread-pquedg`
- **Completed:** `v1.1.0` release prep: version bump, versioned changelog, audit findings moved to GitHub Issues (6 open, 69 closed).
- **Gotchas:** `docs/ISSUE_TRACKER.md` is now only an index; file new issues on GitHub. CI runs have stayed queued, none completed.
- **Next:** done: PR #85 is merged, and `v1.1.0` is released at the PR #9 merge, `afd7225`.

## [2026-12-30] Agent: Claude remediation lead | Branch: `fix/audit-remediation` (PR #9)
- **Completed:** all Wave 1-3 issues except ISS-038 (75 kg only) and ISS-072 (LICENSE choice). 239 unit + 8 browser tests, lint, typecheck, build pass.
- **Excluded:** ISS-071, 073, 074, 075 (sign-off). No `src/types/**` changes.
- **Review:** Table C damping ratios (ISS-062), fork hangs ~5 mm short of top-out, Square-Edge HBO test now at 15 m/s.
- **Next:** CI result on PR #9, then Ben's review.

## [2026-12-30] Agent: Claude remediation lead (sonnet) | Branch: `fix/audit-remediation`
- **Completed:** ISS-045, ISS-046, ISS-059, ISS-060, ISS-061, ISS-062, ISS-063, ISS-064, ISS-065, ISS-066, ISS-067, ISS-068 (`d2a2511`), cluster WS-K. 3D, chart, physics-continuity and sidebar polish, with out-of-range markers on fixed axes.
- **Verification:** Tests 239 passed (239); typecheck and build pass.
- **Gotchas:** Table C ratios are 0.37-0.52 compression and 0.75-1.08 rebound on the stated basis (old targets 0.31-0.35 / 0.68-0.72), damping not retuned. Bumper hysteresis no longer in telemetry.
- **Next:** ISS-072, then final report.

## [2026-12-30] Agent: Claude remediation lead (opus+sonnet) | Branch: `fix/audit-remediation`
- **Completed:** ISS-040, ISS-041, ISS-069 (`8adf8da`), cluster WS-J. Ring-buffer live trace with delta messages (8.9 MB/s to 28 kB/s), throttled trace chart redraws, bundle split under 500 kB per chunk.
- **Verification:** Tests 218 passed (218); typecheck and build pass.
- **Gotchas:** packet.traceSlab is a view valid only until the next tick. Bundle split improves caching, not first load.
- **Next:** WS-K (ISS-045, 046, 059-068, 072).
