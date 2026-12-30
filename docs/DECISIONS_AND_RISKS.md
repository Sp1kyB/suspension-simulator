# Architectural Decisions, Risk Register & Governance

> **Scope:** Consolidated record of all product/architecture decisions (from initial audit + `/plan` engineering review), rejected alternatives, mandatory verification gates, `[CALIBRATED ESTIMATE]` parameter ledger, and Antigravity multi-agent governance.
> **Companion Docs:** [README.md](../README.md) · [Plan.md](../Plan.md) · [implementation_plan.md](../implementation_plan.md)

---

## 1. Architectural Decision Record (ADR) Log

### Product & Scope Decisions (Confirmed During Plan Audit)

| ID | Decision | Rationale | Rejected Alternatives |
| :--- | :--- | :--- | :--- |
| **ADR-P1** | **Hybrid Simulation Execution** — Pre-computed deterministic runs for Trail Scenarios + Live interactive Dyno/Drop Test mode. | Pre-computation (`< 2.5 ms` in Web Worker) enables instant scrubbing, exact A/B ghost alignment, and full-run KPIs; Live Mode adds manual drop trigger (`0.5–2.0 m`), dyno shaker (`0.5–15 Hz`), and live-tunable dials. | Pure live-streaming only (breaks scrubbing & upfront KPIs); pure pre-computed only (no real-time dial experimentation). |
| **ADR-P2** | **2-DOF MVP → 4-DOF Ready Architecture** — Start with single-end 2-DOF quarter-bike; freeze 1D shaft & kinematics ports for future 4-DOF half-bike. | Isolates tuning interdependencies cleanly in MVP while allowing future front+rear heave/pitch + wheelbase delay without rewriting force laws or 3D rigs. | Building 4-DOF from day 1 (high tuning complexity); hardcoding 2-DOF wheel-rate math into spring/damper modules. |
| **ADR-P3** | **Procedural Three.js Assets; Post-MVP X-Ray Cutaway** — Generate all 3D forks, shocks, coils, and bike links parametrically in Three.js; structure internal pistons/tokens cutaway-ready now, defer X-ray shader to post-MVP. | Eliminates external `.glb`/CAD rigging brittleness for dynamic stroke, token counts, and helical coil compression while keeping MVP focused. | External static `.glb` models; blocking MVP on custom cutaway shaders. |
| **ADR-P4** | **Fox 38 Damper Variant Toggle (`GRIP2` \| `GRIP X2`)** — Support both dampers inside the Fox 38 view rather than separate dropdown entries. | Keeps primary selector clean (3 platforms) while allowing direct A/B ghost comparison of GRIP2 (`16` LSC clicks, higher cross-talk) vs. GRIP X2 (`18` LSC clicks, 24 mm 23-shim valve). | Supporting only one revision; cluttering top dropdown with 4 models. |
| **ADR-P5** | **True-to-Life RockShox Super Deluxe Coil Ultimate RC2T** — Expose `5-pos` HSC/LSC, `20-click` LSR, hide HSR (fixed internal shim), and expose `5-pos` external HBO. | Mirrors actual RC2T hardware accurately and teaches velocity/position-sensitive hydraulic bottom-out. *(Threshold climb switch `T` deferred post-MVP.)* | Generic uniform 4-way (HSC/LSC/HSR/LSR) UI across all platforms. |
| **ADR-P6** | **Desktop-First Dashboard (`≥1280×800`) & Fixed-Axis Canvas Charts** — Lock chart axes to per-platform physical domains using Canvas 2D (`uPlot` + overlay). | High-density engineering telemetry + WebGL needs desktop width; locked axes keep A/B shifts visually honest (out-of-range forces show an edge indicator instead of auto-scaling). | Mobile/tablet responsive layouts; React SVG charting (`Recharts`/`Visx`); auto-scaling axes. |
| **ADR-P7** | **Dual Wheel-Setup Profiles (`29er` \| `mullet`)** — Support Full 29er (`29" F / 29" R`, default) and Dedicated Mullet/MX (`29" F / 27.5" R`, Santa Cruz Nomad V6 Size L High reference) via a Top Control Bar segmented toggle. | Enables direct A/B ghost comparisons of 29" vs. 27.5" rear wheel geometry, unsprung mass, and contact-patch filtering while rendering both wheel radii to scale flush on `z = 0`. | Hardcoding a single 29er-only chassis geometry table. |

### Engineering & Numerical Architecture Decisions (From `/plan` Audit)

| ID | Decision | Rationale | Rejected Alternatives |
| :--- | :--- | :--- | :--- |
| **ADR-01** | **`1,000 Hz` Base RK4 + `4,000 Hz` Local Stiff Substepping** (`dt = 1.0 ms`, `4×` substepping in contact transitions, top-out `< 4%`, HBO/bottom-out `> 78%`, stiction band `\|v_s\| < 15 mm/s`). | Under worst-case Gate 1 (`2.0 m` drop + closed HSC + HBO Pos 5 on `3.85–5.35 kg` unsprung mass), `\|λ\| = c_eff / m_u > 3,000 s⁻¹` violates `500 Hz` RK4 stability (`\|hλ\| ≤ 2.785` requires `h ≤ 0.65 ms`). | Uniform `500 Hz` RK4 (unstable on stiff hits); implicit BDF/Rosenbrock (unnecessary Jacobian complexity); variable-step RK45 (breaks deterministic telemetry grid). |
| **ADR-02** | **Decouple 3D Viewport View from Mechanical Leverage Rig** — `In-Frame Kinematics` defaults for Trail Run & Drop Test in both 3D views; `1:1 Direct Bench` auto-engages for Live Dyno Shaker (plus optional `In-Frame \| 1:1 Bench` pill in Isolated view). Travel/Sag always measured on **damper shaft stroke** `s / S_max`. | Switching a `230×65` rear shock to `1:1` under 75 kg rear load (`~510 N`) collapses static sag from `~30%` to `0.0%` (Float X2) or `9.7%` (Coil), breaking OEM sag tables and invalidating pinned A/B ghost traces across view toggles. | Coupling `Isolated Component` 3D view directly to `1:1` mechanical leverage. |
| **ADR-03** | **Port/Adapter 2-DOF → 4-DOF Boundary** — Freeze `SuspensionShaftPort`, `FrameKinematicsPort`, `ChassisDynamicsSolver`, and `BikePoseSnapshot` in `src/types/contracts.ts`. | Guarantees zero rewrites to spring/damper math, linkage solver, or `FullBikeEnduroRig` when adding 4-DOF heave+pitch + wheelbase phase delay `L_wb / v_rider`. | Coupling 2-DOF state arrays directly into component models or 3D meshes. |
| **ADR-04** | **Closed-Form 2D Circle–Circle 4-Bar Horst-Link + 512-Node Cubic-Hermite LUT** (`230.000 → 165.000 mm` E2E, `LR: 2.804 → 2.217:1`, `161.5 mm` wheel travel). | Zero shock-eyelet detachment (`< 1e-12 mm` closure error) and O(1) runtime evaluation without iterative solver drift or branch-flipping. | Arbitrary `LR(s)` polynomial without physical pivots; per-substep Newton–Raphson IK. |
| **ADR-05** | **Dedicated ES-Module Web Worker + Transferable SoA `Float32Array` Slabs** (`~240 KB` per Trail Run) + Non-React `PlaybackController` singleton. | Zero-copy handoff without COOP/COEP header deployment friction; keeps Zustand strictly low-frequency so playback executes with `0` React commits. | `SharedArrayBuffer` + `Atomics` (COOP/COEP hosting friction; remains drop-in ready); main-thread physics or Zustand playback ticks. |
| **ADR-06** | **`uPlot` (`^1.6.31`) + Transparent 60 fps Overlay `<canvas>`** per chart. | Bottom `uPlot` canvas redraws only on parameter change; top overlay clears and draws only the operating dot + playhead hairline inside `useFrame` (`< 0.15 ms`). | Full `uPlot` redraw at 60 Hz; SVG chart libraries (`Recharts`, `Nivo`). |
| **ADR-07** | **Verified React 19 + R3F v9 + Drei v10 + Zustand v5 + Vite 6 + Vitest 3 Stack** (no `@types/uplot`—bundled `dist/uPlot.d.ts` only). | Eliminates npm `ERESOLVE` peer-dependency conflicts and reconciler mismatches. | Mixing React 19 with R3F v8 or Zustand v4; installing conflicting `@types/uplot`. |
| **ADR-08** | **Fox Float X2 MY2021–2025 Twin-Tube EVOL Lock** (`300 PSI` max, `0–4 × 0.25 in³` spacers). | Matches widely documented twin-tube EVOL dyno & service manual baseline cleanly. | Mixing MY2026+ monotube (`350 PSI`, dual pos/neg spacers) specs into the same model. |

---

## 2. Risk Register & Mandatory Pass/Fail Verification Gates

| Risk ID | Risk Description | Engineering Mitigation | Mandatory Verification Gate (Pass/Fail) |
| :--- | :--- | :--- | :--- |
| **R-01** | **Numerical Instability & End-Stop / Contact Explosions** (`NaN`, ringing, adhesive tyre suction, drop-start top-out snap, tab-switch `dt` spike). | `1,000 Hz` RK4 + `4,000 Hz` local stiff substepping; zero-anchored $C^\infty$ damping knee `h̃_δ(v, v_k)`; softplus non-adhesive tyre contact `F_tyre ≥ 0`; `tanh` Stribeck friction; pre-solved unloaded `s_topout` for drops; `s_g ≤ 0.992 S_max` gas clamp; `dt_wall ≤ 50 ms` Live Mode clamp. | **Gate 1 (`stabilityAndConvergence.test.ts`):**<br>• `0` `NaN`/`Infinity` across all 4 models × `0%`/`100%` dial extremes × `2.0 m` flat drop (`54–115 kg`).<br>• Bounded stroke `s ∈ [-5 mm, S_max + 2 mm]` & monotonic post-impact energy decay (`t > t_impact + 0.15 s`).<br>• `< 1.0%` peak stroke & RMS `g` error vs. uniform `4,000 Hz` reference. |
| **R-02** | **60 fps Performance Collapse (WebGL + 3 Live Charts)** from React re-renders or per-frame Three.js/GC allocations. | Strict two-tier state split (Zustand = config only; `PlaybackController` = non-React SoA slab); R3F `useFrame` imperative matrix/uniform updates (shader/buffer-attribute helical coil, never rebuild `TubeGeometry`); `uPlot` + lightweight overlay `<canvas>`. | **Gate 2 (`zeroCommitPlayback.test.tsx` + DevTools Profile):**<br>• React `<Profiler>` records **`0` commits** across 300 frames (`5.0 s`) of active Trail Run & Live Dyno playback.<br>• **`< 4.0 ms`** average JS frame time at `60 fps` with zero sawtooth GC spikes.<br>• `10 s` simulated tab backgrounding causes zero blowup; `Isolated ↔ Full Bike` toggle preserves state & ghost A. |
| **R-03a** | **Physically Unrealistic Tuning "Feel"** (unclear token ramp-up, missing LSR packing, blurred HSC/LSC separation, fork HTA `24%` projection error). | Exact virtual-work fork projection `MR = sin(63.9°)`; isothermal static sag (`γ = 1.0`) vs. dynamic polytropic (`γ = 1.20`); critical-damping calibrated envelopes (`ζ_c ≈ 0.31–0.35`, `ζ_r ≈ 0.68–0.72`); `65 mm` contact-patch terrain filter. | **Gate 3a (`goldenPhysicsFeel.test.ts`):**<br>• `+3` tokens at matched sag (`< 0.5%` sag delta) → `> 35%` higher `90%`-stroke force & lower Big Drop bottom-out.<br>• Closed LSR on Braking Bumps → `I_pack > +5%`; open LSR on Big Drop → rebound overshoot (`pogo`).<br>• Closed HSC spikes Square-Edge force `> 2.5×` more than Berms/G-Outs; closed LSC reduces Berm mid-stroke dive.<br>• RC2T HBO `Pos 1 → 5` cuts drop bottom-out without altering `< 75%` stroke force. |
| **R-03b** | **3D Rear-Linkage Detachment / Clipping** from approximated swingarm/rocker rotations or truncated rocker sweep. | Exact analytical 2D circle–circle 4-bar Horst-link solver sweeping `Δθ_r ∈ [-1.02, 0] rad`; derive invariant link lengths & axle projections (`AX_U`, `AX_N`) at runtime via `Math.hypot` / dot products. | **Gate 3b (`kinematicsClosure.test.ts`):**<br>• `1,000`-point `0–100%` sweep asserts pin-to-pin length drift **`< 1e-6 mm`**.<br>• Exact shock E2E `230.000 → 165.000 mm` and strictly decreasing `LR(s): 2.80 ± 0.02 → 2.21 ± 0.02`. |

---

## 3. `[CALIBRATED ESTIMATE]` Parameter Ledger

Verified OEM specs (`[VERIFIED OEM]` — Fox `ridefox.com`, SRAM/RockShox manuals, Specialized Enduro S4 / Megatower V2 geometry, DIVA-Portal/Padova tyre lab stiffness) are locked in [implementation_plan.md §2.9](./implementation_plan.md#29-verified-oem--calibrated-parameter-tables). The following parameters are **explicitly marked `[CALIBRATED ESTIMATE]`** and must be validated/tuned exclusively during Phase 1 against **Gate 1** and **Gate 3a** (never disguised as OEM datasheet facts):

| Parameter Group | Current Calibrated Values | Calibration Target / Acceptance Check |
| :--- | :--- | :--- |
| **Air Chamber Volumes & Stepped EVOL Area** | Fox 38: `V_pos_base = 182 cc`, `V_neg0 = 40 cc`, `s_eq = 3.0 mm`. Float X2: `V_pos_base = 114 cc`, `V_neg0 = 42 cc`, `s_eq = 2.5 mm`, `A_neg = 845.00 mm²`. | Jointly reproduces 75 kg OEM sag (`19.3%` Fox 38 @ `89 PSI`, `29.7%` Float X2 @ `185 PSI`, `30.3%` Coil @ `350 lb/in`) with positive dead volume at max tokens. |
| **Thermodynamics & Rider Weight Split** | `γ_static = 1.0`, `γ_dyn = 1.20`; `m_gear = 3.5 kg`; static split `39.0% F / 61.0% R` (`m_s = (m_rider + m_gear + m_bike)·w - m_u`). | Simultaneous front/rear sag alignment + `> 35%` end-stroke force ramp at `+3` tokens. |
| **Damper Slopes, Knees, Cross-Talk & HBO** | Open/base/closed `c_LSC`, `c_HSC`, `c_LSR`, `c_HSR` & `v_knee` (Table C); click curve `α^1.15`; cross-talk `κ_ct` (`0.18` GRIP2, `0.05` GRIP X2, `0.03` X2/RC2T); fixed RC2T HSR (`2600 N·s/m`, `v_k = 0.14 m/s`); HBO `c_HBO ∈ {450, 900, 1450, 2100, 2900} N·s/m`. | Wheel critical damping `ζ_c ≈ 0.31–0.35`, `ζ_r ≈ 0.68–0.72` + passes all Gate 3a golden-scenario assertions. |
| **Tyre Damping, Seal Friction & MCU Bumpers** | `c_t = 165 / 195 N·s/m` (targets `COR ≈ 0.65`, `ζ_t ≈ 0.14`); seal breakaway/dynamic `16–28 N / 11–18 N`, `v_fric = 3 mm/s`, `v_brk = 12 mm/s`, `μ_b = 0.05`; quadratic MCU `S_bo, k_bo, c_bo, k_to, c_to`. | Bounded `2.0 m` drop stroke (`[-5 mm, S_max + 2 mm]`), monotonic energy decay, clean `g` harshness trace. |
| **Mullet (`27.5"` Rear) Offset Constants** | `rearWheelRadius_m = 0.353 m` (`~19 mm` smaller than `29"`), `P_axle0 = (-435.0, +9.0) mm` (preserving `344 mm` BB height & `63.9°` HTA), `m_u,r = 5.20 kg` (`-0.15 kg` wheel/tyre delta), `L_patch,r = 0.063 m`. | Aligns with verified Santa Cruz Nomad V6 Size L High MX geometry (`63.8°` HTA, `443 mm` CS, `27 mm` BB drop, `1269 mm` WB) and renders both wheels flush on `z = 0`. |

---

## 4. Antigravity Model Routing & Multi-Agent Workflow Governance

### Model Delegation Policy
Tasks in [implementation_plan.md §5.2](./implementation_plan.md#52-milestone-by-milestone-build-plan--model-delegation-tags) carry explicit model-tier tags:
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
