# Changelog

All notable changes to the **MTB Suspension Simulator** are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html). Each version links to its GitHub Release.

---

## [Unreleased]

### Planned

Post-MVP extensions, described in [DEVELOPMENT-PLAN.md](./docs/plan/DEVELOPMENT-PLAN.md#5-post-mvp-extensions):

- **Hybrid CAD `.glb` Rigs & Dual Linkage Toggle (`4-Bar` vs. `6-Bar`):** Now [Milestone 7](./docs/plan/hybrid-cad-rigs-and-linkage.md).
- **X-Ray / Cutaway Shader View:** Custom translucent/section shader toggle for the cutaway-ready internal air piston and `InstancedMesh` token stacks.
- **RC2T Threshold Climb Lever (`T`):** Open/Threshold hydraulic climb switch state on the RockShox Super Deluxe Coil Ultimate RC2T.

---

## [2.2.0] — 2026-12-31

**Lighter rebound damping to match real ride data.** Changes since `v2.1.1`. Simulated behaviour changed, so this is a minor version ([versioning policy](./docs/VERSIONING.md)). Pull requests: [#118](https://github.com/Sp1kyB/suspension-simulator/pull/118), [#119](https://github.com/Sp1kyB/suspension-simulator/pull/119), [#120](https://github.com/Sp1kyB/suspension-simulator/pull/120), [#121](https://github.com/Sp1kyB/suspension-simulator/pull/121), [#129](https://github.com/Sp1kyB/suspension-simulator/pull/129), and the records and release pull request.

This version does not include the experimental CAD or bike models. They were on `main` for a time (`2.2.0-alpha.1`) and now live on `feat/m7-realistic-models`.

### Changed

- Rebound damping is lighter so shaft speeds match measured ride data: Fox 38 (GRIP2 and GRIP X2) at 0.6 of the old values, Float X2 at 0.7 and Super Deluxe Coil at about 0.77. Stock p95 rebound is now about 670 to 700 mm/s at the fork and 243 to 244 mm/s at the rear ([#112](https://github.com/Sp1kyB/suspension-simulator/issues/112), [#113](https://github.com/Sp1kyB/suspension-simulator/issues/113)).
- Three physics test definitions updated with the owner's approval: Braking Bumps packing is checked with rebound fully closed, the GRIP2 open-rebound pogo check uses the first extension only (above stock, no 1.1x margin), and the Float X2 high-speed compression check reads the 115 mm edge hit. Golden values re-pinned with unchanged tolerances.

### Fixed

- The coil spring no longer disappears when the camera is close ([#117](https://github.com/Sp1kyB/suspension-simulator/issues/117)).
- The Trail Run browser test samples past the flat stretch where the trail loops, so it no longer fails by chance.

### Removed

- The experimental CAD fork and shock models and the Capra bike model ([#119](https://github.com/Sp1kyB/suspension-simulator/pull/119), [#120](https://github.com/Sp1kyB/suspension-simulator/pull/120)) moved off `main`. They stay on the `feat/m7-realistic-models` branch, which carries the `2.2.x-alpha` versions and their notes.

### Documentation

- Logged [#124](https://github.com/Sp1kyB/suspension-simulator/issues/124) to [#128](https://github.com/Sp1kyB/suspension-simulator/issues/128): pedal placement, wheel rotation and wheelspin, model fine tuning, sag O-rings and saddle height. Added the `experimental` label for issues that only apply to `feat/m7-realistic-models`.
- Logged [#130](https://github.com/Sp1kyB/suspension-simulator/issues/130) (29er/mullet selector does not change the Capra model) and [#131](https://github.com/Sp1kyB/suspension-simulator/issues/131) (physics for different wheelset sizes).
- Logged [#132](https://github.com/Sp1kyB/suspension-simulator/issues/132) (mesh floor), [#133](https://github.com/Sp1kyB/suspension-simulator/issues/133) (realistic ground toggle) and [#134](https://github.com/Sp1kyB/suspension-simulator/issues/134) (more terrain options).
- Logged [#135](https://github.com/Sp1kyB/suspension-simulator/issues/135) (browser tests time out on slow runners) and [#136](https://github.com/Sp1kyB/suspension-simulator/issues/136) (Capra brake hose and caliper).
- Brought the changelog, task board, issue tracker, handoff log, versioning table and README up to date.
- Logged [#138](https://github.com/Sp1kyB/suspension-simulator/issues/138) (rebound seems too bouncy), reviewed the priority of every open issue and grouped them into batches in the [issue tracker](./docs/audits/ISSUE_TRACKER.md#batches).

### Known issues

- Rebound may feel too bouncy ([#138](https://github.com/Sp1kyB/suspension-simulator/issues/138)). The lighter rebound damping above is the likely cause; this has not been tested.

### Commit-by-Commit Log

| Short SHA | Type | Summary | Files Touched / Stats | Details |
| :--- | :--- | :--- | :--- | :--- |
| `b6ffd9d` | `fix(physics)` | Match rebound shaft speed to real ride data (#118) | 11 files (`+174/-71`) | Resolves #112 and #113. |
| `18cd58a` | `merge` | Merge `main` into the experimental branch | 11 files (`+174/-71`) | Entered `main` with #120. |
| `fb597da` | `feat(M7-05)` | Experimental Capra model switch | 16 files (`+1664/-283`) | Later removed from `main`. |
| `c0d053c` | `chore(release)` | `2.2.1-alpha.1` notes and handoff | 7 files (`+47/-15`) | Later reverted. |
| `62b0b0d` | `merge` | PR #120 | 23 files (`+1711/-298`) | Merge commit. |
| `6a1f078` | `revert` | Revert PR #120 | 23 files (`+298/-1711`) |  |
| `40be476` | `revert` | Revert PR #119 | 30 files (`+70/-2452`) |  |
| `87673db` | `fix(scene)` | Keep the coil spring visible and steady the Trail Run test (#117) | 3 files (`+14/-2`) |  |
| `b6845e1` | `docs` | Record the experimental models moving off `main` | 4 files (`+19/-7`) | Docs only. |
| `622218f` | `merge` | PR #121 | 41 files (`+368/-4139`) | Merge commit. |
| `4c7379c` | `docs(audit)` | Log #124 to #128 | 3 files (`+73/-5`) | Docs only. |
| `c54e740` | `docs(audit)` | Log #130 and #131 | 3 files (`+27/-1`) | Docs only. |
| `2bda2ad` | `docs(audit)` | Log #132 to #134 | 3 files (`+34/-1`) | Docs only. |
| `0dd3ea7` | `merge` | PR #129 | 3 files (`+132/-5`) | Merge commit. |

---

## [2.2.0-alpha.1] — 2026-12-31

**Experimental: CAD fork and shock models.** A pre-release ([#119](https://github.com/Sp1kyB/suspension-simulator/pull/119), released at `b73c1ef`), later moved off `main` to `feat/m7-realistic-models` (see `2.2.0`). The CAD models sit behind a switch that is off by default; with it off, the app looks as it did in `v2.1.1`. Physics and results do not change either way. The frame and wheels are the same as before.

### Added
- **M7-04:** a "Realistic models (experimental)" button in the 3D view, off by default. CAD files and studio lighting load only once it is on.
- **M7-01 (`d261d9e`):** CAD models for the Fox fork, Float X2 and Super Deluxe Coil, with offline Draco decoders and studio lighting. The earlier shapes show while a model loads or if it fails.
- `scripts/convert-cad/export_step_to_obj_ocp.py` converts STEP files without FreeCAD.

### Fixed
- **Float X2 model:** removed a 37 mm gold tube that is not in the CAD, coloured the real damper shaft gold, and scaled the whole shock evenly to 230 mm instead of pulling its ends apart.
- **Super Deluxe Coil model:** rebuilt at one even scale, so the bumper no longer runs into the body before full stroke. The spring matches the CAD's size and seats, and the loose rebound knob is back on the lower eyelet.
- **Fox fork model:** rebuilt with its axle and crown measured from the CAD, which puts the wheel at the right 44 mm offset. The steerer no longer shows above the frame.
- **Dials turn** on all three CAD models, each with a pointer mark. Volume spacers and the GRIP X2 collar show again ([#116](https://github.com/Sp1kyB/suspension-simulator/issues/116)).
- The coil spring no longer disappears when the camera is close ([#117](https://github.com/Sp1kyB/suspension-simulator/issues/117)).
- The Trail Run browser test samples past the flat stretch where the trail loops, so it no longer fails by chance.

### Removed
- **M7-02:** the CAD bike frame and wheels, rejected by the owner.

### Known limits
- The fork CAD is a 2015 Fox 36, scaled up so its legs measure 38.3 mm.
- Three details are not in the CAD and were added so that every setting shows: the coil's high-speed compression ring, the fork's low-speed rebound knob and the fork's GRIP X2 collar.

### Commit-by-Commit Log

| Short SHA | Type | Summary | Files Touched / Stats | Details |
| :--- | :--- | :--- | :--- | :--- |
| `d261d9e` | `feat(M7-01)` | CAD suspension models and hybrid rigs | 14 files (`+1445/-18`) | Entered `main` with #119. |
| `567818d` | `feat(M7-02)` | CAD bike chassis and wheels | 21 files (`+1282/-229`) | Entered `main` with #119; later removed. |
| `c753c5f` | `chore(M7)` | Merge `main` into the CAD branch | 27 files (`+2714/-233`) | Merge. |
| `b8cebe6` | `feat(M7)` | Fix the Float X2 model and drop the CAD bike | 24 files (`+500/-1122`) |  |
| `66f2331` | `feat(M7-01)` | Rebuild coil and fork models and make dials turn (#116, #117) | 13 files (`+655/-283`) |  |
| `3db475a` | `docs(M7)` | Record the #116 and #117 SHA | 2 files (`+3/-3`) | Docs only. |
| `0b4d17f` | `feat(M7-04)` | Realistic models switch, off by default | 12 files (`+195/-45`) |  |
| `cafd1e8` | `docs(M7)` | Record M7-04 | 2 files (`+4/-3`) | Docs only. |
| `b73c1ef` | `merge` | PR #119 squash merge | 30 files (`+2452/-70`) | This commit is `v2.2.0-alpha.1`. |

---

## [2.1.1] — 2026-12-31

**Multi-agent governance & native Antigravity/Claude integration.** Documentation and tooling patch release (`docs/VERSIONING.md`). Changes since `v2.1.0`. Pull requests: [#109](https://github.com/Sp1kyB/suspension-simulator/pull/109), [#110](https://github.com/Sp1kyB/suspension-simulator/pull/110), [#111](https://github.com/Sp1kyB/suspension-simulator/pull/111), [#115](https://github.com/Sp1kyB/suspension-simulator/pull/115). Released at `c93f03c`.

### Documentation & Tooling
- Consolidated shared operating rules into root `AGENTS.md` (auto-loaded by Antigravity and imported via `@AGENTS.md` in `CLAUDE.md`) with cross-tool model tiers (`Haiku`/`Helium`, `Sonnet`/`Neon`, `Opus`/`Carbon`) and default `Medium` effort.
- Codified mandatory `agent/HANDOFF.md` updates on all actions, mandatory `CHANGELOG.md` + PR **Changelog** notes, dual GitHub Issue + `docs/audits/ISSUE_TRACKER.md` bug logging/resolution, and SemVer release/tagging rules (`docs/VERSIONING.md`).
- Updated `agent/WORKFLOW.md`, `agent/AGENT-DEVELOPMENT.md`, `agent/AGENTS.md`, and `agent/TASKS.md` to eliminate rule drift and add Auto-Queue, Issue Solver, Change Request, and Adversarial Audit playbooks.
- Added native Antigravity skills in `.agents/skills/` (`auto-queue`, `issue-solver`, `change-request`, `adversarial-audit`) and matching Claude Code slash commands (`.claude/commands/`) and model-pinned subagents (`.claude/agents/`).
- Agents never push `main` or a local-only branch without being asked, undo only their own edits after a failed fix, and merge (not rebase) when pulling.
- Each bug-fix wave is now its own version (`1.0.1` to `1.3.0`), and Milestone 6 is released as `2.0.0-alpha.1`, `2.0.0-beta.1` and `2.0.0`.
- Release titles are the version number; the description of each release is here.
- Real ride data review with sources and a fix plan ([report](./docs/audits/telemetry-review-v2.1.1.md)); logged [#112](https://github.com/Sp1kyB/suspension-simulator/issues/112), [#113](https://github.com/Sp1kyB/suspension-simulator/issues/113) and [#114](https://github.com/Sp1kyB/suspension-simulator/issues/114).

### Commit-by-Commit Log

| Short SHA | Type | Summary | Files Touched / Stats | Details |
| :--- | :--- | :--- | :--- | :--- |
| `e282ac3` | `docs(changelog)` | Give each bug-fix wave its own version (#109) | 4 files (`+243/-109`) | Split the release history into separate versions. |
| `21c20f3` | `docs(governance)` | Formalize Antigravity and Claude rules, skills and commands | 22 files (`+721/-161`) | Added shared agent rules, skills, commands and subagents, and set `2.1.1`. |
| `e68450e` | `chore` | Merge latest `main` into PR #110 | Merge commit | Kept the new release history and moved its notes under `2.1.1`. |
| `8db7fde` | `docs(governance)` | Squash merge of PR #110 into `main` | 22 files (`+738/-174`) | The governance rules and `2.1.1`. |
| `3957cd2` | `merge` | PR #111 squash merge | No file changes | Its changes were already in #110. |
| `c93f03c` | `docs(audit)` | Real ride data review and fix plan (#115) | 5 files (`+178/-6`) | Logged #112 to #114. This commit is `v2.1.1`. |

---

## [2.1.0] — 2026-12-31

**Truer terrain, braking forces and fork friction.** Changes since `v2.0.0`. Simulated behaviour changed, so this is a minor version ([versioning policy](./docs/VERSIONING.md)). Pull requests: [#102](https://github.com/Sp1kyB/suspension-simulator/pull/102), [#107](https://github.com/Sp1kyB/suspension-simulator/pull/107), [#108](https://github.com/Sp1kyB/suspension-simulator/pull/108). Released at `fcfbc1a`.

### Changed
- Square edges and braking bumps are true shapes, and each wheel follows the path a rigid wheel would (#92).
- Braking acts at the tyre contact patches in the full bike, with anti-rise and the front brake's pull along the fork (#91, braking only).
- Fork bushing friction is loaded through the fork's overhang, about `45 N` at rest. Fork travel falls by a few points on most courses (#96).
- A warm `12 s` full-bike solve is about a quarter faster (#105).
- Test limits lowered with the owner's approval: braking-bump packing from `5` to `4`, GRIP2 low-speed compression dive from `5` to `4.4` points.

### Fixed
- The full-bike worker test no longer fails on a slow CI runner ([#102](https://github.com/Sp1kyB/suspension-simulator/pull/102)).

### Documentation
- [Issue tracker](./docs/audits/ISSUE_TRACKER.md) now lists every GitHub issue.

### Commit-by-Commit Log

| Short SHA | Type | Summary | Files Touched / Stats | Details |
| :--- | :--- | :--- | :--- | :--- |
| `3943c70` | `test(M6-05)` | Stop the full-bike worker test failing on a slow CI runner | 1 file (`+4/-3`) | Test only. |
| `a80e3d6` | `merge` | Merge PR #102 from `Sp1kyB/claude/project-thread-vg9vq5` | 1 file (`+4/-3`) | Merged the test fix into `main`. |
| `321505f` | `docs(tracker)` | Add every GitHub issue to the issue tracker | 1 file (`+570/-88`) | Rebuilt `docs/audits/ISSUE_TRACKER.md`. |
| `c7d33ea` | `docs(tracker)` | Mark #83, #84, #88 and #89 resolved | 1 file (`+9/-8`) | Updated the tracker. |
| `2b1f4f4` | `fix(terrain)` | Follow a rigid wheel's path over true steps (#92) | 16 files (`+399/-157`) | Added `axlePath.ts` and reshaped square edges and braking bumps. |
| `16c6d01` | `fix(physics)` | Put brake forces at the contact patches (#91) | 13 files (`+522/-38`) | Full bike only. Pedalling forces are solved but no course uses them yet. |
| `189e230` | `test(terrain)` | Lower the braking-bump packing limit to 4 (#92) | 2 files (`+5/-3`) | Approved by the owner. |
| `223241d` | `fix(physics)` | Load the fork bushings through their overhang (#96) | 13 files (`+121/-63`) | Added bushing drag at rest. |
| `91bba19` | `test(damper)` | Lower the GRIP2 dive limit to 4.5 (#96) | 2 files (`+5/-3`) | Approved by the owner. |
| `559b3c2` | `perf(physics)` | Speed up the full-bike trail solve (#105) | 10 files (`+347/-258`) | No intended change in results. |
| `4c05d41` | `docs(tracker)` | Log the #105 commit | 1 file (`+1/-1`) | Updated the tracker. |
| `96961b2` | `test(damper)` | Lower the GRIP2 dive limit to 4.4 (#96) | 3 files (`+6/-5`) | Approved by the owner. |
| `e51a183` | `merge` | Merge PR #107 from `Sp1kyB/fix/audit-remediation` | 30 files (`+1876/-515`) | Merged the terrain, braking, friction and speed changes into `main`. |
| `73e1740` | `chore(release)` | v2.1.0 version, changelog per pull request and PR template | 7 files (`+79/-18`) | Set `2.1.0`, linked every pull request and added the template. |
| `fcfbc1a` | `merge` | Merge PR #108 from `Sp1kyB/claude/project-thread-pw16wr` | 7 files (`+79/-18`) | Merged the release paperwork. This commit is `v2.1.0`. |

---

## [2.0.0] — 2026-12-31

**Milestone 6 finished: terrain floor and rider figure.** Changes since `v2.0.0-beta.1`. This is a major version because the shared contracts and the solver changed ([versioning policy](./docs/VERSIONING.md)). Pull requests: [#101](https://github.com/Sp1kyB/suspension-simulator/pull/101) (`M6-07` to `M6-09`). Released at `e419cdc`.

### Added
- **Terrain floor** in Full Bike view, at true scale, built from the same profile as the graph.
- **Rider figure** that follows the simulated rider, feet on the pedals and hands on the bars.
- Golden tests for the full bike on all five courses, and tests for the edge cases in Gate 4 item 9.
- [Plan for Milestone 6](./docs/plan/full-bike-rider-terrain.md): the specification, with Gate 4 results and golden numbers.

### Known issues
- A `12 s` full-bike run takes about `135 ms` in the Chromium worker on the 4-core test machine, over the `100 ms` Gate 4 target.
- The coil's hydraulic bottom-out dial changes Big Drop travel by only about `0.3` points, because the shock no longer reaches the end of its stroke there.
- The rider values have no measurement behind them. Compare setups rather than trusting absolute travel.

### Commit-by-Commit Log

| Short SHA | Type | Summary | Files Touched / Stats | Details |
| :--- | :--- | :--- | :--- | :--- |
| `4a3fead` | `docs(agent)` | Mark `M6-04` to `M6-06` done | 1 file (`+3/-3`) | Updated the task board. |
| `be66786` | `feat(M6-07,M6-08)` | Terrain floor and rider figure in the Full Bike view | 10 files (`+635/-31`) | Added both to the 3D scene, with tests. |
| `1169d51` | `docs(agent)` | Mark `M6-07` and `M6-08` done | 1 file (`+2/-2`) | Updated the task board. |
| `3e3bd09` | `fix(M6-08)` | Pitch the rider figure about the solver's rider centre | 4 files (`+217/-3`) | Moved the pivot from `0.20 m` to about `0.04 m` ahead of the bottom bracket, and added the Gate 4 edge-case tests. |
| `5bf9a07` | `test(M6-09)` | Pin golden scenarios on the full bike | 2 files (`+177/-0`) | Added `goldenFullBike.test.ts` and Mixed Enduro to the `half.mjs` check. |
| `3ac1073` | `chore(release)` | v2.0.0 docs and version for Milestone 6 | 13 files (`+126/-64`) | Set `2.0.0` and recorded the Gate 4 results, golden numbers and rider constants. |
| `78362be` | `fix(M6-07)` | Draw a simplified floor mesh near the bike | 2 files (`+88/-22`) | Halved the floor's frame time and gave the dyno smoke test longer to run. |
| `87a1ccc` | `merge` | Merge `main` into the Milestone 6 branch | Merge commit | Brought in the PR #100 lint fix. |
| `e419cdc` | `merge` | Merge PR #101 from `Sp1kyB/claude/project-thread-vg9vq5` | 42 files (`+2936/-296`) | Merged `M6-04` to `M6-09` into `main`. This commit is `v2.0.0`. |

---

## [2.0.0-beta.1] — 2026-12-30

**Milestone 6, second step: the app runs the full bike.** Changes since `v2.0.0-alpha.1`. A pre-release. Trail Runs and Drop Tests now simulate both ends of the bike, so travel, g and force results are not comparable with earlier versions. Pull requests: [#101](https://github.com/Sp1kyB/suspension-simulator/pull/101) (`M6-04` to `M6-06`). Released at `de1f9ef`.

### Added
- **Both ends always move.** The fork, the fitted shock, the frame and the rider are solved together, and the rear wheel meets each bump `0.17 s` after the front at `7.5 m/s`. Choosing a component changes only the graphs, dials and cards ([#88](https://github.com/Sp1kyB/suspension-simulator/issues/88)).
- **A rider on springy legs and arms** ([#89](https://github.com/Sp1kyB/suspension-simulator/issues/89)). The g card shows the rider's g on full-bike runs and the frame's g on the bench. All rider values are estimates.
- **Full-bike Drop Test.** Both wheels land together, and dials, shock, wheels and rider can change mid-drop.
- Pinned baselines keep both ends of the bike.

### Changed
- Stock bikes use less travel with a rider who can absorb hits. Big Drop peaks at 75 kg are about `72%` on the fork, `77%` on the Float X2 and `87%` on the coil, where the single-end model gives about `98%`. Nothing bottoms out on stock dials ([all numbers](./docs/plan/full-bike-rider-terrain.md#golden-scenarios)).

### Commit-by-Commit Log

| Short SHA | Type | Summary | Files Touched / Stats | Details |
| :--- | :--- | :--- | :--- | :--- |
| `33a987b` | `feat(M6-04)` | Run the Live Drop Test on the full bike | 3 files (`+300/-21`) | Added `FullBikeLiveStepper` and its tests. |
| `ba518bc` | `feat(M6-05)` | Worker messages for full-bike runs and live drops | 3 files (`+368/-30`) | Added the both-ends requests and replies to the worker and its client. |
| `db2ffab` | `fix(M6-04)` | Leave the solver state untouched when a live setup is patched | 1 file (`+3/-26`) | Removed a re-basing step that moved the bike. |
| `de1f9ef` | `feat(M6-06)` | Selecting a component changes only the graphs, dials and cards | 15 files (`+1073/-150`) | The app now runs the full bike in Trail Run and Drop Test. |

---

## [2.0.0-alpha.1] — 2026-12-30

**Milestone 6, first step: the full-bike solver.** Changes since `v1.3.0`. A pre-release: the app does not use the new solver yet. Pull requests: [#99](https://github.com/Sp1kyB/suspension-simulator/pull/99), [#100](https://github.com/Sp1kyB/suspension-simulator/pull/100) (the `M6-01` to `M6-03` commits of #99). Released at `6abfeda`.

### Added
- Contracts in `src/types/**` (owner approved): both-ends setups, results and worker messages, next to the single-end ones that Live Dyno and the `1:1` bench still use.
- Full-bike solver with the rear terrain delay (`M6-02`) and a sprung rider body (`M6-03`).

### Fixed
- A lint error from an unused value in `FullBikeSolver`.

### Commit-by-Commit Log

| Short SHA | Type | Summary | Files Touched / Stats | Details |
| :--- | :--- | :--- | :--- | :--- |
| `f15e47b` | `feat(M6-01)` | Add full-bike, rider and both-ends contracts | 4 files (`+131/-10`) | New setup, result, chassis and message types in `src/types/**`. |
| `e508697` | `feat(M6-02)` | Implement the 6-DOF `FullBikeSolver` with rear terrain delay | 3 files (`+1723/-0`) | Added the solver with the rider locked to the frame, and its tests. |
| `fade3e5` | `feat(M6-03)` | Add the sprung rider body to `FullBikeSolver` | 6 files (`+1100/-54`) | Added `riderBody.ts`, its constants and the checks against `half.mjs`. |
| `023aa3f` | `docs(agent)` | Record `M6-01` to `M6-03` progress | 2 files (`+11/-10`) | Updated the task board and handoff log. |
| `10b44ca` | `merge` | Add Milestone 6 progress to PR #99 | 13 files (`+2911/-20`) | Merged `M6-01` to `M6-03` into the fixes branch. |
| `ad4164d` | `chore(release)` | Bump to `1.2.0` | 3 files (`+11/-5`) | Set the version, which was never published. |
| `99212e5` | `merge` | Merge PR #99 from `Sp1kyB/claude/project-thread-qqyg4i` | 29 files (`+3227/-116`) | Merged the fixes and `M6-01` to `M6-03` into `main`. |
| `0f670b4` | `fix(lint)` | Drop an unused initial value in `FullBikeSolver` | 1 file (`+1/-1`) | Cleared a lint error. |
| `6abfeda` | `merge` | Merge PR #100 from `Sp1kyB/claude/project-thread-qqyg4i` | 1 file (`+1/-1`) | Merged the lint fix into `main`. |

---

## [1.3.0] — 2026-12-30

**GRIP2 rebound clicks and Float X2 labels.** Changes since `v1.2.0`. Click positions damp differently, so this is a minor version ([versioning policy](./docs/VERSIONING.md)). Pull requests: [#99](https://github.com/Sp1kyB/suspension-simulator/pull/99) (its #87 and #95 commits). Released at `201d3f9`.

### Changed
- Fox 38 GRIP2 base rebound at 75 kg is now LSR `6`, HSR `5` clicks out, as in Fox's manual (was `8` and `6`). Damping at the stock setting is unchanged; other click positions and the recommended GRIP2 rebound clicks damp differently ([#87](https://github.com/Sp1kyB/suspension-simulator/issues/87)).
- The Float X2 `185 psi` baseline is now labelled an estimate, and its `16`-click low-speed range as reported by reviews rather than verified. No behaviour change ([#95](https://github.com/Sp1kyB/suspension-simulator/issues/95), [#87](https://github.com/Sp1kyB/suspension-simulator/issues/87)).

### Verified
- Lint, typecheck, build, 269 unit tests and 8 browser tests.

### Commit-by-Commit Log

| Short SHA | Type | Summary | Files Touched / Stats | Details |
| :--- | :--- | :--- | :--- | :--- |
| `2f178cf` | `fix(data)` | GRIP2 rebound clicks and X2 verification tags (#87, #95) | 11 files (`+53/-26`) | Matched Fox's manual and relabelled two Float X2 values. |
| `201d3f9` | `docs(handoff)` | Record the commit for #87 and #95 | 1 file (`+1/-1`) | Added the commit hash. |

---

## [1.2.0] — 2026-12-30

**Spring physics fixes.** Changes since `v1.1.1`. Simulated behaviour changed, so this is a minor version ([versioning policy](./docs/VERSIONING.md)). Pull requests: [#99](https://github.com/Sp1kyB/suspension-simulator/pull/99) (its #93, #94 and #97 commit). Released at `8243d9d`.

### Changed
- Air springs use a dynamic exponent of `1.3` instead of `1.2`, a better fit for fast hits ([#93](https://github.com/Sp1kyB/suspension-simulator/issues/93)). Static sag is unaffected.
- Fox 38 base air volume estimate raised from `182` to `195 cc`, so five volume spacers give an `8:1` compression ratio instead of `26:1` ([#97](https://github.com/Sp1kyB/suspension-simulator/issues/97)). In the single-end model the stock fork now just reaches the `98%` bottom-out mark on the Big Drop (`98.7%` peak, was `97.8%`).
- The coil shock includes the push of its `200 PSI` gas reservoir, about `108 N` on an estimated `10 mm` shaft ([#94](https://github.com/Sp1kyB/suspension-simulator/issues/94)).
- Stock static sag at 75 kg is now: Fox 38 `20.0%` (was `19.3%`), Super Deluxe Coil `27.8%` (was `30.3%`), Float X2 unchanged at `29.6%`.

### Commit-by-Commit Log

| Short SHA | Type | Summary | Files Touched / Stats | Details |
| :--- | :--- | :--- | :--- | :--- |
| `8243d9d` | `fix(physics)` | Air exponent, fork volume and coil gas force (#93, #94, #97) | 14 files (`+158/-63`) | Changed three spring estimates and the tests and docs that depend on them. |

---

## [1.1.1] — 2026-12-30

**Audit paperwork, physics review and licence.** Changes since `v1.1.0`. No simulated behaviour changed, so this is a patch ([versioning policy](./docs/VERSIONING.md)). Pull requests: [#85](https://github.com/Sp1kyB/suspension-simulator/pull/85), [#86](https://github.com/Sp1kyB/suspension-simulator/pull/86), [#98](https://github.com/Sp1kyB/suspension-simulator/pull/98), [#99](https://github.com/Sp1kyB/suspension-simulator/pull/99) (the #47, #80 and #81 commits of #99). Released at `bebdd08`.

### Added
- [`LICENSE`](./LICENSE): all rights reserved, no open-source licence ([#81](https://github.com/Sp1kyB/suspension-simulator/issues/81)).
- Golden tests: closing low-speed compression cuts dive in a 0.2-0.4 s compression for every damper, wheel setup and 75-115 kg rider. The slight extra dive on the berm course for heavier riders comes from the rollers overlapping the berm load and is expected ([#47](https://github.com/Sp1kyB/suspension-simulator/issues/47)).
- [Physics and maths review of `v1.1.0`](./docs/audits/physics-review-v1.1.0.md), with its findings filed as issues [#88](https://github.com/Sp1kyB/suspension-simulator/issues/88)–[#97](https://github.com/Sp1kyB/suspension-simulator/issues/97) under the new `physics` label.
- [Plan for Milestone 7](./docs/plan/hybrid-cad-rigs-and-linkage.md): hybrid Draco `.glb` CAD suspension & bike rigs plus a `[4-Bar Horst | 6-Bar Enduro]` linkage toggle. Not built yet.

### Changed
- Docs now name the Fox 38 as the Factory trim, matching the app and its Kashima 3D model ([#80](https://github.com/Sp1kyB/suspension-simulator/issues/80)).
- All audit reports now live in [`docs/audits/`](./docs/audits/README.md), and all plan documents in [`docs/plan/`](./docs/plan/).

### Fixed
- README, physics reference, blueprint and guides corrected against the code: test counts, solver step rates, telemetry sizes, linkage figures, dependency versions, file tree and gate status.
- Changelog: PR #85 commits listed, a description for every `v1.1.0` commit, and size figures for merge commits.
- Versioning policy describes GitHub Releases and post-`1.0.0` SemVer.
- A missing page icon logged a 404 in the browser console, which failed the Playwright smoke tests in full Chromium.

### Commit-by-Commit Log

| Short SHA | Type | Summary | Files Touched / Stats | Details |
| :--- | :--- | :--- | :--- | :--- |
| `d54ab5b` | `chore(release)` | v1.1.0 — versioned changelog, audit findings moved to GitHub Issues | 8 files (`+247/-805`) | Bumped `package.json` to `1.1.0`, wrote the `v1.1.0` entry, cut `docs/ISSUE_TRACKER.md` down to an index, and ignored `assets-raw/` and local Claude settings. |
| `056e139` | `docs(release)` | Make PR #9 the whole of v1.1.0 | 3 files (`+44/-86`) | Moved the `v1.1.0` boundary to the PR #9 merge commit in the changelog, versioning policy and handoff log. |
| `5938d21` | `docs(release)` | Point README at the issue index | 1 file (`+1/-1`) | Corrected the description of the `docs/ISSUE_TRACKER.md` link. |
| `8c960b7` | `merge` | Merge PR #85 from `Sp1kyB/claude/project-thread-pquedg` | 8 files (`+206/-806`) | Merged the `v1.1.0` release paperwork into `main`. |
| `c812a59` | `docs` | Correct docs, changelog and versioning policy after full repo audit | 15 files (`+217/-173`) | Corrected the pages listed above against the code and commit history, and added a page icon to `index.html`. |
| `d3b507e` | `docs(changelog)` | List the audit commit | 1 file (`+1/-0`) | Added the `c812a59` row. |
| `1de462c` | `merge` | Merge PR #86 from `Sp1kyB/claude/project-thread-ryq05l` | 15 files (`+218/-173`) | Merged the documentation corrections into `main`. |
| `f529f75` | `docs(audits)` | Add physics review and move all audits to `docs/audits` | 24 files (`+383/-4`) | Added the review, its check scripts and the `v1.0.0` screenshots, and moved the two earlier audit pages. |
| `ed8fb65` | `docs(cr)` | Plan full-bike solver, rider model and terrain floor; move plans to `docs/plan` | 13 files (`+205/-42`) | Added the Milestone 6 plan, tasks, decisions and gate. The one test that reads the blueprint now imports it from its new path. |
| `43c92f6` | `docs(changelog)` | List the audit and plan commits | 1 file (`+13/-2`) | Added the rows above. |
| `7892fef` | `docs(plan)` | Add Milestone 7 plan for hybrid CAD rigs and linkage toggle | 4 files (`+90/-0`) | Added the plan, its tasks and decisions ADR-P11 and ADR-P12. |
| `230426a` | `docs(audits)` | Preserve raw Antigravity `v1.0.0` audit report | 2 files (`+313/-2`) | Added the report and listed it in the audits index. |
| `88c102b` | `docs(plan)` | List Milestone 7 in `DEVELOPMENT-PLAN.md` | 1 file (`+2/-1`) | Added the roadmap row. |
| `7dea423` | `docs(audits)` | Preserve unified `v1.0.0` triage and strategy report | 3 files (`+780/-2`) | Added the merged 75-finding report and linked it from the audits index. |
| `178bd9c` | `docs` | Link the Milestone 7 plan and list branch commits | 3 files (`+9/-2`) | Added the rows above and links to the plan. |
| `06aecf6` | `merge` | Merge PR #98 from `Sp1kyB/claude/project-thread-fo8mov` | 41 files (`+1788/-48`) | Merged the physics review, the audits and the Milestone 6 and 7 plans into `main`. |
| `22bf1da` | `fix(tests)` | Test LSC dive with a short compression (#47) | 1 file (`+65/-2`) | Isolated the low-speed compression dial from the berm rollers. |
| `566fe67` | `fix(repo)` | Name the Fox 38 Factory trim and add `LICENSE` (#80, #81) | 6 files (`+25/-4`) | Corrected the docs and added the all-rights-reserved licence. |
| `bebdd08` | `docs(handoff)` | Record #47, #80, #81 and the research | 2 files (`+14/-6`) | Updated the handoff log and changelog. |

---

## [1.1.0] — 2026-12-30

**Audit wave 3: performance and polish.** Changes since `v1.0.2`: 15 findings, plus ISS-072 in part, which completes 69 of the 75 audit findings ([GitHub Issues](https://github.com/Sp1kyB/suspension-simulator/issues?q=label%3Aaudit)). Pull requests: [#9](https://github.com/Sp1kyB/suspension-simulator/pull/9) (wave 3 part). Released at its merge commit, `afd7225`.

### Added
- `npm run lint` and a Node `engines` requirement; an empty test run now fails ([ISS-072](https://github.com/Sp1kyB/suspension-simulator/issues/81), partial).
- Fox 38 rebound dials, air token markers and Float X2 dial pointers ([ISS-045](https://github.com/Sp1kyB/suspension-simulator/issues/54), [ISS-046](https://github.com/Sp1kyB/suspension-simulator/issues/55)).
- Out-of-range markers on the fixed chart axes ([ISS-065](https://github.com/Sp1kyB/suspension-simulator/issues/74)).

### Changed
- The bundle is split into chunks under 500 kB ([ISS-069](https://github.com/Sp1kyB/suspension-simulator/issues/78)).

### Fixed
- Heavy memory traffic and redraws during live streaming ([ISS-040](https://github.com/Sp1kyB/suspension-simulator/issues/49), [ISS-041](https://github.com/Sp1kyB/suspension-simulator/issues/50)).
- Small force steps in the air spring and tyre models ([ISS-059](https://github.com/Sp1kyB/suspension-simulator/issues/68), [ISS-061](https://github.com/Sp1kyB/suspension-simulator/issues/70)).
- Coil and fork self-intersections, chart label polish and the wide-screen sidebar ([ISS-063](https://github.com/Sp1kyB/suspension-simulator/issues/72), [ISS-064](https://github.com/Sp1kyB/suspension-simulator/issues/73), [ISS-066](https://github.com/Sp1kyB/suspension-simulator/issues/75), [ISS-067](https://github.com/Sp1kyB/suspension-simulator/issues/76), [ISS-068](https://github.com/Sp1kyB/suspension-simulator/issues/77)).
- Documentation of damper behaviour and damping ratios ([ISS-060](https://github.com/Sp1kyB/suspension-simulator/issues/69), [ISS-062](https://github.com/Sp1kyB/suspension-simulator/issues/71)).

### Known issues
- Closing low-speed compression still adds slightly to berm dive for 95-115 kg riders ([ISS-038](https://github.com/Sp1kyB/suspension-simulator/issues/47)).
- The Fox 38 stops about 5 mm short of full extension in the air.
- Documented damping ratios are 0.37-0.52 compression and 0.75-1.08 rebound, outside the earlier targets.
- 60 fps on real GPU hardware and garbage-collection pauses are not verified.
- No `LICENSE` file yet ([ISS-072](https://github.com/Sp1kyB/suspension-simulator/issues/81)). Also open: [ISS-071](https://github.com/Sp1kyB/suspension-simulator/issues/80), [ISS-073](https://github.com/Sp1kyB/suspension-simulator/issues/82), [ISS-074](https://github.com/Sp1kyB/suspension-simulator/issues/83), [ISS-075](https://github.com/Sp1kyB/suspension-simulator/issues/84).

### Verified
- Typecheck, lint, 239 Vitest tests, build and 8 Playwright smoke tests (headless, software WebGL).

### Commit-by-Commit Log

| Short SHA | Type | Summary | Files Touched / Stats | Details |
| :--- | :--- | :--- | :--- | :--- |
| `8adf8da` | `fix(WS-J)` | Resolve ISS-040, ISS-041, ISS-069 | 11 files (`+617/-139`) | Live trace uses a ring buffer and small delta messages (8.9 MB/s to 28 kB/s), trace redraws are throttled, and the bundle is split into chunks under 500 kB. |
| `e0ff963` | `docs(tracker)` | Mark ISS-040, ISS-041, ISS-069 resolved (8adf8da) | 2 files (`+13/-12`) | Updated issue statuses and the handoff log for `8adf8da`. |
| `d2a2511` | `fix(WS-K)` | Resolve ISS-045, ISS-046, ISS-059, ISS-060, ISS-061, ISS-062, ISS-063, ISS-064, ISS-065, ISS-066, ISS-067, ISS-068 | 21 files (`+829/-78`) | 3D detail and clearance, chart markers and labels, smooth air-spring and tyre force transitions, damping-ratio documentation, and wide-screen sidebar layout. |
| `6c4ec0f` | `docs(tracker)` | Mark ISS-045, ISS-046, ISS-059, ISS-060, ISS-061, ISS-062, ISS-063, ISS-064, ISS-065, ISS-066, ISS-067, ISS-068 resolved (d2a2511) | 2 files (`+33/-32`) | Updated issue statuses and the handoff log for `d2a2511`. |
| `9ad3a71` | `chore(WS-K)` | Add lint script and engines, drop --passWithNoTests (ISS-072, LICENSE pending) | 4 files (`+1307/-64`) | Added ESLint and `npm run lint` (also in CI), a Node `engines` range, and made an empty test run fail. |
| `9aeecbe` | `docs(tracker)` | Record ISS-072 partial fix and final handoff | 2 files (`+10/-8`) | Recorded that only `LICENSE` remains on ISS-072 and wrote the handoff entry. |
| `afd7225` | `merge` | Merge pull request #9 from Sp1kyB/fix/audit-remediation | 83 files (`+8028/-2076`) | Merged the remaining audit fixes into `main`. This commit is `v1.1.0`. |

---

## [1.0.2] — 2026-12-30

**Audit wave 2: quality, calibration, testing and CI.** Changes since `v1.0.1`: 22 findings, plus ISS-038 in part. Pull requests: [#9](https://github.com/Sp1kyB/suspension-simulator/pull/9) (wave 2 part). Released at `3875bd7`.

### Added
- CI workflow for lint, typecheck, tests, build and browser smoke tests ([ISS-056](https://github.com/Sp1kyB/suspension-simulator/issues/65)).
- Screen-reader labels, pressed states and visible keyboard focus ([ISS-044](https://github.com/Sp1kyB/suspension-simulator/issues/53)).
- Fallback view when the 3D viewport fails, with playback still running ([ISS-043](https://github.com/Sp1kyB/suspension-simulator/issues/52)).

### Changed
- Square edges are rounded by wheel roll-over ([ISS-036](https://github.com/Sp1kyB/suspension-simulator/issues/45)).
- Float X2 closed low-speed compression is firmer; fixed at 75 kg only ([ISS-038](https://github.com/Sp1kyB/suspension-simulator/issues/47), partial).
- Vitest 5, which requires Node 22.12+ ([ISS-057](https://github.com/Sp1kyB/suspension-simulator/issues/66)).

### Fixed
- Late trail results overwriting Live mode; frozen ghost dot; KPI colours; sag line not updating ([ISS-029](https://github.com/Sp1kyB/suspension-simulator/issues/38), [ISS-033](https://github.com/Sp1kyB/suspension-simulator/issues/42), [ISS-034](https://github.com/Sp1kyB/suspension-simulator/issues/43), [ISS-035](https://github.com/Sp1kyB/suspension-simulator/issues/44)).
- Camera framing, and the passive end ignoring your setup ([ISS-030](https://github.com/Sp1kyB/suspension-simulator/issues/39), [ISS-031](https://github.com/Sp1kyB/suspension-simulator/issues/40), [ISS-047](https://github.com/Sp1kyB/suspension-simulator/issues/56)).
- Shaker frequency jumps, silent substitution of invalid accelerations, and static sag ignoring maximum stroke ([ISS-032](https://github.com/Sp1kyB/suspension-simulator/issues/41), [ISS-039](https://github.com/Sp1kyB/suspension-simulator/issues/48), [ISS-058](https://github.com/Sp1kyB/suspension-simulator/issues/67)).
- Tests that could not fail or were too loose ([ISS-048](https://github.com/Sp1kyB/suspension-simulator/issues/57), [ISS-049](https://github.com/Sp1kyB/suspension-simulator/issues/58), [ISS-050](https://github.com/Sp1kyB/suspension-simulator/issues/59), [ISS-051](https://github.com/Sp1kyB/suspension-simulator/issues/60), [ISS-052](https://github.com/Sp1kyB/suspension-simulator/issues/61)).
- Stale documentation ([ISS-055](https://github.com/Sp1kyB/suspension-simulator/issues/64), [ISS-070](https://github.com/Sp1kyB/suspension-simulator/issues/79)).

### Verified
- Typecheck, build and 213 Vitest tests.

### Commit-by-Commit Log

| Short SHA | Type | Summary | Files Touched / Stats | Details |
| :--- | :--- | :--- | :--- | :--- |
| `5a59d69` | `fix(WS-F)` | Resolve ISS-029, ISS-033, ISS-034, ISS-035, ISS-043, ISS-044 | 15 files (`+519/-45`) | Late replies cannot overwrite Live state, the ghost dot hides in Live, KPI colours follow targets, the sag line redraws, and a 3D error fallback and accessibility labels were added. |
| `ede63e1` | `docs(tracker)` | Mark ISS-029, ISS-033, ISS-034, ISS-035, ISS-043, ISS-044 resolved (5a59d69) | 2 files (`+19/-18`) | Updated issue statuses and the handoff log for `5a59d69`. |
| `e3de4b4` | `fix(WS-G)` | Resolve ISS-030, ISS-031, ISS-047 | 7 files (`+483/-83`) | Camera fits the model and window shape, the frame is lighter in colour, and the passive end uses your stored tuning. |
| `8ca0fdd` | `docs(tracker)` | Mark ISS-030, ISS-031, ISS-047 resolved (e3de4b4) | 2 files (`+13/-12`) | Updated issue statuses and the handoff log for `e3de4b4`. |
| `bbcecf7` | `fix(WS-H)` | Resolve ISS-032, ISS-036, ISS-039, ISS-048, ISS-049, ISS-050, ISS-051, ISS-052, ISS-058 | 16 files (`+490/-189`) | Continuous shaker phase, rounded square edges, firmer Float X2 closed LSC, strict non-finite checks, and tighter golden, energy and tolerance tests. ISS-038 is fixed at 75 kg only and stays open. |
| `d9d3235` | `docs(tracker)` | Mark ISS-032, ISS-036, ISS-039, ISS-048, ISS-049, ISS-050, ISS-051, ISS-052, ISS-058 resolved (bbcecf7) | 2 files (`+27/-26`) | Updated issue statuses and the handoff log for `bbcecf7`. |
| `6da913f` | `fix(WS-I)` | Resolve ISS-055, ISS-056, ISS-057, ISS-070 | 9 files (`+155/-361`) | Added the CI workflow, moved to Vitest 5 (npm audit findings from 3 to 0), and synced stale docs. |
| `3875bd7` | `docs(tracker)` | Mark ISS-055, ISS-056, ISS-057, ISS-070 resolved (6da913f) | 2 files (`+15/-14`) | Updated issue statuses and the handoff log for `6da913f`. |

---

## [1.0.1] — 2026-12-30

**Audit wave 1: critical fixes.** Changes since `v1.0.0`: 32 of the audit findings. Pull requests: [#8](https://github.com/Sp1kyB/suspension-simulator/pull/8), [#9](https://github.com/Sp1kyB/suspension-simulator/pull/9) (wave 1 part of #9). Released at `81d0e90`.

### Added
- Playwright smoke tests against the real app: `npm run test:e2e` ([ISS-028](https://github.com/Sp1kyB/suspension-simulator/issues/37)).
- Full Gate 1 stability matrix of 1,536 drops across dial corners, rider masses, wheel setups and dampers ([ISS-027](https://github.com/Sp1kyB/suspension-simulator/issues/36)).

### Changed
- End stops retuned and the hidden solid wall replaced with a softer documented backstop ([ISS-004](https://github.com/Sp1kyB/suspension-simulator/issues/13)).
- Coil hydraulic bottom-out retuned so higher positions have a real effect ([ISS-013](https://github.com/Sp1kyB/suspension-simulator/issues/22)).
- Air springs are anchored at static sag, and rest at the sag shown ([ISS-008](https://github.com/Sp1kyB/suspension-simulator/issues/17), [ISS-009](https://github.com/Sp1kyB/suspension-simulator/issues/18)).
- Click adjusters pass through the documented base damping values ([ISS-012](https://github.com/Sp1kyB/suspension-simulator/issues/21)).
- Mixed Enduro is defined by distance, so rider speed matters, and its undocumented ramp is gone ([ISS-011](https://github.com/Sp1kyB/suspension-simulator/issues/20), [ISS-037](https://github.com/Sp1kyB/suspension-simulator/issues/46)).
- Peak and RMS g are measured at full solver rate, so readings are higher ([ISS-010](https://github.com/Sp1kyB/suspension-simulator/issues/19)).
- Trail solves are 20-40% faster; the documented time is now the measured 20-50 ms ([ISS-015](https://github.com/Sp1kyB/suspension-simulator/issues/24)).

### Fixed
- Crash (non-finite acceleration) on extreme Fox 38 drops; end stops adding energy; poor convergence at some masses and speeds ([ISS-002](https://github.com/Sp1kyB/suspension-simulator/issues/11), [ISS-003](https://github.com/Sp1kyB/suspension-simulator/issues/12), [ISS-014](https://github.com/Sp1kyB/suspension-simulator/issues/23)).
- Charts going blank after switching model ([ISS-001](https://github.com/Sp1kyB/suspension-simulator/issues/10)).
- Detached rear shock, and a bench rig stuck after leaving Live Dyno ([ISS-005](https://github.com/Sp1kyB/suspension-simulator/issues/14), [ISS-006](https://github.com/Sp1kyB/suspension-simulator/issues/15)).
- KPIs stalling while dragging, Live mode freezing after errors or ignoring edits while paused, and allocation churn in the solver ([ISS-007](https://github.com/Sp1kyB/suspension-simulator/issues/16), [ISS-024](https://github.com/Sp1kyB/suspension-simulator/issues/33), [ISS-025](https://github.com/Sp1kyB/suspension-simulator/issues/34), [ISS-042](https://github.com/Sp1kyB/suspension-simulator/issues/51)).
- Rider weight clamping while typing; Baseline A mixing or mismatching runs; misleading Live and bench readouts; scrubbing not pausing ([ISS-020](https://github.com/Sp1kyB/suspension-simulator/issues/29), [ISS-021](https://github.com/Sp1kyB/suspension-simulator/issues/30), [ISS-022](https://github.com/Sp1kyB/suspension-simulator/issues/31), [ISS-023](https://github.com/Sp1kyB/suspension-simulator/issues/32), [ISS-026](https://github.com/Sp1kyB/suspension-simulator/issues/35)).
- Layout overflow at 1280x800 and 1440x900, Fox 38 crown orientation, bike grounding and pitch ([ISS-016](https://github.com/Sp1kyB/suspension-simulator/issues/25), [ISS-017](https://github.com/Sp1kyB/suspension-simulator/issues/26), [ISS-018](https://github.com/Sp1kyB/suspension-simulator/issues/27), [ISS-019](https://github.com/Sp1kyB/suspension-simulator/issues/28)).
- Unsupported README claims and untagged calibration constants ([ISS-053](https://github.com/Sp1kyB/suspension-simulator/issues/62), [ISS-054](https://github.com/Sp1kyB/suspension-simulator/issues/63)).

### Verified
- Typecheck, build, 143 Vitest tests and 8 Playwright smoke tests.

### Commit-by-Commit Log

| Short SHA | Type | Summary | Files Touched / Stats | Details |
| :--- | :--- | :--- | :--- | :--- |
| `3a9bfdd` | `docs` | Add v1.0.0 audit issue tracker (`ISS-001..ISS-018`) | 2 files (`+285/-0`) | Added `docs/ISSUE_TRACKER.md` and linked it from the README. |
| `4445f8b` | `docs` | Added Issue Tracker After Audit | 1 file (`+187/-0`) | Added the raw audit report, `docs/Claude-issue-tracker.md`. |
| `a3ca329` | `docs(tracker)` | Import unified 75-issue tracker from local copy | 1 file (`+719/-227`) | Merged the two audits into one 75-item list in `docs/ISSUE_TRACKER.md`. |
| `090f288` | `fix(1A)` | Resolve ISS-001, ISS-005, ISS-006 | 9 files (`+989/-748`) | Charts survive a model switch, the rocker follows shock stroke on the bench, and Trail Run and Full Bike always use the In-Frame rig. |
| `10f9e91` | `docs(tracker)` | Mark ISS-001, ISS-005, ISS-006 resolved (090f288) | 2 files (`+13/-27`) | Updated issue statuses and the handoff log for `090f288`. |
| `2ad1d66` | `fix(1B)` | Resolve ISS-002, ISS-003, ISS-004, ISS-013, ISS-014, ISS-054 | 8 files (`+406/-76`) | Predictive substepping, a softer documented backstop, stiffer rear bumpers, recalibrated coil HBO, and energy and NaN tests over 768 dial corners. |
| `ae4f2ec` | `docs(tracker)` | Mark ISS-002, ISS-003, ISS-004, ISS-013, ISS-014, ISS-054 resolved (2ad1d66) | 2 files (`+19/-19`) | Updated issue statuses and the handoff log for `2ad1d66`. |
| `c1e4049` | `fix(1C)` | Resolve ISS-008, ISS-009, ISS-010, ISS-011, ISS-012, ISS-037 | 15 files (`+553/-288`) | Air charge anchored at static sag, peak and RMS g at full solver rate, Mixed Enduro laid out by distance, and Table C base damping honoured. |
| `cdb3e9f` | `docs(tracker)` | Mark ISS-008, ISS-009, ISS-010, ISS-011, ISS-012, ISS-037 resolved (c1e4049) | 2 files (`+19/-19`) | Updated issue statuses and the handoff log for `c1e4049`. |
| `249684d` | `fix(1D)` | Resolve ISS-007, ISS-015, ISS-024, ISS-025, ISS-042 | 21 files (`+1086/-532`) | Worker runs one solve at a time and keeps only the newest request, pausing Live keeps the session, crashes recover, and the solver loop is 20-40% faster. |
| `e2e2005` | `docs(tracker)` | Mark ISS-007, ISS-015, ISS-024, ISS-025, ISS-042 resolved (249684d) | 2 files (`+17/-17`) | Updated issue statuses and the handoff log for `249684d`. |
| `54375c5` | `fix(1E)` | Resolve ISS-020, ISS-021, ISS-022, ISS-023, ISS-026 | 12 files (`+489/-71`) | Rider weight commits on blur, Baseline A is a single trail snapshot, bench and Live KPIs show N/A, and scrubbing pauses playback. |
| `8d20a73` | `docs(tracker)` | Mark ISS-020, ISS-021, ISS-022, ISS-023, ISS-026 resolved (54375c5) | 2 files (`+17/-17`) | Updated issue statuses and the handoff log for `54375c5`. |
| `5451e08` | `fix(1F)` | Resolve ISS-016, ISS-017, ISS-018, ISS-019 | 9 files (`+410/-32`) | One-row top bar with no overflow at 1280 and 1440 px, Fox 38 crown turned the right way, and bike height and pitch solved from both axles. |
| `ab77dd2` | `docs(tracker)` | Mark ISS-016, ISS-017, ISS-018, ISS-019 resolved (5451e08) | 2 files (`+15/-14`) | Updated issue statuses and the handoff log for `5451e08`. |
| `326b577` | `fix(1G)` | Resolve ISS-027, ISS-028, ISS-053 | 11 files (`+761/-205`) | Full 1,536-drop Gate 1 matrix, 8 Playwright smoke tests on the real app, and corrected README claims. |
| `81d0e90` | `docs(tracker)` | Mark ISS-027, ISS-028, ISS-053 resolved (326b577) | 2 files (`+13/-12`) | Updated issue statuses and the handoff log for `326b577`. |
| `f8219c6` | `merge` | Merge pull request #8 from Sp1kyB/fix/audit-remediation | 11 files (`+1715/-996`) | Merged the tracker import and the first fix batch (`090f288`) into `main`. |

---

## [1.0.0] — 2026-12-30

**Milestone 5: Integration & Live Mode (`M5-01`–`M5-03` — Full MVP Release)**

Pull requests: [#7](https://github.com/Sp1kyB/suspension-simulator/pull/7).

### Added
- **End-to-End Integration Wiring (`M5-01`):** Connected `useSimConfigStore`, `PhysicsWorkerClient`, `PlaybackController`, `DashboardLayout`, and `SimViewportCanvas` inside `src/App.tsx`. Preserves zero-commit `onLiveTick` streaming, React 19 `<StrictMode>` double-mount safety (stops live loop without disposing singleton worker), structural-key vs. in-place live patching, non-resetting Drop Height slider edits, and single-frame `Isolated ↔ Full Bike` rig lockstep.
- **Verification Gate 2 Test Suite (`M5-02`):** Added `tests/zeroCommitPlayback.test.tsx` (in-file Node DOM shim + `uplot` mock, zero extra devDependencies) asserting `0` React `<Profiler>` commits across 300 frames at 60 fps in both Trail Run and Live Dyno modes, `5 s` / `10 s` tab-switch `dt_wall <= 50 ms` clamps, and `Isolated ↔ Full Bike` A/B ghost preservation.

### Verified
- **Release Sign-Off & Smoke Audit (`M5-03`):**
  - `npm run typecheck` (`tsc --noEmit`): 0 errors.
  - `npx vitest run`: `7/7` test files, `41/41` tests passed (`1.50 s`).
  - `npm run build`: `635` modules transformed (`2.99 s`; `dist/assets/physics.worker-Czf08aZm.js` `46.52 kB`, `dist/assets/index-BFJzN3Q7.css` `13.22 kB` / gzip `3.14 kB`, `dist/assets/index-J2lqc_X0.js` `1,310.40 kB` / gzip `373.21 kB`).
  - **600-Frame `< 4.0 ms` JS Frame Budget:** Trail Run tick `0.0012 ms`, Live Drop advance+tick `0.0677 ms`, Live Dyno advance+tick `0.0089 ms` (one-shot Trail Run compute `38.7 ms`).
  - **Responsive Audit:** Verified `src/ui/styles.css` layout across `1280×800–2560×1440` and `package.json` scripts.

### Commit-by-Commit Log

| Short SHA | Type | Summary | Files Touched / Stats | Details |
| :--- | :--- | :--- | :--- | :--- |
| `6feda5c` | `feat(M5-01)` | Wire end-to-end Trail Run, A/B ghosting, Live Dyno/Drop, and 3D viewport | 1 file (`+136/-18`) | Replaced placeholder `src/App.tsx` with full worker/playback/3D orchestration, zero-commit `onLiveTick`, StrictMode safety, and structural live-session tracking. |
| `8ddb070` | `chore(M5-01)` | Update `TASKS.md` and `HANDOFF.md` | 2 files (`+9/-8`) | Marked `M5-01` complete (`6feda5c`) and recorded handoff state. |
| `5ef5781` | `feat(M5-02)` | Add Gate 2 zero-commit Profiler and `dt_wall` tab-switch tests | 1 file (`+1177`) | Added `tests/zeroCommitPlayback.test.tsx` with in-file Node DOM shim, `uplot` mock, 300-frame 0-commit tests, `5 s`/`10 s` tab-switch clamps, and ghost preservation checks. |
| `9a8090d` | `chore(M5-02)` | Update `TASKS.md` and `HANDOFF.md` | 2 files (`+9/-8`) | Marked `M5-02` complete (`5ef5781`) and recorded handoff state. |
| `d6c9003` | `chore(M5-03)` | Complete Milestone 5 final release sign-off and audit | 2 files (`+8/-7`) | Recorded final release sign-off (`typecheck`, `41/41` tests, `vite build`, `< 4.0 ms` frame budget, responsive layout audit). |
| `332bddf` | `merge` | Merge remote-tracking branch 'origin/main' into feat/sim-implementation | Merge commit (no file changes) | Brought `main` at `9a82da0` (PR #6) into the feature branch before release. |
| `03c2d23` | `chore(release)` | v1.0.0 — sync `TASKS.md`, fix changelog SHAs, bump version & docs | 7 files (`+139/-88`) | Bumped `package.json` to `1.0.0`, corrected commit SHAs in `CHANGELOG.md` and `agent/TASKS.md`, and updated the README, roadmap and versioning table. |
| `87cb54b` | `merge` | Merge PR #7 from `Sp1kyB/feat/sim-implementation` | 10 files (`+1475/-126`) | Merged Milestone 5 into `main`. This commit is `v1.0.0`. |

---

## [0.4.0] — 2026-12-30

**Milestone 4: Procedural 3D Components & Articulated Full-Bike Rig (`M4-01`–`M4-02`)**

Pull requests: [#6](https://github.com/Sp1kyB/suspension-simulator/pull/6).

### Added
- **Isolated Procedural Three.js Rigs (`M4-01`):** Parametric component rigs with cutaway-ready internals (`Fox38ProceduralRig.tsx`, `FloatX2ProceduralRig.tsx`, `SuperDeluxeCoilRig.tsx` with zero-GC pre-allocated helical coil mesh) and shared dimensions/types (`src/scene/rigs/rigTypes.ts`).
- **Viewport Shell & Articulated Full-Bike Enduro Rig (`M4-02`):** R3F viewport shell (`src/scene/SimViewportCanvas.tsx`), articulated full-bike Enduro rig (`src/scene/rigs/FullBikeEnduroRig.tsx`) with exact 4-bar pivots, dual `29er`/`mullet` wheel radii seated flush on `Y=0`, and sagged passive end, plus zero-commit imperative `useFrame` sync (`src/scene/hooks/useImperativeRigSync.ts`) and barrel (`src/scene/index.ts`).

### Changed
- Aligned task numbering to `M1-01`–`M5-03` across `docs/implementation_plan.md` and `agent/TASKS.md` (`0bef3a9`).

### Verified
- `M4-01` (`0933311`): `npx tsc --noEmit` (0 errors).
- `M4-02` (`828dd8c`): `npx tsc --noEmit && npm run build` (0 errors; Vite bundle `224.46 kB`).

### Commit-by-Commit Log

| Short SHA | Type | Summary | Files Touched / Stats | Details |
| :--- | :--- | :--- | :--- | :--- |
| `0933311` | `feat(M4-01)` | Add procedural Fox 38, Float X2, and Super Deluxe Coil 3D rigs | 4 files (`+1308`) | Added `FloatX2ProceduralRig.tsx` (+365), `Fox38ProceduralRig.tsx` (+440), `SuperDeluxeCoilRig.tsx` (+451), and `rigTypes.ts` (+52). |
| `0bef3a9` | `docs` | Align task numbering to `M1-01`–`M5-03` | 2 files (`+65/-60`) | Synchronized IDs across `agent/TASKS.md` and `docs/implementation_plan.md`. |
| `828dd8c` | `feat(M4-02)` | Add R3F viewport shell, articulated Full-Bike Enduro rig, and imperative `useFrame` sync | 4 files (`+1037`) | Added `SimViewportCanvas.tsx` (+190), `useImperativeRigSync.ts` (+44), `index.ts` (+19), and `FullBikeEnduroRig.tsx` (+784). |
| `0e45e6f` | `chore(M4-02)` | Update `TASKS.md` and `HANDOFF.md` | 2 files (`+16/-14`) | Marked `M4-02` and Milestone 4 complete. |
| `9a82da0` | `merge` | Merge PR #6 from `Sp1kyB/feat/sim-implementation` | 11 files (`+2424/-72`) | Merged Milestone 4 procedural 3D rigs and viewport shell into `main`. |

---

## [0.3.0] — 2026-12-30

**Milestone 3: Worker Runtime, Canvas Charts & Dashboard UI (`M3-01`–`M3-04`)**

Pull requests: [#5](https://github.com/Sp1kyB/suspension-simulator/pull/5) (its `M3-01` to `M3-04` commits).

### Added
- **Dedicated Physics Web Worker & Coalesced RPC (`M3-01`):** ES-module worker (`src/worker/physics.worker.ts`) and rAF-coalesced typed RPC bridge (`src/worker/workerClient.ts`, `src/worker/index.ts`) with transferable `TelemetrySlab` buffers, stale `requestId` filtering, Node/Vitest inline fallback, and `LIVE_TICK` buffer cloning so internal stepper buffers are never detached.
- **Playback Controller & Config Store (`M3-02`):** Non-React `PlaybackController` singleton (`src/telemetry/playbackController.ts`) supporting play/pause/rate/scrub, O(1) SoA interpolation, cloned A/B ghost baselines surviving wheel-setup and damper swaps, and passive-end 3D pose; plus low-frequency Zustand v5 config store (`src/store/useSimConfigStore.ts`) with `wheelSetup: '29er' | 'mullet'`, ADR-02 rig decoupling, and instant static sag.
- **Fixed-Axis uPlot Charts & 60 fps Canvas Overlays (`M3-03`):** Three fixed-axis `uPlot` charts (`SpringCurveChart.tsx`, `DamperDynoChart.tsx`, `TravelTraceChart.tsx`), shared dark theme (`uPlotTheme.ts`), and barrel (`src/charts/index.ts`) with imperative Canvas 2D operating-dot/playhead overlays, out-of-range edge clamp pills, RC2T HBO zone shading, Ghost A curves, Live Dyno hysteresis loop, and pointer scrubbing.
- **Dashboard UI & Controls (`M3-04`):** `≥1280×800` 3-column layout (`DashboardLayout.tsx`), `TopControlBar.tsx` with `[29er | Mullet]` selector, context-aware `TuningSidebar.tsx` (Fox 38 GRIP2/X2 toggle, Air vs. Coil/RC2T HBO), `TransportAndLiveBar.tsx`, `KpiTelemetryStrip.tsx`, dark theme styles (`styles.css`), and barrel (`src/ui/index.ts`). Viewport HUD, Live telemetry readout, and Trail Run scrubber update via DOM refs inside `playbackController.subscribeFrame` with 0 React re-renders.

### Changed
- Updated `TASKS.md` and `HANDOFF.md` after each Milestone 3 task (`M3-01` through `M3-04`).

### Verified
- `M3-01` (`6914de6`): `npx tsc --noEmit` (0 errors).
- `M3-02` (`e860441`): `npx tsc --noEmit` (0 errors).
- `M3-03` (`e292909`): `npx tsc --noEmit && npm run build` (0 errors; Vite bundle `224.46 kB`).
- `M3-04` (`d660a2a`): `npx tsc --noEmit && npm run build` (0 errors; Vite bundle `224.46 kB`).

### Commit-by-Commit Log

| Short SHA | Type | Summary | Files Touched / Stats | Details |
| :--- | :--- | :--- | :--- | :--- |
| `6914de6` | `feat(M3-01)` | Add dedicated physics Web Worker and coalesced RPC bridge | 3 files (`+637`) | Added `src/worker/index.ts` (+5), `src/worker/physics.worker.ts` (+216), and `src/worker/workerClient.ts` (+416) with transferable SoA buffers, stale `requestId` filtering, Node/Vitest inline fallback, and `LIVE_TICK` buffer cloning. |
| `5ee3337` | `chore(M3-01)` | Update `TASKS.md` and `HANDOFF.md` | 2 files (`+8/-7`) | Marked `M3-01` complete (`6914de6`) and recorded handoff state. |
| `e860441` | `feat(M3-02)` | Add `PlaybackController` singleton and Zustand v5 config store | 2 files (`+1122`) | Added `src/store/useSimConfigStore.ts` (+496) with `wheelSetup: '29er' \| 'mullet'`, ADR-02 rig decoupling, and instant static sag; added `src/telemetry/playbackController.ts` (+626) with O(1) SoA interpolation, cloned A/B ghost baselines, and passive-end 3D pose. |
| `2e18352` | `chore(M3-02)` | Update `TASKS.md` and `HANDOFF.md` | 2 files (`+8/-7`) | Marked `M3-02` complete (`e860441`) and recorded handoff state. |
| `e292909` | `feat(M3-03)` | Add 3 fixed-axis `uPlot` charts with 60 fps Canvas 2D overlays | 5 files (`+1338`) | Added `src/charts/DamperDynoChart.tsx` (+348), `SpringCurveChart.tsx` (+307), `TravelTraceChart.tsx` (+431), `uPlotTheme.ts` (+244), and `index.ts` (+8) with stacked Canvas 2D overlays, OOR clamp pills, HBO shading, Ghost A curves, Live Dyno loop, and pointer scrubbing. |
| `4beefc7` | `chore(M3-03)` | Update `TASKS.md` and `HANDOFF.md` | 2 files (`+8/-7`) | Marked `M3-03` complete (`e292909`) and recorded handoff state. |
| `d660a2a` | `feat(M3-04)` | Add dashboard UI, tuning sidebar, `TopControlBar`, transport bar, and KPI strip | 7 files (`+1952`) | Added `src/ui/DashboardLayout.tsx` (+178), `KpiTelemetryStrip.tsx` (+169), `TopControlBar.tsx` (+208), `TransportAndLiveBar.tsx` (+269), `TuningSidebar.tsx` (+305), `styles.css` (+814), and `index.ts` (+9) with DOM-ref frame updates for 0 React re-renders. |
| `da20be4` | `chore(M3-04)` | Update `TASKS.md` and `HANDOFF.md` | 2 files (`+8/-7`) | Marked `M3-04` complete (`d660a2a`), noted Milestone 3 completion, and recorded handoff state. |
| `8b38ef7` | `chore(v0.3.0)` | Add changelog, SemVer 0.3.0, split docs, and reorganize `agent/` folder | 17 files (`+753/-141`) | Added `CHANGELOG.md`, `docs/DEVELOPMENT-PLAN.md`, `docs/PHYSICS-SYSTEM.md`, `docs/VERSIONING.md`, reorganized agent files under `agent/`, and bumped version to `0.3.0`. |

---

## [0.2.0] — 2026-12-30

**Milestone 2: Headless 2-DOF Physics Engine, 4-Bar Kinematics & Gate 1 (`M2-01`–`M2-07` + 29er/Mullet CR)**

Pull requests: [#4](https://github.com/Sp1kyB/suspension-simulator/pull/4), [#5](https://github.com/Sp1kyB/suspension-simulator/pull/5).

### Added
- **OEM Spec Tables & Dual Wheel-Setup Geometry (`M2-01`):** Verified OEM lookup tables (`src/physics/constants/oemSpecs.ts`) for Fox 38 GRIP2/X2, Float X2, and RS Super Deluxe RC2T, plus dual `29er`/`mullet` frame geometry (`src/physics/constants/frameGeometry.ts`).
- **Closed-Form 4-Bar Horst-Link Kinematics (`M2-02`):** Closed-form solver parameterized by `WheelSetupId` (`src/physics/kinematics/horstLinkSolver.ts`), 512-node Hermite LUT and kinematics adapters (`kinematicsAdapter.ts`, `index.ts`), and closure test (`tests/kinematics/kinematicsClosure.test.ts`).
- **Air & Coil Springs (`M2-03`):** EVOL air spring (`src/physics/components/airSpring.ts`) with `γ_static=1.0`, `γ_dyn=1.20`, transfer dimple, and volume tokens; coil spring and 5-position HBO (`coilSpring.ts`); and unit tests (`tests/physics/springs.test.ts`).
- **Dampers, Friction, End-Stops, Tyre & Shaft Port (`M2-04`):** `C^∞` zero-anchored dual-slope damper with cross-talk and fixed RC2T HSR (`damper.ts`), Stribeck/bushing friction and MCU bumpers (`endStopsAndFriction.ts`), unilateral tyre contact (`tyreContact.ts`), shaft port composer (`shaftPort.ts`, `index.ts`), and unit tests (`tests/physics/dampersAndTyre.test.ts`).
- **Trail Scenarios & KPI Calculator (`M2-05`):** Five deterministic trail scenarios with contact-patch filter (`src/physics/tracks/scenarios.ts`), hysteresis KPI calculator (`src/physics/kpi/computeKpis.ts`), and unit tests (`tests/physics/scenariosAndKpis.test.ts`).
- **Solvers & Live Stepper (`M2-06`):** Isothermal static sag root-finder (`staticSagSolver.ts`), adaptive `1000/4000 Hz` RK4 2-DOF quarter-bike solver (`quarterBikeSolver.ts`), `dt_wall <= 50 ms` live stepper (`liveStepper.ts`), and barrel (`src/physics/solvers/index.ts`).
- **Verification Gate 1 Suite (`M2-07`):** Extreme dial + `2.0 m` drop stability and `4×` dt convergence suite (`tests/physics/stabilityAndConvergence.test.ts`) and golden physics feel tests (`tests/physics/goldenPhysicsFeel.test.ts`).

### Changed
- **Hardening for Gate 1 (`M2-07`):**
  - `src/physics/components/airSpring.ts`: Added exact constant-force potential energy tails for `s < 0` and `s > maxGasStroke_m`.
  - `src/physics/components/endStopsAndFriction.ts`: Added `C^1` mechanical solid-stop walls strictly outside `[−3 mm, maxStroke_m]` (`HARD_BO_K_N_M2 = 6.0e11`, `HARD_BO_C_NS_M2 = 3.0e7`, `HARD_TO_THRESHOLD_M = -0.003`, `HARD_TO_K_N_M2 = 2.0e11`, `HARD_TO_C_NS_M2 = 2.0e7`) and included them in `evaluateEndStopPotentialEnergy`.
  - `src/physics/components/shaftPort.ts`: Passed `model.maxStroke_m` into `evaluateEndStopForce` and `evaluateEndStopPotentialEnergy`.
  - `src/physics/solvers/quarterBikeSolver.ts`: Replaced `isStiffRegime` with `getSubstepCount`, adding `16×` RK4 substepping when `stroke_m > maxStroke_m - 0.001` or `stroke_m < -0.0025`.
  - `src/physics/solvers/liveStepper.ts`: Added `1e-12` IEEE-754 accumulator epsilon and clamped remaining accumulator at `>= 0`.
- **29er/Mullet Change Request (`deb7da5`):** Added `wheelSetup` selector contract and spec updates across `src/types/suspension.ts` (+3) and `src/data/models.ts` (+1).
- Updated `TASKS.md` and `HANDOFF.md` after each Milestone 2 task (`M2-01` through `M2-07`).

### Documentation
- Propagated the 29er/Mullet wheel-setup selector CR and CR protocol across `AGENTS.md`, `Plan.md`, `implementation_plan.md`, `docs/DECISIONS_AND_RISKS.md`, `docs/WORKFLOW.md`, `TASKS.md`, and `HANDOFF.md` (`deb7da5`).

### Verified
- `M2-07` / Verification Gate 1 (`43503a6`): `npx tsc --noEmit` (0 errors) and `npx vitest run tests/physics tests/kinematics` (6/6 test files, 37/37 tests passed).

### Commit-by-Commit Log

| Short SHA | Type | Summary | Files Touched / Stats | Details |
| :--- | :--- | :--- | :--- | :--- |
| `deb7da5` | `docs(cr)` | Add 29er/Mullet wheel-setup selector spec and CR protocol | 9 files (`+60/-23`) | Updated `AGENTS.md` (+1), `HANDOFF.md` (+7), `Plan.md` (+2/-1), `TASKS.md` (+6/-6), `docs/DECISIONS_AND_RISKS.md` (+2), `docs/WORKFLOW.md` (+18), `implementation_plan.md` (+20/-16), `src/data/models.ts` (+1), and `src/types/suspension.ts` (+3). |
| `9935657` | `feat(M2-01)` | Encode verified OEM tables and dual 29er/mullet frame geometry | 2 files (`+535`) | Added `src/physics/constants/frameGeometry.ts` (+209) and `src/physics/constants/oemSpecs.ts` (+326). |
| `f239c48` | `chore(M2-01)` | Update `TASKS.md` and `HANDOFF.md` | 2 files (`+8/-1`) | Marked `M2-01` complete (`9935657`) and recorded handoff state. |
| `1ae70c1` | `feat(M2-02)` | Implement closed-form Horst-link solver, 512-node Hermite LUT, and kinematics adapters | 4 files (`+1292`) | Added `src/physics/kinematics/horstLinkSolver.ts` (+705), `kinematicsAdapter.ts` (+289), `index.ts` (+6), and `tests/kinematics/kinematicsClosure.test.ts` (+292). |
| `670a0b1` | `chore(M2-02)` | Update `TASKS.md` and `HANDOFF.md` | 2 files (`+8/-1`) | Marked `M2-02` complete (`1ae70c1`) and recorded handoff state. |
| `2f71414` | `feat(M2-03)` | Implement EVOL air spring, coil spring, and 5-pos HBO | 3 files (`+563`) | Added `src/physics/components/airSpring.ts` (+248), `coilSpring.ts` (+139), and `tests/physics/springs.test.ts` (+176). |
| `d362552` | `chore(M2-03)` | Update `TASKS.md` and `HANDOFF.md` | 2 files (`+9/-8`) | Marked `M2-03` complete (`2f71414`) and recorded handoff state. |
| `c100d3d` | `feat(M2-04)` | Implement dual-slope damper, friction, MCU bumpers, tyre contact, and shaft port | 6 files (`+738`) | Added `src/physics/components/damper.ts` (+166), `endStopsAndFriction.ts` (+94), `index.ts` (+10), `shaftPort.ts` (+203), `tyreContact.ts` (+79), and `tests/physics/dampersAndTyre.test.ts` (+186). |
| `9d6cf4b` | `chore(M2-04)` | Update `TASKS.md` and `HANDOFF.md` | 2 files (`+9/-8`) | Marked `M2-04` complete (`c100d3d`) and recorded handoff state. |
| `80d48b1` | `feat(M2-05)` | Implement 5 trail scenarios with contact-patch filter and hysteresis KPI calculator | 3 files (`+540`) | Added `src/physics/kpi/computeKpis.ts` (+136), `src/physics/tracks/scenarios.ts` (+254), and `tests/physics/scenariosAndKpis.test.ts` (+150). |
| `369167c` | `chore(M2-05)` | Update `TASKS.md` and `HANDOFF.md` | 2 files (`+9/-8`) | Marked `M2-05` complete (`80d48b1`) and recorded handoff state. |
| `ab63ed0` | `feat(M2-06)` | Implement static sag root-finder, adaptive RK4 2-DOF solver, and live stepper | 4 files (`+1011`) | Added `src/physics/solvers/index.ts` (+7), `liveStepper.ts` (+307), `quarterBikeSolver.ts` (+517), and `staticSagSolver.ts` (+180). |
| `6319562` | `chore(M2-06)` | Update `TASKS.md` and `HANDOFF.md` | 2 files (`+9/-8`) | Marked `M2-06` complete (`ab63ed0`) and recorded handoff state. |
| `43503a6` | `feat(M2-07)` | Complete Verification Gate 1 stability, convergence, and golden physics suite | 7 files (`+451/-20`) | Added `tests/physics/goldenPhysicsFeel.test.ts` (+166) and `stabilityAndConvergence.test.ts` (+223); updated `airSpring.ts` (+10/-2), `endStopsAndFriction.ts` (+36/-6), `shaftPort.ts` (+2/-2), `liveStepper.ts` (+2/-2), and `quarterBikeSolver.ts` (+12/-8) with solid-stop walls, exact PE tails, `16×` RK4 substepping, and accumulator epsilon. |
| `ad9f66d` | `chore(M2-07)` | Update `TASKS.md` and `HANDOFF.md` | 2 files (`+8/-7`) | Marked `M2-07` and Verification Gate 1 complete (`43503a6`) and recorded handoff state. |

---

## [0.1.0] — 2026-12-30

**Milestone 1: Foundation, Frozen TypeScript Contracts & Planning (`M1-01`–`M1-02`, Stake 1 architecture/docs)**

Pull requests: [#1](https://github.com/Sp1kyB/suspension-simulator/pull/1), [#2](https://github.com/Sp1kyB/suspension-simulator/pull/2), [#3](https://github.com/Sp1kyB/suspension-simulator/pull/3).

### Added
- **Repository Initialization:** `.gitignore` and starter `README.md` (`4b339bb`).
- **Workspace Scaffold (`M1-01`):** Vite 6 + React 19 + TypeScript 5.7 + R3F v9 (`@react-three/fiber`, `@react-three/drei`, `three`) + `uPlot` + Zustand v5 + Vitest 3 workspace (`package.json`, `package-lock.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `src/main.tsx`, `src/App.tsx`).
- **Frozen Shared TS Contracts (`M1-02`):** Branded SI types, 2-DOF/4-DOF ports, SoA `TelemetrySlab`, Worker RPC contracts (`src/types/suspension.ts`, `src/types/telemetry.ts`, `src/types/terrain.ts`, `src/types/contracts.ts`), and OEM model configurations (`src/data/models.ts`).

### Documentation
- Added `Plan.md`, `implementation_plan.md`, `docs/DECISIONS_AND_RISKS.md`, and updated `README.md` (`cb1820c`).
- Added multi-agent governance and workflow files: `AGENTS.md`, `CLAUDE.md`, `HANDOFF.md`, `TASKS.md`, `docs/WORKFLOW.md`, and `README.md` update (`119caad`).
- Expanded `README.md` to showcase the physics model, architecture, OEM specs, and verification gates (`089d190`).
- Updated `TASKS.md` and `HANDOFF.md` for `M1-01` and `M1-02` (`5599fba`).

### Commit-by-Commit Log

| Short SHA | Type | Summary | Files Touched / Stats | Details |
| :--- | :--- | :--- | :--- | :--- |
| `4b339bb` | `chore` | Initial repository setup | 2 files (`+47`) | Added `.gitignore` (+44) and `README.md` (+3). |
| `cb1820c` | `docs` | Add project spec, blueprint, ADRs, and risk register | 4 files (`+802/-2`) | Added `Plan.md` (+96), `docs/DECISIONS_AND_RISKS.md` (+75), `implementation_plan.md` (+594), and expanded `README.md` (+37/-2). |
| `119caad` | `docs` | Add Claude + Antigravity multi-agent governance, task board, and workflow playbook | 6 files (`+166`) | Added `AGENTS.md` (+23), `CLAUDE.md` (+3), `HANDOFF.md` (+9), `TASKS.md` (+52), `docs/WORKFLOW.md` (+75), and updated `README.md` (+4). |
| `10ece73` | `merge` | Merge PR #1 from `Sp1kyB/docs/stake-1-architecture-and-plan` | 9 files (`+968/-2`) | Merged Stake 1 project specification, engineering blueprint, ADRs, and risk register. |
| `089d190` | `docs` | Expand README to showcase physics model, architecture, OEM specs, and verification gates | 1 file (`+108/-26`) | Reworked `README.md` to highlight the physics model, architecture, OEM specs, and verification gates. |
| `d790425` | `merge` | Merge PR #2 from `Sp1kyB/docs/stake-1-architecture-and-plan` | 1 file (`+108/-26`) | Merged expanded `README.md` documentation. |
| `f98e333` | `feat(M1-01)` | Scaffold Vite 6 + React 19 + R3F v9 + uPlot + Zustand v5 + Vitest 3 workspace | 7 files (`+3140`) | Added `index.html` (+12), `package-lock.json` (+3027), `package.json` (+31), `src/App.tsx` (+22), `src/main.tsx` (+14), `tsconfig.json` (+21), and `vite.config.ts` (+13). |
| `51afa59` | `feat(M1-02)` | Freeze shared TS contracts, 2-DOF/4-DOF ports, SoA `TelemetrySlab`, Worker RPC & OEM model configs | 5 files (`+891`) | Added `src/data/models.ts` (+354), `src/types/contracts.ts` (+128), `src/types/suspension.ts` (+210), `src/types/telemetry.ts` (+148), and `src/types/terrain.ts` (+51). |
| `5599fba` | `chore(M1)` | Update `TASKS.md` and `HANDOFF.md` for `M1-01` and `M1-02` | 2 files (`+9/-2`) | Marked `M1-01` (`f98e333`) and `M1-02` (`51afa59`) complete and logged handoff state. |
| `98dee6f` | `merge` | Merge PR #3 from `Sp1kyB/feat/m1-foundation` | 14 files (`+4040/-2`) | Merged Milestone 1 foundation scaffold and frozen TypeScript contracts. |

[Unreleased]: https://github.com/Sp1kyB/suspension-simulator/compare/v2.2.0...main
[2.2.0]: https://github.com/Sp1kyB/suspension-simulator/releases/tag/v2.2.0
[2.2.0-alpha.1]: https://github.com/Sp1kyB/suspension-simulator/releases/tag/v2.2.0-alpha.1
[2.1.1]: https://github.com/Sp1kyB/suspension-simulator/releases/tag/v2.1.1
[2.1.0]: https://github.com/Sp1kyB/suspension-simulator/releases/tag/v2.1.0
[2.0.0]: https://github.com/Sp1kyB/suspension-simulator/releases/tag/v2.0.0
[2.0.0-beta.1]: https://github.com/Sp1kyB/suspension-simulator/releases/tag/v2.0.0-beta.1
[2.0.0-alpha.1]: https://github.com/Sp1kyB/suspension-simulator/releases/tag/v2.0.0-alpha.1
[1.3.0]: https://github.com/Sp1kyB/suspension-simulator/releases/tag/v1.3.0
[1.2.0]: https://github.com/Sp1kyB/suspension-simulator/releases/tag/v1.2.0
[1.1.1]: https://github.com/Sp1kyB/suspension-simulator/releases/tag/v1.1.1
[1.1.0]: https://github.com/Sp1kyB/suspension-simulator/releases/tag/v1.1.0
[1.0.2]: https://github.com/Sp1kyB/suspension-simulator/releases/tag/v1.0.2
[1.0.1]: https://github.com/Sp1kyB/suspension-simulator/releases/tag/v1.0.1
[1.0.0]: https://github.com/Sp1kyB/suspension-simulator/releases/tag/v1.0.0
[0.4.0]: https://github.com/Sp1kyB/suspension-simulator/releases/tag/v0.4.0
[0.3.0]: https://github.com/Sp1kyB/suspension-simulator/releases/tag/v0.3.0
[0.2.0]: https://github.com/Sp1kyB/suspension-simulator/releases/tag/v0.2.0
[0.1.0]: https://github.com/Sp1kyB/suspension-simulator/releases/tag/v0.1.0
