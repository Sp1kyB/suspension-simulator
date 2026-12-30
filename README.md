# Interactive MTB Suspension Simulator

> **A browser-based, deterministic physics simulator for mountain bike suspension dynamics—built with React 19, Three.js (`@react-three/fiber`), Web Workers, and HTML5 Canvas 2D (`uPlot`).**

**Current Status:** `Stake 1 — Architecture, Physics Specification & Risk Gates Locked` *(Pre-code planning sign-off; ready for Phase 0/1 kickoff).*

---

## Why This Exists

Mountain bike suspension tuning is deeply non-linear and coupled: adding volume tokens changes end-stroke progression without ruining small-bump compliance; closing low-speed rebound (LSR) causes **packing down** across high-frequency braking bumps; opening rebound too far causes **pogoing** after drops; and low- vs. high-speed compression (LSC vs. HSC) govern completely different shaft velocity regimes (berm G-outs vs. square-edge root hits).

This simulator models those physical interdependencies from first principles—pairing a **`1,000–4,000 Hz` deterministic RK4 physics engine** with **procedural 3D suspension & closed-loop 4-bar linkage kinematics** and **real-time shock-dyno telemetry** at a locked `60 fps`.

---

## Supported Real-World Hardware (Verified OEM Specs)

The physics engine and UI dynamically adapt to **3 flagship platforms (4 damper configurations)** using verified OEM geometries, stroke lengths, and click ranges (with empirical constants explicitly tagged `[CALIBRATED ESTIMATE]` in [`docs/DECISIONS_AND_RISKS.md`](./docs/DECISIONS_AND_RISKS.md)):

| Platform | Stroke / Sizing | Spring Architecture | Damper Controls (Clicks Out from Closed) | Distinctive Physics Modelled |
| :--- | :--- | :--- | :--- | :--- |
| **Fox 38 Performance Elite — GRIP2** *(2021–2024)* | `170 mm` fork (`63.9°` HTA) | Float NA2 EVOL Air (`50–140 PSI`, `0–5 × 10 cc` tokens, `30.836 mm` bore) | `8` HSC · **`16` LSC** · `8` HSR · `16` LSR | 20 mm VVC valve with realistic bleed cross-talk ($\kappa_{\text{ct}} = 0.18$) + PTFE bushing normal-force drag |
| **Fox 38 Performance Elite — GRIP X2** *(2025+)* | `170 mm` fork (`63.9°` HTA) | Float NA2 EVOL Air (in-view **Damper Variant toggle** for direct A/B vs. GRIP2) | `8` HSC · **`18` LSC** · `8` HSR · `16` LSR | 24 mm 23-shim base valve with higher compression ceiling & lower cross-talk ($\kappa_{\text{ct}} = 0.05$) |
| **Fox Float X2** *(MY2021–2025)* | `230×65 mm` metric rear shock | High-Volume Twin-Tube EVOL Air (`100–300 PSI`, `0–4 × 0.25 in³` spacers, `40.64 mm` bore) | `8` HSC · `16` LSC · `8` HSR · `16` LSR | Twin-tube low cross-talk ($\kappa_{\text{ct}} = 0.03$) driven through a progressive `2.80 → 2.22:1` 4-bar linkage |
| **RockShox Super Deluxe Coil Ultimate RC2T** *(MY2023+)* | `230×65 mm` metric rear shock | Linear Metric Steel Coil (`300–650 lbs/in` in `50 lb` OEM steps) + `2.0–5.0` preload turns | `5-pos` (`-2..+2`) HSC & LSC · **`20` LSR** · HSR fixed internal shim · **`5-pos` external HBO** | Velocity- and position-sensitive **Hydraulic Bottom Out** active in the final `20%` (`52–65 mm`) of stroke |

---

## Physics & Deterministic Simulation Approach

### 1. Hybrid Execution Engine (Deterministic Trail Runs + Real-Time Live Mode)
* **Trail Run Mode (Pre-Computed Deterministic):** Every parameter change dispatches a coalesced job to a dedicated ES-module Web Worker that solves static sag and integrates a full `8–12 s` trail run in **`~1.2–2.5 ms`**, transferring a zero-copy Struct-of-Arrays (`Float32Array`) slab (`~240 KB`) to the main thread. This guarantees **instant timeline scrubbing, exact A/B ghost curve alignment, and immediate full-run KPIs**.
* **Live Dyno / Drop Test Mode (Real-Time Interactive):** Runs a `1,000 Hz` fixed-timestep accumulator with a **`dt_wall <= 50 ms`** tab-switch guard, exposing a **Drop Height trigger (`0.5–2.0 m`)**, a **1:1 Direct Bench Dyno Shaker (`0.5–15 Hz`)**, and live-hot-patched tuning dials without resetting physics state.

### 2. Governing Equations & Numerical Stability
* **2-DOF Quarter-Bike MVP (Architected for 4-DOF Half-Bike):** Models sprung rider/frame mass $m_s$ and unsprung wheel/lower mass $m_u$ using an energy-consistent virtual-work motion ratio $MR(s)$:
  $$m_s \ddot{z}_s = \frac{F_{\text{shaft}}(s, v_s)}{MR(s)} - m_s g_0\big(1 + g_{\text{ext}}(t)\big), \qquad m_u \ddot{z}_u = -\frac{F_{\text{shaft}}(s, v_s)}{MR(s)} + F_{\text{tyre}} - m_u g_0$$
  All force laws sit behind frozen 1D port interfaces (`SuspensionShaftPort`, `FrameKinematicsPort`, `ChassisDynamicsSolver`) so upgrading to a **coupled 4-DOF half-bike** (heave + pitch + wheelbase phase delay $L_{\text{wb}}/v_{\text{rider}}$) requires zero rewrites to spring/damper math or 3D rigs.
* **Adaptive Substepped RK4 (`1,000 Hz` → `4,000 Hz`):** Fixed `1.0 ms` base RK4 automatically subdivides into `4×` local substeps (`0.25 ms`) whenever entering tyre contact transitions, top-out (`< 4%`), HBO/bottom-out (`> 78%`), or the Stribeck stiction band (`|v_s| < 15 mm/s`), keeping worst-case `2.0 m` flat-drop + closed HSC + HBO Pos 5 eigenvalues strictly inside RK4's stability region.
* **Thermodynamically Accurate EVOL Air Spring:** Solves static sag **isothermally** ($\gamma_{\text{static}} = 1.0$, matching real thermal equilibration when mounting the bike) and integrates dynamic trail cycling **polytropically** ($\gamma_{\text{dyn}} = 1.20$) across a $C^1$-smoothed transfer-port equalization dimple $s_{\text{eq}}$ with volume tokens reducing positive chamber volume $V_{0,\text{pos}}$.
* **$C^\infty$ Zero-Anchored Dual-Slope Damping & Friction:** Uses a zero-anchored smooth knee $\tilde{h}_\delta(v, v_k)$ so $F_{\text{damp}}(0^+) = F_{\text{damp}}(0^-) = 0$ (no origin jump), Stribeck seal stiction regularized with $\tanh(v_s / v_{\text{fric}})$, fork stanchion bending drag $\mu_b |F_{\text{tyre}}|\cos\theta_{\text{HTA}}$, and quadratic MCU top-out/bottom-out elastomers.
* **Unilateral Tyre Contact & External G-Load Channel:** Softplus-gated non-adhesive tyre contact ($F_{\text{tyre}} \ge 0$, zero downward suction when airborne) produces true airtime and unloaded top-out on drops, while an auxiliary $g_{\text{ext}}(t)$ channel drives sustained **Berms / G-Outs** and braking dive alongside 5 contact-patch-filtered terrain scenarios.

### 3. Closed-Loop 4-Bar Horst-Link Kinematics & Decoupled Rig Context
* **Exact Analytical 4-Bar Solver:** Rear-suspension motion is solved via closed-form 2D circle–circle intersection tabulated into a 512-node cubic-Hermite lookup (`230.000 mm → 165.000 mm` eye-to-eye, progressive leverage ratio **`2.804:1 → 2.217:1`**, `161.5 mm` wheel travel, pin-to-pin drift **`< 10⁻¹² mm`**)—guaranteeing zero shock-eyelet detachment in 3D.
* **Decoupled 3D View vs. Mechanical Rig (`ADR-02`):** Toggling between *Full Bike* and *Isolated Component* 3D views keeps `In-Frame Kinematics` active during Trail Runs and Drop Tests (preventing rear-shock static sag from collapsing under `1:1` leverage and preserving pinned A/B ghost traces), while *Live Dyno Shaker* automatically engages `1:1 Direct Bench`.

---

## Zero-Commit 60 fps System Architecture

```mermaid
flowchart LR
  subgraph ReactUI["React 19 + Zustand v5 (Low-Frequency Config ONLY)"]
    Controls["Tuning Dials / Mode / Scenario"] --> Store["useSimConfigStore"]
    Store --> KPICards["5 KPI Telemetry Cards (A/B Deltas)"]
  end

  subgraph Worker["Dedicated Physics Web Worker (1000–4000 Hz RK4)"]
    Solver["Deterministic Trail Solver (<2.5 ms)"]
    LiveLoop["Live Accumulator (dt_wall <= 50 ms)"]
  end

  subgraph FastPath["Zero-Commit 60 fps Imperative Fast Path"]
    Slab["PlaybackController\n(Transferable SoA Float32Array + Ghost A)"]
    RAF["R3F useFrame Master Tick (60 Hz)"]
    ThreeRig["Procedural Three.js Rigs\n(Fork, Shock, Dynamic Coil, 4-Bar Bike)"]
    Canvas["3× Fixed-Axis uPlot Charts\n+ 60 fps Overlay Canvas Operating Dots"]
  end

  Store -->|"Coalesced RPC"| Solver
  Store -->|"PATCH_PARAMS / TRIGGER_DROP"| LiveLoop
  Solver -->|"Zero-Copy Transfer"| Slab
  LiveLoop -->|"60 Hz Double-Buffered Packet"| Slab
  RAF -->|"O(1) Lerp"| Slab
  RAF -->|"Direct Matrix / Uniform Mutation"| ThreeRig
  RAF -->|"Canvas 2D Overlay (<0.15 ms)"| Canvas
```

- **Procedural 3D Visualisation:** Parametric Three.js meshes (Fox 38 stanchions + cutaway-ready token stack, Float X2 stepped EVOL sleeve, Super Deluxe dynamic shader/buffer-deformed helical coil, and articulated 4-bar Enduro bike)—zero external `.glb` assets.
- **3 Synchronized Fixed-Axis Canvas Charts:**
  1. *Travel (%) & Terrain Elevation vs. Time* (with static sag line, `98%` bottom-out threshold, and pinned A/B ghost trace)
  2. *Spring Force vs. Stroke* (with live operating dot)
  3. *Damping Force vs. Shaft Velocity* (shock dyno with RC2T HBO shading and live operating dot)
- **Diagnostic KPI Strip:** Static Sag (`%` / `mm`), Peak Travel Used (`%`), Hysteresis-Debounced Bottom-Out Count, Packing Indicator (`%` stroke offset during chatter), and Chassis Harshness (`Peak g` / `RMS g`).

---

## Mandatory Engineering Verification Gates

Implementation is gated by four automated verification suites before milestone sign-off:

| Gate | Target Risk | Pass Criteria |
| :--- | :--- | :--- |
| **Gate 1 — Stability & Convergence** | Stiff RK4 blowup on drops/HBO/contact | `0` `NaN`/`Infinity` across all 4 models × `0%`/`100%` dial extremes × `2.0 m` drop (`54–115 kg`); bounded stroke; monotonic post-impact energy decay; `< 1.0%` error vs. uniform `4,000 Hz` reference. |
| **Gate 2 — Zero-Commit 60 fps** | React/DOM frame drops & GC pauses | React `<Profiler>` records **`0` commits** over `300` steady playback frames; `< 4.0 ms` average JS frame time; `5–10 s` background tab-switch produces zero solver blowup. |
| **Gate 3a — Golden Physics Feel** | Uncalibrated or unconvincing tuning | Automated proofs: `+3` tokens at matched sag (`> 35%` end-stroke force gain), closed LSR packing (`> +5%`) & open LSR pogo, HSC vs. LSC separation (`> 2.5×` on square-edge vs. berms), RC2T HBO drop protection without altering `< 75%` stroke. |
| **Gate 3b — 4-Bar Linkage Closure** | Detached shock eyelets / clipping | `1,000`-point `0–100%` travel sweep asserts pin-to-pin length drift **`< 1e-6 mm`** and exact `230.000 → 165.000 mm` eye-to-eye closure. |

---

## Documentation & Governance Map

| Document | Contents |
| :--- | :--- |
| [`Plan.md`](./Plan.md) | Product requirements, confirmed UX/tech constraints, OEM verification checklist, and risk gates. |
| [`implementation_plan.md`](./implementation_plan.md) | Complete 5-section engineering blueprint: verified dependency matrix, full LaTeX physics specification, exact 4-bar Horst-link coordinates, SoA worker architecture, ASCII dashboard wireframe, and phased roadmap. |
| [`docs/DECISIONS_AND_RISKS.md`](./docs/DECISIONS_AND_RISKS.md) | Consolidated Architectural Decision Record (`ADR-P1..P6`, `ADR-01..08` + rejected alternatives), Risk Register, `[CALIBRATED ESTIMATE]` parameter ledger, and model-routing governance. |
| [`TASKS.md`](./TASKS.md) | Live atomic task board (`M1-01` → `M5-03`) with directory fences, verify commands, and model recommendations. |
| [`AGENTS.md`](./AGENTS.md) / [`CLAUDE.md`](./CLAUDE.md) | Provider-neutral cross-tool operating rules and mandatory 5-step Stop-and-Wait Handoff Contract. |
| [`HANDOFF.md`](./HANDOFF.md) | Rolling 5-entry cross-agent baton log between Claude and Antigravity sessions. |
| [`docs/WORKFLOW.md`](./docs/WORKFLOW.md) | Operator playbook for Relay vs. Parallel `git worktree` execution, Track A/B/C fences, and the Universal Dispatch Batch Prompt. |

---

## Roadmap Snapshot

1. **Stake 1 (Current — PR #1):** Specification, physics math, 4-bar kinematics, ADRs, risk gates & multi-agent governance.
2. **Milestone 1 (`M1-01`–`M1-02`):** Vite 6 + React 19 + TS 5.7 + R3F v9 + uPlot + Zustand v5 + Vitest 3 scaffold & frozen `src/types/**` contracts.
3. **Milestone 2 (`M2-01`–`M2-07`):** Headless 2-DOF physics engine, 4-bar solver, 5 trail scenarios, KPIs & **Verification Gate 1**.
4. **Milestones 3 & 4 (`M3-01`–`M4-02`, Parallel Tracks):** Web Worker + `PlaybackController` + 3 Canvas charts + Tuning UI *(Track C)* in parallel with procedural 3D fork/shock/coil & articulated 4-bar Full-Bike rig *(Track B)*.
5. **Milestone 5 (`M5-01`–`M5-03`):** End-to-end integration, Live Dyno/Drop Test mode, **Gates 2 & 3**, and production build sign-off.
6. **Post-MVP Extensions:** X-Ray cutaway shader view (internal pistons/tokens) and coupled **4-DOF Half-Bike** heave + pitch solver.
