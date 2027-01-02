# Plan: Physics Overhaul

> **Status:** **ACTIVE (hold lifted 2027-01-01).** Owner approved all 16 decisions (`DEC-01`–`DEC-16`, all Option A) from [physics-review-v2.2.6.md](../audits/physics-review-v2.2.6.md) and left `git tag v2.2.4` immutable (`76863d6`).

## Decisions Lock (`DEC-01`–`DEC-16`, Approved 2027-01-01)

| Date | Decision | Applies to |
| :--- | :--- | :--- |
| 2027-01-01 | Contract changes approved (`#91`, `#82`/`T-13`, `#125`/`T-10`, `#131`/`T-11`, `#134`/`T-09`, `T-12`, `M7-03`) + cleanup bundle (`DEC-11`: remove 17 unused branded SI types, drop dead `contactPatch_m`, fix HBO JSDoc, add `PAUSE_LIVE`/`RESUME_LIVE`) in one zero-behaviour-change PR | Stage 2 |
| 2027-01-01 | Lift overhaul hold (`DEC-01`): Stages 1–5 + fold `T-12` (RC2T climb lever) into damper work; keep `M7-03` (6-bar) as an independent post-contracts track | All stages |
| 2027-01-01 | Insert **Stage 2.5** before calibration (`DEC-05`, `DEC-06`, `DEC-09`, `DEC-10`, `DEC-14`, `DEC-15`, `DEC-16`): fix critical RK4 instabilities (`#158`, `#159`), right-side-up Fox 38 bushing overhang (`#160`), global `externalG` & spatial `bermsGOuts` (`#161`), OEM `12.7 mm` coil shaft (`#162`), turbulent `v|v|` HBO (`#159`), Float X2 `18` clicks & smooth HSR (`#163`, `#164`), remove `0.992` air clamp (`#165`), full-rate bottom-out KPIs (`#166`), `LiveDyno` clamped velocity (`#167`), and fork unsprung KE `F-07` (`#168`) | Stage 2.5 |
| 2027-01-01 | Promote horizontal braking inertia on the sprung rider (`F-04`) into Stage 3 alongside `#91` pedalling, `T-10` wheel spin, and `T-11` `27.5"` wheelsets | Stage 3 |
| 2027-01-01 | Build `T-09` new terrain (`rockGarden`, `slopedDrop`, `jumpLine`) **after** Stage 2.5/3 structural fixes and **before** Stage 4/5 calibration | PR-5 (`T-09`) |
| 2027-01-01 | Reframe `#114` (`DEC-04`): live probe proved `POOLED TRAIL-3` Float X2 `p99.9` compression is `1,277 mm/s` vs. S1 `1,053–1,170 mm/s`; `2,034 mm/s` tail is exclusively from flat-landing drops. Separate trail-only vs. flat-drop metrics in Stage 1 and address drop landing geometry rather than inflating rear HSC | Stages 1, 5 |
| 2027-01-01 | Jointly fit rider impedance & course severity for `#103` (`DEC-02`), revisit `#112`/`#138` fork rebound top-out root cause (`DEC-03`), and benchmark `T-29` (1-state air thermal ODE), `T-30` (progressive tyre stiffness), `F-06` (horizontal step impact), and `F-08` (dynamic HTA/WB) against S1 + permitted S2 fork data | Stages 4–5 |
| 2027-01-01 | Keep `packingDriftPct` signed (`DEC-08`); keep `T-16` dropped with informal `< 100 ms` warm target (`DEC-12`); run PR-0 docs/tag hygiene (`#169`) and leave `git tag v2.2.4` immutable (`DEC-13`) | PR-0 |
| 2027-01-02 | Remove berms: the `T-34` visuals and the simulated cornering load on both courses. Berms / G-Outs becomes G-Outs and keeps its ground height. Berms return with `T-36` (owner). This reverses the berm part of `DEC-09` / `#161` | After PR-5 |

## Where Things Stand (`v2.2.6` Audit Baseline)

Measured figures come from [physics-review-v2.2.6.md](../audits/physics-review-v2.2.6.md) (live probes on `54f85e5`, 75 kg rider, stock dials, `7.5 m/s`, 29er) and `tests/physics/goldenFullBike.test.ts`:

| Topic | Today (`v2.2.6`) | Evidence | Gap |
| :--- | :--- | :--- | :--- |
| RK4 stability (`#158`, `#159`) | Loaded front Stribeck `|hλ| = 4.48–9.89` at `1 kHz`; Coil HBO Pos 5 `|hλ| = 5.11` (`4 kHz`) / `4.28` (`8 kHz`) | `physics-review-v2.2.6.md` §1 | Exceeds RK4 real limit `2.7853` |
| Fork bushing & HBO (`#160`, `#159`) | USD overhang `0.36 - s`; linear laminar HBO `v_s` | `kinematicsAdapter.ts:225`, `coilSpring.ts:113` | Right-side-up Fox 38 is constant `~0.24 m`; needle HBO is turbulent `v|v|` |
| OEM data (`#162`, `#163`, `#164`) | Coil shaft `10.0 mm` (`108.3 N`); X2 `16` clicks; X2 HSR `p = 5.267` | `models.ts:164,177,218` | OEM coil shaft `12.7 mm` (`174.7 N`); RideFox X2 `16–18` clicks; X2 clicks 6–8 dead |
| Braking & pedalling (`#91`) | Contact-patch braking landed (`16c6d01`), but rider `F_arm` drops `51.2→46.3 N` (`-4.4 N` min); pedalling unwired | `fullBikeSolver.ts:815-854` | Missing rider horizontal braking inertia (`F-04`); `~105%` anti-squat unused |
| Berms pitch (`#161`) | Rear-delayed global `externalG` on time-based `bermsGOuts` | `fullBikeSolver.ts:547-562` | Spurious `±6.26°` (`12.52°` span) pitch swings |
| Travel use (`#103`) | Big Drop peaks: fork `66.9%`, Float X2 `76.5%`, coil `87.2%`; `0` bottom-outs; fork p95 `38.2%` | Live probe & golden pins | S1 enduro data: fork p95 `57%`, max `86%` |
| Rear compression (`#114`) | All-5 pooled `2,034 mm/s`; **trail-3 pooled `1,277 mm/s`** | Live probe (`physics-review-v2.2.6.md`) | S1 `1,053–1,170 mm/s`; gap is purely flat-landing drops (`2,207 / 1,951 mm/s`) |
| Wheels (`T-10`, `T-11`) | No rotation, inertia, or slip; `29er` and `mullet` only | `fullBikeSolver.ts`, `WheelSetupId` | No wheelspin/lock-up or `27.5"` F/R |

### Data Limits

- **S2** (`colinpate/magnetic-suspension-telemetry`, permitted by author) is **fork only**.
- **S1** (`sghctoma/sst`, MIT, one 65 mm shock) is the only like-for-like rear shock dataset.
- Neither dataset records rider speed, weight, spring rate, or click settings; calibrate distributions, not individual events.

## Approved Contract Changes (`src/types/**`, Stage 2 — Single PR, Zero Behaviour Change)

| Item | File | Change |
| :--- | :--- | :--- |
| `#91` pedalling | `src/types/terrain.ts` | Add `PedallingConfig` (`meanCrankTorque_Nm`, `cadence_rpm`) as optional `pedalling?` on `TrailRunConfig` |
| `#134` / `T-09` terrain | `src/types/terrain.ts` | Remove dead `contactPatch_m` from `TrailScenarioMeta` in PR-2; defer `'rockGarden' \| 'slopedDrop' \| 'jumpLine'` union extension to PR-5 so exhaustive `Record<TrailScenarioId, ...>` maps stay sound without dummy entries (owner-approved 2027-01-01) |
| `#125` / `T-10` wheel spin | `src/types/telemetry.ts` | Add `'wheelOmega_radps'` and `'tyreSlipRatio'` to `TELEMETRY_CHANNEL_NAMES`, `TelemetrySlab`, and `TelemetrySampleCursor` (`14 → 16` channels) |
| `#131` / `T-11` wheel sizes | `src/types/suspension.ts` | Defer `'27.5'` union extension on `WheelSetupId` to PR-4 so exhaustive `Record<WheelSetupId, ...>` maps stay sound without dummy entries (owner-approved 2027-01-01) |
| `T-12` climb lever | `src/types/suspension.ts` | Add `ClimbSwitchMode = 'open' \| 'threshold'` and optional `climbSwitch?` on `SuspensionTuningParams` |
| `M7-03` 6-bar linkage | `src/types/suspension.ts`, `telemetry.ts` | Add `LinkageArchitectureId = 'horst4Bar' \| 'enduro6Bar'`, optional `linkageId?`, and `SixBarExtraPivots` on `BikePoseSnapshot` |
| `#82` / `T-13` & `DEC-11` cleanup | `src/types/suspension.ts`, `contracts.ts` | Remove 17 unused branded SI types (`Brand<T,B>`); fix `HboSpec` JSDoc and add optional `turbulentCoeffsByPosition_Ns2_m2` (`#159` prep, owner-approved 2027-01-01); add `PAUSE_LIVE` / `RESUME_LIVE` to `WorkerRequest` |

## Stages (7-PR Execution Plan)

Each physics PR re-runs the Stage 1 comparison script and appends a before/after row to the log below.

0. **PR-0 — Docs & Tag Hygiene (`#169`, `T-31`).** Sync stale specs, `DECISIONS_AND_RISKS.md`, `ISSUE_TRACKER.md`, `VERSIONING.md`, and `oemSpecs.ts`/`frameGeometry.ts` tags. No physics behaviour change, no version bump.
1. **PR-1 — Stage 1: Baseline Telemetry Harness (`T-07`, `T-28`).** Commit repeatable `scripts/telemetry-compare.mjs` reporting per-course, trail-only (`TRAIL-3`), and pooled (`ALL-5`) percentiles + permitted S2 fork source/licence note. No physics change.
2. **PR-2 — Stage 2: Unified Frozen Contracts (`src/types/**`).** Single zero-behaviour-change PR with all `DEC-11` contract changes above.
3. **PR-3 — Stage 2.5: Core Structural, OEM & RK4 Stability Fixes (`#158`–`#167`, `F-07` in `#168`, `T-12`).** Fix Stribeck `v_reg` & eigenvalue-guarded RK4 (`#158`), turbulent `v|v|` HBO (`#159`), right-side-up `0.24 m` Fox 38 overhang (`#160`), global `externalG` & spatial `bermsGOuts` (`#161`), OEM `12.7 mm` coil shaft (`#162`), Float X2 `18` clicks & smooth HSR (`#163`, `#164`), remove `0.992` air clamp (`#165`), full-rate bottom-out/peak KPIs (`#166`), `LiveDyno` zero velocity at clamp (`#167`), inclined-fork unsprung KE `m_u / sin²(HTA)` (`F-07`), and RC2T climb lever (`T-12`).
4. **PR-4 — Stage 3: Forces & Wheels (`#91`, `T-10`, `T-11`).** Add horizontal braking inertia onto the sprung rider body (`F-04`), wire pedalling course/controls (`#91`), add wheel rotational inertia & longitudinal slip (`T-10`), and add `27.5"` F/R wheelset (`T-11`).
5. **PR-5 — Terrain Expansion (`T-09` / `#134`).** Add `rockGarden`, `slopedDrop`, and `jumpLine` on top of the clean Stage 2.5/3 solver.
6. **PR-6 — Stages 4 & 5: Empirical Calibration (`#103`, `#112/#138`, `#114`, `T-29`, `T-30`, `F-06`/`F-08`).** Benchmark 1-state air thermal relaxation (`T-29`), progressive tyre stiffness (`T-30`), horizontal step impact (`F-06`), and dynamic HTA/wheelbase (`F-08`); jointly calibrate rider impedance & course severity against S1 + permitted S2 fork data; close `#103` and `#114`.
7. **Independent Post-Contracts Track (`M7-03`).** `[4-Bar Horst | 6-Bar Enduro]` linkage toggle + closed-loop 6-bar solver + Gate 5 (`< 1e-6 mm`), unblocked immediately after PR-2.

## Rules

- No test limit or pinned value moves without the old and new figure listed in the pull request and the owner's approval.
- New constants keep the `[CALIBRATED ESTIMATE]` tag and get an entry in [DECISIONS_AND_RISKS.md](../DECISIONS_AND_RISKS.md).

## Future Work Packages

Agreed as worth doing, not scheduled. Each needs its own plan and owner approval before any code.

### `T-36`: True 3D Bike Dynamics

Deferred by the owner on 2027-01-02. The physics moves in one vertical plane (heave, pitch, forward speed), so it has no turning, lean or banked ground.

**Berms belong here, both the forces and the picture.** The old timed cornering load, and the banked ground, leaning bike and camera built on the flat model (PR #182), were removed. The visuals did not look like a berm, because the trail never turned and there was no corner to bank. [Figures](#berm-removal-sign-off).

A rebuild would cover:

- **Motion:** sideways position, roll (lean) and yaw (steering) for bike and rider.
- **Tyres:** sideways force and grip on a banked surface.
- **Rider:** a steering and balance controller that follows a line and sets the lean.
- **Courses:** a 3D surface with a path, corner radius and bank angle, replacing the single height profile and the timed cornering load.
- **Knock-on work:** telemetry and KPI channels, changes to the locked `src/types/**` contracts, new reference numbers, and validation against ride data.

Start with a plan that says what the extra motion would tell a rider about suspension setup that the flat model cannot.

## Change Log

| Date | Stage | Constant or contract | Old | New | Comparison result | PR |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 2027-01-02 | Stage 4 | Step impact (`F-06`), moving head angle and wheelbase (`F-08`), rider damping ratio; `T-29` and `T-30` tried and not adopted; details in [Stage 4 Sign-Off](#stage-4-sign-off) | `0.35`; vertical contact, fixed fork | `0.37`; tilted contact, leaning fork | GX2 + X2 `ALL-5`: Fork `p95/max` `28.5/67.6% → 30.7/70.0%`, reb `557 → 678`; Shock reb `240 → 241 mm/s`; `TRAIL-3` Shock comp `p99.9` `1279 → 1219`; `0` bottom-outs | [#184](https://github.com/Sp1kyB/suspension-simulator/pull/184) |
| 2027-01-02 | PR-5 | Terrain expansion (`T-09` / `#134`): `TrailScenarioId` gains `rockGarden`, `slopedDrop`, `jumpLine`; details in [PR-5 Terrain Sign-Off](#pr-5-terrain-sign-off) | 5 courses | 8 courses | Existing five byte-identical; `TRAIL-3` and `ALL-5` unchanged; `0` bottom-outs on the new three | [#181](https://github.com/Sp1kyB/suspension-simulator/pull/181) |
| 2027-01-02 | Stage 3 | Rider braking inertia (`F-04` / `#91`), pedalling controls (`#91`), wheel rotational inertia & longitudinal slip (`T-10` / `#125`), and `27.5"` wheelset (`T-11` / `#131`, `'27.5'` on `WheelSetupId`); details in [Stage 3 Sign-Off](#stage-3-sign-off) | See the sign-off tables | See the sign-off tables | `squareEdgeHits`, `bigDrop`, `bermsGOuts`, `mixedEnduro` bit-identical to Stage 2.5; `brakingBumps` (`GX2 + X2`): Fork `p95/max` `31.3/38.7% → 31.4/38.4%`, reb `606 → 586`; Shock `p95/max` `34.0/39.0% → 34.0/38.7%`, reb `241 → 244 mm/s`; `ALL-5` Fork reb `566 → 558`, Shock reb `241 → 243 mm/s`; `0` bottom-outs | [#176](https://github.com/Sp1kyB/suspension-simulator/pull/176) |
| 2027-01-01 | Stage 2.5 | Ten structural, OEM and RK4 fixes (`#158`–`#167`, `F-07`, `T-12`); constants and pins in [Stage 2.5 Sign-Off](#stage-25-sign-off) | See the sign-off tables | See the sign-off tables | X2+GX2: Fork `p95/max` `38.2/66.9% → 38.5/67.6%`, reb `560 → 566`; Shock comp `p99.9`: `TRAIL-3` `1,277 → 1,279`, `ALL-5` `2,034 → 2,051`, reb `242 → 241 mm/s`; `0` bottom-outs | [#174](https://github.com/Sp1kyB/suspension-simulator/pull/174) |
| 2027-01-01 | Stage 2 | Unified frozen contracts (`src/types/**`, `14 → 16` slab channels) + `tests/liveStreaming.test.tsx:91` 1 s payload budget | `14` channels (`29,400 B` cap), 17 unused branded types, dead `contactPatch_m` | `16` channels (`33,600 B` cap, owner-approved 2027-01-01), `turbulentCoeffsByPosition_Ns2_m2`, `ClimbSwitchMode`, `LinkageArchitectureId`, `PedallingConfig`, `PAUSE_LIVE`/`RESUME_LIVE` | Identical to Stage 1 baseline across all 4 damper pairs and 5 courses (zero behaviour change) | [#173](https://github.com/Sp1kyB/suspension-simulator/pull/173) |
| 2027-01-01 | Stage 1 | Baseline harness (`scripts/telemetry-compare.mjs`, `docs/audits/telemetry-datasets.md`) | None | Repeatable per-course, `TRAIL-3`, `ALL-5` harness + S1/S2 provenance | `v2.2.6` X2+GX2: Fork `p95=38.2%/66.9%`, reb `560`; Shock comp `p99.9`: `TRAIL-3=1,277`, `ALL-5=2,034`, reb `242 mm/s` | [#172](https://github.com/Sp1kyB/suspension-simulator/pull/172) |

## Stage 2.5 Sign-Off

Every figure that moved in PR-3 ([#174](https://github.com/Sp1kyB/suspension-simulator/pull/174)), old → new (**owner-approved 2027-01-02**). No tolerance changed. 75 kg rider, stock dials, `7.5 m/s`, 29er unless stated.

### Golden pins: peak travel, fork/shock (%), tolerance ±0.3

| Course | 29er X2 | 29er coil | mullet X2 | mullet coil |
| :--- | :--- | :--- | :--- | :--- |
| Braking Bumps | `38.0/39.0 → 38.7/39.0` | `37.9/37.3 → 38.6/35.8` | `37.7/39.2 → 38.4/39.2` | `37.6/37.5 → 38.3/36.1` |
| Square-Edge Hits | `38.1/53.5 → 39.8/53.4` | `37.8/53.3 → 39.4/51.7` | `37.8/53.4 → 39.5/53.3` | `37.5/53.2 → 39.2/51.6` |
| Big Drop | `66.9/76.5 → 67.6/76.5` | `66.4/87.2 → 66.9/86.9` | `66.9/76.8 → 67.5/76.9` | `66.5/87.4 → 66.8/87.1` |
| Berms / G-Outs | `46.3/65.0 → 46.5/62.1` | `46.3/76.5 → 46.6/69.3` | `46.2/64.9 → 46.4/61.9` | `46.3/76.2 → 46.5/69.0` |
| Mixed Enduro | `66.4/75.7 → 67.2/75.8` | `65.6/86.9 → 66.2/86.5` | `66.3/76.0 → 67.0/76.1` | `65.7/87.0 → 66.1/86.7` |

The lower shock peaks on berms go with the undelayed G-load (`#161`); the coil also sags less (`#162`).

### Other pinned or limited test values

| Test | Old | New |
| :--- | :--- | :--- |
| Coil static sag, 29er / mullet | `27.8 / 27.7%` | `26.3 / 26.2%` |
| Fork bushing drag at rest | `40–50 N`, falling with stroke | `30–40 N`, constant (`35.0 N`) |
| 115 kg settling time before the `0.1%` sag check | `8 s` | `12 s`: the unstretched friction creeps with a `~3 s` time constant; a `64 kHz` run does the same |
| Coefficient pins (Table C) | as in the constants table | as in the constants table |
| `half.mjs` reference model (Gate 4) | rear G-load delayed, vertical fork wheel mass | same two fixes as the app (`#161`, `F-07`), written separately in the script |

Square-edge shaft speeds, tolerance ±0.03 m/s, edges in the order Square-Edge Hits 1–3, Mixed Enduro 1–3:

| Damper | Old (m/s) | New (m/s) |
| :--- | :--- | :--- |
| GRIP X2 (both wheel setups) | `2.75, 3.86, 4.94, 2.73, 3.69, 4.58` | `2.76, 3.82, 4.90, 2.71, 3.65, 4.56` |
| GRIP2 29er | `2.93, 4.10, 5.26, 2.90, 3.92, 4.86` | `2.91, 4.04, 5.19, 2.87, 3.87, 4.82` |
| GRIP2 mullet | `2.93, 4.10, 5.26, 2.90, 3.91, 4.86` | `2.91, 4.04, 5.19, 2.87, 3.86, 4.82` |
| Float X2, RC2T | unchanged pins | unchanged pins |

### Constants

| Constant | Old | New | Why |
| :--- | :--- | :--- | :--- |
| Coil shaft `damperShaftDiameter_mm` | `10.0` (`108 N`) | `12.7` (`175 N`) | `#162`, `DEC-14` |
| HBO coefficients, Pos 1–5 | linear `1000, 12000, 40000, 100000, 250000` N·s/m | turbulent `2000, 80000, 400000, 1200000, 3500000` N·s²/m² | `#159`, `DEC-15` |
| `FORK_BUSHING_OVERHANG_M` | `0.36 - s` | `0.24` | `#160` |
| Float X2 LSC/LSR `maxClicksOut` | `16` | `18` | `#164`, `DEC-06` |
| Float X2 HSR open | `1030` (`p = 5.27`) | `700` (`p = 1.65`) | `#163`, `DEC-05` |
| `AIR_STROKE_CLAMP_FRACTION` | `0.992` | `1.05`, `1 cc` floor | `#165` |
| Friction width | `v_fric (1 + µN/F_stiction)` | `v_fric = 3 mm/s` | `#158` |
| Substeps | `8 kHz` cap, `STRIBECK_WALL_VEL_BAND_MPS` | `16 kHz` cap, `EIGENVALUE_STEP_LIMIT = 1.8` | `#158` |
| **Re-trimmed:** `BACKSTOP_C_NS_M2` | `5.0e6` | `1.2e7` | keeps the dial corners inside the existing stroke limits |
| **Re-trimmed:** GRIP2 base LSR | `704` | `735` | keeps the fork off top-out after Big Drop (`#138`) |
| **Re-trimmed:** RC2T base LSR | `7000` | `7050` | keeps rear rebound p95 at or under `248 mm/s` |
| **New:** climb platform | none | `600 N`, `0.03 m/s` | `T-12`; off by default |

### Telemetry (`node scripts/telemetry-compare.mjs`, speeds in mm/s)

| Course (GX2 + X2) | Fork p95/max % | Fork comp p95/p99.9 | Fork reb p95/p99.9 | Shock p95/max % | Shock comp p95/p99.9 | Shock reb p95/p99.9 | Bottom-outs F/R |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Braking Bumps | `30.8/38.0 → 31.3/38.7` | `947/1275 → 944/1279` | `607/750 → 606/821` | `33.9/39.0 → 34.0/39.0` | `407/508 → 410/509` | `250/330 → 241/331` | `0/0` |
| Square-Edge Hits | `25.1/38.1 → 25.8/39.8` | `883/1543 → 921/1616` | `568/625 → 587/669` | `37.9/53.5 → 38.0/53.4` | `816/1312 → 817/1313` | `363/481 → 354/477` | `0/0` |
| Big Drop | `29.0/66.9 → 30.1/67.6` | `1683/2172 → 1769/2153` | `879/935 → 895/947` | `34.2/76.5 → 33.9/76.5` | `860/2207 → 839/2238` | `158/257 → 158/273` | `0/0` |
| Berms / G-Outs | `45.8/46.3 → 46.3/46.5` | `86/88 → 92/94` | `190/200 → 196/201` | `63.9/65.0 → 60.9/62.1` | `80/82 → 79/82` | `84/86 → 85/88` | `0/0` |
| Mixed Enduro | `39.0/66.4 → 38.7/67.2` | `608/1941 → 691/1930` | `523/909 → 519/922` | `55.2/75.7 → 55.3/75.8` | `438/1951 → 439/1955` | `263/476 → 258/475` | `0/0` |

| Setup | Window | Fork p95/max % | Fork reb p95 | Shock p95/max % | Shock comp p99.9 | Shock reb p95 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| GX2 + X2 | TRAIL-3 | `37.6/46.3 → 38.2/46.5` | `540 → 540` | `53.8/65.0 → 52.3/62.1` | `1277 → 1279` | `225 → 221` |
| GX2 + X2 | ALL-5 | `38.2/66.9 → 38.5/67.6` | `560 → 566` | `54.3/76.5 → 53.6/76.5` | `2034 → 2051` | `242 → 241` |
| GX2 + coil | TRAIL-3 | `37.5/46.3 → 38.2/46.6` | `541 → 534` | `57.7/76.5 → 53.6/69.3` | `1293 → 1310` | `228 → 226` |
| GX2 + coil | ALL-5 | `38.2/66.5 → 38.4/66.9` | `554 → 561` | `58.4/87.0 → 56.0/86.9` | `2077 → 2083` | `246 → 247` |
| G2 + X2 | TRAIL-3 | `38.0/46.4 → 38.6/46.6` | `574 → 560` | `53.8/65.0 → 52.2/62.1` | `1272 → 1278` | `222 → 221` |
| G2 + X2 | ALL-5 | `38.4/68.3 → 38.6/68.9` | `588 → 580` | `54.3/76.6 → 53.6/76.7` | `2030 → 2050` | `243 → 241` |
| G2 + coil | TRAIL-3 | `37.9/46.4 → 38.6/46.7` | `571 → 555` | `57.7/76.5 → 53.6/69.3` | `1279 → 1309` | `226 → 224` |
| G2 + coil | ALL-5 | `38.4/67.7 → 38.6/68.2` | `581 → 576` | `58.3/87.1 → 56.0/87.0` | `2062 → 2065` | `247 → 247` |

### Findings to Know

- **Eigenvalue limit at the cap.** `|hλ| ≤ 1.8` holds at every step that is not already at `16 kHz`. At the cap it holds on no more than a best-effort basis: a fork reversing under `11–18 kN` of bushing load reaches `3.6` (75 kg) and `5.5` (115 kg) on a `2.0 m` flat landing. Those landings gain no energy and match a `128 kHz` run within `0.2%` of peak stroke. The full bike reaches `3.6` and `5.1` on the same drop, with the same match; on the five courses at stock setup, 75 kg, it stays at or below `1.95`.
- **Berm pitch.** The audit put `±6.26°` of pitch on `bermsGOuts` down to the delayed G-load. Most of it is real: the rollers alone tilt the line between the wheels by `±5.3°`. With the delay gone the range is `-6.2°` to `+6.4°`. The fix is right, but it does not remove the pitch.
- **Firm HBO on the single-end model.** Position 5 now stops a Square-Edge Hits run at `12–15 m/s` with `99–142 g` (`43–54 g` with the linear law). The full bike never reaches the zone there.

## Stage 3 Sign-Off

Every figure that moved or was added in PR-4 ([#176](https://github.com/Sp1kyB/suspension-simulator/pull/176), `#91`, `F-04`, `T-10`, `T-11`), old → new (**owner-approved 2027-01-02**). No tolerance changed (`±0.3` pts on golden peaks, `REBOUND_P95_BAND_MM_S`, `RK4_REAL_LIMIT`). 75 kg rider, stock dials, `7.5 m/s`, 29er unless stated.

### Golden pins: peak travel, fork/shock (%), tolerance ±0.3

Only `brakingBumps` moved on `29er` and `mullet` (`0.2–0.4` pts from `F-04` rider braking inertia + `T-10` wheel slip). All other four courses (`squareEdgeHits`, `bigDrop`, `bermsGOuts`, `mixedEnduro`) are unchanged on `29er` and `mullet`.

| Course | 29er X2 | 29er coil | mullet X2 | mullet coil | 27.5" X2 (new) | 27.5" coil (new) |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Braking Bumps | `38.7/39.0 → 38.5/38.6` | `38.6/35.8 → 38.4/35.5` | `38.4/39.2 → 38.2/38.9` | `38.3/36.1 → 38.1/35.8` | `38.9/38.7` | `38.8/35.5` |
| Square-Edge Hits | `39.8/53.4` (unchanged) | `39.4/51.7` (unchanged) | `39.5/53.3` (unchanged) | `39.2/51.6` (unchanged) | `40.2/53.4` | `39.8/51.6` |
| Big Drop | `67.6/76.5` (unchanged) | `66.9/86.9` (unchanged) | `67.5/76.9` (unchanged) | `66.8/87.1` (unchanged) | `68.0/76.5` | `67.2/86.9` |
| Berms / G-Outs | `46.5/62.1` (unchanged) | `46.6/69.3` (unchanged) | `46.4/61.9` (unchanged) | `46.5/69.0` (unchanged) | `46.6/61.9` | `46.7/69.0` |
| Mixed Enduro | `67.2/75.8` (unchanged) | `66.2/86.5` (unchanged) | `67.0/76.1` (unchanged) | `66.1/86.7` (unchanged) | `67.5/75.8` | `66.5/86.5` |

New `27.5"` static sag pins: Fox 38 `20.0%`, Float X2 `29.4%`, Super Deluxe Coil `26.1%`.

### New `[CALIBRATED ESTIMATE]` constants & contract extension

| Constant / Contract | Old | New | Why |
| :--- | :--- | :--- | :--- |
| `WheelSetupId` (`src/types/suspension.ts`) | `'29er' \| 'mullet'` | `'29er' \| 'mullet' \| '27.5'` | Owner-approved `T-11` / `#131` (deferred from Stage 2) |
| `RIDER_TORSO_CG_HEIGHT_ABOVE_CONTACTS_M` | none (`0`) | `0.20 m` | `F-04` / `#91`: raises elastic `F_arm` on `brakingBumps` from `51.2 N` static to `83.4 N` mean (`+7.2 N` min) while conserving exact tyre weight transfer `X·H/L` |
| `WHEEL_INERTIA_29_KGM2` / `WHEEL_INERTIA_275_KGM2` | none | `0.145` / `0.125 kg·m²` | `T-10` / `#125`: rotational inertia of enduro wheel + tyre + rotor/cassette |
| `TYRE_LONGITUDINAL_STIFFNESS_FACTOR` | none | `12.0` | `T-10` / `#125`: normalised `tanh` longitudinal slip stiffness `C_κ / F_z` bounded by `μ·F_z` |
| `WHEEL_SLIP_REG_SPEED_MPS` | none | `0.5 m/s` | `T-10` / `#125`: low-speed denominator regularisation floor for slip ratio `κ` |
| `BRAKE_LOCKUP_DEMAND_FACTOR` | none | `1.2` | `T-10` / `#125`: ratio of brake demand to `μ·0.5·m_total·g` above which caliper modulation saturates into full skid lock-up |
| `PEDAL_DRIVE_COG_TEETH` / `CASSETTE_COG_TEETH` | fixed `21T` | `10T` standard top cog (`10–52T` 12-speed cassette) | `#91`: owner-approved `10T` standard cog + speed/cadence gear matching; anti-squat stays on `32/21` until reviewed |
| `FREEHUB_ENGAGE_BAND_RADPS` / `STANDALONE_PEDAL_SPEED_RATIO` | none | `1.0 rad/s` / `0.80` | `#91` / `T-10`: `C^1` freehub ramp reaching strictly `0` at `ω_r ≥ ω_target`, and standalone pedalling rolling speed fraction |
| `27.5"` chassis & geometry profile | none | `R_f = R_r = 0.353 m`, `WB = 1.255 m`, `CS = 0.435 m`, `bbDrop = 0.009 m` (`344 mm` BB), `m_bike = 15.20 kg`, `m_uf = 3.70 kg`, `m_ur = 5.20 kg` | `T-11` / `#131`: Size L `27.5"` F/R enduro geometry |

### Telemetry (`node scripts/telemetry-compare.mjs`, speeds in mm/s)

`squareEdgeHits`, `bigDrop`, `bermsGOuts`, and `mixedEnduro` are **bit-identical** to Stage 2.5. Only `brakingBumps` (and therefore `TRAIL-3` / `ALL-5` pooled speed percentiles) moved:

| Course (GX2 + X2) | Fork p95/max % | Fork comp p95/p99.9 | Fork reb p95/p99.9 | Shock p95/max % | Shock comp p95/p99.9 | Shock reb p95/p99.9 | Bottom-outs F/R |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Braking Bumps | `31.3/38.7 → 31.4/38.4` | `944/1279 → 935/1280` | `606/821 → 586/757` | `34.0/39.0 → 34.0/38.7` | `410/509 → 404/501` | `241/331 → 244/332` | `0/0` |
| Square-Edge Hits | `25.8/39.8` (unchanged) | `921/1616` | `587/669` | `38.0/53.4` (unchanged) | `817/1313` | `354/477` | `0/0` |
| Big Drop | `30.1/67.6` (unchanged) | `1769/2153` | `895/947` | `33.9/76.5` (unchanged) | `839/2238` | `158/273` | `0/0` |
| Berms / G-Outs | `46.3/46.5` (unchanged) | `92/94` | `196/201` | `60.9/62.1` (unchanged) | `79/82` | `85/88` | `0/0` |
| Mixed Enduro | `38.7/67.2` (unchanged) | `691/1930` | `519/922` | `55.3/75.8` (unchanged) | `439/1955` | `258/475` | `0/0` |

| Setup | Window | Fork p95/max % | Fork reb p95 | Shock p95/max % | Shock comp p99.9 | Shock reb p95 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| GX2 + X2 | TRAIL-3 | `38.2/46.5` (unchanged) | `540 → 531` | `52.3/62.1` (unchanged) | `1279` (unchanged) | `221 → 226` |
| GX2 + X2 | ALL-5 | `38.5/67.6` (unchanged) | `566 → 558` | `53.6/76.5` (unchanged) | `2051` (unchanged) | `241 → 243` |
| GX2 + coil | TRAIL-3 | `38.2/46.6 → 38.1/46.6` | `534 → 524` | `53.6/69.3` (unchanged) | `1310` (unchanged) | `226 → 227` |
| GX2 + coil | ALL-5 | `38.4/66.9` (unchanged) | `561 → 552` | `56.0/86.9` (unchanged) | `2083` (unchanged) | `247 → 247` |
| G2 + X2 | TRAIL-3 | `38.6/46.6` (unchanged) | `560 → 550` | `52.2/62.1` (unchanged) | `1278` (unchanged) | `221 → 224` |
| G2 + X2 | ALL-5 | `38.6/68.9` (unchanged) | `580 → 571` | `53.6/76.7` (unchanged) | `2050` (unchanged) | `241 → 242` |
| G2 + coil | TRAIL-3 | `38.6/46.7 → 38.5/46.7` | `555 → 544` | `53.6/69.3` (unchanged) | `1309` (unchanged) | `224 → 227` |
| G2 + coil | ALL-5 | `38.6/68.2` (unchanged) | `576 → 569` | `56.0/87.0` (unchanged) | `2065` (unchanged) | `247 → 248` |

### Findings to Know

- **Rider braking bar-load (`F-04`).** Standing on pedals (`y = 0`) and bracing against bars (`x = 0.50 m`, `y ≈ 0.73 m`), the rider's contact line slopes at `~55.6°`, giving a `0.20 m` effective CG lever above that line. Elastic `F_arm` on `brakingBumps` now loads the bars (`83.4 N` mean, `+7.2 N` min, `156.3 N` peak vs. `51.2 N` static) instead of unloading into tension (`46.3 N` mean, `-4.4 N` min in `v2.2.6`), while keeping all 4 damper pairs inside the locked rebound bands (`front p95: 552–571 mm/s` in `[550, 620]`, `rear p95: 242–248 mm/s` in `[240, 248]`). Note: `0.20 m` is bounded by the current `550 mm/s` rebound floor (`0.25 m` drops it to `547.8 mm/s`) and should be revisited in Stage 4–5 calibration (`PR-6`).
- **Modulated trail braking vs. panic lock-up (`T-10`).** Wheels are airborne `~60%` of the time on washboard `brakingBumps`. Releasing caliper torque while airborne and modulating normal trail braking to `μ·F_z` (while applying full lock-up torque when brake demand `> 1.2 · μ · 0.5 · m_total · g`) produces realistic `-6%` to `-8%` slip on bumps, full `-100%` skid lock-up under panic braking (`1.5 g`), and keeps `|hλ| ≤ 1.8` / `< 2.785` across every course.

## PR-5 Terrain Sign-Off

Figures added in PR-5 ([#181](https://github.com/Sp1kyB/suspension-simulator/pull/181), `T-09`), merged by the owner on 2027-01-02. The five existing courses did not move: every telemetry channel and KPI of a full-bike run (GX2 + X2) and a single-end coil run is byte-identical to `0ef3d13` at `5`, `7.5` and `15 m/s` on all three wheel setups, and no existing pin or tolerance changed. 75 kg rider, stock dials, `7.5 m/s`, 29er unless stated.

### New golden pins: peak travel, fork/shock (%), tolerance ±0.3

| Course | 29er X2 | 29er coil | mullet X2 | mullet coil | 27.5" X2 | 27.5" coil |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Rock Garden | `31.1/58.1` | `30.9/57.7` | `30.8/58.4` | `30.5/58.1` | `32.6/57.5` | `32.5/57.0` |
| Sloped Drop | `46.4/64.0` | `46.1/68.1` | `46.8/64.4` | `46.3/68.6` | `47.0/64.0` | `46.6/68.0` |
| Jump Line | `39.2/71.5` | `37.2/83.6` | `39.6/70.9` | `37.7/82.5` | `39.5/71.3` | `38.0/83.3` |

### Telemetry (`node scripts/telemetry-compare.mjs`, speeds in mm/s)

| Course (GX2 + X2) | Fork p95/max % | Fork comp p95/p99.9 | Fork reb p95/p99.9 | Shock p95/max % | Shock comp p95/p99.9 | Shock reb p95/p99.9 | Bottom-outs F/R |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Rock Garden | `25.4/31.1` | `1047/1627` | `412/508` | `39.9/58` | `784/1238` | `430/502` | `0/0` |
| Sloped Drop | `25.3/46.4` | `1166/1261` | `293/313` | `44.6/64` | `545/1343` | `92/122` | `0/0` |
| Jump Line | `36.1/39.2` | `671/1055` | `456/534` | `63/71.5` | `417/1154` | `169/260` | `0/0` |

`TRAIL-3` and `ALL-5` keep their meaning. The script also prints `ALL-8`, which adds the new courses:

| Setup (ALL-5 → ALL-8) | Fork p95 % | Fork reb p95 | Shock p95 % | Shock comp p99.9 | Shock reb p95 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| GX2 + X2 | `38.5 → 36.1` | `558 → 503` | `53.6 → 53.7` | `2051 → 2026` | `243 → 259` |
| GX2 + coil | `38.4 → 35.8` | `552 → 497` | `56 → 55.8` | `2083 → 2037` | `247 → 261` |
| G2 + X2 | `38.6 → 36.8` | `571 → 516` | `53.6 → 53.7` | `2050 → 2032` | `242 → 258` |
| G2 + coil | `38.6 → 36.2` | `569 → 508` | `56 → 55.8` | `2065 → 2040` | `248 → 260` |

### Findings to Know

- **Rebound bands are checked on the original five courses.** `reboundShaftSpeed.test.ts` used to pool whatever courses existed. With all eight, p95 rebound leaves the agreed bands at both ends (see the table: fork under `550`, shock over `248 mm/s`), because the mix of courses changed and not the damping. The test now names the five it was agreed on. Which pool to calibrate against is a decision for PR-6.
- **Jumps are shorter than a rider would make them.** The rider model is passive, so the legs absorb much of the kicker and the bike noses down in the air. The tables are sized for that, and speed is capped at `9 m/s`.
- **Terrain is one height profile.** Rocks span the full width of the trail, as every bump on the existing courses does.

## Berm Removal Sign-Off

Removed on 2027-01-02: the two `1.35 g` pulses on Berms / G-Outs (now G-Outs) and the `1.2 g` pulse on Mixed Enduro. Ground height is unchanged. Before is `origin/feat/physics-overhaul-2.3` (`e11fa2e`). 75 kg, stock dials, `7.5 m/s`. The other six courses are unchanged.

### Golden pins: peak travel, fork / shock (%)

| Wheels | Rear shock | G-Outs fork | G-Outs shock | Mixed Enduro fork | Mixed Enduro shock |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 29er | Float X2 | `46.5 → 26.2` | `62.1 → 45.7` | `67.18 → 67.17` | `75.80 → 75.80` |
| 29er | Super Deluxe Coil | `46.6 → 25.6` | `69.3 → 43.3` | `66.19 → 66.18` | `86.55 → 86.55` |
| mullet | Float X2 | `46.4 → 26.1` | `61.9 → 45.4` | `67.01 → 67.00` | `76.13 → 76.13` |
| mullet | Super Deluxe Coil | `46.5 → 25.6` | `69.0 → 43.0` | `66.10 → 66.09` | `86.69 → 86.69` |
| 27.5 | Float X2 | `46.6 → 26.2` | `61.9 → 45.5` | `67.46 → 67.45` | `75.82 → 75.82` |
| 27.5 | Super Deluxe Coil | `46.7 → 25.7` | `69.0 → 43.1` | `66.46 → 66.46` | `86.55 → 86.54` |

No Mixed Enduro pin moves: the drop sets its peak, and the change is under `0.01` points. Nothing bottoms out, before or after. Packing on G-Outs (29er, Float X2) goes `15.8 → 0.9` % fork and `22.8 → 0.4` % shock; the rear window also starts a wheelbase later now.

### Telemetry (`node scripts/telemetry-compare.mjs`, speeds in mm/s)

| Course | Fork p95/max (%) | Fork comp p95/p99.9 | Fork reb p95/p99.9 | Shock p95/max (%) | Shock comp p95/p99.9 | Shock reb p95/p99.9 | BO F/R |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| G-Outs (`bermsGOuts`) | `46.3% / 46.5% → 26.2% / 26.2%` | `92 / 94 → 92 / 93` | `196 / 201 → 71 / 84` | `60.9% / 62.1% → 44.9% / 45.7%` | `79 / 82 → 77 / 82` | `85 / 88 → 49 / 52` | `0/0` (unchanged) |
| Mixed Enduro | `38.7% / 67.2% → 28.4% / 67.2%` | `691 / 1930 → 823 / 1930` | `519 / 922 → 571 / 922` | `55.3% / 75.8% → 41.5% / 75.8%` | `439 / 1955 → 458 / 1955` | `258 / 475 → 262 / 475` | `0/0` (unchanged) |

| Setup | Window | Fork p95/max (%) | Fork reb p95 | Shock p95/max (%) | Shock comp p99.9 | Shock reb p95 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| fox38/gripX2 + floatX2 | TRAIL-3 | `38.2% / 46.5% → 28.1% / 39.8%` | `531 → 516` | `52.3% / 62.1% → 43.9% / 53.4%` | `1279` (unchanged) | `226 → 210` |
| fox38/gripX2 + floatX2 | ALL-5 | `38.5% / 67.6% → 28.5% / 67.6%` | `558 → 557` | `53.6% / 76.5% → 43.5% / 76.5%` | `2051` (unchanged) | `243 → 240` |
| fox38/gripX2 + floatX2 | ALL-8 | `36.1% / 67.6% → 30.4% / 67.6%` | `503 → 502` | `53.7% / 76.5% → 45% / 76.5%` | `2026 → 2027` | `259 → 257` |
| fox38/gripX2 + superDeluxeCoil | TRAIL-3 | `38.1% / 46.6% → 28.1% / 39.4%` | `524 → 509` | `53.6% / 69.3% → 41.4% / 51.7%` | `1310` (unchanged) | `227 → 219` |
| fox38/gripX2 + superDeluxeCoil | ALL-5 | `38.4% / 66.9% → 28.4% / 66.9%` | `552 → 551` | `56% / 86.9% → 41.2% / 86.9%` | `2083` (unchanged) | `247` (unchanged) |
| fox38/gripX2 + superDeluxeCoil | ALL-8 | `35.8% / 66.9% → 30.2% / 66.9%` | `497` (unchanged) | `55.8% / 86.9% → 43% / 86.9%` | `2037` (unchanged) | `261` (unchanged) |
| fox38/grip2 + floatX2 | TRAIL-3 | `38.6% / 46.6% → 28.7% / 41.4%` | `550 → 536` | `52.2% / 62.1% → 43.9% / 53.2%` | `1278` (unchanged) | `224 → 209` |
| fox38/grip2 + floatX2 | ALL-5 | `38.6% / 68.9% → 29.2% / 68.9%` | `571 → 570` | `53.6% / 76.7% → 43.5% / 76.7%` | `2050` (unchanged) | `242 → 239` |
| fox38/grip2 + floatX2 | ALL-8 | `36.8% / 68.9% → 31.1% / 68.9%` | `516 → 515` | `53.7% / 76.7% → 45% / 76.7%` | `2032 → 2033` | `258 → 256` |
| fox38/grip2 + superDeluxeCoil | TRAIL-3 | `38.5% / 46.7% → 28.8% / 41%` | `544 → 533` | `53.6% / 69.3% → 41.5% / 51.4%` | `1309` (unchanged) | `227 → 219` |
| fox38/grip2 + superDeluxeCoil | ALL-5 | `38.6% / 68.2% → 29.2% / 68.2%` | `569 → 566` | `56% / 87% → 41.2% / 87%` | `2065` (unchanged) | `248` (unchanged) |
| fox38/grip2 + superDeluxeCoil | ALL-8 | `36.2% / 68.2% → 30.9% / 68.2%` | `508` (unchanged) | `55.8% / 87% → 43% / 87%` | `2040 → 2041` | `260` (unchanged) |

Owner-approved on 2027-01-02, after these figures: the rear rebound floor goes from `240` to `238 mm/s`, and G-Outs travel above sag from over `20` to over `4` points. The tables below give results against the old limits.

### Rebound p95 in `reboundShaftSpeed.test.ts` (mm/s, same five courses)

| Setup | Fork (band 550–620) | Shock (band 240–248) | Result |
| :--- | :--- | :--- | :--- |
| gripX2 + floatX2 | `558.32 → 557.20` | `242.69 → 239.77` | Failed the old limit |
| gripX2 + superDeluxeCoil | `552.15 → 552.00` | `247.60 → 247.10` | Passes |
| grip2 + floatX2 | `570.99 → 570.94` | `241.88 → 239.57` | Failed the old limit |
| grip2 + superDeluxeCoil | `570.29 → 569.03` | `247.88 → 247.73` | Passes |

### G-Outs peak travel above static sag, single-end model (points, limit over 20)

| Setup | Before → after | Result |
| :--- | :--- | :--- |
| Fox 38 GRIP2 | `27.9 → 5.8` | Failed the old limit |
| Fox 38 GRIP X2 | `27.8 → 5.6` | Failed the old limit |
| Float X2 | `34.6 → 16.2` | Failed the old limit |
| Super Deluxe Coil | `47.6 → 16.2` | Failed the old limit |

### Low-speed compression on G-Outs: peak travel saved by closing the dial (points)

| Model | Setup | Before → after | Limit |
| :--- | :--- | :--- | :--- |
| Single-end | Fox 38 GRIP X2 | `1.47 → 3.48` | over 0.25 |
| Single-end | Fox 38 GRIP2 | `1.12 → 2.68` | over 0.25 |
| Single-end | Float X2 | `0.53 → 7.38` | over 0.25 |
| Single-end | Super Deluxe Coil | `1.43 → 2.76` | over 0.25 |
| Full bike | Fork beside Float X2 | `1.89 → 2.68` | over 0.5 |
| Full bike | Float X2 | `1.01 → 5.98` | over 0.5 |
| Full bike | Fork beside coil | `1.85 → 2.32` | over 0.5 |
| Full bike | Super Deluxe Coil | `1.52 → 2.76` | over 0.5 |

## Stage 4 Sign-Off

Figures that moved in PR-6 ([#184](https://github.com/Sp1kyB/suspension-simulator/pull/184): `F-06`, `F-08`, `T-29`, `T-30`, `#103`, `#114`), old → new, **approved by the owner on 2027-01-02**, with closing `#103` and `#114`. Old is the 2.3 branch after the [berm removal](#berm-removal-sign-off) (`4aa82ec`). 75 kg rider, stock dials, `7.5 m/s`, 29er unless stated. No tolerance changed.

### What changed

| Change | Old | New | Why |
| :--- | :--- | :--- | :--- |
| Ground contact (`F-06`) | Tyre force always vertical | Square to the path the wheel rolls along, so a bump also pushes the wheel back | The path is that of a rigid circle, so its normal points at the axle. The push loads the fork along its slope |
| Fork angle (`F-08`) | Fixed `63.9°` and wheelbase | The fork leans with the frame, and diving carries the axle back | One length constraint gives stroke, speed and lever, so it adds no energy |
| `RIDER_DAMPING_RATIO` | `0.35` | `0.37` | Keeps rear rebound p95 inside `238–248 mm/s` with both changes on. GRIP2 + Float X2 gives `233.7` at `0.35`, `235.9` at `0.36` and `239.3` at `0.37` |
| Fork lean limits | none | exact to `25°` nose-up and `45°` nose-down, then eased over `10°` | The solver failed at `64°` nose-up in the air, where the fork lies flat. The bike only gets there off the ground |

### Test limits (approved)

| Test | Old | New |
| :--- | :--- | :--- |
| Fork rebound p95 band (`reboundShaftSpeed.test.ts`) | `550–620 mm/s`, set for `#138` | `651–730 mm/s`, the measured S1 band it had before `#138`. Results: `671–704`. Owner-approved 2027-01-02 |
| Rear rebound p95 band | `238–248 mm/s` | unchanged. Results: `239–245` |
| Courses in the rebound check | the original five | unchanged, owner-approved 2027-01-02 |
| Front load gain under braking (two tests) | `X·H/L` with a fixed wheelbase | the same balance over the wheelbase left after the fork dives. Same tolerances |
| `QuarterBikeSolver` comparison (Gate 4) | all full-bike physics except contact-patch braking | `F-06` and `F-08` are switched off too, because one end alone has no pitch or push |
| `half.mjs` (Gate 4) | vertical contact, fixed fork | both changes and `0.37`, written separately. Peaks agree within `0.03` points (limit `1.0`) |

### Golden pins: peak travel, fork/shock (%), tolerance ±0.3

| Course | 29er X2 | 29er coil | mullet X2 | mullet coil | 27.5" X2 | 27.5" coil |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Braking Bumps | `38.5/38.6 → 44.0/39.0` | `38.4/35.5 → 43.8/35.8` | `38.2/38.9 → 43.6/39.2` | `38.1/35.8 → 43.3/36.2` | `38.9/38.7 → 44.5/39.1` | `38.8/35.5 → 44.3/36.1` |
| Square-Edge Hits | `39.8/53.4 → 56.7/55.7` | `39.4/51.7 → 56.5/55.8` | `39.5/53.3 → 56.4/56.3` | `39.2/51.6 → 56.2/56.6` | `40.2/53.4 → 57.2/56.3` | `39.8/51.6 → 57.1/56.5` |
| Big Drop | `67.6/76.5 → 70.0/75.5` | `66.9/86.9 → 68.9/86.5` | `67.5/76.9 → 69.8/75.9` | `66.8/87.1 → 68.7/86.7` | `68.0/76.5 → 70.4/75.5` | `67.2/86.9 → 69.2/86.5` |
| G-Outs | `26.2/45.7 → 27.4/45.6` | `25.6/43.3 → 26.8/43.2` | `26.1/45.4 → 27.4/45.4` | `25.6/43.0 → 26.7/42.9` | `26.2/45.5 → 27.5/45.4` | `25.7/43.1 → 26.8/43.0` |
| Mixed Enduro | `67.2/75.8 → 69.0/74.7` | `66.2/86.5 → 67.7/86.0` | `67.0/76.1 → 68.8/75.0` | `66.1/86.7 → 67.4/86.2` | `67.5/75.8 → 69.3/74.7` | `66.5/86.5 → 68.0/86.0` |
| Rock Garden | `31.1/58.1 → 42.2/56.1` | `30.9/57.7 → 43.6/55.6` | `30.8/58.4 → 41.7/56.8` | `30.5/58.1 → 43.1/56.5` | `32.6/57.5 → 44.6/56.1` | `32.5/57.0 → 45.5/55.6` |
| Sloped Drop | `46.4/64.0 → 47.9/65.3` | `46.1/68.1 → 47.3/70.5` | `46.8/64.4 → 48.2/65.4` | `46.3/68.6 → 47.5/70.5` | `47.0/64.0 → 48.4/65.0` | `46.6/68.0 → 47.9/69.9` |
| Jump Line | `39.2/71.5 → 40.3/71.2` | `37.2/83.6 → 39.7/82.8` | `39.6/70.9 → 40.8/70.7` | `37.7/82.5 → 39.8/81.7` | `39.5/71.3 → 41.1/70.9` | `38.0/83.3 → 40.2/82.3` |

### Telemetry (`node scripts/telemetry-compare.mjs`, speeds in mm/s)

| Course (GX2 + X2) | Fork p95/max % | Fork comp p95/p99.9 | Fork reb p95/p99.9 | Shock p95/max % | Shock comp p95/p99.9 | Shock reb p95/p99.9 | Bottom-outs F/R |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Braking Bumps | `31.4/38.4 → 36.2/44` | `935/1280 → 1253/1570` | `586/757 → 702/836` | `34/38.7 → 33.6/39` | `404/501 → 403/520` | `244/332 → 244/345` | `0/0` |
| Square-Edge Hits | `25.8/39.8 → 25.6/56.7` | `921/1616 → 1842/3578` | `587/669 → 780/958` | `38/53.4 → 35.6/55.7` | `817/1313 → 788/1263` | `354/477 → 431/538` | `0/0` |
| Big Drop | `30.1/67.6 → 31.4/70` | `1769/2153 → 1879/2336` | `895/947 → 906/943` | `33.9/76.5 → 33.8/75.5` | `839/2238 → 1124/2291` | `158/273 → 156/262` | `0/0` |
| G-Outs | `26.2/26.2 → 27.4/27.4` | `92/93 → 100/101` | `71/84 → 79/89` | `44.9/45.7 → 44.9/45.6` | `77/82 → 78/83` | `49/52 → 48/50` | `0/0` |
| Mixed Enduro | `28.4/67.2 → 30.5/69` | `823/1930 → 1222/3353` | `571/922 → 711/915` | `41.5/75.8 → 41.3/74.7` | `458/1955 → 450/2058` | `262/475 → 261/507` | `0/0` |
| Rock Garden | `25.4/31.1 → 29.6/42.2` | `1047/1627 → 1525/2166` | `412/508 → 571/696` | `39.9/58 → 39.9/56.1` | `784/1238 → 747/1194` | `430/502 → 431/537` | `0/0` |
| Sloped Drop | `25.3/46.4 → 26.1/47.9` | `1166/1261 → 1244/1625` | `293/313 → 290/307` | `44.6/64 → 45/65.3` | `545/1343 → 575/1288` | `92/122 → 92/115` | `0/0` |
| Jump Line | `36.1/39.2 → 39/40.3` | `671/1055 → 717/1118` | `456/534 → 563/676` | `63/71.5 → 62.8/71.2` | `417/1154 → 407/1137` | `169/260 → 161/242` | `0/0` |

| Setup | Window | Fork p95/max % | Fork reb p95 | Shock p95/max % | Shock comp p99.9 | Shock reb p95 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| GX2 + X2 | TRAIL-3 | `28.1/39.8 → 30.5/56.7` | `516 → 628` | `43.9/53.4 → 43.8/55.7` | `1279 → 1219` | `210 → 212` |
| GX2 + X2 | ALL-5 | `28.5/67.6 → 30.7/70` | `557 → 678` | `43.5/76.5 → 43.3/75.5` | `2051 → 2136` | `240 → 241` |
| GX2 + X2 | ALL-8 | `30.4/67.6 → 33.7/70` | `502 → 622` | `45/76.5 → 45/75.5` | `2027 → 2092` | `257 → 258` |
| GX2 + coil | TRAIL-3 | `28.1/39.4 → 30.5/56.5` | `509 → 630` | `41.4/51.7 → 41.3/55.8` | `1310 → 1273` | `219 → 221` |
| GX2 + coil | ALL-5 | `28.4/66.9 → 30.5/68.9` | `551 → 671` | `41.2/86.9 → 41/86.5` | `2083 → 2167` | `247 → 244` |
| GX2 + coil | ALL-8 | `30.2/66.9 → 33.7/68.9` | `497 → 622` | `43/86.9 → 42.6/86.5` | `2037 → 2163` | `261` |
| G2 + X2 | TRAIL-3 | `28.7/41.4 → 31.4/59.9` | `536 → 658` | `43.9/53.2 → 43.8/56.5` | `1278 → 1248` | `209 → 212` |
| G2 + X2 | ALL-5 | `29.2/68.9 → 31.6/71.3` | `570 → 704` | `43.5/76.7 → 43.2/75.6` | `2050 → 2115` | `239` |
| G2 + X2 | ALL-8 | `31.1/68.9 → 34.7/71.3` | `515 → 644` | `45/76.7 → 45/75.6` | `2033 → 2085` | `256 → 257` |
| G2 + coil | TRAIL-3 | `28.8/41 → 31.4/59.7` | `533 → 657` | `41.5/51.4 → 41.3/56.7` | `1309 → 1305` | `219 → 220` |
| G2 + coil | ALL-5 | `29.2/68.2 → 31.4/70.3` | `566 → 700` | `41.2/87 → 40.9/86.6` | `2065 → 2173` | `248 → 244` |
| G2 + coil | ALL-8 | `30.9/68.2 → 34.5/70.3` | `508 → 643` | `43/87 → 42.6/86.6` | `2041 → 2160` | `260` |

Against the ride data (`ALL-5`, GX2 + X2):

| Measure | S1 | Old | New |
| :--- | :--- | :--- | :--- |
| Fork rebound p95 | `651–730` | `557` | `678` |
| Shock rebound p95 | `240–248` | `240` | `241` |
| Fork compression p99.9 | `2556–3190` | `2018` | `3384` (GRIP2 `3707`): now `6%` to `16%` over |
| Shock compression p99.9, `TRAIL-3` | `1053–1170` | `1279` | `1219`: `4%` over |
| Fork travel p95 | `57%` | `28.5%` | `30.7%`: **still short** |
| Fork travel max | `86%` | `67.6%` | `70.0%` |

### Tried and not adopted

| Item | Result | Decision |
| :--- | :--- | :--- |
| Progressive tyre (`T-30`) | `TRAIL-3` shock compression p99.9 rises from about `1205` to `1347–1466 mm/s` and fork compression to as much as `3963 mm/s`, both further from S1 | Keep the linear tyre |
| Air warming up and cooling (`T-29`) | Time constants of `0.5–5 s` move travel p95 by about `1.5` points or less. No measured time constant was found | Keep `γ = 1.3` |
| Float X2 port-gap force (`T-29`) | Without it, Big Drop fork max goes from `70.3%` to `71.0%` and the least fork stroke afterwards from `1.3` to `7.2 mm`. Little else moves | Keep it |
| Taller Big Drop | At `1.6 m` the fork extends to `0.8 mm` after landing, which breaks the `1 mm` check of `#138`. At `2.0 m` fork max is `77.9%` and p95 barely moves | Keep `1.35 m` (owner-approved 2027-01-02) |
| Fore-aft recoil of frame and rider from a bump | A trial gave Square-Edge fork travel of `55.6%` against `56.1%` without it | Left out |

The trials ran on prototypes before the rider damping was final, and before the berm removal, so their figures differ from the tables above.

### Findings to Know

- **Travel use (`#103`).** S1 never bottoms out either, so no bottom-outs on stock settings matches the ride data. Fork travel p95 is the remaining gap. Rider stiffness and damping hardly move it. Cornering load did, and it went with the berms (`38.6%` with it), so the gap waits for `T-36`. Counting only the stretches with obstacles gives `38%`.
- **Rear compression (`#114`).** The trail courses are within `4%` of S1. The `ALL-5` figure (`2136 mm/s`) comes from flat landings, which S1 is not known to contain.
- **Mullet and 27.5" rebound.** Shock rebound p95 is up to `255` and `253 mm/s`, over the `248` limit that is checked on the 29er only.
- **Simplifications.** The backward push does not pitch the frame, forward speed stays constant, and the fork wheel's fore-aft inertia (`F-07`) keeps the static head angle.
- **Solve time.** A warm 12 s run takes about `96 ms` in Node, against `89 ms` with both changes switched off.
