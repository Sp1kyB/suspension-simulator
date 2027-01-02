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

## Change Log

| Date | Stage | Constant or contract | Old | New | Comparison result | PR |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 2027-01-01 | Stage 2 | Unified frozen contracts (`src/types/**`, `14 → 16` slab channels) + `tests/liveStreaming.test.tsx:91` 1 s payload budget | `14` channels (`29,400 B` cap), 17 unused branded types, dead `contactPatch_m` | `16` channels (`33,600 B` cap, owner-approved 2027-01-01), `turbulentCoeffsByPosition_Ns2_m2`, `ClimbSwitchMode`, `LinkageArchitectureId`, `PedallingConfig`, `PAUSE_LIVE`/`RESUME_LIVE` | Identical to Stage 1 baseline across all 4 damper pairs and 5 courses (zero behaviour change) | [#173](https://github.com/Sp1kyB/suspension-simulator/pull/173) |
| 2027-01-01 | Stage 1 | Baseline harness (`scripts/telemetry-compare.mjs`, `docs/audits/telemetry-datasets.md`) | None | Repeatable per-course, `TRAIL-3`, `ALL-5` harness + S1/S2 provenance | `v2.2.6` X2+GX2: Fork `p95=38.2%/66.9%`, reb `560`; Shock comp `p99.9`: `TRAIL-3=1,277`, `ALL-5=2,034`, reb `242 mm/s` | [#172](https://github.com/Sp1kyB/suspension-simulator/pull/172) |
