# Agent Handoff Log
<!-- Keep ONLY the latest 5 entries (max 10 lines each); older history lives in git log -->

## [2026-12-31] Agent: Claude (Opus 5.6, Sonnet 5.6 for M6-07/08) | Branch: `claude/project-thread-vg9vq5`
- **Completed:** M6-04 `33a987b`, M6-05 `ba518bc`, M6-06 `de1f9ef`, M6-07 and M6-08 `be66786`, M6-09 `5bf9a07`. Review fix `3e3bd09`: the rider figure pitched about the wrong point. Version `2.0.0`, not published.
- **Key files:** `src/worker/**`, `src/telemetry/playbackController.ts`, `src/store/bikeSetup.ts`, `src/scene/TerrainFloor.tsx`, `src/scene/rigs/RiderFigure.tsx`, `tests/physics/goldenFullBike.test.ts`, `tests/fullBikeEdgeCases.test.ts`.
- **Verification:** lint, `tsc`, 464 unit + 8 browser tests and build pass. Matches `half.mjs` within `0.02` points on all five courses.
- **Not met:** Gate 4 solve time. `125 ms` in Node, `135 ms` in Chromium, target `100 ms`. `fade3e5` is just as slow on this machine, so it is not a regression.
- **Gotchas:** no estimate was retuned. Stock bikes no longer bottom out, and the coil's HBO dial changes Big Drop travel by only `0.3` points.
- **Next:** owner's review and the `v2.0.0` release; whether to recalibrate HBO; Milestone 7.

## [2026-12-30] Agent: Antigravity coordinator + Carbon subagents | Branch: `claude/project-thread-fo8mov`
- **Completed:** M6-01 `f15e47b` (contracts; owner approved `src/types/**`), M6-02 `e508697` (`FullBikeSolver`, 12 states, rear delay), M6-03 `fade3e5` (`riderBody.ts`, rider on by default). Gate 4 items 1-5 pass; peak travel within 0.01 pt of `half.mjs`; 12 s trail solve 94 ms.
- **Key files:** `src/physics/solvers/fullBikeSolver.ts`, `src/physics/components/riderBody.ts`, `src/physics/constants/oemSpecs.ts` (new `[CALIBRATED ESTIMATE]` rider constants; not yet logged in `docs/DECISIONS_AND_RISKS.md`, do in M6-09).
- **Verification:** 82 tests pass in `fullBikeSolver` + `riderModel`. `tsc` clean in `src`/`tests`; `e2e/` errors only because `@playwright/test` and `eslint` are not installed.
- **Gotchas:** `initializeForDrop` starts the rider unloaded so it free-falls with the bike. Front fork Stribeck core runs at 8 kHz because the lighter frame mass made 4 kHz unstable. M6-04 subagent hit a model quota error before writing code.
- **Next:** M6-04 (retry, Carbon), then M6-05 to M6-09. M6-06 also edits `src/types/**` (owner approved). Plan model split: Carbon for 04/06/09, Neon for 05/07/08.

## [2026-12-30] Agent: Claude (Opus 5.6) | Branch: `claude/project-thread-qqyg4i`
- **Completed:** #93 (`gammaDynamic` `1.3`), #97 (Fox 38 base volume `195 cc`), #94 (coil gas force `~108 N`, two new `CoilSpringSpec` fields, owner approved).
- **Key files:** `src/data/models.ts`, `src/types/suspension.ts`, `src/physics/components/coilSpring.ts`, `tests/physics/springs.test.ts`.
- **Verification:** lint, typecheck, 269 unit + 8 browser tests and build pass.
- **Gotchas:** stock sag is now fork `20.0%`, coil `27.8%`. The stock fork reaches `98.7%` on the Big Drop, which counts as one bottom-out. Riders under about 57 kg fall below 25% coil sag on the softest (300 lb/in) coil.
- **Also:** #87 (GRIP2 rebound `6`/`5`, HSR knee range shifted so stock damping is unchanged) and #95 (Float X2 retags).
- **Next:** `M6-09` rechecks tuning on the full bike. #90 stays open and unchanged.

## [2026-12-30] Agent: Claude remediation lead (sonnet) | Branch: `claude/project-thread-qqyg4i`
- **Completed:** #47 (`22bf1da`, test only), #80 (Factory trim in docs) and #81 (all-rights-reserved `LICENSE`) (`566fe67`). Owner chose both.
- **Researched, no code:** #87, #90, #93, #94, #95, #97. Findings and owner decisions are comments on each issue.
- **Verification:** lint, typecheck, 263 unit + 8 browser tests and build pass.
- **Gotchas:** land #90, #93, #94, #97 before `M6-09` if they are approved, since they shift sag and golden numbers. #94 needs a `src/types/**` field.
- **Next:** owner's decisions on the six researched issues.

## [2026-12-30] Agent: Claude (Opus 5.6) | Branch: `claude/project-thread-fo8mov`
- **Completed:** physics review of `v1.1.0`, issues #88–#97 (plus #47, #87), audits moved to `docs/audits/`, plan documents moved to `docs/plan/`, change request adding Milestone 6 (full bike, rider, terrain floor). Plan only: nothing is built.
- **Key files:** `docs/audits/**`, `docs/plan/**` (new: `full-bike-rider-terrain.md`), `docs/DECISIONS_AND_RISKS.md`, `agent/TASKS.md`.
- **Verification:** 239 unit tests passed on `8c960b7`; no `src/**` change since. One test import path follows the moved plan file; that test, lint and typecheck pass.
- **Gotchas:** rider constants are estimates. `docs/audits/physics-review-scripts/half.mjs` is the reference model for Gate 4.
- **Also on this branch:** Milestone 7 plan (CAD models, 4-bar/6-bar toggle) and the two other `v1.0.0` audit reports, added by the owner.
- **Next:** review of the plans. Do not start `M6-01` until the owner says so and approves changing `src/types/**`.
