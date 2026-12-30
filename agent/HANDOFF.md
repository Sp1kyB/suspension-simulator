# Agent Handoff Log
<!-- Keep ONLY the latest 5 entries (max 10 lines each); older history lives in git log -->

## [2026-12-30] Agent: Claude (Opus 5.6) | Branch: `claude/project-thread-fo8mov`
- **Completed:** physics review of `v1.1.0`, issues #88–#97 (plus #47, #87), audits moved to `docs/audits/`, plan documents moved to `docs/plan/`, change request adding Milestone 6 (full bike, rider, terrain floor). Plan only: nothing is built.
- **Key files:** `docs/audits/**`, `docs/plan/**` (new: `full-bike-rider-terrain.md`), `docs/DECISIONS_AND_RISKS.md`, `agent/TASKS.md`.
- **Verification:** 239 unit tests passed on `8c960b7`; no `src/**` change since. One test import path follows the moved plan file; that test, lint and typecheck pass.
- **Gotchas:** rider constants are estimates. `docs/audits/physics-review-scripts/half.mjs` is the reference model for Gate 4.
- **Also on this branch:** Milestone 7 plan (CAD models, 4-bar/6-bar toggle) and the two other `v1.0.0` audit reports, added by the owner.
- **Next:** review of the plans. Do not start `M6-01` until the owner says so and approves changing `src/types/**`.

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
