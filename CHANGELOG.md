# Changelog

All notable changes to the **MTB Suspension Simulator** are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and version numbers follow the [versioning policy](./docs/VERSIONING.md). Each version links to its GitHub Release.

Version numbers were split into smaller steps on 2026-12-31. Each version states its old number; [docs/VERSIONING.md](./docs/VERSIONING.md) has the full table. Pre-releases of `2.2.0` come from the experimental branch.

---

## [Unreleased]

### Added

- **Three new trail courses (`T-09`, [#134](https://github.com/Sp1kyB/suspension-simulator/issues/134), [#181](https://github.com/Sp1kyB/suspension-simulator/pull/181), unversioned until `v2.3.0`):** pick them in the trail list. Pins and telemetry are in [physics-overhaul.md](./docs/plan/physics-overhaul.md#pr-5-terrain-sign-off).
  - **Rock Garden:** 20 rounded rocks, `40–95 mm` high, at uneven spacing.
  - **Sloped Drop:** a `1.0 m` step-down onto a `25%` landing slope, to compare with Big Drop's flat landing.
  - **Jump Line:** three tabletop jumps, `0.61–0.75 m` high, with curved kickers and down-slope landings. Speed is limited to `9 m/s`.
  - The wheels roll over all three like the existing courses, and the 3D ground shows them. `TrailScenarioId` in `src/types/terrain.ts` gains the three owner-approved names. The five existing courses are unchanged.
- **Stage 3: Forces & Wheels (`#91`, `F-04`, `T-10`, `T-11`, [#176](https://github.com/Sp1kyB/suspension-simulator/pull/176), unversioned until `v2.3.0`).** Old and new figures are in [physics-overhaul.md](./docs/plan/physics-overhaul.md#stage-3-sign-off).
  - **Pedalling controls & anti-squat drive ([#91](https://github.com/Sp1kyB/suspension-simulator/issues/91)):** Wired `TrailRunConfig.pedalling` (`meanCrankTorque_Nm`, `cadence_rpm`) into `FullBikeSolver` with a `10T` standard top cog (`10–52T` 12-speed cassette auto-selected from trail speed and cadence, strictly zero freehub drive when the wheel outruns the cog; anti-squat stays on `32/21` until reviewed), added `Pedal Torque` (`0–160 N·m`, default `Coast`) and conditional `Pedal Cadence` (`40–120 rpm`, default `80 rpm`) sliders in `TransportAndLiveBar`, and flagged `pedalling` mismatches in `KpiTelemetryStrip` Baseline A comparisons.
  - **Wheel rotational inertia & longitudinal slip (`T-10`, [#125](https://github.com/Sp1kyB/suspension-simulator/issues/125)):** Extended `FullBikeSolver` from 12 to 14 states (`omega_f`, `omega_r`), added `tanh` longitudinal slip dynamics bounded by `μ·F_z`, wheel angular-momentum reaction torque `+(I_wf·α_wf + I_wr·α_wr)` on frame pitch, modulated trail braking vs. panic lock-up (`1.2×` static grip), active-wheel-only eigenvalue guard bounds (zero overhead on stationary Live Drops), rotational KE in energy checks, populated `wheelOmega_radps` and `tyreSlipRatio` across both solvers, and drove imperative 3D wheel spin in `PlaybackController`, `FullBikeEnduroRig`, and `CapraBike` with zero React commits.
  - **Full `27.5"` wheelset (`T-11`, [#131](https://github.com/Sp1kyB/suspension-simulator/issues/131)):** Added the owner-approved `'27.5'` union member to `WheelSetupId` in `src/types/suspension.ts` (no other `src/types/**` contracts modified), completed all `Record<WheelSetupId, ...>` chassis/geometry/kinematics/3D rig maps (`R = 0.353 m` F/R, `WB = 1.255 m`, `m_bike = 15.20 kg`, `I_w = 0.125 kg·m²`), and added the `27.5"` button to `TopControlBar` (`[29er | Mullet | 27.5"]`).
- **Climb switch for the Super Deluxe Coil (`T-12`, [#174](https://github.com/Sp1kyB/suspension-simulator/pull/174)):** Open or Threshold, in the Compression section of the sidebar. Threshold adds a `600 N` `[CALIBRATED ESTIMATE]` compression platform that blows off on hard hits.

### Fixed

- **Spun wheels on a stationary bike now settle to zero ([#177](https://github.com/Sp1kyB/suspension-simulator/issues/177), [#190](https://github.com/Sp1kyB/suspension-simulator/pull/190), unversioned until `v2.3.0`):** the solver stopped shortening its step just before a wheel stopped, so wheel speed jittered at about `2e-6 rad/s`. The two test limits loosened in Stage 3 are back to `1e-9 J` and `|hλ| = 1.8`. No simulated result or pinned figure changes.
- **Stage 4: bumps and head angle act as on a real bike ([#168](https://github.com/Sp1kyB/suspension-simulator/issues/168), [#184](https://github.com/Sp1kyB/suspension-simulator/pull/184), unversioned until `v2.3.0`).** Old and new figures are in [physics-overhaul.md](./docs/plan/physics-overhaul.md#stage-4-sign-off).
  - **Step impact (`F-06`):** a bump now pushes the wheel back as well as up. The fork works harder on sharp hits: Square-Edge Hits uses `56.7%` of its travel (was `39.8%`).
  - **Moving head angle and wheelbase (`F-08`):** the fork leans with the frame, and diving shortens the wheelbase.
  - **Closer to real rides ([#103](https://github.com/Sp1kyB/suspension-simulator/issues/103), [#114](https://github.com/Sp1kyB/suspension-simulator/issues/114)):** fork rebound p95 is `678 mm/s` (was `557`; measured `651–730`), and the shock's fastest compression on the trail courses is `1219 mm/s` (was `1279`; measured `1053–1170`). Fork travel p95 is still low at `30.7%` (measured `57%`), because no course has cornering load now.
- **Rider horizontal braking inertia (`F-04` of [#91](https://github.com/Sp1kyB/suspension-simulator/issues/91)):** Added braking deceleration pitch onto the sprung rider body (`RIDER_TORSO_CG_HEIGHT_ABOVE_CONTACTS_M = 0.20 m`, `[CALIBRATED ESTIMATE]`) while conserving total tyre weight transfer `X·H/L`. On `brakingBumps`, elastic `F_arm` now loads the bars (`83.4 N` mean, `+7.2 N` min vs. `51.2 N` static) instead of unloading into tension (`46.3 N` mean, `-4.4 N` min in `v2.2.6`).
- **Stage 2.5: the physics overhaul's stability, structure and OEM fixes ([#174](https://github.com/Sp1kyB/suspension-simulator/pull/174), unversioned until `v2.3.0`).** Old and new figures are in [physics-overhaul.md](./docs/plan/physics-overhaul.md#stage-25-sign-off).
  - **Solver step control ([#158](https://github.com/Sp1kyB/suspension-simulator/issues/158)):** Fork friction keeps its `3 mm/s` width under load, so a loaded fork holds still as it should. Both solvers now shorten the step, to `16 kHz` at most, whenever friction, damping or the bottom-out circuit would push RK4 past `|hλ| = 1.8`, and look ahead with the current acceleration.
  - **Hydraulic bottom-out ([#159](https://github.com/Sp1kyB/suspension-simulator/issues/159)):** The coil shock's circuit follows speed squared, as oil through a needle does.
  - **Fork bushings ([#160](https://github.com/Sp1kyB/suspension-simulator/issues/160)):** The lever is a constant `0.24 m`, as on a right-side-up fork. Bushing drag at rest falls from about `45 N` to `35 N`.
  - **Berms ([#161](https://github.com/Sp1kyB/suspension-simulator/issues/161)):** Cornering load reaches both ends at once, and its two corners sit at fixed distances at any speed.
  - **Coil shaft ([#162](https://github.com/Sp1kyB/suspension-simulator/issues/162)):** `12.7 mm` instead of `10 mm`, so the gas force is `175 N` and stock sag is `26.3%`.
  - **Float X2 ([#163](https://github.com/Sp1kyB/suspension-simulator/issues/163), [#164](https://github.com/Sp1kyB/suspension-simulator/issues/164)):** Every high-speed rebound click now does something, and low-speed compression and rebound have `18` clicks.
  - **Air spring ([#165](https://github.com/Sp1kyB/suspension-simulator/issues/165)):** The gas keeps stiffening through full travel.
  - **KPIs ([#166](https://github.com/Sp1kyB/suspension-simulator/issues/166)):** Bottom-outs, peak travel, peak tyre force and airborne time come from every solver step, so short hits are no longer missed.
  - **Live Dyno ([#167](https://github.com/Sp1kyB/suspension-simulator/issues/167)):** Shaft speed reads zero while the stroke is held at its limit.
  - **Fork wheel inertia (`F-07` of [#168](https://github.com/Sp1kyB/suspension-simulator/issues/168)):** The fork wheel's fore-aft motion is included. `F-06` and `F-08` stay open for Stages 4–5.
  - **Re-trimmed to stay inside existing limits:** backstop damping (`5.0e6` to `1.2e7`), GRIP2 base low-speed rebound (`704` to `735`) and RC2T base low-speed rebound (`7000` to `7050`).

### Changed

- **Rider damping ratio `0.35` to `0.37` `[CALIBRATED ESTIMATE]` (Stage 4, [#184](https://github.com/Sp1kyB/suspension-simulator/pull/184)):** keeps shock rebound inside the measured band. Progressive tyre stiffness (`T-30`), air temperature (`T-29`) and a taller Big Drop were tried and not adopted, because they moved results away from the ride data, hardly moved them, or had no measured value to use.
- **Berms removed (`T-34`, owner decision):** nothing in the simulator acts as a berm now. It moves into the `T-36` rework, because the physics is flat and the trail never turns.
  - **Cornering load removed:** the two `1.35 g` pulses on Berms / G-Outs and the `1.2 g` pulse on Mixed Enduro are gone. Ground height is unchanged. This also supersedes the berm part of [#161](https://github.com/Sp1kyB/suspension-simulator/issues/161) below.
  - **Course renamed:** Berms / G-Outs is now **G-Outs** (id `bermsGOuts` unchanged). It uses much less travel: on a 29er, peak fork/shock goes `46.5/62.1% → 26.2/45.7%` (Float X2) and `46.6/69.3% → 25.6/43.3%` (coil). Mixed Enduro peaks do not move, but its `p95` travel falls from `38.7/55.3%` to `28.4/41.5%`. The other six courses are unchanged.
  - **Visuals removed:** the banked ground, the leaning bike and rider, the berm camera and the chart's `BERM` marks from [#182](https://github.com/Sp1kyB/suspension-simulator/pull/182). The 3D view and chart are as they were before it.
  - **Test limits reset (owner-approved):** rear rebound `p95` floor `240 → 238 mm/s`; G-Outs travel above sag over `20 → 4` points.
  - **Figures:** [physics-overhaul.md](./docs/plan/physics-overhaul.md#berm-removal-sign-off).
- **Changing course keeps the rider speed inside the new course's range (`T-09`, [#181](https://github.com/Sp1kyB/suspension-simulator/pull/181)).** Only Jump Line has a lower top speed, so nothing changes between the other courses.
- **`scripts/telemetry-compare.mjs` also lists the new courses (`T-09`, [#181](https://github.com/Sp1kyB/suspension-simulator/pull/181))** and an `ALL-8` pool. `TRAIL-3` and `ALL-5` are unchanged.
- **Stage 2 unified frozen contracts (`src/types/**`, `T-13`, `DEC-11`, [#173](https://github.com/Sp1kyB/suspension-simulator/pull/173), zero behaviour change):** Removed the 17 unused branded SI unit types (`T-13`/`#82`), removed dead `contactPatch_m` from `TrailScenarioMeta` and `TRAIL_SCENARIOS`, fixed `HboSpec` JSDoc and added optional `turbulentCoeffsByPosition_Ns2_m2` (`#159` prep, owner-approved), added `ClimbSwitchMode` (`T-12`), `LinkageArchitectureId` & `SixBarExtraPivots` (`M7-03`), `PedallingConfig` on `TrailRunConfig` (`#91`), `wheelOmega_radps` & `tyreSlipRatio` channels on `TelemetrySlab`/`TelemetrySampleCursor`/`PlaybackController` (`14 → 16` channels, `T-10`/`#125`), and `PAUSE_LIVE` / `RESUME_LIVE` on `WorkerRequest`. Deferred `'27.5'` (PR-4) and new `TrailScenarioId` literals (PR-5) to keep exhaustive `Record` maps sound. Updated `tests/liveStreaming.test.tsx:91` 1-second streaming payload cap from `29,400 B` to `33,600 B` (`+4,200 B` for 2 added Float32 channels, owner-approved) and added playback interpolation test for the new channels. Zero physics or UI behaviour changes; unversioned (`v2.3.0` will land with the completed physics overhaul).

### Tests

- Added `tests/physics/stage4StepAndHeadAngle.test.ts` for Stage 4 ([#184](https://github.com/Sp1kyB/suspension-simulator/pull/184)). Peak-travel pins moved on every course, and the fork rebound p95 band returns from `550–620` to the measured `651–730 mm/s` (owner-approved). No tolerance changed. `half.mjs` has the same physics, written separately, and agrees within `0.03` points of travel.
- Added `tests/physics/terrainExpansion.test.ts`, `tests/terrainSelection.test.tsx` and a browser test for the three new courses (`T-09`, [#181](https://github.com/Sp1kyB/suspension-simulator/pull/181)): ground shape, rolling-wheel input, flights and landings, stability over speed and rider weight, no energy gain, selection and zero React commits. The existing per-course checks (golden peaks, `|hλ|`, 16 kHz convergence, the `half.mjs` reference, the 3D floor) now cover them too. The rebound speed bands stay on the five courses they were agreed on.
- Added Stage 3 regression suite `tests/physics/stage3ForcesAndWheels.test.tsx` (`G-3a` rider braking bar-load & weight-transfer conservation, `G-3b` pedalling `TrailRunConfig` + RC2T climb-switch pedal-bob suppression + UI sliders/Baseline A mismatch, `G-3c` wheel spin/slip/airborne flare/skid lock-up + rotational KE & monotonic energy decay + eigenvalue guard, `G-3d` `27.5"` geometry/roll-over/spin/UI), extended golden/kinematics/grounding/CAD tests to cover `'27.5'`, and updated `brakingBumps` golden pins by `0.2–0.4` pts (tolerances unchanged).
- Added the Stage 2.5 gates `G-2.5a`, `G-2.5b` and `G-2.5c` in `tests/physics/stage25Gates.test.ts` ([#174](https://github.com/Sp1kyB/suspension-simulator/pull/174)), extended the `115 kg` static settling check in `tests/physics/fullBikeSolver.test.ts` from `8 s` to `12 s` (matching the unstretched friction creep time constant), and gave the reference model `half.mjs` the same berm-load and fork-inertia fixes. Unit tests now get `20 s` each instead of `5 s`, because full-bike runs take up to `5 s` on GitHub's runners.
- Added a range check on the square-edge shaft speeds alongside the pinned values (`T-21`): every edge peak must stay within `2.5–5.5 m/s` (fork) and `1.1–2.7 m/s` (shock) `[CALIBRATED ESTIMATE]`, so re-pinning cannot silently accept a large change. Physics and results do not change.

### Documentation

- **Records brought in line with the agent rules:** added the missing commit rows for [#172](https://github.com/Sp1kyB/suspension-simulator/pull/172), [#173](https://github.com/Sp1kyB/suspension-simulator/pull/173), [#174](https://github.com/Sp1kyB/suspension-simulator/pull/174) and [#181](https://github.com/Sp1kyB/suspension-simulator/pull/181), and logged [#187](https://github.com/Sp1kyB/suspension-simulator/issues/187) (Jump Line landing).
- **No alpha tags for the physics overhaul (owner decision, 2027-01-02):** work on `feat/physics-overhaul-2.3` is not tagged `2.3.0-alpha.N`; it stays unversioned until `v2.3.0`.
- **Issue tracker:** added `#183` to the UI batch.
- **Future work package `T-36`, true 3D bike dynamics:** written into [physics-overhaul.md](./docs/plan/physics-overhaul.md#future-work-packages), not scheduled. Logged [#183](https://github.com/Sp1kyB/suspension-simulator/issues/183) (camera refit distance).
- **Logged two Stage 3 review findings:** loosened test limits that hide wheel-speed jitter on a stationary bike ([#177](https://github.com/Sp1kyB/suspension-simulator/issues/177)), and the overstated pedalling torque claim ([#178](https://github.com/Sp1kyB/suspension-simulator/issues/178)). Documents only.
- **Stage 1 repeatable telemetry comparison harness (`T-28`, `T-07`, [#172](https://github.com/Sp1kyB/suspension-simulator/pull/172)):** Added `scripts/telemetry-compare.mjs` (reporting per-course, `TRAIL-3`, and `ALL-5` percentiles with `--json` output against S1 `2,556–3,190 mm/s` fork comp `p99.9` and `1,053–1,170 mm/s` shock comp `p99.9` bands) and `docs/audits/telemetry-datasets.md` recording S1 (`sghctoma/sst`, MIT) and author-permitted S2 (`colinpate/magnetic-suspension-telemetry`, fork-only) provenance. Logged the `v2.2.6` baseline row in `docs/plan/physics-overhaul.md`. No physics code or tests changed.
- **Physics overhaul plan & docs/tag hygiene (`#169`, `T-31`):** Lifted the overhaul hold in `docs/plan/physics-overhaul.md` with `DEC-01`–`DEC-16` locked (all Option A) and added the 7-PR execution plan (Stage 2.5 structural/RK4 fixes ahead of calibration). Fixed stale/contradicted tables in `docs/DECISIONS_AND_RISKS.md`, `docs/plan/Plan.md`, `docs/plan/implementation_plan.md` (including signed `packingDriftPct`, `DEC-08`), `docs/PHYSICS-SYSTEM.md`, `docs/plan/full-bike-rider-terrain.md`, `docs/audits/ISSUE_TRACKER.md` (`Batches`), and `docs/VERSIONING.md` (resolved `main` SHAs; `git tag v2.2.4` left immutable on `76863d6`). Re-tagged stale `[VERIFIED]`/`VERIFIED_OEM` annotations in `src/physics/constants/oemSpecs.ts` and `src/physics/constants/frameGeometry.ts` to `CALIBRATED_ESTIMATE` (zero runtime behaviour change).
- **Comprehensive physics, maths & data provenance audit (`v2.2.6`, read-only):** Added [docs/audits/physics-review-v2.2.6.md](./docs/audits/physics-review-v2.2.6.md) covering implemented equations, RK4 stability eigenvalues, OEM manual checks (FOX 38, Float X2, RockShox Super Deluxe Coil RC2T), literature benchmarking, prior-audit reconciliation, and a 16-item decision queue (`DEC-01`–`DEC-16`). No physics code, tests, or constants were modified.
- **Archived superseded `v1.1.0` physics review:** Moved `docs/audits/physics-review-v1.1.0.md` to [docs/archive/physics-review-v1.1.0.md](./docs/archive/physics-review-v1.1.0.md) with a `SUPERSEDED` banner; updated links in `docs/audits/README.md`, `docs/archive/README.md`, and `docs/plan/full-bike-rider-terrain.md`.
- **Dual-synced GitHub Issues & `ISSUE_TRACKER.md`:** Opened 12 audit bug issues ([#158](https://github.com/Sp1kyB/suspension-simulator/issues/158)–[#169](https://github.com/Sp1kyB/suspension-simulator/issues/169)) covering critical RK4 instabilities (`N-01`, `N-02`), formulation bugs (`F-01`–`F-03`, `F-05`–`F-10`, `N-05`, `LiveDyno`), OEM data mismatches (`12.7 mm` coil shaft, `≥ 18` Float X2 clicks), and stale `[VERIFIED]`/`VERIFIED_OEM` doc tags. Updated open issues [#91](https://github.com/Sp1kyB/suspension-simulator/issues/91), [#103](https://github.com/Sp1kyB/suspension-simulator/issues/103), and [#114](https://github.com/Sp1kyB/suspension-simulator/issues/114), added missing [#155](https://github.com/Sp1kyB/suspension-simulator/issues/155) to `ISSUE_TRACKER.md`, and updated tracker counts (`122 issues: 16 open, 106 closed`).

- Corrected the single-end square-edge shaft speeds in the implementation plan to match the tests (`2.7–5.3 m/s` fork, `1.3–2.5 m/s` shock).

- Recorded two owner decisions (2027-01-01): the 3D bike model fine-tuning ([#126](https://github.com/Sp1kyB/suspension-simulator/issues/126), `T-20`) is dropped, and the physics overhaul waits.

- The task list and handoff notes left Git (`agent/TASKS.md`, `agent/HANDOFF.md` removed). They now live only in `Claudehandoff.md` and `Geminihandoff.md`, so branches no longer clash on them. Cloud sessions put their handoff note in the pull request description.
- The Auto-Queue, Issue Solver, Change Request, Audit and Assigned Batch prompts, commands and skills now name `Claudehandoff.md` and `Geminihandoff.md` and use per-agent worktrees. An agent resumes only its own interrupted work unless the user asks it to take over.
- Brought the agent folder up to date: gate statuses and sign-offs in `AGENT-DEVELOPMENT.md` and missing changelog steps in the `WORKFLOW.md` prompts.

### Commit-by-Commit Log

| Short SHA | Type | Summary | Files Touched / Stats | Details |
| :--- | :--- | :--- | :--- | :--- |
| `13a8ec9` | `fix(physics)` | keep the wheel-spin step guard on until wheel speed is exactly zero (#177) | 2 files changed | No `src/types/**` changes; two test limits tightened back. |
| `dd0a048` | `docs` | log #187, add missing commit rows, record the no-alpha waiver (#188) | 3 files changed, 22 insertions(+), 2 deletions(-) | Documents only. |
| `3ef04ed` | `merge` | bring the berm removal (#185) into Stage 4 and redo its figures ([#184](https://github.com/Sp1kyB/suspension-simulator/pull/184)) | 8 files changed by hand | Only the six G-Outs pins moved. 743 unit tests pass. |
| `a34b038` | `feat(physics)` | Stage 4 step impact, moving head angle and rider damping (#168, #103, #114) ([#184](https://github.com/Sp1kyB/suspension-simulator/pull/184)) | 13 files changed, 577 insertions(+), 95 deletions(-) | Unversioned until `v2.3.0`; no `src/types/**` changes. |
| `670f275` | `test(T-34)` | reset the rebound floor and G-Outs travel floor (owner-approved) | 5 files | 733 unit tests pass. |
| `3ed58f2` | `feat(T-34)` | remove berms: visuals and cornering load; course renamed G-Outs | 26 files | Six behaviour limits fail, left for the owner. |
| `30a4d2f` | `feat(T-34)` | berm camera swing; plan `T-36`; log camera refit bug | 9 files | Display only. |
| `8f5f00f` | `feat(T-34)` | bank the ground and lean the bike and rider through berms | 9 files | Display only; replaces the side wall. |
| `57bf648` | `feat(T-34)` | show berms in the 3D ground and on the travel chart | 9 files | Display only; no physics or `src/types/**` changes. |
| `bdf5daf` | `feat(terrain)` | add Rock Garden, Sloped Drop and Jump Line courses (T-09, #134) (#181) | 26 files changed, 657 insertions(+), 24 deletions(-) | Only `TrailScenarioId` changed in `src/types/**` (owner-approved). |
| `90f44e9` | `feat(physics)` | Stage 3 braking inertia, pedalling, wheel spin & 27.5" wheels (#91, T-10, T-11) ([#176](https://github.com/Sp1kyB/suspension-simulator/pull/176)) | 25 files changed, 1324 insertions(+), 90 deletions(-) | Unversioned until `v2.3.0`; only `'27.5'` added to `WheelSetupId` in `src/types/suspension.ts`. |
| `17557bc` | `fix(physics)` | address PR #174 review: CI test timeout, full-bike guard tests, full-rate airborne time (#166, #174) | 9 files changed, 116 insertions(+), 12 deletions(-) | No `src/types/**` changes. |
| `80eb998` | `docs(audit)` | mark #158-#167 fixed by Stage 2.5 (#174) | 1 file changed, 17 insertions(+), 17 deletions(-) | Documents only. |
| `aaee9bf` | `feat(physics)` | Stage 2.5 RK4 stability, structure and OEM fixes (#158-#167, F-07, T-12) (#174) | 39 files changed, 1331 insertions(+), 353 deletions(-) | Pins owner-approved 2027-01-02. |
| `8c81ea7` | `refactor(types)` | PR-2 Stage 2 unified frozen contracts (T-13, DEC-11) (#173) | 17 files changed, 106 insertions(+), 43 deletions(-) | Zero behaviour change; `src/types/**` changes owner-approved. |
| `4d55739` | `feat(overhaul)` | PR-1 Stage 1 repeatable telemetry comparison harness (T-28, T-07) (#172) | 4 files changed, 221 insertions(+) | No physics change. |
| `c2e6051` | `docs(overhaul)` | lock DEC-01..16 plan and resolve stale docs/tags (#169, T-31) (#171) | 11 files changed | PR-0 hygiene; zero runtime physics change. |
| `7945695` | `docs(audit)` | add v2.2.6 physics audit and archive superseded v1.1.0 (#158-#169) (#170) | 7 files changed | Docs-only audit PR; no `src/**` or `tests/**` changes. |
| `7218301` | `test(T-21)` | add a range check on square-edge shaft speeds (#154) | 4 files changed | Tests and documents only; no `src/**` changes. |

### Planned

Post-MVP extensions, described in [DEVELOPMENT-PLAN.md](./docs/archive/DEVELOPMENT-PLAN.md#5-post-mvp-extensions) (archived):

- **Hybrid CAD `.glb` Rigs & Dual Linkage Toggle (`4-Bar` vs. `6-Bar`):** Now [Milestone 7](./docs/plan/hybrid-cad-rigs-and-linkage.md).
- **X-Ray / Cutaway Shader View:** Custom translucent/section shader toggle for the cutaway-ready internal air piston and `InstancedMesh` token stacks.
- **RC2T Threshold Climb Lever (`T`):** Open/Threshold hydraulic climb switch state on the RockShox Super Deluxe Coil Ultimate RC2T.

---

## [2.2.6] — 2027-01-01

### Fixed

- Live Dyno and Live Drop no longer stop responding on slow machines ([#135](https://github.com/Sp1kyB/suspension-simulator/issues/135)). The solver sends a reading 60 times a second and each one redrew the charts, so a machine that could not keep up queued them without limit. The page now draws only the newest reading, once per frame; no sample is lost from the trace. This is what timed out the browser tests on slow GitHub runners. Pull request: [#149](https://github.com/Sp1kyB/suspension-simulator/pull/149).

### Commit-by-Commit Log

| Short SHA | Type | Summary | Files Touched / Stats | Details |
| :--- | :--- | :--- | :--- | :--- |
| `7095461` | `fix(live)` | publish only the newest live tick each frame (#135) | 3 files changed | No `src/types/**` changes; no test limit changed. |

---

## [2.2.5] — 2027-01-01

**The Horst bike has pedals.** Physics and results do not change. Pull request: [#156](https://github.com/Sp1kyB/suspension-simulator/pull/156).

### Added

- The experimental Horst bike has a pair of flat pedals on its cranks, in place of the rider figure's stand-in plates (`T-25`). The other bikes are unchanged.

### Checked

- The Capra model's dials and coil preload collar were checked on screen for all three suspension units (`T-24`). All respond, so nothing changed.

### Commit-by-Commit Log

| Short SHA | Type | Summary | Files Touched / Stats | Details |
| :--- | :--- | :--- | :--- | :--- |
| `3955608` | `feat(T-25)` | add flat pedals to the Horst bike | 2 files changed, 174 insertions(+), 2 deletions(-) | No `src/types/**` changes. |

---

## [2.2.4] — 2027-01-01

**Grid no longer shimmers at speed.** Physics and results do not change.

### Fixed

- The Full Bike floor grid no longer appears doubled or jumping at speed. Cells stay square and now grow with rider speed: `0.25 m` up to `3.75 m/s`, `0.5 m` up to `7.5 m/s`, `1 m` above that, so a 60 Hz display never shows the floor moving more than a quarter of a cell per frame at normal playback ([#152](https://github.com/Sp1kyB/suspension-simulator/issues/152)).

### Commit-by-Commit Log

| Short SHA | Type | Summary | Files Touched / Stats | Details |
| :--- | :--- | :--- | :--- | :--- |
| `0a8b00f` | `fix(scene)` | size grid cells by rider speed (#152) | 9 files changed, 78 insertions(+), 33 deletions(-) | No `src/types/**` changes. |
| `b0a3fb3` | `docs(decisions)` | drop #126 and put the physics overhaul on hold (#151) | 3 files changed, 7 insertions(+), 4 deletions(-) | Documents only. |
| `51a2fbc` | `docs(agents)` | move tasks and handoff local (#150) | 24 files changed, 169 insertions(+), 235 deletions(-) | Documents and agent files. |
| `1de6c8b` | `merge` | PR #147 squash merge | 10 files changed, 49 insertions(+), 24 deletions(-) | This commit is `v2.2.3`. |

---

## [2.2.3] — 2027-01-01

**Square ground mesh.** Physics and results do not change.

### Changed

- The ground mesh in the Full Bike view is now `0.25 × 0.25 m` squares instead of `0.25 × 0.5 m` rectangles (`T-27`, ADR-P13, [#147](https://github.com/Sp1kyB/suspension-simulator/pull/147)).

### Documentation

- Added the [physics overhaul plan](./docs/plan/physics-overhaul.md) with its audit trail; [#103](https://github.com/Sp1kyB/suspension-simulator/issues/103) and [#114](https://github.com/Sp1kyB/suspension-simulator/issues/114) move into it.
- Recorded the owner's sign-off for the `src/types/**` changes and for Gates 1 to 3. Dropped `M7-02`, `T-15`, `T-16`, `T-18`, `T-19`, `T-22` and `T-23`.
- Pull requests are now squash merged, and the issue solver reports in chat instead of commenting on GitHub.
- Two-agent handoff: Claude and Gemini now each keep a local, gitignored handoff file that the other reads before each task and before merging, and each works in its own git worktree (`AGENTS.md` section 8). ESLint ignores `.worktrees/`.
- Archived finished and superseded records to `docs/archive/`: the raw `v1.0.0` audit reports (`Claude-issue-tracker.md`, `antigravity-v1.0.0-audit.md`), the `v1.0.0` triage and strategy, the audit screenshots (`v1.0.0-evidence/`), and the original development plan (`DEVELOPMENT-PLAN.md`). Links in the README, `docs/audits/`, `docs/PHYSICS-SYSTEM.md`, `agent/TASKS.md` and this file now point to the new locations (`T-26`). See [docs/archive/README.md](./docs/archive/README.md).

### Commit-by-Commit Log

| Short SHA | Type | Summary | Files Touched / Stats | Details |
| :--- | :--- | :--- | :--- | :--- |
| `863063f` | `feat(T-27)` | square ground mesh in Full Bike view | 2 files changed, 11 insertions(+), 6 deletions(-) | No `src/types/**` changes. |
| `b23d2b0` | `docs(cr)` | square ground mesh change request | 6 files changed, 12 insertions(+), 8 deletions(-) | Documents only. |
| `2ff24eb` | `docs(decisions)` | owner decisions and physics overhaul plan (#148) | 12 files changed, 113 insertions(+), 42 deletions(-) | Documents only. |
| `b897214` | `docs` | local two-agent handoff files and per-agent worktrees (#146) | 5 files changed, 36 insertions(+), 8 deletions(-) | Documents and ESLint ignore. |
| `2182525` | `docs` | archive finished audits and plans (T-26, #145) | 20 files changed, 38 insertions(+), 14 deletions(-) | Documents only. |

---

## [2.2.2] — 2026-12-31

**3D scene fixes and additions.**

### Added

- The floor in the Full Bike view is now a mesh grid, so obstacles are easier to see (`T-02`, [#132](https://github.com/Sp1kyB/suspension-simulator/issues/132)).
- A "Realistic ground" button, off by default, draws a dirt trail instead of the grid in Trail Run (`T-05`, [#133](https://github.com/Sp1kyB/suspension-simulator/issues/133)).
- O-rings on the fork and both shocks move to the furthest travel reached and reset on each new run (`T-01`, [#127](https://github.com/Sp1kyB/suspension-simulator/issues/127)).

### Changed

- Lower saddle on the simple, Capra and Horst bikes (`T-04`, [#128](https://github.com/Sp1kyB/suspension-simulator/issues/128)).

### Fixed

- The 29er/mullet selector now changes the Capra model ([#130](https://github.com/Sp1kyB/suspension-simulator/issues/130)).
- The rider's feet sit on the Capra's pedals ([#124](https://github.com/Sp1kyB/suspension-simulator/issues/124)).
- The Capra has a front brake hose, and the caliper no longer overlaps the fork leg ([#136](https://github.com/Sp1kyB/suspension-simulator/issues/136)).

Physics and results do not change.

### Known limits

- [#135](https://github.com/Sp1kyB/suspension-simulator/issues/135) is open again: the Live Dyno browser test still fails on some slow CI runners.

### Commit-by-Commit Log

| Short SHA | Type | Summary | Files Touched / Stats | Details |
| :--- | :--- | :--- | :--- | :--- |
| `45675ef` | `feat(scene)` | grid floor and realistic ground toggle (T-02, T-05) | 7 files changed, 288 insertions(+), 15 deletions(-) | No `src/types/**` changes. |
| `b951786` | `feat(scene)` | sag O-rings record maximum travel on fork and shocks (T-01) | 10 files changed, 581 insertions(+), 31 deletions(-) | No `src/types/**` changes. |
| `2b54da5` | `fix(scene)` | resolve #130, #124, #136 and lower the saddle (T-04) | 12 files changed, 401 insertions(+), 49 deletions(-) | No `src/types/**` changes. |

---

## [2.2.1] — 2026-12-31

**Rebound, coil bottom-out and browser test fixes.** Simulated behaviour changes: rebound damping and the coil hydraulic bottom-out are retuned.

### Fixed

- Fixed [#90](https://github.com/Sp1kyB/suspension-simulator/issues/90) (`7f15b3e`): redefined the rear linkage and chassis metadata across `src/physics/constants/frameGeometry.ts`, `src/physics/constants/oemSpecs.ts`, `src/data/models.ts`, and physics docs as a generic standard 4-bar Horst-link enduro design (`2.80 → 2.22:1`, `161.5 mm` travel, `230×65` shock).
- Fixed [#104](https://github.com/Sp1kyB/suspension-simulator/issues/104) (`6ce8d21`): recalibrated `superDeluxeCoil` RC2T HBO coefficients from `[1000, 3500, 8500, 18000, 48000]` to `[1000, 12000, 40000, 100000, 250000] N·s/m` (keeping `onsetFraction: 0.80`). Pos 1→5 now saves `1.87` pts on the full-bike `2.0 m` drop (up from `0.37` pts) and `1.22` pts on `bigDrop` (up from `0.29` pts); tightened `tests/physics/goldenFullBike.test.ts` accordingly.
- Fixed [#138](https://github.com/Sp1kyB/suspension-simulator/issues/138) (`6fe4164`, owner-approved Option A) and completed `T-03`: retuned split LSR/HSR rebound envelopes across all 4 damper variants (`src/data/models.ts`) so Full Bike `bigDrop` has `0 ms` post-landing top-out on all 4 pairs, full-integral GRIP2 pogo separation is restored (`tests/physics/goldenPhysicsFeel.test.ts`), rear `p95` stays inside `[240, 248] mm/s`, and front `p95` lands in `[550, 620] mm/s`. Float X2 open HSR set to `1030 N·s/m` to keep all 384 extreme `2.0 m` drop corners inside `-5.0 mm`. Updated ride-data comparison recorded in `docs/audits/telemetry-review-v2.1.1.md`.
- Fixed [#135](https://github.com/Sp1kyB/suspension-simulator/issues/135) (`adee1da`, building on `75af837`): stabilized the remaining 3 Playwright browser tests that timed out or failed on slow CI SwiftShader runners (`Live Dyno`, `Realistic models playback`, `Horst bike`) without loosening any assertions, curve-extent checks, pixel-diff thresholds, or the `4 ms` frame budget:
  - **Live Dyno:** reduced `DYNO_BUDGET_FRAMES` from `120` to `90` and added `aria-selected`, `settleCommits`, and `waitForFrames(2)` before `expectChartsDrawn` on each model switch.
  - **Realistic models playback:** waited for `fox-fork.glb` and `float-x2.glb` before `settleCommits` and introduced `REALISTIC_BUDGET_FRAMES = 90` (down from `300`, cutting local time from `27.0 s` to `9.5 s` and keeping CI well under the `90 s` wait limit).
  - **Capra / Horst bike & chart polling:** added `settleCommits` + `waitForFrames(5)` before toggle-on `pixelDifference` polls (including Horst's second switch-on) and set poll intervals (`[500, 1000]` for screenshots, `[250, 500, 1000]` with `30 s` timeout for `expectChartsDrawn`) to avoid starving software WebGL.
  - **Capra / Horst switch-on wait:** the two bike tests now wait up to `60 s` (was `15 s`) for the loaded model to appear, because slow CI runners still timed out. The pixel-difference limit is unchanged.

### Changed

- Streamlined `.github/workflows/ci.yml` (`T-14`, `75af837`): split `verify` into parallel `unit-and-build` and `e2e` jobs, cached `~/.cache/ms-playwright` keyed on `package-lock.json`, and dropped the redundant post-merge `push: branches: [main]` trigger (kept `pull_request` and `workflow_dispatch`). The e2e job is still red, so `T-14` stays open until #135 is fixed.

### Documentation

- Re-tagged `tyreStiffnessFront_N_m` (`85 N/mm`) and `tyreStiffnessRear_N_m` (`95 N/mm`) from `[VERIFIED]` to `[CALIBRATED ESTIMATE]` (`T-08`) with rationale from DiVA / Padova / TU Delft tyre-stiffness literature (`docs/DECISIONS_AND_RISKS.md`).
- Recorded the `T-07` / `#114` rear-shock dataset search findings in `docs/audits/telemetry-review-v2.1.1.md` (no second public enduro/DH rear-shock CSV found beyond `sghctoma/sst`; Zenodo `15882317` returned no matching MTB record; `#114` stays `blocked`).
- Recorded owner-machine full-bike `12 s` solve benchmarks for `#105` / `T-16` (`docs/audits/ISSUE_TRACKER.md`, `agent/TASKS.md`): warm median `52.4–55.3 ms` (air) and `58.9 ms` (coil); cold `88.2 ms` (coil), `84.2 ms` (brakingBumps), and `92.6–109.9 ms` (air, median `96.8 ms` due to first-call V8 JIT).

### Commit-by-Commit Log

| Short SHA | Type | Summary | Files Touched / Stats | Details |
| :--- | :--- | :--- | :--- | :--- |
| `75af837` | `fix(ci-e2e)` | Cut redundant frames in browser tests and parallelize CI (#135, partial) | 3 files (`+79/-15`) | Updated `e2e/probe.ts`, `e2e/smoke.spec.ts`, and `.github/workflows/ci.yml`; no `src/` or `src/types/**` changes. |
| `6fe4164` | `fix(physics)` | Resolve #138 — eliminate post-landing rebound top-out and bounce (`T-03`) | 10 files (`+95/-59`) | Split LSR/HSR rebound envelopes in `src/data/models.ts`; restored strict GRIP2 pogo test; added `0 ms` bigDrop top-out regression; updated docs & `T-03` telemetry table. |
| `6ce8d21` | `fix(physics)` | Resolve #104 — recalibrate coil HBO for full-bike travel | 4 files (`+5/-6`) | Updated `superDeluxeCoil` RC2T HBO coefficients (`[1000, 12000, 40000, 100000, 250000]`), tightened full-bike HBO test, updated docs. |
| `7f15b3e` | `fix(physics)` | Resolve #90 — define rear linkage as generic standard 4-bar enduro design | 6 files (`+21/-19`) | Renamed `referenceFrame` and comments in `frameGeometry.ts`, `oemSpecs.ts`, `models.ts`, and docs. |
| `adee1da` | `fix(e2e)` | Resolve #135 — stabilize remaining CI browser tests without loosening limits | 2 files (`+34/-7`) | Updated `e2e/smoke.spec.ts` and `e2e/probe.ts`; all 13/13 Playwright tests pass (`1.4m`), no `src/` or `src/types/**` changes. |

---

## [2.2.0] — 2026-12-31

**Experimental models on main, switched off.** This version is the merge of `feat/m7-realistic-models` into `main`. The pre-releases `2.2.0-alpha.1` to `2.2.0-alpha.4` below describe each model. The owner chose `2.2.0` as the number for this step.

### Added

- Three buttons in the 3D view, all off by default: "Realistic models" (CAD fork and shocks), "Capra model" and "Horst bike". With all three off, the app draws the same bike as `2.1.5`. Physics and results do not change.

### Known limits

- The models come partly from third-party CAD files whose licences have not been checked, and this repository is public.
- Open issues with the models: [#124](https://github.com/Sp1kyB/suspension-simulator/issues/124) (feet off the pedals), [#130](https://github.com/Sp1kyB/suspension-simulator/issues/130) (the Capra is always a mullet) and [#136](https://github.com/Sp1kyB/suspension-simulator/issues/136) (Capra brake hose and caliper).

### Documentation

- Agent rules, commands and skills now say that a finished app change goes under its own new version, with the version bumped.

### Changed

- `agent/TASKS.md` is now the actions list of all remaining work that is not a bug, rebuilt from the plans and audits. Finished milestone tables were removed (they remain in git history).
- Eleven feature and check requests (#82, #105, #106, #125 to #128, #131 to #134) moved from GitHub Issues to the actions list. The issue tracker now holds bugs only.
- Agent rules: check the actions list before building a feature, mark the row in progress, and delete it when done.

### Commit-by-Commit Log

| Short SHA | Type | Summary | Files Touched / Stats | Details |
| :--- | :--- | :--- | :--- | :--- |
| `ff472fa` | `merge` | Merge `feat/m7-realistic-models` into `main` | | Keeps `main`'s version history. |
| `08cc678` | `chore(release)` | Number the merge `2.2.0` | 8 files (`+17/-17`) | Owner request. |
| `1307fb8` | `merge` | PR #140 | | This commit is `v2.2.0`. |

---

## [2.2.0-alpha.4] — 2026-12-31

**Horst-link bike model (experimental).** Commit `9ba6355`. Pull requests: [#123](https://github.com/Sp1kyB/suspension-simulator/pull/123).

**Old number:** New number. This step had no version before.

### Added

- A "Horst bike (experimental)" button in the 3D view, off by default (`M7-06`), with its source in `scripts/horst-cad/`.

### Known limits

- The frame shape is an estimate. It has no pedals, the chain stretches slightly and the wheels do not spin.

### Commit-by-Commit Log

| Short SHA | Type | Summary | Files Touched / Stats | Details |
| :--- | :--- | :--- | :--- | :--- |
| `886583d` | `feat(M7-06)` | Add experimental Horst-link bike model switch | 14 files (`+871/-215`) | |
| `371406c` | `merge` | Merge main, keeping the experimental models | No file changes | |
| `606a10f` | `docs(M7)` | Record the Horst bike model | 5 files (`+25/-11`) | |
| `119bc38` | `merge` | Merge feat/m7-realistic-models (#122) into the Horst bike branch | 13 files (`+471/-68`) | |
| `9ba6355` | `merge` | Merge pull request #123 from Sp1kyB/claude/project-thread-su6ffh | 19 files (`+895/-223`) | |

---

## [2.2.0-alpha.3] — 2026-12-31

**CAD fork and shocks fitted to the Capra (experimental).** Commit `0c54d7a`. Pull requests: [#122](https://github.com/Sp1kyB/suspension-simulator/pull/122).

**Old number:** New number. This step had no version before.

### Changed

- The Capra wears the CAD Fox 38 fork and the fitted CAD shock, and the front brake hose ends at the fork crown.

### Commit-by-Commit Log

| Short SHA | Type | Summary | Files Touched / Stats | Details |
| :--- | :--- | :--- | :--- | :--- |
| `5c1c5b0` | `feat(M7)` | Fit the CAD fork and shocks to the Capra model | 11 files (`+465/-64`) | |
| `0c54d7a` | `merge` | Merge pull request #122 from Sp1kyB/claude/project-thread-b5n90g | 11 files (`+465/-64`) | |

---

## [2.2.0-alpha.2] — 2026-12-31

**Capra model (experimental).** Commit `c0d053c`. Pull requests: [#120](https://github.com/Sp1kyB/suspension-simulator/pull/120).

**Old number:** Was `2.2.1-alpha.1`, which was never released.

### Added

- A "Capra model (experimental)" button in the 3D view, off by default (`M7-05`), with its CAD source.

### Changed

- Brings in the rebound retune from `2.1.4`.

### Known limits

- The Capra's shapes are estimates from photos, and it is always a mullet.

### Commit-by-Commit Log

| Short SHA | Type | Summary | Files Touched / Stats | Details |
| :--- | :--- | :--- | :--- | :--- |
| `18cd58a` | `merge` | Merge `main` into the experimental branch | 11 files (`+174/-71`) | Entered `main` with #120. |
| `fb597da` | `feat(M7-05)` | Experimental Capra model switch | 16 files (`+1664/-283`) | Later removed from `main`. |
| `c0d053c` | `chore(release)` | `2.2.1-alpha.1` notes and handoff | 7 files (`+47/-15`) | Later reverted. |

---

## [2.2.0-alpha.1] — 2026-12-31

**CAD fork and shocks (experimental).** Commit `b73c1ef`. Pull requests: [#119](https://github.com/Sp1kyB/suspension-simulator/pull/119).

**Old number:** Number and commit unchanged. A pre-release, later moved off `main`.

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

## [2.1.5] — 2026-12-31

**Coil spring stays visible, experimental models off main.** This version is the merge commit of pull request #137. Pull requests: [#120](https://github.com/Sp1kyB/suspension-simulator/pull/120), [#121](https://github.com/Sp1kyB/suspension-simulator/pull/121), [#129](https://github.com/Sp1kyB/suspension-simulator/pull/129), [#137](https://github.com/Sp1kyB/suspension-simulator/pull/137).

**Old number:** New number. It is the rest of the planned `2.2.0`, which was never released.

### Fixed

- The coil spring no longer disappears when the camera is close ([#117](https://github.com/Sp1kyB/suspension-simulator/issues/117)).
- The Trail Run browser test samples past the flat stretch where the trail loops.

### Removed

- The experimental CAD fork and shock models and the Capra bike model moved off `main` to `feat/m7-realistic-models`.

### Changed

- Version numbers split into smaller steps: every finished app change has its own number and release. See [the versioning policy](./docs/VERSIONING.md).

### Documentation

- Logged [#124](https://github.com/Sp1kyB/suspension-simulator/issues/124), [#125](https://github.com/Sp1kyB/suspension-simulator/issues/125), [#126](https://github.com/Sp1kyB/suspension-simulator/issues/126), [#127](https://github.com/Sp1kyB/suspension-simulator/issues/127), [#128](https://github.com/Sp1kyB/suspension-simulator/issues/128): pedal placement, wheel rotation, model tuning, sag O-rings and saddle height. Added the `experimental` label.
- Logged [#130](https://github.com/Sp1kyB/suspension-simulator/issues/130), [#131](https://github.com/Sp1kyB/suspension-simulator/issues/131), [#132](https://github.com/Sp1kyB/suspension-simulator/issues/132), [#133](https://github.com/Sp1kyB/suspension-simulator/issues/133), [#134](https://github.com/Sp1kyB/suspension-simulator/issues/134): wheel sizes, ground and terrain.
- Logged [#135](https://github.com/Sp1kyB/suspension-simulator/issues/135), [#136](https://github.com/Sp1kyB/suspension-simulator/issues/136), [#138](https://github.com/Sp1kyB/suspension-simulator/issues/138): slow-runner test timeouts, Capra brake hose, and rebound that seems too bouncy.
- Reviewed the priority of every open issue and grouped them into batches in the [issue tracker](./docs/audits/ISSUE_TRACKER.md#batches).
- Brought the changelog, task board, tracker, handoff log and README up to date.

### Known issues

- Rebound may feel too bouncy ([#138](https://github.com/Sp1kyB/suspension-simulator/issues/138)). The lighter rebound damping of `2.1.4` is the likely cause; this has not been tested.

### Commit-by-Commit Log

| Short SHA | Type | Summary | Files Touched / Stats | Details |
| :--- | :--- | :--- | :--- | :--- |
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
| `8deb793` | `docs(records)` | Bring changelog, trackers and handoff up to date | 5 files (`+101/-20`) | Docs only. |
| `5efc927` | `chore(release)` | `2.2.0` version, changelog and versioning table | 6 files (`+52/-23`) | Version later renumbered. |
| `7e3efcd` | `docs(tracker)` | Log #138 and batch the open issues | 4 files (`+56/-19`) | Docs only. |
| `030bf4b` | `chore(release)` | Split the version history, set `2.1.5` | 14 files (`+895/-352`) | |
| `b804ee2` | `docs(governance)` | Point agent commands and skills at the release rule | 9 files (`+13/-9`) | Docs only. |
| `19cb4b2` | `docs(tasks)` | Rebuild the actions list and add the task list rules | 13 files (`+158/-157`) | Docs only. |
| `2d806ca` | `merge` | PR #137 | | This commit is `v2.1.5`. |
| `4b339bb` | `chore` | Initial repository setup | 2 files (`+47`) | Added `.gitignore` (+44) and `README.md` (+3). |
| `cb1820c` | `docs` | Add project spec, blueprint, ADRs, and risk register | 4 files (`+802/-2`) | Added `Plan.md` (+96), `docs/DECISIONS_AND_RISKS.md` (+75), `implementation_plan.md` (+594), and expanded `README.md` (+37/-2). |
| `119caad` | `docs` | Add Claude + Antigravity multi-agent governance, task board, and workflow playbook | 6 files (`+166`) | Added `AGENTS.md` (+23), `CLAUDE.md` (+3), `HANDOFF.md` (+9), `TASKS.md` (+52), `docs/WORKFLOW.md` (+75), and updated `README.md` (+4). |
| `10ece73` | `merge` | Merge PR #1 from `Sp1kyB/docs/stake-1-architecture-and-plan` | 9 files (`+968/-2`) | Merged Stake 1 project specification, engineering blueprint, ADRs, and risk register. |
| `089d190` | `docs` | Expand README to showcase physics model, architecture, OEM specs, and verification gates | 1 file (`+108/-26`) | Reworked `README.md` to highlight the physics model, architecture, OEM specs, and verification gates. |
| `f98e333` | `feat(M1-01)` | Scaffold Vite 6 + React 19 + R3F v9 + uPlot + Zustand v5 + Vitest 3 workspace | 7 files (`+3140`) | Added `index.html` (+12), `package-lock.json` (+3027), `package.json` (+31), `src/App.tsx` (+22), `src/main.tsx` (+14), `tsconfig.json` (+21), and `vite.config.ts` (+13). |
| `51afa59` | `feat(M1-02)` | Freeze shared TS contracts, 2-DOF/4-DOF ports, SoA `TelemetrySlab`, Worker RPC & OEM model configs | 5 files (`+891`) | Added `src/data/models.ts` (+354), `src/types/contracts.ts` (+128), `src/types/suspension.ts` (+210), `src/types/telemetry.ts` (+148), and `src/types/terrain.ts` (+51). |

---

## [2.1.4] — 2026-12-31

**Lighter rebound damping.** Commit `b6ffd9d`. Pull requests: [#108](https://github.com/Sp1kyB/suspension-simulator/pull/108), [#109](https://github.com/Sp1kyB/suspension-simulator/pull/109), [#110](https://github.com/Sp1kyB/suspension-simulator/pull/110), [#111](https://github.com/Sp1kyB/suspension-simulator/pull/111), [#115](https://github.com/Sp1kyB/suspension-simulator/pull/115), [#118](https://github.com/Sp1kyB/suspension-simulator/pull/118), [#119](https://github.com/Sp1kyB/suspension-simulator/pull/119).

**Old number:** New number. It was part of the planned `2.2.0`, which was never released. It also holds the documents-only changes of the old `2.1.1`. This commit still contains the experimental CAD models, switched off.

### Changed

- Rebound damping is lighter so shaft speeds match measured ride data: Fox 38 at 0.6 of the old values, Float X2 at 0.7 and Super Deluxe Coil at about 0.77 ([#112](https://github.com/Sp1kyB/suspension-simulator/issues/112), [#113](https://github.com/Sp1kyB/suspension-simulator/issues/113)).
- Three physics test definitions updated with the owner's approval. Golden values re-pinned with unchanged tolerances.

### Documentation

- Shared agent rules, skills, commands and subagents for Claude and Antigravity.
- Real ride data review with sources and a fix plan ([report](./docs/audits/telemetry-review-v2.1.1.md)); logged [#112](https://github.com/Sp1kyB/suspension-simulator/issues/112), [#113](https://github.com/Sp1kyB/suspension-simulator/issues/113), [#114](https://github.com/Sp1kyB/suspension-simulator/issues/114).
- Pull request template and release history tidied.

### Commit-by-Commit Log

| Short SHA | Type | Summary | Files Touched / Stats | Details |
| :--- | :--- | :--- | :--- | :--- |
| `73e1740` | `chore(release)` | v2.1.0 version, changelog per pull request and PR template | 7 files (`+79/-18`) | Set `2.1.0`, linked every pull request and added the template. |
| `fcfbc1a` | `merge` | Merge PR #108 from `Sp1kyB/claude/project-thread-pw16wr` | 7 files (`+79/-18`) | Merged the release paperwork. This commit is `v2.1.0`. |
| `e282ac3` | `docs(changelog)` | Give each bug-fix wave its own version (#109) | 4 files (`+243/-109`) | Split the release history into separate versions. |
| `8db7fde` | `docs(governance)` | Squash merge of PR #110 into `main` | 22 files (`+738/-174`) | The governance rules and `2.1.1`. |
| `3957cd2` | `merge` | PR #111 squash merge | No file changes | Its changes were already in #110. |
| `c93f03c` | `docs(audit)` | Real ride data review and fix plan (#115) | 5 files (`+178/-6`) | Logged #112 to #114. This commit is `v2.1.1`. |
| `b6ffd9d` | `fix(physics)` | Match rebound shaft speed to real ride data (#118) | 11 files (`+174/-71`) | Resolves #112 and #113. |
| `21c20f3` | `docs(governance)` | Formalize Antigravity and Claude rules, skills and commands | 22 files (`+721/-161`) | Added shared agent rules, skills, commands and subagents, and set `2.1.1`. |
| `e68450e` | `chore` | Merge latest `main` into PR #110 | Merge commit | Kept the new release history and moved its notes under `2.1.1`. |

---

## [2.1.3] — 2026-12-31

**Faster trail solving.** Commit `e51a183`. Pull requests: [#107](https://github.com/Sp1kyB/suspension-simulator/pull/107).

**Old number:** New number. It was part of the old `2.1.0`.

### Changed

- A warm 12 s full-bike solve is about a quarter faster ([#105](https://github.com/Sp1kyB/suspension-simulator/issues/105)).
- GRIP2 low-speed compression dive test limit lowered from `5` to `4.4` points, with the owner's approval.

### Commit-by-Commit Log

| Short SHA | Type | Summary | Files Touched / Stats | Details |
| :--- | :--- | :--- | :--- | :--- |
| `91bba19` | `test(damper)` | Lower the GRIP2 dive limit to 4.5 (#96) | 2 files (`+5/-3`) | Approved by the owner. |
| `559b3c2` | `perf(physics)` | Speed up the full-bike trail solve (#105) | 10 files (`+347/-258`) | No intended change in results. |
| `4c05d41` | `docs(tracker)` | Log the #105 commit | 1 file (`+1/-1`) | Updated the tracker. |
| `96961b2` | `test(damper)` | Lower the GRIP2 dive limit to 4.4 (#96) | 3 files (`+6/-5`) | Approved by the owner. |
| `e51a183` | `merge` | Merge PR #107 from `Sp1kyB/fix/audit-remediation` | 30 files (`+1876/-515`) | Merged the terrain, braking, friction and speed changes into `main`. |

---

## [2.1.2] — 2026-12-31

**Fork bushing friction.** Commit `223241d`. Pull requests: [#107](https://github.com/Sp1kyB/suspension-simulator/pull/107).

**Old number:** New number. It was part of the old `2.1.0`.

### Changed

- Fork bushing friction is loaded through the fork's overhang, about `45 N` at rest ([#96](https://github.com/Sp1kyB/suspension-simulator/issues/96)).
- Braking-bump packing test limit lowered from `5` to `4`, with the owner's approval.

### Commit-by-Commit Log

| Short SHA | Type | Summary | Files Touched / Stats | Details |
| :--- | :--- | :--- | :--- | :--- |
| `189e230` | `test(terrain)` | Lower the braking-bump packing limit to 4 (#92) | 2 files (`+5/-3`) | Approved by the owner. |
| `223241d` | `fix(physics)` | Load the fork bushings through their overhang (#96) | 13 files (`+121/-63`) | Added bushing drag at rest. |

---

## [2.1.1] — 2026-12-31

**Braking forces at the tyres.** Commit `16c6d01`. Pull requests: [#107](https://github.com/Sp1kyB/suspension-simulator/pull/107).

**Old number:** New number. It was part of the old `2.1.0`. The name `2.1.1` used to mean a documents-only release (agent rules), which now has no number of its own.

### Changed

- Braking acts at the tyre contact patches in the full bike, with anti-rise and the front brake's pull along the fork ([#91](https://github.com/Sp1kyB/suspension-simulator/issues/91), braking only).

### Commit-by-Commit Log

| Short SHA | Type | Summary | Files Touched / Stats | Details |
| :--- | :--- | :--- | :--- | :--- |
| `16c6d01` | `fix(physics)` | Put brake forces at the contact patches (#91) | 13 files (`+522/-38`) | Full bike only. Pedalling forces are solved but no course uses them yet. |

---

## [2.1.0] — 2026-12-31

**Wheels follow real step edges.** Commit `2b1f4f4`. Pull requests: [#102](https://github.com/Sp1kyB/suspension-simulator/pull/102), [#107](https://github.com/Sp1kyB/suspension-simulator/pull/107).

**Old number:** New number. It was part of the old `2.1.0`. The name `2.1.0` now means this smaller step.

### Changed

- Square edges and braking bumps are true shapes, and each wheel follows the path a rigid wheel would ([#92](https://github.com/Sp1kyB/suspension-simulator/issues/92)).

### Fixed

- The full-bike worker test no longer fails on a slow CI runner.

### Documentation

- The issue tracker lists every GitHub issue.

### Commit-by-Commit Log

| Short SHA | Type | Summary | Files Touched / Stats | Details |
| :--- | :--- | :--- | :--- | :--- |
| `3943c70` | `test(M6-05)` | Stop the full-bike worker test failing on a slow CI runner | 1 file (`+4/-3`) | Test only. |
| `a80e3d6` | `merge` | Merge PR #102 from `Sp1kyB/claude/project-thread-vg9vq5` | 1 file (`+4/-3`) | Merged the test fix into `main`. |
| `321505f` | `docs(tracker)` | Add every GitHub issue to the issue tracker | 1 file (`+570/-88`) | Rebuilt `docs/audits/ISSUE_TRACKER.md`. |
| `c7d33ea` | `docs(tracker)` | Mark #83, #84, #88 and #89 resolved | 1 file (`+9/-8`) | Updated the tracker. |
| `2b1f4f4` | `fix(terrain)` | Follow a rigid wheel's path over true steps (#92) | 16 files (`+399/-157`) | Added `axlePath.ts` and reshaped square edges and braking bumps. |

---

## [2.0.0] — 2026-12-31

**Full bike, rider and terrain floor.** Commit `e419cdc`. Pull requests: [#101](https://github.com/Sp1kyB/suspension-simulator/pull/101).

**Old number:** Number and commit unchanged.

### Added

- Terrain floor and rider figure in Full Bike view.
- Golden tests for the full bike on all five courses.

### Known issues

- A 12 s full-bike run takes about 135 ms in the browser, over the 100 ms target.
- The coil hydraulic bottom-out dial has almost no effect.
- The rider values are estimates.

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

**Full-bike solver in the app.** Commit `de1f9ef`. Pull requests: [#101](https://github.com/Sp1kyB/suspension-simulator/pull/101).

**Old number:** Number and commit unchanged. A pre-release.

### Added

- Both ends always move ([#88](https://github.com/Sp1kyB/suspension-simulator/issues/88)), with a rider on springy legs and arms ([#89](https://github.com/Sp1kyB/suspension-simulator/issues/89)).
- Full-bike Drop Test, and pinned baselines that keep both ends.

### Changed

- Stock bikes use less travel, because the rider absorbs hits. Results are not comparable with earlier versions.

### Commit-by-Commit Log

| Short SHA | Type | Summary | Files Touched / Stats | Details |
| :--- | :--- | :--- | :--- | :--- |
| `33a987b` | `feat(M6-04)` | Run the Live Drop Test on the full bike | 3 files (`+300/-21`) | Added `FullBikeLiveStepper` and its tests. |
| `ba518bc` | `feat(M6-05)` | Worker messages for full-bike runs and live drops | 3 files (`+368/-30`) | Added the both-ends requests and replies to the worker and its client. |
| `db2ffab` | `fix(M6-04)` | Leave the solver state untouched when a live setup is patched | 1 file (`+3/-26`) | Removed a re-basing step that moved the bike. |
| `de1f9ef` | `feat(M6-06)` | Selecting a component changes only the graphs, dials and cards | 15 files (`+1073/-150`) | The app now runs the full bike in Trail Run and Drop Test. |

---

## [2.0.0-alpha.1] — 2026-12-30

**Full-bike solver.** Commit `6abfeda`. Pull requests: [#99](https://github.com/Sp1kyB/suspension-simulator/pull/99), [#100](https://github.com/Sp1kyB/suspension-simulator/pull/100).

**Old number:** Number and commit unchanged. A pre-release.

### Added

- Contracts for both ends of the bike in `src/types/**` (owner approved).
- Full-bike solver with rear terrain delay and a sprung rider body (`M6-01` to `M6-03`).

### Fixed

- A lint error in `FullBikeSolver`.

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

## [1.0.16] — 2026-12-30

**GRIP2 clicks and Float X2 labels.** Commit `201d3f9`. Pull requests: [#99](https://github.com/Sp1kyB/suspension-simulator/pull/99).

**Old number:** Was the old `1.3.0`.

### Changed

- Fox 38 GRIP2 base rebound at 75 kg is now LSR `6`, HSR `5` clicks out ([#87](https://github.com/Sp1kyB/suspension-simulator/issues/87)). Stock damping is unchanged.
- The Float X2 baseline pressure and click range are relabelled as estimates ([#95](https://github.com/Sp1kyB/suspension-simulator/issues/95)).

### Verified

- Lint, typecheck, build, 269 unit tests and 8 browser tests.

### Commit-by-Commit Log

| Short SHA | Type | Summary | Files Touched / Stats | Details |
| :--- | :--- | :--- | :--- | :--- |
| `2f178cf` | `fix(data)` | GRIP2 rebound clicks and X2 verification tags (#87, #95) | 11 files (`+53/-26`) | Matched Fox's manual and relabelled two Float X2 values. |
| `201d3f9` | `docs(handoff)` | Record the commit for #87 and #95 | 1 file (`+1/-1`) | Added the commit hash. |

---

## [1.0.15] — 2026-12-30

**Spring physics.** Commit `8243d9d`. Pull requests: [#99](https://github.com/Sp1kyB/suspension-simulator/pull/99).

**Old number:** Was the old `1.2.0`.

### Changed

- Air springs use a dynamic exponent of `1.3` instead of `1.2` ([#93](https://github.com/Sp1kyB/suspension-simulator/issues/93)).
- Fox 38 base air volume raised from `182` to `195 cc` ([#97](https://github.com/Sp1kyB/suspension-simulator/issues/97)).
- The coil shock includes the push of its gas reservoir, about `108 N` ([#94](https://github.com/Sp1kyB/suspension-simulator/issues/94)).
- Stock sag at 75 kg: Fox 38 `20.0%`, Super Deluxe Coil `27.8%`, Float X2 unchanged at `29.6%`.

### Commit-by-Commit Log

| Short SHA | Type | Summary | Files Touched / Stats | Details |
| :--- | :--- | :--- | :--- | :--- |
| `bebdd08` | `docs(handoff)` | Record #47, #80, #81 and the research | 2 files (`+14/-6`) | Updated the handoff log and changelog. |
| `8243d9d` | `fix(physics)` | Air exponent, fork volume and coil gas force (#93, #94, #97) | 14 files (`+158/-63`) | Changed three spring estimates and the tests and docs that depend on them. |

---

## [1.0.14] — 2026-12-30

**Test fix, Fox 38 name and licence.** Commit `566fe67`. Pull requests: [#85](https://github.com/Sp1kyB/suspension-simulator/pull/85), [#86](https://github.com/Sp1kyB/suspension-simulator/pull/86), [#98](https://github.com/Sp1kyB/suspension-simulator/pull/98), [#99](https://github.com/Sp1kyB/suspension-simulator/pull/99).

**Old number:** Was the old `1.1.1`, which was released two commits later at `bebdd08`.

### Added

- `LICENSE`: all rights reserved ([#81](https://github.com/Sp1kyB/suspension-simulator/issues/81)).
- Golden tests that closing low-speed compression cuts dive ([#47](https://github.com/Sp1kyB/suspension-simulator/issues/47)).
- Physics and maths review of this code (then called `v1.1.0`), and the Milestone 7 plan.

### Changed

- Documents name the Fox 38 as the Factory trim ([#80](https://github.com/Sp1kyB/suspension-simulator/issues/80)).
- Audit reports moved to `docs/audits/` and plans to `docs/plan/`.

### Fixed

- Documents corrected against the code, and a missing page icon that failed the smoke tests.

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

---

## [1.0.13] — 2026-12-30

**Audit fixes: 3D detail, forces and lint.** Commit `afd7225`. Pull requests: [#9](https://github.com/Sp1kyB/suspension-simulator/pull/9).

**Old number:** This commit was released as the old `1.1.0`, which covered `1.0.12` and `1.0.13`.

### Added

- `npm run lint` and a Node version requirement ([ISS-072](https://github.com/Sp1kyB/suspension-simulator/issues/81), partial).
- Fox 38 rebound dials, air token markers, Float X2 dial pointers and out-of-range chart markers ([ISS-045](https://github.com/Sp1kyB/suspension-simulator/issues/54), [ISS-046](https://github.com/Sp1kyB/suspension-simulator/issues/55), [ISS-065](https://github.com/Sp1kyB/suspension-simulator/issues/74)).

### Fixed

- Small force steps in the spring and tyre models, self-intersections, chart labels, the wide-screen sidebar and damping documentation ([ISS-059](https://github.com/Sp1kyB/suspension-simulator/issues/68), [ISS-060](https://github.com/Sp1kyB/suspension-simulator/issues/69), [ISS-061](https://github.com/Sp1kyB/suspension-simulator/issues/70), [ISS-062](https://github.com/Sp1kyB/suspension-simulator/issues/71), [ISS-063](https://github.com/Sp1kyB/suspension-simulator/issues/72), [ISS-064](https://github.com/Sp1kyB/suspension-simulator/issues/73), [ISS-066](https://github.com/Sp1kyB/suspension-simulator/issues/75), [ISS-067](https://github.com/Sp1kyB/suspension-simulator/issues/76), [ISS-068](https://github.com/Sp1kyB/suspension-simulator/issues/77)).

### Known issues

- Closing low-speed compression still adds slightly to berm dive for 95-115 kg riders.
- The Fox 38 stops about 5 mm short of full extension in the air.
- 60 fps on real GPU hardware is not verified.

### Commit-by-Commit Log

| Short SHA | Type | Summary | Files Touched / Stats | Details |
| :--- | :--- | :--- | :--- | :--- |
| `f8219c6` | `merge` | Merge pull request #8 from Sp1kyB/fix/audit-remediation | 11 files (`+1715/-996`) | Merged the tracker import and the first fix batch (`090f288`) into `main`. |
| `d2a2511` | `fix(WS-K)` | Resolve ISS-045, ISS-046, ISS-059, ISS-060, ISS-061, ISS-062, ISS-063, ISS-064, ISS-065, ISS-066, ISS-067, ISS-068 | 21 files (`+829/-78`) | 3D detail and clearance, chart markers and labels, smooth air-spring and tyre force transitions, damping-ratio documentation, and wide-screen sidebar layout. |
| `6c4ec0f` | `docs(tracker)` | Mark ISS-045, ISS-046, ISS-059, ISS-060, ISS-061, ISS-062, ISS-063, ISS-064, ISS-065, ISS-066, ISS-067, ISS-068 resolved (d2a2511) | 2 files (`+33/-32`) | Updated issue statuses and the handoff log for `d2a2511`. |
| `9ad3a71` | `chore(WS-K)` | Add lint script and engines, drop --passWithNoTests (ISS-072, LICENSE pending) | 4 files (`+1307/-64`) | Added ESLint and `npm run lint` (also in CI), a Node `engines` range, and made an empty test run fail. |
| `9aeecbe` | `docs(tracker)` | Record ISS-072 partial fix and final handoff | 2 files (`+10/-8`) | Recorded that only `LICENSE` remains on ISS-072 and wrote the handoff entry. |
| `afd7225` | `merge` | Merge pull request #9 from Sp1kyB/fix/audit-remediation | 83 files (`+8028/-2076`) | Merged the remaining audit fixes into `main`. This commit is `v1.1.0`. |

---

## [1.0.12] — 2026-12-30

**Audit fixes: live performance and bundle.** Commit `e0ff963`. Pull requests: [#9](https://github.com/Sp1kyB/suspension-simulator/pull/9).

**Old number:** New number. It was part of the old `1.1.0`.

### Changed

- The bundle is split into chunks under 500 kB ([ISS-069](https://github.com/Sp1kyB/suspension-simulator/issues/78)).

### Fixed

- Heavy memory traffic and redraws during live streaming ([ISS-040](https://github.com/Sp1kyB/suspension-simulator/issues/49), [ISS-041](https://github.com/Sp1kyB/suspension-simulator/issues/50)).

### Commit-by-Commit Log

| Short SHA | Type | Summary | Files Touched / Stats | Details |
| :--- | :--- | :--- | :--- | :--- |
| `8adf8da` | `fix(WS-J)` | Resolve ISS-040, ISS-041, ISS-069 | 11 files (`+617/-139`) | Live trace uses a ring buffer and small delta messages (8.9 MB/s to 28 kB/s), trace redraws are throttled, and the bundle is split into chunks under 500 kB. |
| `e0ff963` | `docs(tracker)` | Mark ISS-040, ISS-041, ISS-069 resolved (8adf8da) | 2 files (`+13/-12`) | Updated issue statuses and the handoff log for `8adf8da`. |

---

## [1.0.11] — 2026-12-30

**Audit fixes: CI and documents.** Commit `3875bd7`. Pull requests: [#9](https://github.com/Sp1kyB/suspension-simulator/pull/9).

**Old number:** This commit was released as the old `1.0.2`, which covered `1.0.8` to `1.0.11`.

### Added

- CI workflow for lint, typecheck, tests, build and smoke tests ([ISS-056](https://github.com/Sp1kyB/suspension-simulator/issues/65)).

### Changed

- Vitest 5, which needs Node 22.12+ ([ISS-057](https://github.com/Sp1kyB/suspension-simulator/issues/66)).

### Fixed

- Stale documentation ([ISS-055](https://github.com/Sp1kyB/suspension-simulator/issues/64), [ISS-070](https://github.com/Sp1kyB/suspension-simulator/issues/79)).

### Commit-by-Commit Log

| Short SHA | Type | Summary | Files Touched / Stats | Details |
| :--- | :--- | :--- | :--- | :--- |
| `6da913f` | `fix(WS-I)` | Resolve ISS-055, ISS-056, ISS-057, ISS-070 | 9 files (`+155/-361`) | Added the CI workflow, moved to Vitest 5 (npm audit findings from 3 to 0), and synced stale docs. |
| `3875bd7` | `docs(tracker)` | Mark ISS-055, ISS-056, ISS-057, ISS-070 resolved (6da913f) | 2 files (`+15/-14`) | Updated issue statuses and the handoff log for `6da913f`. |

---

## [1.0.10] — 2026-12-30

**Audit fixes: shaker, edges and tests.** Commit `d9d3235`. Pull requests: [#9](https://github.com/Sp1kyB/suspension-simulator/pull/9).

**Old number:** New number. It was part of the old `1.0.2`.

### Changed

- Square edges are rounded by wheel roll-over ([ISS-036](https://github.com/Sp1kyB/suspension-simulator/issues/45)).
- Float X2 closed low-speed compression is firmer, fixed at 75 kg only ([ISS-038](https://github.com/Sp1kyB/suspension-simulator/issues/47), partial).

### Fixed

- Shaker frequency jumps, silent replacement of invalid accelerations, static sag ignoring maximum stroke and loose tests ([ISS-032](https://github.com/Sp1kyB/suspension-simulator/issues/41), [ISS-039](https://github.com/Sp1kyB/suspension-simulator/issues/48), [ISS-048](https://github.com/Sp1kyB/suspension-simulator/issues/57), [ISS-049](https://github.com/Sp1kyB/suspension-simulator/issues/58), [ISS-050](https://github.com/Sp1kyB/suspension-simulator/issues/59), [ISS-051](https://github.com/Sp1kyB/suspension-simulator/issues/60), [ISS-052](https://github.com/Sp1kyB/suspension-simulator/issues/61), [ISS-058](https://github.com/Sp1kyB/suspension-simulator/issues/67)).

### Commit-by-Commit Log

| Short SHA | Type | Summary | Files Touched / Stats | Details |
| :--- | :--- | :--- | :--- | :--- |
| `bbcecf7` | `fix(WS-H)` | Resolve ISS-032, ISS-036, ISS-039, ISS-048, ISS-049, ISS-050, ISS-051, ISS-052, ISS-058 | 16 files (`+490/-189`) | Continuous shaker phase, rounded square edges, firmer Float X2 closed LSC, strict non-finite checks, and tighter golden, energy and tolerance tests. ISS-038 is fixed at 75 kg only and stays open. |
| `d9d3235` | `docs(tracker)` | Mark ISS-032, ISS-036, ISS-039, ISS-048, ISS-049, ISS-050, ISS-051, ISS-052, ISS-058 resolved (bbcecf7) | 2 files (`+27/-26`) | Updated issue statuses and the handoff log for `bbcecf7`. |

---

## [1.0.9] — 2026-12-30

**Audit fixes: camera and passive end.** Commit `8ca0fdd`. Pull requests: [#9](https://github.com/Sp1kyB/suspension-simulator/pull/9).

**Old number:** New number. It was part of the old `1.0.2`.

### Fixed

- Camera framing, and the passive end ignoring your setup ([ISS-030](https://github.com/Sp1kyB/suspension-simulator/issues/39), [ISS-031](https://github.com/Sp1kyB/suspension-simulator/issues/40), [ISS-047](https://github.com/Sp1kyB/suspension-simulator/issues/56)).

### Commit-by-Commit Log

| Short SHA | Type | Summary | Files Touched / Stats | Details |
| :--- | :--- | :--- | :--- | :--- |
| `e3de4b4` | `fix(WS-G)` | Resolve ISS-030, ISS-031, ISS-047 | 7 files (`+483/-83`) | Camera fits the model and window shape, the frame is lighter in colour, and the passive end uses your stored tuning. |
| `8ca0fdd` | `docs(tracker)` | Mark ISS-030, ISS-031, ISS-047 resolved (e3de4b4) | 2 files (`+13/-12`) | Updated issue statuses and the handoff log for `e3de4b4`. |

---

## [1.0.8] — 2026-12-30

**Audit fixes: live state and accessibility.** Commit `ede63e1`. Pull requests: [#9](https://github.com/Sp1kyB/suspension-simulator/pull/9).

**Old number:** New number. It was part of the old `1.0.2`.

### Added

- Screen-reader labels, pressed states, keyboard focus and a fallback when the 3D view fails ([ISS-043](https://github.com/Sp1kyB/suspension-simulator/issues/52), [ISS-044](https://github.com/Sp1kyB/suspension-simulator/issues/53)).

### Fixed

- Late results overwriting Live mode, a frozen ghost dot, summary colours and the sag line ([ISS-029](https://github.com/Sp1kyB/suspension-simulator/issues/38), [ISS-033](https://github.com/Sp1kyB/suspension-simulator/issues/42), [ISS-034](https://github.com/Sp1kyB/suspension-simulator/issues/43), [ISS-035](https://github.com/Sp1kyB/suspension-simulator/issues/44)).

### Commit-by-Commit Log

| Short SHA | Type | Summary | Files Touched / Stats | Details |
| :--- | :--- | :--- | :--- | :--- |
| `5a59d69` | `fix(WS-F)` | Resolve ISS-029, ISS-033, ISS-034, ISS-035, ISS-043, ISS-044 | 15 files (`+519/-45`) | Late replies cannot overwrite Live state, the ghost dot hides in Live, KPI colours follow targets, the sag line redraws, and a 3D error fallback and accessibility labels were added. |
| `ede63e1` | `docs(tracker)` | Mark ISS-029, ISS-033, ISS-034, ISS-035, ISS-043, ISS-044 resolved (5a59d69) | 2 files (`+19/-18`) | Updated issue statuses and the handoff log for `5a59d69`. |

---

## [1.0.7] — 2026-12-30

**Audit fixes: stability and browser tests.** Commit `81d0e90`. Pull requests: [#9](https://github.com/Sp1kyB/suspension-simulator/pull/9).

**Old number:** This commit was released as the old `1.0.1`, which covered `1.0.1` to `1.0.7`.

### Added

- Full Gate 1 stability matrix of 1,536 drops ([ISS-027](https://github.com/Sp1kyB/suspension-simulator/issues/36)) and Playwright smoke tests ([ISS-028](https://github.com/Sp1kyB/suspension-simulator/issues/37)). Tests and documents only.

### Fixed

- Unsupported README claims ([ISS-053](https://github.com/Sp1kyB/suspension-simulator/issues/62)).

### Commit-by-Commit Log

| Short SHA | Type | Summary | Files Touched / Stats | Details |
| :--- | :--- | :--- | :--- | :--- |
| `326b577` | `fix(1G)` | Resolve ISS-027, ISS-028, ISS-053 | 11 files (`+761/-205`) | Full 1,536-drop Gate 1 matrix, 8 Playwright smoke tests on the real app, and corrected README claims. |
| `81d0e90` | `docs(tracker)` | Mark ISS-027, ISS-028, ISS-053 resolved (326b577) | 2 files (`+13/-12`) | Updated issue statuses and the handoff log for `326b577`. |

---

## [1.0.6] — 2026-12-30

**Audit fixes: layout and 3D.** Commit `ab77dd2`. Pull requests: [#9](https://github.com/Sp1kyB/suspension-simulator/pull/9).

**Old number:** New number. It was part of the old `1.0.1`.

### Fixed

- Layout overflow at 1280x800 and 1440x900, Fox 38 crown orientation, bike grounding and pitch ([ISS-016](https://github.com/Sp1kyB/suspension-simulator/issues/25), [ISS-017](https://github.com/Sp1kyB/suspension-simulator/issues/26), [ISS-018](https://github.com/Sp1kyB/suspension-simulator/issues/27), [ISS-019](https://github.com/Sp1kyB/suspension-simulator/issues/28)).

### Commit-by-Commit Log

| Short SHA | Type | Summary | Files Touched / Stats | Details |
| :--- | :--- | :--- | :--- | :--- |
| `5451e08` | `fix(1F)` | Resolve ISS-016, ISS-017, ISS-018, ISS-019 | 9 files (`+410/-32`) | One-row top bar with no overflow at 1280 and 1440 px, Fox 38 crown turned the right way, and bike height and pitch solved from both axles. |
| `ab77dd2` | `docs(tracker)` | Mark ISS-016, ISS-017, ISS-018, ISS-019 resolved (5451e08) | 2 files (`+15/-14`) | Updated issue statuses and the handoff log for `5451e08`. |

---

## [1.0.5] — 2026-12-30

**Audit fixes: inputs and baselines.** Commit `8d20a73`. Pull requests: [#9](https://github.com/Sp1kyB/suspension-simulator/pull/9).

**Old number:** New number. It was part of the old `1.0.1`.

### Fixed

- Rider weight clamping while typing, Baseline A mixing runs, misleading Live readouts and scrubbing not pausing ([ISS-020](https://github.com/Sp1kyB/suspension-simulator/issues/29), [ISS-021](https://github.com/Sp1kyB/suspension-simulator/issues/30), [ISS-022](https://github.com/Sp1kyB/suspension-simulator/issues/31), [ISS-023](https://github.com/Sp1kyB/suspension-simulator/issues/32), [ISS-026](https://github.com/Sp1kyB/suspension-simulator/issues/35)).

### Commit-by-Commit Log

| Short SHA | Type | Summary | Files Touched / Stats | Details |
| :--- | :--- | :--- | :--- | :--- |
| `54375c5` | `fix(1E)` | Resolve ISS-020, ISS-021, ISS-022, ISS-023, ISS-026 | 12 files (`+489/-71`) | Rider weight commits on blur, Baseline A is a single trail snapshot, bench and Live KPIs show N/A, and scrubbing pauses playback. |
| `8d20a73` | `docs(tracker)` | Mark ISS-020, ISS-021, ISS-022, ISS-023, ISS-026 resolved (54375c5) | 2 files (`+17/-17`) | Updated issue statuses and the handoff log for `54375c5`. |

---

## [1.0.4] — 2026-12-30

**Audit fixes: speed and live mode.** Commit `e2e2005`. Pull requests: [#9](https://github.com/Sp1kyB/suspension-simulator/pull/9).

**Old number:** New number. It was part of the old `1.0.1`.

### Changed

- Trail solves are 20-40% faster ([ISS-015](https://github.com/Sp1kyB/suspension-simulator/issues/24)).

### Fixed

- Summary figures stalling while dragging, Live mode freezing or ignoring edits, and memory churn in the solver ([ISS-007](https://github.com/Sp1kyB/suspension-simulator/issues/16), [ISS-024](https://github.com/Sp1kyB/suspension-simulator/issues/33), [ISS-025](https://github.com/Sp1kyB/suspension-simulator/issues/34), [ISS-042](https://github.com/Sp1kyB/suspension-simulator/issues/51)).

### Commit-by-Commit Log

| Short SHA | Type | Summary | Files Touched / Stats | Details |
| :--- | :--- | :--- | :--- | :--- |
| `249684d` | `fix(1D)` | Resolve ISS-007, ISS-015, ISS-024, ISS-025, ISS-042 | 21 files (`+1086/-532`) | Worker runs one solve at a time and keeps only the newest request, pausing Live keeps the session, crashes recover, and the solver loop is 20-40% faster. |
| `e2e2005` | `docs(tracker)` | Mark ISS-007, ISS-015, ISS-024, ISS-025, ISS-042 resolved (249684d) | 2 files (`+17/-17`) | Updated issue statuses and the handoff log for `249684d`. |

---

## [1.0.3] — 2026-12-30

**Audit fixes: springs, damping and trail.** Commit `cdb3e9f`. Pull requests: [#9](https://github.com/Sp1kyB/suspension-simulator/pull/9).

**Old number:** New number. It was part of the old `1.0.1`.

### Changed

- Air springs are anchored at static sag and rest at the sag shown ([ISS-008](https://github.com/Sp1kyB/suspension-simulator/issues/17), [ISS-009](https://github.com/Sp1kyB/suspension-simulator/issues/18)).
- Peak and RMS g are measured at full solver rate ([ISS-010](https://github.com/Sp1kyB/suspension-simulator/issues/19)).
- Mixed Enduro is defined by distance, so rider speed matters, and its stray ramp is gone ([ISS-011](https://github.com/Sp1kyB/suspension-simulator/issues/20), [ISS-037](https://github.com/Sp1kyB/suspension-simulator/issues/46)).
- Click adjusters pass through the documented base damping values ([ISS-012](https://github.com/Sp1kyB/suspension-simulator/issues/21)).

### Commit-by-Commit Log

| Short SHA | Type | Summary | Files Touched / Stats | Details |
| :--- | :--- | :--- | :--- | :--- |
| `c1e4049` | `fix(1C)` | Resolve ISS-008, ISS-009, ISS-010, ISS-011, ISS-012, ISS-037 | 15 files (`+553/-288`) | Air charge anchored at static sag, peak and RMS g at full solver rate, Mixed Enduro laid out by distance, and Table C base damping honoured. |
| `cdb3e9f` | `docs(tracker)` | Mark ISS-008, ISS-009, ISS-010, ISS-011, ISS-012, ISS-037 resolved (c1e4049) | 2 files (`+19/-19`) | Updated issue statuses and the handoff log for `c1e4049`. |

---

## [1.0.2] — 2026-12-30

**Audit fixes: end stops and coil.** Commit `ae4f2ec`. Pull requests: [#9](https://github.com/Sp1kyB/suspension-simulator/pull/9).

**Old number:** New number. It was part of the old `1.0.1`. The name `1.0.2` used to mean the second audit wave.

### Changed

- End stops retuned and the hidden solid wall replaced with a softer backstop ([ISS-004](https://github.com/Sp1kyB/suspension-simulator/issues/13)).
- Coil hydraulic bottom-out retuned so higher positions have a real effect ([ISS-013](https://github.com/Sp1kyB/suspension-simulator/issues/22)).

### Fixed

- A crash on extreme drops, end stops adding energy and poor convergence ([ISS-002](https://github.com/Sp1kyB/suspension-simulator/issues/11), [ISS-003](https://github.com/Sp1kyB/suspension-simulator/issues/12), [ISS-014](https://github.com/Sp1kyB/suspension-simulator/issues/23)); untagged calibration constants ([ISS-054](https://github.com/Sp1kyB/suspension-simulator/issues/63)).

### Commit-by-Commit Log

| Short SHA | Type | Summary | Files Touched / Stats | Details |
| :--- | :--- | :--- | :--- | :--- |
| `2ad1d66` | `fix(1B)` | Resolve ISS-002, ISS-003, ISS-004, ISS-013, ISS-014, ISS-054 | 8 files (`+406/-76`) | Predictive substepping, a softer documented backstop, stiffer rear bumpers, recalibrated coil HBO, and energy and NaN tests over 768 dial corners. |
| `ae4f2ec` | `docs(tracker)` | Mark ISS-002, ISS-003, ISS-004, ISS-013, ISS-014, ISS-054 resolved (2ad1d66) | 2 files (`+19/-19`) | Updated issue statuses and the handoff log for `2ad1d66`. |

---

## [1.0.1] — 2026-12-30

**Audit fixes: charts and rig.** Commit `10f9e91`. Pull requests: [#8](https://github.com/Sp1kyB/suspension-simulator/pull/8).

**Old number:** New number. It was part of the old `1.0.1`. The name `1.0.1` now means this smaller step.

### Fixed

- Charts going blank after switching model, a detached rear shock and a bench rig stuck after Live Dyno ([ISS-001](https://github.com/Sp1kyB/suspension-simulator/issues/10), [ISS-005](https://github.com/Sp1kyB/suspension-simulator/issues/14), [ISS-006](https://github.com/Sp1kyB/suspension-simulator/issues/15)).

### Documentation

- The audit reports and the issue tracker.

### Commit-by-Commit Log

| Short SHA | Type | Summary | Files Touched / Stats | Details |
| :--- | :--- | :--- | :--- | :--- |
| `3a9bfdd` | `docs` | Add v1.0.0 audit issue tracker (`ISS-001..ISS-018`) | 2 files (`+285/-0`) | Added `docs/ISSUE_TRACKER.md` and linked it from the README. |
| `4445f8b` | `docs` | Added Issue Tracker After Audit | 1 file (`+187/-0`) | Added the raw audit report, `docs/Claude-issue-tracker.md`. |
| `a3ca329` | `docs(tracker)` | Import unified 75-issue tracker from local copy | 1 file (`+719/-227`) | Merged the two audits into one 75-item list in `docs/ISSUE_TRACKER.md`. |
| `090f288` | `fix(1A)` | Resolve ISS-001, ISS-005, ISS-006 | 9 files (`+989/-748`) | Charts survive a model switch, the rocker follows shock stroke on the bench, and Trail Run and Full Bike always use the In-Frame rig. |
| `10f9e91` | `docs(tracker)` | Mark ISS-001, ISS-005, ISS-006 resolved (090f288) | 2 files (`+13/-27`) | Updated issue statuses and the handoff log for `090f288`. |

---

## [1.0.0] — 2026-12-30

**MVP release.** Commit `87cb54b`. Pull requests: [#7](https://github.com/Sp1kyB/suspension-simulator/pull/7).

**Old number:** Number and commit unchanged. It used to cover `0.4.1` and `0.4.2` as well.

### Verified

- Release sign-off (`M5-03`): typecheck, 41 tests, build, a frame-budget check and a layout check from 1280x800 to 2560x1440.

### Commit-by-Commit Log

| Short SHA | Type | Summary | Files Touched / Stats | Details |
| :--- | :--- | :--- | :--- | :--- |
| `d6c9003` | `chore(M5-03)` | Complete Milestone 5 final release sign-off and audit | 2 files (`+8/-7`) | Recorded final release sign-off (`typecheck`, `41/41` tests, `vite build`, `< 4.0 ms` frame budget, responsive layout audit). |
| `332bddf` | `merge` | Merge remote-tracking branch 'origin/main' into feat/sim-implementation | Merge commit (no file changes) | Brought `main` at `9a82da0` (PR #6) into the feature branch before release. |
| `03c2d23` | `chore(release)` | v1.0.0 — sync `TASKS.md`, fix changelog SHAs, bump version & docs | 7 files (`+139/-88`) | Bumped `package.json` to `1.0.0`, corrected commit SHAs in `CHANGELOG.md` and `agent/TASKS.md`, and updated the README, roadmap and versioning table. |
| `87cb54b` | `merge` | Merge PR #7 from `Sp1kyB/feat/sim-implementation` | 10 files (`+1475/-126`) | Merged Milestone 5 into `main`. This commit is `v1.0.0`. |

---

## [0.4.2] — 2026-12-30

**Performance and tab-switching checks.** Commit `9a8090d`. Pull requests: [#7](https://github.com/Sp1kyB/suspension-simulator/pull/7).

**Old number:** New number. It was part of the old `1.0.0`.

### Added

- Verification Gate 2 tests: no React commits during playback and clamped time steps after a tab switch (`M5-02`). Tests only.

### Commit-by-Commit Log

| Short SHA | Type | Summary | Files Touched / Stats | Details |
| :--- | :--- | :--- | :--- | :--- |
| `5ef5781` | `feat(M5-02)` | Add Gate 2 zero-commit Profiler and `dt_wall` tab-switch tests | 1 file (`+1177`) | Added `tests/zeroCommitPlayback.test.tsx` with in-file Node DOM shim, `uplot` mock, 300-frame 0-commit tests, `5 s`/`10 s` tab-switch clamps, and ghost preservation checks. |
| `9a8090d` | `chore(M5-02)` | Update `TASKS.md` and `HANDOFF.md` | 2 files (`+9/-8`) | Marked `M5-02` complete (`5ef5781`) and recorded handoff state. |

---

## [0.4.1] — 2026-12-30

**Everything connected end to end.** Commit `8ddb070`. Pull requests: [#7](https://github.com/Sp1kyB/suspension-simulator/pull/7).

**Old number:** New number. It was part of the old `1.0.0`.

### Added

- Store, worker, playback, dashboard and viewport wired together (`M5-01`).

### Commit-by-Commit Log

| Short SHA | Type | Summary | Files Touched / Stats | Details |
| :--- | :--- | :--- | :--- | :--- |
| `6feda5c` | `feat(M5-01)` | Wire end-to-end Trail Run, A/B ghosting, Live Dyno/Drop, and 3D viewport | 1 file (`+136/-18`) | Replaced placeholder `src/App.tsx` with full worker/playback/3D orchestration, zero-commit `onLiveTick`, StrictMode safety, and structural live-session tracking. |
| `8ddb070` | `chore(M5-01)` | Update `TASKS.md` and `HANDOFF.md` | 2 files (`+9/-8`) | Marked `M5-01` complete (`6feda5c`) and recorded handoff state. |

---

## [0.4.0] — 2026-12-30

**3D full-bike view.** Commit `9a82da0`. Pull requests: [#6](https://github.com/Sp1kyB/suspension-simulator/pull/6).

**Old number:** Same number and commit as before. It used to cover `0.3.1` as well.

### Added

- 3D viewport and the articulated full-bike rig (`M4-02`).

### Commit-by-Commit Log

| Short SHA | Type | Summary | Files Touched / Stats | Details |
| :--- | :--- | :--- | :--- | :--- |
| `828dd8c` | `feat(M4-02)` | Add R3F viewport shell, articulated Full-Bike Enduro rig, and imperative `useFrame` sync | 4 files (`+1037`) | Added `SimViewportCanvas.tsx` (+190), `useImperativeRigSync.ts` (+44), `index.ts` (+19), and `FullBikeEnduroRig.tsx` (+784). |
| `0e45e6f` | `chore(M4-02)` | Update `TASKS.md` and `HANDOFF.md` | 2 files (`+16/-14`) | Marked `M4-02` and Milestone 4 complete. |
| `9a82da0` | `merge` | Merge PR #6 from `Sp1kyB/feat/sim-implementation` | 11 files (`+2424/-72`) | Merged Milestone 4 procedural 3D rigs and viewport shell into `main`. |

---

## [0.3.1] — 2026-12-30

**3D fork and shocks.** Commit `0bef3a9`. Pull requests: [#6](https://github.com/Sp1kyB/suspension-simulator/pull/6).

**Old number:** New number. It was part of the old `0.4.0`.

### Added

- Procedural 3D models of the Fox 38, Float X2 and Super Deluxe Coil (`M4-01`).

### Changed

- Task numbering aligned across the plan and task board.

### Commit-by-Commit Log

| Short SHA | Type | Summary | Files Touched / Stats | Details |
| :--- | :--- | :--- | :--- | :--- |
| `0933311` | `feat(M4-01)` | Add procedural Fox 38, Float X2, and Super Deluxe Coil 3D rigs | 4 files (`+1308`) | Added `FloatX2ProceduralRig.tsx` (+365), `Fox38ProceduralRig.tsx` (+440), `SuperDeluxeCoilRig.tsx` (+451), and `rigTypes.ts` (+52). |
| `0bef3a9` | `docs` | Align task numbering to `M1-01`–`M5-03` | 2 files (`+65/-60`) | Synchronized IDs across `agent/TASKS.md` and `docs/implementation_plan.md`. |

---

## [0.3.0] — 2026-12-30

**Dashboard and controls.** Commit `8b38ef7`. Pull requests: [#5](https://github.com/Sp1kyB/suspension-simulator/pull/5).

**Old number:** Same number and commit as before. It used to cover `0.2.1` to `0.2.3` as well.

### Added

- Dashboard layout, top bar with the `29er | Mullet` selector, tuning sidebar, transport bar and summary strip (`M3-04`).
- This changelog, and the split of the documentation and agent folders.

### Commit-by-Commit Log

| Short SHA | Type | Summary | Files Touched / Stats | Details |
| :--- | :--- | :--- | :--- | :--- |
| `d660a2a` | `feat(M3-04)` | Add dashboard UI, tuning sidebar, `TopControlBar`, transport bar, and KPI strip | 7 files (`+1952`) | Added `src/ui/DashboardLayout.tsx` (+178), `KpiTelemetryStrip.tsx` (+169), `TopControlBar.tsx` (+208), `TransportAndLiveBar.tsx` (+269), `TuningSidebar.tsx` (+305), `styles.css` (+814), and `index.ts` (+9) with DOM-ref frame updates for 0 React re-renders. |
| `da20be4` | `chore(M3-04)` | Update `TASKS.md` and `HANDOFF.md` | 2 files (`+8/-7`) | Marked `M3-04` complete (`d660a2a`), noted Milestone 3 completion, and recorded handoff state. |
| `8b38ef7` | `chore(v0.3.0)` | Add changelog, SemVer 0.3.0, split docs, and reorganize `agent/` folder | 17 files (`+753/-141`) | Added `CHANGELOG.md`, `docs/DEVELOPMENT-PLAN.md`, `docs/PHYSICS-SYSTEM.md`, `docs/VERSIONING.md`, reorganized agent files under `agent/`, and bumped version to `0.3.0`. |

---

## [0.2.3] — 2026-12-30

**Charts.** Commit `4beefc7`. Pull requests: [#5](https://github.com/Sp1kyB/suspension-simulator/pull/5).

**Old number:** New number. It was part of the old `0.3.0`.

### Added

- Three fixed-axis charts with 60 fps canvas overlays (`M3-03`).

### Commit-by-Commit Log

| Short SHA | Type | Summary | Files Touched / Stats | Details |
| :--- | :--- | :--- | :--- | :--- |
| `e292909` | `feat(M3-03)` | Add 3 fixed-axis `uPlot` charts with 60 fps Canvas 2D overlays | 5 files (`+1338`) | Added `src/charts/DamperDynoChart.tsx` (+348), `SpringCurveChart.tsx` (+307), `TravelTraceChart.tsx` (+431), `uPlotTheme.ts` (+244), and `index.ts` (+8) with stacked Canvas 2D overlays, OOR clamp pills, HBO shading, Ghost A curves, Live Dyno loop, and pointer scrubbing. |
| `4beefc7` | `chore(M3-03)` | Update `TASKS.md` and `HANDOFF.md` | 2 files (`+8/-7`) | Marked `M3-03` complete (`e292909`) and recorded handoff state. |

---

## [0.2.2] — 2026-12-30

**Playback and saved settings.** Commit `2e18352`. Pull requests: [#5](https://github.com/Sp1kyB/suspension-simulator/pull/5).

**Old number:** New number. It was part of the old `0.3.0`.

### Added

- Playback controller with A/B ghost baselines and the settings store (`M3-02`).

### Commit-by-Commit Log

| Short SHA | Type | Summary | Files Touched / Stats | Details |
| :--- | :--- | :--- | :--- | :--- |
| `e860441` | `feat(M3-02)` | Add `PlaybackController` singleton and Zustand v5 config store | 2 files (`+1122`) | Added `src/store/useSimConfigStore.ts` (+496) with `wheelSetup: '29er' \| 'mullet'`, ADR-02 rig decoupling, and instant static sag; added `src/telemetry/playbackController.ts` (+626) with O(1) SoA interpolation, cloned A/B ghost baselines, and passive-end 3D pose. |
| `2e18352` | `chore(M3-02)` | Update `TASKS.md` and `HANDOFF.md` | 2 files (`+8/-7`) | Marked `M3-02` complete (`e860441`) and recorded handoff state. |

---

## [0.2.1] — 2026-12-30

**Physics runs in the background.** Commit `5ee3337`. Pull requests: [#5](https://github.com/Sp1kyB/suspension-simulator/pull/5).

**Old number:** New number. It was part of the old `0.3.0`.

### Added

- Physics Web Worker with a typed message bridge (`M3-01`).

### Commit-by-Commit Log

| Short SHA | Type | Summary | Files Touched / Stats | Details |
| :--- | :--- | :--- | :--- | :--- |
| `6914de6` | `feat(M3-01)` | Add dedicated physics Web Worker and coalesced RPC bridge | 3 files (`+637`) | Added `src/worker/index.ts` (+5), `src/worker/physics.worker.ts` (+216), and `src/worker/workerClient.ts` (+416) with transferable SoA buffers, stale `requestId` filtering, Node/Vitest inline fallback, and `LIVE_TICK` buffer cloning. |
| `5ee3337` | `chore(M3-01)` | Update `TASKS.md` and `HANDOFF.md` | 2 files (`+8/-7`) | Marked `M3-01` complete (`6914de6`) and recorded handoff state. |

---

## [0.2.0] — 2026-12-30

**Physics checks pass.** Commit `ad9f66d`. Pull requests: [#4](https://github.com/Sp1kyB/suspension-simulator/pull/4), [#5](https://github.com/Sp1kyB/suspension-simulator/pull/5).

**Old number:** Same number and commit as before. It used to cover `0.1.1` to `0.1.6` as well.

### Added

- Verification Gate 1: stability, convergence and golden physics-feel tests (`M2-07`).

### Changed

- Hardening for Gate 1: end-stop walls, extra substeps near the stroke limits and exact spring energy tails.

### Commit-by-Commit Log

| Short SHA | Type | Summary | Files Touched / Stats | Details |
| :--- | :--- | :--- | :--- | :--- |
| `43503a6` | `feat(M2-07)` | Complete Verification Gate 1 stability, convergence, and golden physics suite | 7 files (`+451/-20`) | Added `tests/physics/goldenPhysicsFeel.test.ts` (+166) and `stabilityAndConvergence.test.ts` (+223); updated `airSpring.ts` (+10/-2), `endStopsAndFriction.ts` (+36/-6), `shaftPort.ts` (+2/-2), `liveStepper.ts` (+2/-2), and `quarterBikeSolver.ts` (+12/-8) with solid-stop walls, exact PE tails, `16×` RK4 substepping, and accumulator epsilon. |
| `ad9f66d` | `chore(M2-07)` | Update `TASKS.md` and `HANDOFF.md` | 2 files (`+8/-7`) | Marked `M2-07` and Verification Gate 1 complete (`43503a6`) and recorded handoff state. |

---

## [0.1.6] — 2026-12-30

**Sag and the main solver.** Commit `6319562`. Pull requests: [#4](https://github.com/Sp1kyB/suspension-simulator/pull/4).

**Old number:** New number. It was part of the old `0.2.0`.

### Added

- Static sag solver, adaptive RK4 quarter-bike solver and live stepper (`M2-06`).

### Commit-by-Commit Log

| Short SHA | Type | Summary | Files Touched / Stats | Details |
| :--- | :--- | :--- | :--- | :--- |
| `ab63ed0` | `feat(M2-06)` | Implement static sag root-finder, adaptive RK4 2-DOF solver, and live stepper | 4 files (`+1011`) | Added `src/physics/solvers/index.ts` (+7), `liveStepper.ts` (+307), `quarterBikeSolver.ts` (+517), and `staticSagSolver.ts` (+180). |
| `6319562` | `chore(M2-06)` | Update `TASKS.md` and `HANDOFF.md` | 2 files (`+9/-8`) | Marked `M2-06` complete (`ab63ed0`) and recorded handoff state. |

---

## [0.1.5] — 2026-12-30

**Trail scenarios and summary figures.** Commit `369167c`. Pull requests: [#4](https://github.com/Sp1kyB/suspension-simulator/pull/4).

**Old number:** New number. It was part of the old `0.2.0`.

### Added

- Five deterministic trail scenarios and the summary-figure (KPI) calculator (`M2-05`).

### Commit-by-Commit Log

| Short SHA | Type | Summary | Files Touched / Stats | Details |
| :--- | :--- | :--- | :--- | :--- |
| `80d48b1` | `feat(M2-05)` | Implement 5 trail scenarios with contact-patch filter and hysteresis KPI calculator | 3 files (`+540`) | Added `src/physics/kpi/computeKpis.ts` (+136), `src/physics/tracks/scenarios.ts` (+254), and `tests/physics/scenariosAndKpis.test.ts` (+150). |
| `369167c` | `chore(M2-05)` | Update `TASKS.md` and `HANDOFF.md` | 2 files (`+9/-8`) | Marked `M2-05` complete (`80d48b1`) and recorded handoff state. |

---

## [0.1.4] — 2026-12-30

**Damper, friction, bumpers, tyre.** Commit `9d6cf4b`. Pull requests: [#4](https://github.com/Sp1kyB/suspension-simulator/pull/4).

**Old number:** New number. It was part of the old `0.2.0`.

### Added

- Dual-slope damper, friction, bumpers, tyre contact and the shaft port (`M2-04`).

### Commit-by-Commit Log

| Short SHA | Type | Summary | Files Touched / Stats | Details |
| :--- | :--- | :--- | :--- | :--- |
| `c100d3d` | `feat(M2-04)` | Implement dual-slope damper, friction, MCU bumpers, tyre contact, and shaft port | 6 files (`+738`) | Added `src/physics/components/damper.ts` (+166), `endStopsAndFriction.ts` (+94), `index.ts` (+10), `shaftPort.ts` (+203), `tyreContact.ts` (+79), and `tests/physics/dampersAndTyre.test.ts` (+186). |
| `9d6cf4b` | `chore(M2-04)` | Update `TASKS.md` and `HANDOFF.md` | 2 files (`+9/-8`) | Marked `M2-04` complete (`c100d3d`) and recorded handoff state. |

---

## [0.1.3] — 2026-12-30

**Air and coil springs, bottom-out control.** Commit `d362552`. Pull requests: [#4](https://github.com/Sp1kyB/suspension-simulator/pull/4).

**Old number:** New number. It was part of the old `0.2.0`.

### Added

- EVOL air spring with volume tokens, coil spring and five-position hydraulic bottom-out (`M2-03`).

### Commit-by-Commit Log

| Short SHA | Type | Summary | Files Touched / Stats | Details |
| :--- | :--- | :--- | :--- | :--- |
| `2f71414` | `feat(M2-03)` | Implement EVOL air spring, coil spring, and 5-pos HBO | 3 files (`+563`) | Added `src/physics/components/airSpring.ts` (+248), `coilSpring.ts` (+139), and `tests/physics/springs.test.ts` (+176). |
| `d362552` | `chore(M2-03)` | Update `TASKS.md` and `HANDOFF.md` | 2 files (`+9/-8`) | Marked `M2-03` complete (`2f71414`) and recorded handoff state. |

---

## [0.1.2] — 2026-12-30

**Rear linkage solver.** Commit `670a0b1`. Pull requests: [#4](https://github.com/Sp1kyB/suspension-simulator/pull/4).

**Old number:** New number. It was part of the old `0.2.0`.

### Added

- Closed-form four-bar Horst-link solver with a 512-node lookup table and closure tests (`M2-02`).

### Commit-by-Commit Log

| Short SHA | Type | Summary | Files Touched / Stats | Details |
| :--- | :--- | :--- | :--- | :--- |
| `1ae70c1` | `feat(M2-02)` | Implement closed-form Horst-link solver, 512-node Hermite LUT, and kinematics adapters | 4 files (`+1292`) | Added `src/physics/kinematics/horstLinkSolver.ts` (+705), `kinematicsAdapter.ts` (+289), `index.ts` (+6), and `tests/kinematics/kinematicsClosure.test.ts` (+292). |
| `670a0b1` | `chore(M2-02)` | Update `TASKS.md` and `HANDOFF.md` | 2 files (`+8/-1`) | Marked `M2-02` complete (`1ae70c1`) and recorded handoff state. |

---

## [0.1.1] — 2026-12-30

**29er and mullet setups, manufacturer tables.** Commit `f239c48`. Pull requests: [#4](https://github.com/Sp1kyB/suspension-simulator/pull/4).

**Old number:** New number. It was part of the old `0.2.0`.

### Added

- Manufacturer tables for the Fox 38, Float X2 and Super Deluxe RC2T, and `29er` and `mullet` frame geometry (`M2-01`).
- The wheel-setup selector contract (change request `deb7da5`).

### Commit-by-Commit Log

| Short SHA | Type | Summary | Files Touched / Stats | Details |
| :--- | :--- | :--- | :--- | :--- |
| `deb7da5` | `docs(cr)` | Add 29er/Mullet wheel-setup selector spec and CR protocol | 9 files (`+60/-23`) | Updated `AGENTS.md` (+1), `HANDOFF.md` (+7), `Plan.md` (+2/-1), `TASKS.md` (+6/-6), `docs/DECISIONS_AND_RISKS.md` (+2), `docs/WORKFLOW.md` (+18), `implementation_plan.md` (+20/-16), `src/data/models.ts` (+1), and `src/types/suspension.ts` (+3). |
| `9935657` | `feat(M2-01)` | Encode verified OEM tables and dual 29er/mullet frame geometry | 2 files (`+535`) | Added `src/physics/constants/frameGeometry.ts` (+209) and `src/physics/constants/oemSpecs.ts` (+326). |
| `f239c48` | `chore(M2-01)` | Update `TASKS.md` and `HANDOFF.md` | 2 files (`+8/-1`) | Marked `M2-01` complete (`9935657`) and recorded handoff state. |

---

## [0.1.0] — 2026-12-30

**Foundation and shared types.** Commit `98dee6f`. Pull requests: [#1](https://github.com/Sp1kyB/suspension-simulator/pull/1), [#2](https://github.com/Sp1kyB/suspension-simulator/pull/2), [#3](https://github.com/Sp1kyB/suspension-simulator/pull/3).

**Old number:** Number and commit unchanged.

### Added

- **Repository initialization:** `.gitignore` and starter `README.md`.
- **Workspace scaffold (`M1-01`):** Vite 6, React 19, TypeScript 5.7, React Three Fiber, `uPlot`, Zustand v5 and Vitest 3.
- **Frozen shared TypeScript contracts (`M1-02`):** branded SI types, 2-DOF/4-DOF ports, the `TelemetrySlab` layout, worker messages and the manufacturer model configurations.

### Documentation

- Product requirements, implementation blueprint, decisions and risk register, agent governance files and an expanded `README.md`.

### Commit-by-Commit Log

| Short SHA | Type | Summary | Files Touched / Stats | Details |
| :--- | :--- | :--- | :--- | :--- |
| `d790425` | `merge` | Merge PR #2 from `Sp1kyB/docs/stake-1-architecture-and-plan` | 1 file (`+108/-26`) | Merged expanded `README.md` documentation. |
| `5599fba` | `chore(M1)` | Update `TASKS.md` and `HANDOFF.md` for `M1-01` and `M1-02` | 2 files (`+9/-2`) | Marked `M1-01` (`f98e333`) and `M1-02` (`51afa59`) complete and logged handoff state. |
| `98dee6f` | `merge` | Merge PR #3 from `Sp1kyB/feat/m1-foundation` | 14 files (`+4040/-2`) | Merged Milestone 1 foundation scaffold and frozen TypeScript contracts. |

---

[Unreleased]: https://github.com/Sp1kyB/suspension-simulator/compare/v2.2.6...main
[2.2.6]: https://github.com/Sp1kyB/suspension-simulator/releases/tag/v2.2.6
[2.2.5]: https://github.com/Sp1kyB/suspension-simulator/releases/tag/v2.2.5
[2.2.4]: https://github.com/Sp1kyB/suspension-simulator/releases/tag/v2.2.4
[2.2.3]: https://github.com/Sp1kyB/suspension-simulator/releases/tag/v2.2.3
[2.2.2]: https://github.com/Sp1kyB/suspension-simulator/releases/tag/v2.2.2
[2.2.1]: https://github.com/Sp1kyB/suspension-simulator/releases/tag/v2.2.1
[2.2.0]: https://github.com/Sp1kyB/suspension-simulator/releases/tag/v2.2.0
[2.2.0-alpha.4]: https://github.com/Sp1kyB/suspension-simulator/releases/tag/v2.2.0-alpha.4
[2.2.0-alpha.3]: https://github.com/Sp1kyB/suspension-simulator/releases/tag/v2.2.0-alpha.3
[2.2.0-alpha.2]: https://github.com/Sp1kyB/suspension-simulator/releases/tag/v2.2.0-alpha.2
[2.2.0-alpha.1]: https://github.com/Sp1kyB/suspension-simulator/releases/tag/v2.2.0-alpha.1
[2.1.5]: https://github.com/Sp1kyB/suspension-simulator/releases/tag/v2.1.5
[2.1.4]: https://github.com/Sp1kyB/suspension-simulator/releases/tag/v2.1.4
[2.1.3]: https://github.com/Sp1kyB/suspension-simulator/releases/tag/v2.1.3
[2.1.2]: https://github.com/Sp1kyB/suspension-simulator/releases/tag/v2.1.2
[2.1.1]: https://github.com/Sp1kyB/suspension-simulator/releases/tag/v2.1.1
[2.1.0]: https://github.com/Sp1kyB/suspension-simulator/releases/tag/v2.1.0
[2.0.0]: https://github.com/Sp1kyB/suspension-simulator/releases/tag/v2.0.0
[2.0.0-beta.1]: https://github.com/Sp1kyB/suspension-simulator/releases/tag/v2.0.0-beta.1
[2.0.0-alpha.1]: https://github.com/Sp1kyB/suspension-simulator/releases/tag/v2.0.0-alpha.1
[1.0.16]: https://github.com/Sp1kyB/suspension-simulator/releases/tag/v1.0.16
[1.0.15]: https://github.com/Sp1kyB/suspension-simulator/releases/tag/v1.0.15
[1.0.14]: https://github.com/Sp1kyB/suspension-simulator/releases/tag/v1.0.14
[1.0.13]: https://github.com/Sp1kyB/suspension-simulator/releases/tag/v1.0.13
[1.0.12]: https://github.com/Sp1kyB/suspension-simulator/releases/tag/v1.0.12
[1.0.11]: https://github.com/Sp1kyB/suspension-simulator/releases/tag/v1.0.11
[1.0.10]: https://github.com/Sp1kyB/suspension-simulator/releases/tag/v1.0.10
[1.0.9]: https://github.com/Sp1kyB/suspension-simulator/releases/tag/v1.0.9
[1.0.8]: https://github.com/Sp1kyB/suspension-simulator/releases/tag/v1.0.8
[1.0.7]: https://github.com/Sp1kyB/suspension-simulator/releases/tag/v1.0.7
[1.0.6]: https://github.com/Sp1kyB/suspension-simulator/releases/tag/v1.0.6
[1.0.5]: https://github.com/Sp1kyB/suspension-simulator/releases/tag/v1.0.5
[1.0.4]: https://github.com/Sp1kyB/suspension-simulator/releases/tag/v1.0.4
[1.0.3]: https://github.com/Sp1kyB/suspension-simulator/releases/tag/v1.0.3
[1.0.2]: https://github.com/Sp1kyB/suspension-simulator/releases/tag/v1.0.2
[1.0.1]: https://github.com/Sp1kyB/suspension-simulator/releases/tag/v1.0.1
[1.0.0]: https://github.com/Sp1kyB/suspension-simulator/releases/tag/v1.0.0
[0.4.2]: https://github.com/Sp1kyB/suspension-simulator/releases/tag/v0.4.2
[0.4.1]: https://github.com/Sp1kyB/suspension-simulator/releases/tag/v0.4.1
[0.4.0]: https://github.com/Sp1kyB/suspension-simulator/releases/tag/v0.4.0
[0.3.1]: https://github.com/Sp1kyB/suspension-simulator/releases/tag/v0.3.1
[0.3.0]: https://github.com/Sp1kyB/suspension-simulator/releases/tag/v0.3.0
[0.2.3]: https://github.com/Sp1kyB/suspension-simulator/releases/tag/v0.2.3
[0.2.2]: https://github.com/Sp1kyB/suspension-simulator/releases/tag/v0.2.2
[0.2.1]: https://github.com/Sp1kyB/suspension-simulator/releases/tag/v0.2.1
[0.2.0]: https://github.com/Sp1kyB/suspension-simulator/releases/tag/v0.2.0
[0.1.6]: https://github.com/Sp1kyB/suspension-simulator/releases/tag/v0.1.6
[0.1.5]: https://github.com/Sp1kyB/suspension-simulator/releases/tag/v0.1.5
[0.1.4]: https://github.com/Sp1kyB/suspension-simulator/releases/tag/v0.1.4
[0.1.3]: https://github.com/Sp1kyB/suspension-simulator/releases/tag/v0.1.3
[0.1.2]: https://github.com/Sp1kyB/suspension-simulator/releases/tag/v0.1.2
[0.1.1]: https://github.com/Sp1kyB/suspension-simulator/releases/tag/v0.1.1
[0.1.0]: https://github.com/Sp1kyB/suspension-simulator/releases/tag/v0.1.0
