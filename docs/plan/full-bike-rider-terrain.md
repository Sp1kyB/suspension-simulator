# Plan: Full-Bike Solver, Rider Model & Terrain Floor (Milestone 6)

> **Status:** built, `M6-01` to `M6-09`. Gate 4 results are in [§9](#9-verification-gate-4).
> **Sources:** [physics review of `v1.0.13` (archived, superseded)](../archive/physics-review-v1.1.0.md), [physics review of `v2.2.6`](../audits/physics-review-v2.2.6.md), [#88](https://github.com/Sp1kyB/suspension-simulator/issues/88) and [#89](https://github.com/Sp1kyB/suspension-simulator/issues/89).
> **Companion Docs:** [Plan.md](./Plan.md) · [implementation_plan.md](./implementation_plan.md) · [DECISIONS_AND_RISKS.md](../DECISIONS_AND_RISKS.md)

## 1. Goal

- **Both ends always move.** The fork and the fitted shock are solved together. Choosing one changes only the graphs, dials and KPI cards.
- **The rider moves.** Rider mass sits on springy, damped legs and arms instead of being bolted to the frame.
- **The bike rides on the terrain.** Full Bike view shows a basic floor with the same shape as the terrain on the graph.

Out of scope: matching a real frame's leverage ([#90](https://github.com/Sp1kyB/suspension-simulator/issues/90)), the other component fixes ([#92](https://github.com/Sp1kyB/suspension-simulator/issues/92)–[#97](https://github.com/Sp1kyB/suspension-simulator/issues/97)), steering, and any scenery. Braking and pedalling forces were also left out and followed in [#91](https://github.com/Sp1kyB/suspension-simulator/issues/91): see [implementation_plan.md §2.3](./implementation_plan.md).

## 2. State and geometry

Six motions, twelve states. $x$ is measured forward from the bottom bracket; pitch is positive nose-up; small angles.
$$\mathbf{q} = [\,z_b,\ \theta_b,\ z_{u,f},\ z_{u,r},\ z_d,\ \phi_d\,]$$
($z_b, \theta_b$ frame height and pitch; $z_{u,f}, z_{u,r}$ wheels; $z_d, \phi_d$ rider height and pitch.)

- **Axles (29er):** $x_r = -0.440\text{ m}$, $x_f = 0.826\text{ m}$. Mullet uses its own offsets from implementation_plan Table A.
- **Total sprung mass and its centre are unchanged:** $M = m_{s,f} + m_{s,r}$ and $x_c = (m_{s,f} x_f + m_{s,r} x_r)/M$, so static sag at both ends stays exactly as it is now.
- **Suspension input at each end:** $\Delta z_{w,i} = z_{u,i} - (z_b + a_i \theta_b)$, with $a_i = x_i - x_b$. Springs, dampers, tyres and linkage are reused without changes.
- **Leaning fork (Stage 4, `F-08`):** the front stroke $s$ solves $s\sin H + d_0\theta_b = \Delta z_{w,f}$ with $H = \theta_{\text{HTA}} - \theta_b$ and $d_0 = s_{\text{sag}}\cos\theta_{\text{HTA}}$, and the front lever in the pitch equation becomes $a_f + d_0 - s\cos H$.
- **Rear terrain delay:** the front wheel sees $z_r(v t)$ and the rear sees $z_r(v t - L_{\text{wb}})$, `0.17 s` later at `7.5 m/s`. The G-load channel acts on the whole bike, so both ends take it at the same instant ([#161](https://github.com/Sp1kyB/suspension-simulator/issues/161)).

## 3. Equations of motion

With $F_{w,i}$ the vertical suspension force from [implementation_plan.md §2.2](./implementation_plan.md#22-2-dof-quarter-bike-state-vector--governing-equations-of-motion):
$$m_b \ddot z_b = F_{w,f} + F_{w,r} - F_{\text{leg}} - F_{\text{arm}} - m_b g_0 - \tfrac{m_b}{M} G$$
$$I_b \ddot\theta_b = a_f F_{w,f} + a_r F_{w,r} - a_{\text{leg}} F_{\text{leg}} - a_{\text{arm}} F_{\text{arm}} - M_G$$
$$m_d \ddot z_d = F_{\text{leg}} + F_{\text{arm}} - m_d g_0 - \tfrac{m_d}{M} G, \qquad I_d \ddot\phi_d = b_{\text{leg}} F_{\text{leg}} + b_{\text{arm}} F_{\text{arm}}$$

$G = \sum_i m_{s,i} g_0\, g_{\text{ext},i}$ and $M_G = \sum_i (x_i - x_c)\, m_{s,i} g_0\, g_{\text{ext},i}$ carry the existing per-end G-load. On Braking Bumps, forces at the contact patches replace it ([#91](https://github.com/Sp1kyB/suspension-simulator/issues/91)). $a$ and $b$ are lever arms from the frame and rider centres. Wheel equations are unchanged.

## 4. Rider model

The rider is one body joined to the frame at the pedals and the bars by a spring and damper each:
$$F_{\text{leg}} = \max\big(0,\ F_{\text{leg},0} - k_{\text{leg}} \delta_{\text{leg}} - c_{\text{leg}} \dot\delta_{\text{leg}}\big), \qquad F_{\text{arm}} = F_{\text{arm},0} - k_{\text{arm}} \delta_{\text{arm}} - c_{\text{arm}} \dot\delta_{\text{arm}}$$
$\delta$ is how far the joint has stretched from its static length. Feet can only push on the pedals; hands can push or pull. The static forces hold the rider in balance.

| Constant (75 kg rider) | Value | Scaling and source |
| :--- | :--- | :--- |
| Rider mass on legs and arms $m_d$ | `74 kg` | `0.943 × (m_rider + m_gear)`; the rest (feet, part of the lower legs) moves with the frame |
| Vertical natural frequency | `2.75 Hz` | Fixed. [Standing-body tests](https://eprints.soton.ac.uk/164393/1/PhDthesis_ym_1999_unprotected1.pdf): 2–3 Hz with legs bent |
| Damping ratio | `0.37` | Fixed. `0.35` until Stage 4 |
| Leg / arm share of stiffness and damping | `85% / 15%` | Fixed |
| Pedal / hand position $x$ | `0 m` / `0.50 m` | From the bottom bracket |
| Rider pitch inertia $I_d$ | `8 kg·m²` | Scales with $m_d$ |
| Frame centre $x_b$ and pitch inertia $I_b$ | `0.15 m`, `0.9 kg·m²` | Fixed; frame and feet without wheels |

All are `[CALIBRATED ESTIMATE]`. Changing the frequency from `1.5` to `5.5 Hz` moves the Square-Edge fork result between 35% and 44%, so treat absolute travel as uncertain. $k = m_d (2\pi f)^2$ and $c = 2\zeta\sqrt{k m_d}$, split 85/15.

## 5. Where each model runs

| Mode | Model |
| :--- | :--- |
| Trail Run and Drop Test, `In-Frame` | Full bike with rider |
| Live Dyno, and anything on `1:1 Direct Bench` | Existing single-end solver |

Changing the selected component swaps the displayed results only. Rider mass, wheel setup, any dial at either end, or the fitted shock triggers a new run.

## 6. Terrain floor

- **One source:** the floor is built from the same $z_r(d)$ function that feeds the solver and the graph (`sampleTerrainInto` in `scenarios.ts`). There is no second copy of the terrain. It uses the front wheel's path; the mullet's smaller rear wheel follows one up to 8 mm different at a square edge.
- **True scale:** the graph stretches terrain to fit its axis. The floor uses the same shape in real metres, so 42 mm braking bumps appear as the 31 mm path the wheel follows over them.
- **Position:** the bike stays at $x = 0$ and the floor slides back by $v t$, so the profile under the front wheel is $z_r(v t)$ and under the rear wheel $z_r(v t - L_{\text{wb}})$.
- **Extent:** at least `3 m` behind and `6 m` ahead of the bike, `8 m` wide, points every `20 mm` or closer. Built once per scenario and speed, then only moved in `useFrame`.
- **Heights:** wheels, frame and floor use true elevation. The camera height follows terrain averaged over `±2 m`, which depends only on time, so scrubbing and playback look the same.
- **Grid (change request, 2027-01-01, built in `2.2.3`):** the plain floor's mesh is `0.25 × 0.25 m` squares. The cross lines stay `0.25 m` apart and the longitudinal lines move from `0.5 m` to `0.25 m` apart (`33` lines across the `8 m` width), with both edges and the wheel track still on a line. Squares are measured in plan view (along $x$ and $z$), so on a slope a cell is slightly longer than it is wide. Lines still follow the profile, and the spacing matches the `0.25 m` datum grid in `FullBikeEnduroRig.tsx`. "Realistic ground" has no grid and does not change.
- **Grid cell size (#152, `2.2.4`, ADR-P14):** the cells stay square, and their side now depends on rider speed: `0.25 m` up to `3.75 m/s`, `0.5 m` up to `7.5 m/s`, `1 m` above.
- **Drop Test:** flat floor at zero. **Isolated view and Live Dyno:** no terrain.
- **Known limit:** the floor shows the path the tyre follows, not the sharp rock edge. [#92](https://github.com/Sp1kyB/suspension-simulator/issues/92) replaced the fitted edge shape with the path of a rolling wheel.

## 7. Contract changes

`src/types/**` is frozen, so `M6-01` needed the owner's sign-off, given on 2026-12-30 ([#83](https://github.com/Sp1kyB/suspension-simulator/issues/83)). New messages are added next to the old ones, which stay: Live Dyno and `1:1 Direct Bench` still use them (§5).

| Type | Change |
| :--- | :--- |
| `BikeSetupTuning` (new) | `{ front: SuspensionTuningParams; rear: SuspensionTuningParams }`. Rider mass, wheel setup and rig mode must match at both ends |
| `PRECOMPUTE_BIKE_RUN`, `START_LIVE_BIKE`, `PATCH_BIKE_PARAMS` (new requests) | Carry `setup: BikeSetupTuning` instead of one `tuning` |
| `EndRunResult` (new) | `{ staticSag; kpis; curves; slab }`, the current single-end results |
| `BIKE_RUN_COMPLETE` (new response) | `ends: Record<SuspensionEnd, EndRunResult>`, `chassis: ChassisSlab`, `riderKpis: RiderKpiSummary`, `requestId`, `computeTime_ms` |
| `BIKE_LIVE_TICK` (new response) | `ends: Record<SuspensionEnd, { staticSag; curves; packet }>` and `chassis: ChassisSampleCursor` |
| `ChassisSlab` (new) | `time_s`, `frameHeave_m`, `framePitch_rad`, `riderHeave_m`, `riderPitch_rad`, `frameAccG`, `riderAccG`, as `Float32Array` on the same `500 Hz` grid |
| `ChassisSampleCursor` (new) | One mutable number per `ChassisSlab` channel |
| `RiderKpiSummary` (new) | `peakRiderAccG`, `rmsRiderAccG` |
| `BikePoseSnapshot` | Add `riderHeave_m`, `riderPitch_rad`, `frontShaftVel_mps`, `rearShaftVel_mps`, `frontBottomOut`, `rearBottomOut` |
| `ChassisDynamicsSolver.dof` | `2 \| 4` becomes `2 \| 6` |

## 8. Build order

Tasks run in order, except that `M6-07` and `M6-08` can run side by side. Exact files and commands are in the Git history of `agent/TASKS.md`.

- **`M6-01` `[Carbon]` Contracts:** Add the §7 types.
- **`M6-02` `[Carbon]` Full-bike solver, rider locked to the frame:** `FullBikeSolver` in `src/physics/solvers/fullBikeSolver.ts`, reusing the current substep tiers. The stiffer end sets the substep for the whole bike.
- **`M6-03` `[Carbon]` Rider model:** `src/physics/components/riderBody.ts`, §4.
- **`M6-04` `[Carbon]` Live Drop Test on the full bike:** both wheels land together; Live Dyno stays single-end.
- **`M6-05` `[Neon]` Worker messages and KPIs for both ends:** plus rider g. The g card says whether it shows rider or frame.
- **`M6-06` `[Neon]` Selector changes only the graphs:** store keeps the fitted shock, playback holds both ends, the 3D bike reads the solver's pose, and pinned runs keep both ends.
- **`M6-07` `[Neon]` Terrain floor:** `src/scene/TerrainFloor.tsx`, §6.
- **`M6-08` `[Neon]` Rider figure:** a plain jointed figure in `src/scene/rigs/RiderFigure.tsx` that follows rider height and pitch, feet on the pedals and hands on the bars.
- **`M6-09` `[Carbon]` Recheck tuning and release:** rerun the golden scenarios on the new model, retune only `[CALIBRATED ESTIMATE]` values, and update the docs.

## 9. Verification Gate 4

1. *Matches the current solver where it should:* rider locked, rear delay off, the old fixed braking load, step impact and leaning fork off, and $I_b = M\,|a_f a_r|$ gives fork and shock stroke within `0.1%` of travel of `QuarterBikeSolver` on all five courses.
2. *Matches the reference model:* with the rider on, peak travel within `1` point of [`half.mjs`](../audits/physics-review-scripts/half.mjs) on Braking Bumps, Square-Edge, Big Drop and G-Outs.
3. *Sag:* both ends settle within `0.1%` of travel of `solveStaticSag`, rider on or locked.
4. *Stability:* the Gate 1 limits hold at both ends. With the front and rear dials at opposite extremes, a `2.0 m` drop gives no `NaN`.
5. *Convergence:* peak stroke and RMS g within `1%` of a uniform `16 kHz` run.
6. *Selection:* switching between fork and fitted shock sends no worker request and leaves both slabs byte-identical, in Trail Run and Drop Test.
7. *Floor:* its height at $v t$ equals the front end's `terrainZ_m` within `1 mm` on every course at `2.0`, `7.5` and `15.0 m/s`.
8. *Speed:* `0` React commits over 300 frames, and a `12 s` trail solve under `100 ms` in the worker.
9. *Edge cases:* no fault or visible jump when scrubbing to the first or last sample, changing speed during playback, switching the selected component mid-drop, using a `45 kg` or `120 kg` rider, or switching to the mullet.

**Results (2026-12-31):** items 1–7 and 9 pass, and so does the React commit half of item 8. The solve time half does not on the 4-core test machine: `125 ms` in Node and `135 ms` in the Chromium worker once warm. Commit `fade3e5`, where `94 ms` was first recorded, takes `127–130 ms` on the same machine, so this is the machine and not a slowdown.

**Later (`#105`):** a warm `12 s` run takes about `85 ms` (air) and `78 ms` (coil) in Node on the same kind of machine. The first run after loading is still about `145 ms` with the air shock.

A new rider speed or course keeps the playhead's time, so the bike moves to the place on the new run that it reaches at that time.

### Golden scenarios (Stage 4)

Peak travel, fork / shock, for a 75 kg rider on stock dials at `7.5 m/s` on the 29er (`tests/physics/goldenFullBike.test.ts`). Terrain input as of [#92](https://github.com/Sp1kyB/suspension-simulator/issues/92), braking as of [#91](https://github.com/Sp1kyB/suspension-simulator/issues/91), bushing overhang as of [#96](https://github.com/Sp1kyB/suspension-simulator/issues/96), rebound split as of [#138](https://github.com/Sp1kyB/suspension-simulator/issues/138), and the Stage 2.5 to 4 changes ([physics-overhaul.md](./physics-overhaul.md) lists old and new). Nothing bottoms out (`#103`).

| Course | Fork + Float X2 | Fork + Super Deluxe Coil | Peak rider g |
| :--- | :--- | :--- | :--- |
| Braking Bumps | `44.0%` / `39.0%` | `43.8%` / `35.8%` | `~0.9` |
| Square-Edge Hits | `56.7%` / `55.7%` | `56.5%` / `55.8%` | `~1.6` |
| Big Drop | `70.0%` / `75.5%` | `68.9%` / `86.5%` | `~3.3` |
| G-Outs (no berm load since 2027-01-02) | `48.5%` / `62.3%` | `48.3%` / `69.8%` | `~0.6` |
| Mixed Enduro | `69.0%` / `74.7%` | `67.7%` / `86.0%` | `~3.2` |
| Rock Garden | `42.2%` / `56.1%` | `43.6%` / `55.6%` | `~1.8` |
| Sloped Drop | `47.9%` / `65.3%` | `47.3%` / `70.5%` | `~1.7` |
| Jump Line | `40.3%` / `71.2%` | `39.7%` / `82.8%` | `~2.0` |

- **Hydraulic bottom-out (`#104`):** With the turbulent law of `#159`, Position 1 to 5 saves `1.7` points on a `2.0 m` full-bike drop (`1.9` with the linear law).
