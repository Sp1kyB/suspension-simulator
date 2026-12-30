# Architectural Decisions, Risk Register & Governance

> **Scope:** Consolidated record of all product/architecture decisions (from initial audit + `/plan` engineering review), rejected alternatives, mandatory verification gates, `[CALIBRATED ESTIMATE]` parameter ledger, and Antigravity multi-agent governance.
> **Companion Docs:** [README.md](../README.md) · [Plan.md](./plan/Plan.md) · [implementation_plan.md](./plan/implementation_plan.md)

---

## 1. Architectural Decision Record (ADR) Log

### Product & Scope Decisions (Confirmed During Plan Audit)

| ID | Decision | Rationale | Rejected Alternatives |
| :--- | :--- | :--- | :--- |
| **ADR-P1** | **Hybrid Simulation Execution** — Pre-computed deterministic runs for Trail Scenarios + Live interactive Dyno/Drop Test mode. | Pre-computation (measured `~20–50 ms` in Web Worker) enables instant scrubbing, exact A/B ghost alignment, and full-run KPIs; Live Mode adds manual drop trigger (`0.5–2.0 m`), dyno shaker (`0.5–15 Hz`), and live-tunable dials. | Pure live-streaming only (breaks scrubbing & upfront KPIs); pure pre-computed only (no real-time dial experimentation). |
| **ADR-P2** | **2-DOF MVP → 4-DOF Ready Architecture** — Start with single-end 2-DOF quarter-bike; freeze 1D shaft & kinematics ports for future 4-DOF half-bike. | Isolates tuning interdependencies cleanly in MVP while allowing future front+rear heave/pitch + wheelbase delay without rewriting force laws or 3D rigs. | Building 4-DOF from day 1 (high tuning complexity); hardcoding 2-DOF wheel-rate math into spring/damper modules. |
| **ADR-P3** | **Procedural Three.js Assets; Post-MVP X-Ray Cutaway** — Generate all 3D forks, shocks, coils, and bike links parametrically in Three.js; structure internal pistons/tokens cutaway-ready now, defer X-ray shader to post-MVP. | Eliminates external `.glb`/CAD rigging brittleness for dynamic stroke, token counts, and helical coil compression while keeping MVP focused. | External static `.glb` models; blocking MVP on custom cutaway shaders. |
| **ADR-P4** | **Fox 38 Damper Variant Toggle (`GRIP2` \| `GRIP X2`)** — Support both dampers inside the Fox 38 view rather than separate dropdown entries. | Keeps primary selector clean (3 platforms) while allowing direct A/B ghost comparison of GRIP2 (`16` LSC clicks, higher cross-talk) vs. GRIP X2 (`18` LSC clicks, 24 mm 23-shim valve). | Supporting only one revision; cluttering top dropdown with 4 models. |
| **ADR-P5** | **True-to-Life RockShox Super Deluxe Coil Ultimate RC2T** — Expose `5-pos` HSC/LSC, `20-click` LSR, hide HSR (fixed internal shim), and expose `5-pos` external HBO. | Mirrors actual RC2T hardware accurately and teaches velocity/position-sensitive hydraulic bottom-out. *(Threshold climb switch `T` deferred post-MVP.)* | Generic uniform 4-way (HSC/LSC/HSR/LSR) UI across all platforms. |
| **ADR-P6** | **Desktop-First Dashboard (`≥1280×800`) & Fixed-Axis Canvas Charts** — Lock chart axes to per-platform physical domains using Canvas 2D (`uPlot` + overlay). | High-density engineering telemetry + WebGL needs desktop width; locked axes keep A/B shifts visually honest (out-of-range forces show an edge indicator instead of auto-scaling). | Mobile/tablet responsive layouts; React SVG charting (`Recharts`/`Visx`); auto-scaling axes. |
| **ADR-P7** | **Dual Wheel-Setup Profiles (`29er` \| `mullet`)** — Support Full 29er (`29" F / 29" R`, default) and Dedicated Mullet/MX (`29" F / 27.5" R`, Santa Cruz Nomad V6 Size L High reference) via a Top Control Bar segmented toggle. | Enables direct A/B ghost comparisons of 29" vs. 27.5" rear wheel geometry, unsprung mass, and contact-patch filtering while rendering both wheel radii to scale flush on `z = 0`. | Hardcoding a single 29er-only chassis geometry table. |

### Milestone 6 Decisions (Planned, From the `v1.1.0` Physics Review)

| ID | Decision | Rationale | Rejected Alternatives |
| :--- | :--- | :--- | :--- |
| **ADR-P8** | **Always Simulate Both Ends; Selection Only Changes the Graphs** — In-frame runs solve the fork and the fitted shock together. Replaces the single-end part of ADR-P2; the `1:1` bench stays single-end. | A frozen end is not how a bike behaves, and choosing what to look at should not change the physics ([#88](https://github.com/Sp1kyB/suspension-simulator/issues/88)). | Two separate single-end solves (both ends move, but frame pitch and coupling stay wrong). |
| **ADR-P9** | **Rider on Sprung Legs and Arms** — One rider mass with height and pitch, joined at pedals and bars. Built together with ADR-P8. | A rigid rider overstates impact travel: Square-Edge fork peak is `71%` rigid against `35%` in the review's reference model ([#89](https://github.com/Sp1kyB/suspension-simulator/issues/89)). | Rigid rider (current); full jointed-body model (many more constants, no public data to set them). |
| **ADR-P10** | **Basic Terrain Floor From the Graph's Own Profile** — One plain surface in Full Bike view, at true scale, built from the solver's terrain function. Replaces the "no 3D trail" rule. | Shows what each wheel is hitting, and cannot disagree with the graph because both read the same function. | Modelled trail with scenery; keeping a flat ground plane. |

### Milestone 7 Decisions (Planned, Hybrid CAD Models & Dual Linkage)

| ID | Decision | Rationale | Rejected Alternatives |
| :--- | :--- | :--- | :--- |
| **ADR-P11** | **Hybrid CAD `.glb` Shells + Procedural Actuation & Fallback** — Replace static visual shells (fork, shocks, bike chassis, wheels) with decimated Draco `.glb` assets (`public/models/` + offline `public/draco/` decoders) while retaining procedural zero-GC `useFrame` articulation, dynamic helical coil `BufferGeometry`, cutaway `InstancedMesh` token stacks, `<Environment>` studio IBL, and procedural `<Suspense>` fallbacks. Supersedes the procedural-only part of ADR-P3. | Delivers realistic suspension & bike silhouettes (`~451 KB` for all 3 suspension units) without breaking dynamic coil compression, cutaway tokens, 0-commit playback, or exact kinematics ([hybrid-cad-rigs-and-linkage.md](./plan/hybrid-cad-rigs-and-linkage.md)). | Static full-CAD replacement (pinches coil wire and breaks cutaway); keeping primitive-only cylinders. |
| **ADR-P12** | **Dual Linkage Toggle (`[4-Bar Horst \| 6-Bar Enduro]`) via `FrameKinematicsPort`** — Pair `AMD_Enduro_Bike.STEP` (classic 4-bar Horst-link) and `spz_full_assy_asm.stp` (2020 Specialized Enduro 6-bar low-shock linkage, tunnel normalized to `230×65` E2E) behind a TopControlBar toggle preserving pinned A/B ghost traces. | Enables direct apples-to-apples linkage evaluation with identical `230×65` shock tunes and zero changes to spring/damper/RK4 force laws. | Hardcoding a single linkage architecture; mixing `205×60` trunnion OEM tables into `230×65` A/B comparisons. |

### Engineering & Numerical Architecture Decisions (From `/plan` Audit)

| ID | Decision | Rationale | Rejected Alternatives |
| :--- | :--- | :--- | :--- |
| **ADR-01** | **`1,000 Hz` Base RK4 + `4,000 Hz` Local Stiff Substepping** (`dt = 1.0 ms`, `4×` substepping in contact transitions, top-out `< 4%`, HBO/bottom-out `> 78%`, stiction band `\|v_s\| < 15 mm/s`; `8×` when a solid backstop is within reach; selected predictively and re-checked every substep). | Under worst-case Gate 1 (`2.0 m` drop + closed HSC + HBO Pos 5 on `3.85–5.35 kg` unsprung mass), `\|λ\| = c_eff / m_u > 3,000 s⁻¹` violates `500 Hz` RK4 stability (`\|hλ\| ≤ 2.785` requires `h ≤ 0.65 ms`). | Uniform `500 Hz` RK4 (unstable on stiff hits); implicit BDF/Rosenbrock (unnecessary Jacobian complexity); variable-step RK45 (breaks deterministic telemetry grid). |
| **ADR-02** | **Decouple 3D Viewport View from Mechanical Leverage Rig** — `In-Frame Kinematics` defaults for Trail Run & Drop Test in both 3D views; `1:1 Direct Bench` auto-engages for Live Dyno Shaker (plus optional `In-Frame \| 1:1 Bench` pill in Isolated view). Travel/Sag always measured on **damper shaft stroke** `s / S_max`. | Switching a `230×65` rear shock to `1:1` under 75 kg rear load (`~510 N`) collapses static sag from `~30%` to `0.0%` (Float X2) or `9.7%` (Coil), breaking OEM sag tables and invalidating pinned A/B ghost traces across view toggles. | Coupling `Isolated Component` 3D view directly to `1:1` mechanical leverage. |
| **ADR-03** | **Port/Adapter 2-DOF → 4-DOF Boundary** — Freeze `SuspensionShaftPort`, `FrameKinematicsPort`, `ChassisDynamicsSolver`, and `BikePoseSnapshot` in `src/types/contracts.ts`. | Guarantees zero rewrites to spring/damper math, linkage solver, or `FullBikeEnduroRig` when adding 4-DOF heave+pitch + wheelbase phase delay `L_wb / v_rider`. | Coupling 2-DOF state arrays directly into component models or 3D meshes. |
| **ADR-04** | **Closed-Form 2D Circle–Circle 4-Bar Horst-Link + 512-Node Cubic-Hermite LUT** (`230.000 → 165.000 mm` E2E, `LR: 2.805 → 2.217:1`, `161.5 mm` wheel travel). | Zero shock-eyelet detachment (`< 1e-12 mm` closure error) and O(1) runtime evaluation without iterative solver drift or branch-flipping. | Arbitrary `LR(s)` polynomial without physical pivots; per-substep Newton–Raphson IK. |
| **ADR-05** | **Dedicated ES-Module Web Worker + Transferable SoA `Float32Array` Slabs** (`224–336 KB` per Trail Run) + Non-React `PlaybackController` singleton. | Zero-copy handoff without COOP/COEP header deployment friction; keeps Zustand strictly low-frequency so playback executes with `0` React commits. | `SharedArrayBuffer` + `Atomics` (COOP/COEP hosting friction; remains drop-in ready); main-thread physics or Zustand playback ticks. |
| **ADR-06** | **`uPlot` (`^1.6.31`) + Transparent 60 fps Overlay `<canvas>`** per chart. | Bottom `uPlot` canvas redraws only on parameter change; top overlay clears and draws only the operating dot + playhead hairline inside `useFrame` (`< 0.15 ms`). | Full `uPlot` redraw at 60 Hz; SVG chart libraries (`Recharts`, `Nivo`). |
| **ADR-07** | **Verified React 19 + R3F v9 + Drei v10 + Zustand v5 + Vite 6 + Vitest 3 Stack** *(Vitest 5 since `v1.1.0`, ISS-057)* (no `@types/uplot`—bundled `dist/uPlot.d.ts` only). | Eliminates npm `ERESOLVE` peer-dependency conflicts and reconciler mismatches. | Mixing React 19 with R3F v8 or Zustand v4; installing conflicting `@types/uplot`. |
| **ADR-08** | **Fox Float X2 MY2021–2025 Twin-Tube EVOL Lock** (`300 PSI` max, `0–4 × 0.25 in³` spacers). | Matches widely documented twin-tube EVOL dyno & service manual baseline cleanly. | Mixing MY2026+ monotube (`350 PSI`, dual pos/neg spacers) specs into the same model. |

---

## 2. Risk Register & Mandatory Pass/Fail Verification Gates

| Risk ID | Risk Description | Engineering Mitigation | Mandatory Verification Gate (Pass/Fail) |
| :--- | :--- | :--- | :--- |
| **R-01** | **Numerical Instability & End-Stop / Contact Explosions** (`NaN`, ringing, adhesive tyre suction, drop-start top-out snap, tab-switch `dt` spike). | `1,000 Hz` RK4 + `4,000 Hz` local stiff substepping (`8,000 Hz` at a solid backstop); zero-anchored smooth damping knee (force $C^0$ at $v = 0$) `h̃_δ(v, v_k)`; softplus non-adhesive tyre contact `F_tyre ≥ 0`; `tanh` Stribeck friction; pre-solved unloaded `s_topout` for drops; `s_g ≤ 0.992 S_max` gas clamp; `dt_wall ≤ 50 ms` Live Mode clamp. | **Gate 1 (`stabilityAndConvergence.test.ts`):**<br>• `0` `NaN`/`Infinity` across all 4 models × `0%`/`100%` dial extremes × `2.0 m` flat drop (`54–115 kg`).<br>• Bounded stroke `s ∈ [-5 mm, S_max + 2 mm]` & monotonic post-impact energy decay (`t > t_impact + 0.15 s`).<br>• `< 1.0%` peak stroke & RMS `g` error vs. uniform `4,000 Hz` reference. |
| **R-01b** | **Full-Bike Model Wrong or Unstable (Milestone 6)**: rider constants are estimates, and six coupled motions add stiffness. | Reuse the tested component laws and substep tiers; check against both the current solver and an independent reference model. | **Gate 4** ([full-bike-rider-terrain.md §9](./plan/full-bike-rider-terrain.md#9-verification-gate-4)). |
| **R-02** | **60 fps Performance Collapse (WebGL + 3 Live Charts)** from React re-renders or per-frame Three.js/GC allocations. | Strict two-tier state split (Zustand = config only; `PlaybackController` = non-React SoA slab); R3F `useFrame` imperative matrix/uniform updates (shader/buffer-attribute helical coil, never rebuild `TubeGeometry`); `uPlot` + lightweight overlay `<canvas>`. | **Gate 2 (`zeroCommitPlayback.test.tsx` + DevTools Profile):**<br>• React `<Profiler>` records **`0` commits** across 300 frames (`5.0 s`) of active Trail Run & Live Dyno playback.<br>• **`< 4.0 ms`** average JS frame time at `60 fps` with zero sawtooth GC spikes.<br>• `10 s` simulated tab backgrounding causes zero blowup; `Isolated ↔ Full Bike` toggle preserves state & ghost A. |
| **R-03a** | **Physically Unrealistic Tuning "Feel"** (unclear token ramp-up, missing LSR packing, blurred HSC/LSC separation, fork HTA `24%` projection error). | Exact virtual-work fork projection `MR = sin(63.9°)`; isothermal static sag (`γ = 1.0`) vs. dynamic polytropic (`γ = 1.20`); calibrated damping envelopes (ratios and their stiffness basis in implementation_plan §2.9 Table C); `65 mm` contact-patch terrain filter. | **Gate 3a (`goldenPhysicsFeel.test.ts`):**<br>• `+3` tokens at matched sag (`< 0.5%` sag delta) → `> 35%` higher `90%`-stroke force & lower Big Drop bottom-out.<br>• Closed LSR on Braking Bumps → `I_pack > +5%`; open LSR on Big Drop → rebound overshoot (`pogo`).<br>• Closed HSC spikes Square-Edge force `> 2.5×` more than Berms/G-Outs; closed LSC reduces Berm mid-stroke dive.<br>• RC2T HBO `Pos 1 → 5` cuts drop bottom-out without altering `< 75%` stroke force. |
| **R-03b** | **3D Rear-Linkage Detachment / Clipping** from approximated swingarm/rocker rotations or truncated rocker sweep. | Exact analytical 2D circle–circle 4-bar Horst-link solver sweeping `Δθ_r ∈ [-1.02, 0] rad`; derive invariant link lengths & axle projections (`AX_U`, `AX_N`) at runtime via `Math.hypot` / dot products. | **Gate 3b (`kinematicsClosure.test.ts`):**<br>• `1,000`-point `0–100%` sweep asserts pin-to-pin length drift **`< 1e-6 mm`**.<br>• Exact shock E2E `230.000 → 165.000 mm` and strictly decreasing `LR(s): 2.80 ± 0.02 → 2.21 ± 0.02`. |

---

## 3. `[CALIBRATED ESTIMATE]` Parameter Ledger

Verified OEM specs (`[VERIFIED OEM]` — Fox `ridefox.com`, SRAM/RockShox manuals, Specialized Enduro S4 / Megatower V2 geometry, DIVA-Portal/Padova tyre lab stiffness) are locked in [implementation_plan.md §2.9](./plan/implementation_plan.md#29-verified-oem--calibrated-parameter-tables). The following parameters are **explicitly marked `[CALIBRATED ESTIMATE]`** and must be validated/tuned exclusively during Phase 1 against **Gate 1** and **Gate 3a** (never disguised as OEM datasheet facts):

| Parameter Group | Current Calibrated Values | Calibration Target / Acceptance Check |
| :--- | :--- | :--- |
| **Air Chamber Volumes & Stepped EVOL Area** | Fox 38: `V_pos_base = 182 cc`, `V_neg0 = 40 cc`, `s_eq = 3.0 mm`. Float X2: `V_pos_base = 113 cc`, `V_neg0 = 42 cc`, `s_eq = 2.5 mm`, `A_neg = 845.00 mm²`. | Jointly reproduces 75 kg OEM sag (`19.3%` Fox 38 @ `89 PSI`, `29.6%` Float X2 @ `185 PSI`, `30.3%` Coil @ `350 lb/in`) with positive dead volume at max tokens. Float X2 `V_pos_base` lowered from `114 cc` so `0 → 3` tokens at matched sag also add `> 35%` force at 90% stroke (`+36.2%`, was `+34.4%`). |
| **Thermodynamics & Rider Weight Split** | `γ_static = 1.0`, `γ_dyn = 1.20`, dynamic `P·V^γ` anchored per chamber at static sag, constant-energy mixing at the transfer port; `m_gear = 3.5 kg`; static split `39.0% F / 61.0% R` (`m_s = (m_rider + m_gear + m_bike)·w - m_u`). | Simultaneous front/rear sag alignment + `> 35%` end-stroke force ramp at `+3` tokens. |
| **Damper Slopes, Knees, Cross-Talk & HBO** | Open/base/closed `c_LSC`, `c_HSC`, `c_LSR`, `c_HSR` & `v_knee` (Table C); Float X2 closed `c_LSC = 10000` (was `6200`; `ζ_c ≈ 1.0`) so closing LSC reduces berm dive at 75 kg; click curve `α^p` with `p` derived per channel to pass through the Table C base value; cross-talk `κ_ct` (`0.18` GRIP2, `0.05` GRIP X2, `0.03` X2/RC2T); fixed RC2T HSR (`2600 N·s/m`, `v_k = 0.14 m/s`); HBO `c_HBO ∈ {1000, 3500, 8500, 18000, 48000} N·s/m` (Pos 1 bottoms out on the default 75 kg Big Drop, Pos 5 does not; Pos 5 raised from `40000` when RC2T base damping moved to its Table C values). | Passes all Gate 3a golden-scenario assertions. Damping ratios are reported on the tangent spring rate at sag (implementation_plan §2.9 Table C): `ζ_c ≈ 0.37–0.52`, `ζ_r ≈ 0.75–1.08`. |
| **Transfer-Port Blend & Tyre Cutoff Fade** | Air blend one-sided over `[s_eq, s_eq + 1 mm]` (was `s_eq ± 0.5 mm`), with the dynamic sealed branch raised to meet the port-open branch at `s_eq` and eased back by static sag; tyre force faded by `smoothstep` from `-4ε` (zero) to `-2ε` (unmodified). | `dF/ds > 0` across the port for every pressure, spacer count and sag anchor; no force step at tyre contact onset; Gate 1 and Gate 3a unchanged. |
| **Procedural Rig Clearances** | Coil `5.5` turns, `4.5–5.5 mm` wire radius; coil-shock bumper `16 mm`, contact at `54 mm`; Fox 38 arch flattened `0.8`, centre `-252 mm`, tube radius `8 mm`. | No coil self-intersection at full stroke and preload; bumper never enters the body; arch clears crown and tyre at `170 mm`. |
| **Tyre Damping, Seal Friction & MCU Bumpers** | `c_t = 165 / 195 N·s/m` (targets `COR ≈ 0.65`, `ζ_t ≈ 0.14`); seal breakaway/dynamic `16–28 N / 11–18 N`, `v_fric = 3 mm/s`, `v_brk = 12 mm/s`, `μ_b = 0.05`; quadratic MCU `S_bo, k_bo, c_bo, k_to, c_to` (`k_bo = 1.3e8 N/m²`, `c_bo = 2.0e5 N·s/m²` on both rear shocks; `1.0e7` / `2.0e4` on the Fox 38). | Bounded `2.0 m` drop stroke (`[-5 mm, S_max + 2 mm]`), monotonic energy decay, clean `g` harshness trace. |
| **Solid Backstop (extreme overloads)** | `BACKSTOP_K_N_M2 = 1.0e10 N/m²`, `BACKSTOP_C_NS_M2 = 5.0e6 N·s/m²`, engaging above `S_max` and below `TOP_OUT_BACKSTOP_START_M = -3 mm`. | Every `54/75/115 kg` dial corner stays in `[-5 mm, S_max + 2 mm]` on a `2.0 m` drop with no post-impact energy gain; zero backstop load on stock 75 kg runs at `7.5 m/s`. |
| **Substep Tiers & Look-Ahead Bands** | `STIFF_SUBSTEPS = 4` (`4 kHz`), `WALL_SUBSTEPS = 8` (`8 kHz`), `STIFF_TYRE_BAND_M = 4 mm`, `STIFF_SHAFT_VEL_BAND_MPS = 0.015 m/s`, `STIFF_STROKE_LOW_FRACTION = 0.04`, `STIFF_STROKE_HIGH_FRACTION = 0.78`. | `< 1.0%` peak stroke and RMS `g` error vs. `16–32 kHz` references across rider mass and speed. |
| **Square-Edge Roll-Over Shape** | `SQUARE_EDGE_ROLLOVER_FRACTION = 0.75`: rise width `σ = 0.75·√(2·R_w·h)` with `R_w = 0.372 m` (was a fixed `0.045 m`); `SQUARE_EDGE_CREST_WIDTHS = 1.5`: trailing ramp starts `1.5σ` after the edge (was `0.14 m`). Shared by Square-Edge Hits and the Mixed Enduro roots. | Every hit gives `2.0–4.2 m/s` fork / `0.8–1.6 m/s` shock at 75 kg, `7.5 m/s`, `29er` and `mullet`. |
| **Mixed Enduro Course Layout** | Chatter `7.5–26.25 m`, berm `30–43.5 m`, roots `47.25–63.75 m` (hits at `48.0 / 53.25 / 58.5 m`), `1.2 m` drop lip at `67.5 m` with a `0.1 m` face, flat `1.2 m` deck before it. | Reproduces the §2.3 segment times at `7.5 m/s`; hit spacing and impact speed scale with rider speed. |
| **Mullet (`27.5"` Rear) Offset Constants** | `rearWheelRadius_m = 0.353 m` (`~19 mm` smaller than `29"`), `P_axle0 = (-435.0, +9.0) mm` (preserving `344 mm` BB height & `63.9°` HTA), `m_u,r = 5.20 kg` (`-0.15 kg` wheel/tyre delta), `L_patch,r = 0.063 m`. | Aligns with verified Santa Cruz Nomad V6 Size L High MX geometry (`63.8°` HTA, `443 mm` CS, `27 mm` BB drop, `1269 mm` WB) and renders both wheels flush on `z = 0`. |

### Planned Rider & Full-Bike Constants (Milestone 6)

Not in the code yet. Values and sources are in [full-bike-rider-terrain.md](./plan/full-bike-rider-terrain.md).

| Parameter Group | Planned Values, all `[CALIBRATED ESTIMATE]` | Acceptance Check |
| :--- | :--- | :--- |
| **Rider Body** | `0.943` of kitted rider mass; `2.75 Hz`; damping ratio `0.35`; legs/arms `85/15%`; hands `0.50 m` ahead of the pedals; pitch inertia `8 kg·m²` | Gate 4 checks 2, 3 and 5. No rider measurement is available to confirm the values. |
| **Frame Body** | Centre `0.15 m` ahead of the bottom bracket; pitch inertia `0.9 kg·m²` | Gate 4 checks 1 and 2. |

### Open OEM Discrepancies

Found when the `[VERIFIED OEM]` values were compared with Fox's published manuals after `v1.1.0`. The simulator still uses the values on the left, because changing them alters default behaviour.

| Simulator value | Fox manual |
| :--- | :--- |
| Fox 38 GRIP2 base rebound at 75 kg: LSR `8`, HSR `6` clicks out | [2021 36/38 manual](https://tech.ridefox.com/bike/owners-manuals/1082/fork--2021-36mm-or-38mm), 73–77 kg row: LSR `6`, HSR `5` |
| Float X2 LSC and LSR range: `16` clicks | [2022 Float X2 manual](https://tech.ridefox.com/bike/owners-manuals/1148/shock--2022-float-x2) recommends `16–18` clicks out at 90 PSI, so the range is at least `18` |

---

## 4. Antigravity Model Routing & Multi-Agent Workflow Governance

### Model Delegation Policy
Tasks in [implementation_plan.md §5.2](./plan/implementation_plan.md#52-milestone-by-milestone-build-plan--model-delegation-tags) carry explicit model-tier tags:
- **`[Carbon]` (Lead Architect / Complex Physics & Integration):** Frozen contracts (`contracts.ts`), 4-bar Horst-link kinematics, spring/damper/tyre physics math, adaptive RK4 solver, Gate 1 test suite, Full-Bike 3D rig synchronization, and Phase 3 system integration.
- **`[Neon]` (Core Subsystems & Performance-Critical UI):** Trail scenario generators & KPIs, Web Worker RPC + `PlaybackController` / Zustand store, procedural isolated 3D rigs, fixed-axis `uPlot` + 60 fps Canvas overlays, and Gate 2 zero-commit profiler tests.
- **`[Helium]` (Scaffolding, Data Transcription & Standard UI):** Vite/React/Vitest scaffolding, OEM constant table transcription (`oemSpecs.ts`, `frameGeometry.ts`), desktop dashboard layout/controls (`src/ui/**`), and production build smoke checks.

### Contract-First Parallel Execution Rules
1. **Freeze Before Fan-Out:** `src/types/contracts.ts` (Phase 0) and `src/physics/**` (Phase 1) must pass **100% of Verification Gate 1** before spawning parallel Phase 2 sub-agents.
2. **Strict File Ownership (Zero Merge Conflicts in Phase 2):**
   - **Sub-Agent A (Systems/Worker):** `src/worker/**`, `src/telemetry/**`, `src/store/**`
   - **Sub-Agent B (3D Procedural Rigs):** `src/scene/**`
   - **Sub-Agent C (Canvas Charts & UI):** `src/charts/**`, `src/ui/**`
   - `src/types/contracts.ts` and `src/physics/**` are **read-only** during Phase 2; any schema change must go through `[Carbon]` Lead Architect review.
3. **No Silent Spec Fabrication:** Any physics constant without a cited OEM/published source must be tagged `[CALIBRATED ESTIMATE]` in code comments and registered in Section 3 above.
