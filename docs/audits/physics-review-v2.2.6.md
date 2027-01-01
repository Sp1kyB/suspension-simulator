# Suspension Simulator: Physics, Mathematics & Data Provenance Review (`v2.2.6`)

> **Audit Date:** 2027-01-01 · **Baseline:** `v2.2.6` (`main` commit `54f85e5`, `package.json` `2.2.6`) · **Mode:** Strictly Read-Only (zero `src/**` or `tests/**` changes).
> **Supersedes:** [physics-review-v1.1.0.md (archived, superseded)](../archive/physics-review-v1.1.0.md) (`v1.0.13`, commit `8c960b7`).
> **Companion Docs:** [physics-overhaul.md](../plan/physics-overhaul.md) · [telemetry-review-v2.1.1.md](./telemetry-review-v2.1.1.md) · [ISSUE_TRACKER.md](./ISSUE_TRACKER.md) · [DECISIONS_AND_RISKS.md](../DECISIONS_AND_RISKS.md)

---

## Executive Verdict

All **16/16 physics & kinematics test suites (`329/329` tests)** pass on `v2.2.6` (`54f85e5`). However, an independent first-principles audit of the live equations, RK4 stability eigenvalues, external OEM manuals, academic literature, and read-only simulation probes proves that **prior calibration baselines (`v2.1.4`–`v2.2.1`) cannot be treated as ground truth** until structural and numerical defects are fixed first:

1. **Two Critical RK4 Instabilities (`N-01`, `N-02`):** Loaded front-fork Stribeck friction (`|hλ| = 4.48–9.89` at `1 kHz`, [#158](https://github.com/Sp1kyB/suspension-simulator/issues/158)) and Super Deluxe Coil HBO Pos 5 (`|hλ| = 5.11` at `4 kHz`, **`4.28` even at `8 kHz`**, [#159](https://github.com/Sp1kyB/suspension-simulator/issues/159)).
2. **Five High-Impact Formulation Bugs (`F-01`–`F-05`):** Inverted (USD) fork bushing overhang on a right-side-up Fox 38 ([#160](https://github.com/Sp1kyB/suspension-simulator/issues/160)), load-scaled `v_reg` erasing Stribeck breakaway ([#158](https://github.com/Sp1kyB/suspension-simulator/issues/158)), linear laminar HBO vs. turbulent Bernoulli `v|v|` ([#159](https://github.com/Sp1kyB/suspension-simulator/issues/159)), zero horizontal braking inertia on the sprung rider ([#91](https://github.com/Sp1kyB/suspension-simulator/issues/91)), and rear-delayed global `externalG` driving `±6.26°` spurious pitch swings on `bermsGOuts` ([#161](https://github.com/Sp1kyB/suspension-simulator/issues/161)).
3. **Invalid OEM Parameters:** Super Deluxe Coil damper shaft diameter is **`12.7 mm` (`1/2"`)**, not `10.0 mm` (`174.7 N` vs. `108.3 N`, `-38%`, [#162](https://github.com/Sp1kyB/suspension-simulator/issues/162)); Float X2 LSC/LSR `maxClicksOut: 16` conflicts with RideFox 2021–2024 manuals recommending `16–18` clicks out (`≥ 18`, [#164](https://github.com/Sp1kyB/suspension-simulator/issues/164)); Float X2 HSR envelope creates a dead open half (`p = 5.267`, clicks `6–8` out flat at `1030 N·s/m`, [#163](https://github.com/Sp1kyB/suspension-simulator/issues/163)).
4. **Reframed `#114` (Rear Compression Tail):** Live probe proves `POOLED TRAIL-3` (`brakingBumps + squareEdgeHits + bermsGOuts`) Float X2 `p99.9` compression is **`1,277 mm/s`** (vs. S1 `1,053–1,170 mm/s`); the `2,034 mm/s` tail comes **exclusively from flat-landing drops** (`bigDrop 2,207`, `mixedEnduro 1,951`), not broken rear HSC damping.

> **No physics code, tests, or constants are modified by this audit PR.** All fixes wait for owner review of the Decision Queue (`DEC-01`–`DEC-16`).

---

## 1. Foundational Mathematics & Numerical Stability Findings

*(Reference mass properties at default 75 kg rider + 3.5 kg gear + 15.5 kg 29er: `m_sf=32.81 kg`, `m_sr=51.99 kg`, `M=84.80 kg`, `m_d=74.03 kg`, `m_b=10.77 kg`, `I_b=0.9 kg·m²`, `I_d=8.0 kg·m²`. Effective frame corner masses `m_eff` = **`1.665 kg` (F)** / **`2.085 kg` (R)**; series reduced masses `μ` = **`1.162 kg` (F)** / **`1.500 kg` (R)** vs. `3.446 / 4.851 kg` in `QuarterBikeSolver`.)*

| Finding | Severity | GH # | Location | Summary & Quantitative Evidence |
| :--- | :---: | :---: | :--- | :--- |
| **`N-01`** | **Critical** | [#158](https://github.com/Sp1kyB/suspension-simulator/issues/158) | `fullBikeSolver.ts:90,173-211`, `endStopsAndFriction.ts:131` | Under `1–10 kN` front tyre loads, `v_reg` stretches to `16–108 mm/s`, pushing a `3.3–8.3 kN·s/m` slope outside the `|v_s| < 15 mm/s` (`4 kHz`) gate into `1 kHz`: `|hλ| = 4.48` (`1 kN`), `8.62` (`3 kN`), `9.89` (`10 kN`) — up to **`3.55×` past RK4's limit (`2.7853`)**. |
| **`N-02`** | **Critical** | [#159](https://github.com/Sp1kyB/suspension-simulator/issues/159) | `models.ts:245`, `coilSpring.ts:113`, `fullBikeSolver.ts:183-209` | `c_hbo = 250,000 N·s/m` (Pos 5) exceeds RK4's `2.7853` limit at `4 kHz` from `s ≈ 59.4 mm` (`|hλ| = 5.108` at `62 mm`, where `s < S_max` so `8 kHz` does not trigger) and hits **`4.284` even at `8 kHz`** at `65 mm`. |
| **`F-01`** | **High** | [#160](https://github.com/Sp1kyB/suspension-simulator/issues/160) | `kinematicsAdapter.ts:32-35,225-232` | `overhang_m = 0.36 - stroke_m` models an **inverted (USD)** fork. A right-side-up Fox 38 has both bushings in the lower casting at constant axle distance (`~0.24 m`). Inflates static drag `~1.5×` and reverses stroke trend. |
| **`F-02`** | **High** | [#158](https://github.com/Sp1kyB/suspension-simulator/issues/158) | `endStopsAndFriction.ts:122-133` | `v_reg = 41–108 mm/s >> v_brk = 12 mm/s` under load erases the Gaussian Stribeck breakaway peak and turns Coulomb bushing drag into an `~7.2–8.3 kN·s/m` phantom viscous damper across `|v| < 0.1 m/s`. |
| **`F-03`** | **High** | [#159](https://github.com/Sp1kyB/suspension-simulator/issues/159) | `coilSpring.ts:109-115` | Linear laminar HBO (`c_hbo · u² · v_s`) instead of turbulent Bernoulli orifice law (`v_s |v_s|`). Over-damps slow hits `5×` and under-damps slams `2×`. |
| **`F-04`** | **High** | [#91](https://github.com/Sp1kyB/suspension-simulator/issues/91) | `fullBikeSolver.ts:815-854`, `riderBody.ts:198-215` | Zero horizontal braking inertia on sprung rider. Live probe on `brakingBumps`: elastic `F_arm` drops from `51.2 N` static (`7.0%`) to `46.3 N` mean (`-4.4 N` tensile min) instead of loading the bars. *(Also `17°` steady slope implies `g cos 17° = 0.956 g`, not `1.0 g`.)* |
| **`F-05`** | **High** | [#161](https://github.com/Sp1kyB/suspension-simulator/issues/161) | `fullBikeSolver.ts:547-562,815-853`, `scenarios.ts:200-241` | Rear-delaying global `externalG` by `τ = L_wb / v` on time-indexed `bermsGOuts` drives spurious **`[-6.26°, +6.26°]` (`12.52°` span)** frame pitch swings at `7.5 m/s` (`11.35°` at `2.0 m/s`). |
| **`F-06`** | **Med** | [#168](https://github.com/Sp1kyB/suspension-simulator/issues/168) | `fullBikeSolver.ts:580-652`, `axlePath.ts` | Strictly vertical tyre contact omits horizontal step-impact forces on `55/85/115 mm` edges (normal tilts back `31.6°/39.5°/46.3°`; `F_x = -1.046 F_z` at `115 mm`). |
| **`F-07`** | **Med** | [#168](https://github.com/Sp1kyB/suspension-simulator/issues/168) | `fullBikeSolver.ts:570-599,808` | Inclined-fork unsprung mass omits horizontal KE (`m_u_eff = m_u / sin²(63.9°) = 4.774 kg` vs. `3.85 kg`, **`+24.0%`** error). |
| **`F-08`** | **Med** | [#168](https://github.com/Sp1kyB/suspension-simulator/issues/168) | `fullBikeSolver.ts:378,571,624` | Fixed `HTA = 63.9°` & wheelbase under full fork dive (`θ_b = -6.91°` → `HTA = 70.81°`, **`-25.3%`** bushing `cos`, **`-29.0%`** anti-dive `cot`, `-74.8 mm` wheelbase). |
| **`F-09`** | **Med** | [#165](https://github.com/Sp1kyB/suspension-simulator/issues/165) | `airSpring.ts:107,138-147,188,244`, `oemSpecs.ts:51` | Obsolete `AIR_STROKE_CLAMP_FRACTION = 0.992` zeroes `2,820 kN/m` stiffness and drops **`1,559 N`** on Float X2 (4 tok) despite `≥12.3 cc` safe full-stroke volumes post-`#97`. Dynamic port mixing also creates a `208 N` reversible hump near `s_eq`. |
| **`F-10`** | **Med** | [#163](https://github.com/Sp1kyB/suspension-simulator/issues/163) | `models.ts:177`, `damper.ts:95` | Float X2 HSR `1030/1050/1800` at click `4/8` yields `p = 5.267` (`c0=1800, c1=1411.1, c2=1199.2, c3=1094.8, c4=1050.0, c5=1034.4, c6=1030.5, c7=1030.0, c8=1030.0`). Last click jumps `50.5%` of range. |
| **`N-05`** | **Med** | [#166](https://github.com/Sp1kyB/suspension-simulator/issues/166) | `computeKpis.ts:76-144` | `bottomOutCount`, `peakTravel_mm`, `peakTyreForce_N`, and `airborneTime_s` read the `500 Hz` (`2.0 ms`) slab, aliasing `0.48 ms` front backstop bounce pulses. |
| **`LiveDyno`** | **Med** | [#167](https://github.com/Sp1kyB/suspension-simulator/issues/167) | `liveStepper.ts:250-251` | Clamps `stroke_m` to `[0.001, 0.995] * S_max` without zeroing `shaftVel_mps`. |

### Verified Sound Subsystems (Acceptable Simplifications)
- **4-Bar Horst-Link Closure & Virtual-Work Derivatives (`horstLinkSolver.ts:127-292`):** Exact circle–circle closure (`< 1e-6 mm`), `d²E/dθ²`, `d(LR)/dθ`, `brakePatchSlope`, `drivePatchSlope` (`AR = 32.3%`, `AS = 111.2%` near sag).
- **Rigid-Circle Envelope (`axlePath.ts:27-108`):** Supermodular divide-and-conquer search is exact (Topkis's theorem); trapezoidal derivative is strictly `C¹`.
- **Damper Passivity (`damper.ts:44-56`), Mass/CG Conservation, Energy Consistency (`fullBikeSolver.ts:1136-1193`), Hermite Air LUT (`< 1e-11`), & Tyre PE Quadrature (`< 0.05%` error):** All sound.

---

## 2. Prior Audit Reconciliation Table (`physics-review-v1.1.0.md`, `telemetry-review-v2.1.1.md`, `ISSUE_TRACKER.md`)

| Prior Finding / ID | Verdict | Independent Evidence (`file:line`, live probe, or OEM check) |
| :--- | :---: | :--- |
| **`PHY-01` (`#88`)** | **CONFIRMED** *(resolved `v2.0.0`)* | `fullBikeSolver.ts:359-868` couples both ends (`12` states). `QuarterBikeSolver` intentionally single-end for `1:1 Bench` / `Live Dyno`. |
| **`PHY-02` (`#89`)** | **CONFIRMED** *(uncalibrated)* | Sprung rider cuts `squareEdgeHits`/`bigDrop` peak travel `> 10 pts` vs. rigid; `f_z=2.75 Hz, ζ=0.35` sit at stiff top of literature (`1–3 Hz`). |
| **`PHY-03` (`#90`)** | **CONFIRMED** *(tags incomplete)* | Generic 4-bar (`2.804→2.217`) matches enduro envelope, but `oemSpecs.ts:154-170` & `frameGeometry.ts:152-162` still tag `VERIFIED_OEM`, and `Plan.md:93` still names Specialized/Santa Cruz ([#169](https://github.com/Sp1kyB/suspension-simulator/issues/169)). |
| **`PHY-04` (`#91`)** | **MISDIAGNOSED** | Braking landed (`16c6d01`), **but** omits rider horizontal braking inertia (`F-04`: `F_arm` drops `51.2 → 46.3 N` mean, `-4.4 N` min). Pedalling remains unwired. |
| **`PHY-05` (`#92`)** | **CONFIRMED** *(resolved `v2.1.0`)* | `axlePath.ts:27-108` exact rigid-wheel envelope (`7.27 m/s` vs. `7.76` unsmoothed on `115 mm` step). Horizontal impact omitted (`F-06`, [#168](https://github.com/Sp1kyB/suspension-simulator/issues/168)). |
| **`PHY-06` (`#93`)** | **CONFIRMED** *(partial)* | Fixed `γ_dyn = 1.3` (`models.ts:74,158`) lacks thermal relaxation (`-12.3%` below adiabatic `1.4`, `+49.7%` above isothermal `1.0`). |
| **`PHY-07` (`#94`)** | **MISDIAGNOSED** | Assumed `10.0 mm` shaft (`108.3 N`, `27.79%` sag). OEM Super Deluxe Coil shaft is **`12.7 mm` (`1/2"`)**, giving **`174.7 N`** (`+61%`, ~`26.1%` sag, [#162](https://github.com/Sp1kyB/suspension-simulator/issues/162)). |
| **`PHY-08` (`#95`) & `#87`** | **CONFIRMED** *(incomplete)* | Fox 38 GRIP2 (`6/5`), GRIP X2 (`18/8/16/8`), `30.836 mm` bore, `10 cc` spacers verified. Float X2 LSC/LSR `16` clicks conflicts with RideFox `16–18` (`≥ 18`, [#164](https://github.com/Sp1kyB/suspension-simulator/issues/164)). |
| **`PHY-09` (`#96`)** | **MISDIAGNOSED** | Fix implemented USD overhang (`F-01`, [#160](https://github.com/Sp1kyB/suspension-simulator/issues/160)) and load-scaled `v_reg` erasing stiction (`F-02`) and breaking `1 kHz` RK4 (`N-01`, [#158](https://github.com/Sp1kyB/suspension-simulator/issues/158)). |
| **`PHY-10` (`#97`)** | **CONFIRMED** *(stale clamp)* | `195 cc` yields `18.05 cc` (`8.03:1` CR) at full stroke; obsolete `0.992` clamp remains (`F-09`, [#165](https://github.com/Sp1kyB/suspension-simulator/issues/165)). |
| **`PHY-11` (`#47`)** | **CONFIRMED** *(6-DOF fixed)* | Live probe on `bermsGOuts`: 6-DOF closing Float X2 LSC reduces dive at both `75 kg` (`-0.69 pts`) and `115 kg` (`-0.22 pts`); only legacy 2-DOF at `115 kg` inverts (`+0.45 pts`). |
| **`GH-103` (`#103`)** | **CONFIRMED** | Live probe: `BO = 0` on all 5 courses; `bigDrop` fork `66.9%`, X2 `76.5%`, coil `87.2%`; pooled fork `p95 = 38.2%` vs. S1 `57%` / `86%`. |
| **`GH-104` (`#104`)** | **MISDIAGNOSED** | Pos 1→5 saves `1.87 pts` (`75 kg`) / `2.52 pts` (`115 kg`) on `2.0 m` drop, **but** linear `c_hbo = 250,000` breaks RK4 even at `8 kHz` (`N-02`, `F-03`, [#159](https://github.com/Sp1kyB/suspension-simulator/issues/159)). |
| **`PHY-11` (`#112`) & `#138`** | **OVERSTATED / MISDIAGNOSED** | `bigDrop` fork rebound `p95` is already **`879 mm/s`**; `bermsGOuts` (`190 mm/s`) drags pooled `p95` to `560 mm/s`. Retuning before fixing `F-01`/`F-02` produced Float X2 HSR `p = 5.267` ([#163](https://github.com/Sp1kyB/suspension-simulator/issues/163)). |
| **`PHY-12` (`#113`)** | **OVERSTATED** | Per-course X2 rebound `p95`: `squareEdgeHits 363`, `mixedEnduro 263`, `brakingBumps 250`, `bigDrop 158`, `bermsGOuts 84 mm/s`. Tight `[240, 248]` pin overfits 1 dataset (`S1`). |
| **`PHY-13` (`#114`)** | **MISDIAGNOSED** | **`POOLED TRAIL-3` X2 comp `p99.9 = 1,277 mm/s`** (vs. S1 `1,053–1,170`); `2,034 mm/s` tail is purely from flat drops (`bigDrop 2,207`, `mixedEnduro 1,951`). |
| **`ISS-002..014`** | **CONFIRMED** *(new regressions)* | `329/329` tests pass, **but** `N-01` and `N-02` violate RK4 stability in `FullBikeSolver` post-`v2.1.2`. |
| **`ISS-010` (`#19`)** | **CONFIRMED** *(partial)* | `accStats` uses `1–8 kHz`, **but** `bottomOutCount`, `peakTravel_mm`, `peakTyreForce_N` still read `500 Hz` slab (`N-05`, [#166](https://github.com/Sp1kyB/suspension-simulator/issues/166)). |
| **Tyre stiffness (`85/95 N/mm`)** | **CONFIRMED** *(stale tag)* | Dressel & Sadauckas (2020/2025) report `~20–60 N/mm` linear progressive; `oemSpecs.ts:165-166,187-188` still tags `[VERIFIED]` ([#169](https://github.com/Sp1kyB/suspension-simulator/issues/169)). |

---

## 3. Parameter Provenance Audit Summary

| Parameter | File:Line | Current Value | Authoritative Source Value | Status | Action / Issue |
| :--- | :--- | :--- | :--- | :---: | :--- |
| Fox 38 PSI / spacers / `1.214"` bore / GRIP2 & GRIP X2 clicks | `models.ts:60-104` | `140/89 PSI`, `2/5 × 10 cc`, `30.836 mm`, `16/8/16/8` (`10/5/6/5`), `18/8/16/8` | RideFox 38 GRIP2 & MY2025 GRIP X2 manuals | `VERIFIED` | Keep |
| Float X2 max PSI / `0.25 in³` spacers | `models.ts:144-149` | `300 PSI`, max `4 × 4.097 cc` | RideFox MY2021–2025 `230×65` manual | `VERIFIED` | Keep |
| **Float X2 LSC / LSR clicks** | `models.ts:164,166` | **`16` clicks** | RideFox 2021–2024 charts: `16–18` clicks out (`≥ 18`) | **`INVALID`** | [#164](https://github.com/Sp1kyB/suspension-simulator/issues/164) |
| **Float X2 HSR envelope** | `models.ts:177` | **`1030/1050/1800` (`p=5.267`)** | Smooth dyno progression (`p ≈ 1.0–1.8`) | **`INVALID`** | [#163](https://github.com/Sp1kyB/suspension-simulator/issues/163) |
| Super Deluxe Coil IFP / HBO / clicks / preload | `models.ts:210-245` | `200 PSI`, `5`-pos (`20%`), `5/5/20/null`, `2–5` turns (`1 mm`) | SRAM MY2023+ RC2T manual | `VERIFIED` | Keep |
| **Super Deluxe Coil shaft Ø** | `models.ts:218` | **`10.0 mm` (`108.3 N`)** | RockShox Super Deluxe Coil: **`12.7 mm` (`1/2"`, `174.7 N`)** | **`INVALID`** | [#162](https://github.com/Sp1kyB/suspension-simulator/issues/162) |
| **Super Deluxe Coil HBO Pos 5** | `models.ts:245` | **`250,000 N·s/m` (linear `v`)** | Turbulent orifice `v|v|`; RK4 unstable at `8 kHz` | **`INVALID`** | [#159](https://github.com/Sp1kyB/suspension-simulator/issues/159) |
| **Fork bushing overhang** | `kinematicsAdapter.ts:32` | **`0.36 - s` (USD fork)** | Right-side-up Fox 38: constant `~0.24 m` | **`INVALID`** | [#160](https://github.com/Sp1kyB/suspension-simulator/issues/160) |
| **Tyre vertical stiffness** | `models.ts:35-36`, `oemSpecs.ts:165-166` | `85/95 N/mm` (`[VERIFIED]` in `oemSpecs.ts`) | Dressel & Sadauckas (2020/2025): `~20–60 N/mm` progressive | **`INVALID` tag / `ESTIMATE`** | [#169](https://github.com/Sp1kyB/suspension-simulator/issues/169) |
| **29er geometry tags** | `oemSpecs.ts:154-170`, `frameGeometry.ts:152-162` | `63.9°`, `1266/440`, `2.80→2.22` (`VERIFIED_OEM`) | Generic 4-bar (`#90`), Linkage enduro envelope | **`INVALID` tag / `ESTIMATE`** | [#169](https://github.com/Sp1kyB/suspension-simulator/issues/169) |
| **`AIR_STROKE_CLAMP_FRACTION`** | `oemSpecs.ts:51` | **`0.992`** (untagged) | Unnecessary post-`#97` (`≥12.3 cc` at `100%`) | **`INVALID`** | [#165](https://github.com/Sp1kyB/suspension-simulator/issues/165) |
| Rider, air volume, damper, seal, MCU, scenario constants | `oemSpecs.ts:61-91`, `models.ts:69-270`, `scenarios.ts:34-258` | `[CALIBRATED ESTIMATE]` / untagged | Literature (`1–3 Hz`, `ζ=0.1–0.7`); no public dyno sheets (`T-17`) | `ESTIMATE` | [#169](https://github.com/Sp1kyB/suspension-simulator/issues/169) + `T-17` |

---

## 4. Plan Delta (Recommended Overhaul Order vs. `physics-overhaul.md`)

1. **Insert Stage 2.5 — Structural & Numerical Stability Fixes *Before* Calibration:** Fix [#158](https://github.com/Sp1kyB/suspension-simulator/issues/158) (`N-01`/`F-02`), [#159](https://github.com/Sp1kyB/suspension-simulator/issues/159) (`N-02`/`F-03`), [#160](https://github.com/Sp1kyB/suspension-simulator/issues/160) (`F-01`), [#161](https://github.com/Sp1kyB/suspension-simulator/issues/161) (`F-05`), [#162](https://github.com/Sp1kyB/suspension-simulator/issues/162) (`12.7 mm` shaft), [#163](https://github.com/Sp1kyB/suspension-simulator/issues/163) (`F-10`), [#164](https://github.com/Sp1kyB/suspension-simulator/issues/164) (`18` clicks), [#165](https://github.com/Sp1kyB/suspension-simulator/issues/165) (`F-09`), [#166](https://github.com/Sp1kyB/suspension-simulator/issues/166) (`N-05`), [#167](https://github.com/Sp1kyB/suspension-simulator/issues/167) (`LiveDyno`), and `F-07` in [#168](https://github.com/Sp1kyB/suspension-simulator/issues/168) before tuning `#103`/`#114`.
2. **Promote Braking Rider Inertia (`F-04`) into Stage 3:** Add horizontal braking coupling onto the sprung rider body in [#91](https://github.com/Sp1kyB/suspension-simulator/issues/91) alongside pedalling.
3. **Reframe `#114` (Stage 5) & Stage 1 Comparison Script:** Report **per-course** and **trail-only** percentiles (not pooled 5-course averages including flat drops), and address flat-drop landing geometry rather than inflating rear HSC.
4. **Docs & Repo Hygiene Pass (`#169`):** Resolve stale `[VERIFIED]` / `VERIFIED_OEM` tags, `DECISIONS_AND_RISKS.md` contradictions & broken table, duplicate `PHY-11` ID, `ISSUE_TRACKER.md` counts/batches, and `Geminihandoff.md` sync drift.

## 5. Open Decisions (`DEC-01`–`DEC-16`)

Detailed option tables were delivered in the 2027-01-01 review session: `DEC-01` (overhaul scope & `T-12`), `DEC-02` (`#103` rider vs. course calibration), `DEC-03` (fork rebound vs. top-out), `DEC-04` (`#114` trail-only vs. flat-drop), `DEC-05` (Float X2 HSR `p=5.27`), `DEC-06` (Float X2 `16` vs. `18` clicks), `DEC-07` (tyre stiffness law/tags), `DEC-08` (signed vs. positive packing KPI), `DEC-09` (`bermsGOuts` distance scaling), `DEC-10` (air thermal ODE & `LiveDyno` velocity clamp), `DEC-11` (Stage 2 contracts cleanup bundle), `DEC-12` (perf target & tagging pass), `DEC-13` (docs hygiene & `v2.2.4` tag), `DEC-14` (`12.7 mm` coil shaft), `DEC-15` (turbulent `v|v|` HBO), `DEC-16` (core vs. deferred 6-DOF upgrades `F-06`/`F-08`).

## 6. External References

- FOX 38 GRIP2 / MY2025 GRIP X2 Tuning Guides (`ridefox.com`, `140 PSI`, `89 PSI`, `1.214"` bore, `2/5 × 10 cc` spacers, `18/8/16/8` clicks)
- FOX Float X2 MY2021–2025 Tuning Guides (`ridefox.com`, `230×65`, `300 PSI`, max `4 × 0.25 in³` PN `233-00-240`, `16–18` clicks out at `90–110 PSI`)
- SRAM/RockShox Super Deluxe Coil Ultimate RC2T MY2023+ Service Manual (`sram.com`, `200 PSI` IFP, `20` rebound clicks, `5`-pos HBO over `20%`, `2–5` preload turns, `12.7 mm` / `1/2"` shaft)
- Dressel & Sadauckas (*Applied Sciences* 10(9):3156, 2020) and Sadauckas, Schoeneck & Nagurka (*Vehicle System Dynamics* 63(10):1962–1982, 2025) — MTB tyre radial stiffness & damping
- Wang & Hull; Good & McPhee; Redfield — cyclist lumped-parameter suspension dynamics (`1–3 Hz`, `ζ=0.1–0.7`)
- *Linkage Design* Horst-link enduro analyses (`2.8→2.2:1`, `~105%` AS, `~33%` AR)
