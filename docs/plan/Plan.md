# Project Specification & Requirements — MTB Suspension Simulator

> **Status:** Reconciled Requirements & Constraints (Stake 1).
> **Companion Docs:** [implementation_plan.md](./implementation_plan.md) (Engineering Blueprint) · [DECISIONS_AND_RISKS.md](../DECISIONS_AND_RISKS.md) (ADRs, Risk Gates & Calibrated Parameter Ledger)

**Target Stack Constraint:** Browser-based desktop application built with **React** and **Three.js**.

---

### 1. Project Goal
Build an interactive simulation that demonstrates the physical behaviour and interdependencies of mountain bike suspension tuning parameters—specifically how **air pressure (PSI) / coil spring rate, volume spacers (tokens), low- and high-speed compression (LSC/HSC), and low- and high-speed rebound (LSR/HSR)** interact under realistic trail impacts (e.g., packing down on repeated hits, pogoing from underdamped rebound, or using tokens to add end-stroke ramp-up without sacrificing small-bump sensitivity).

---

### 2. Suspension Models to Support
The physics engine and UI must dynamically adapt to three real-world reference platforms (4 configurations), using verified stroke lengths, click ranges, and spring mechanics:

1. **Fox 38 Factory (Air Fork — `170 mm` travel):**
   - Must support **both GRIP2 (2021–2024, 16-click LSC) and GRIP X2 (2025+, 18-click LSC)** dampers via an in-view **Damper Variant toggle** inside the Fox 38 view (so users can A/B compare both dampers without cluttering the main selector).
   - Positive/negative (EVOL NA2) air spring, volume spacers (`0–5` tokens, `10.0 cc`), independent HSC (`8`), LSC (`16`/`18`), HSR (`8`), and LSR (`16`).
2. **Fox Float X2 (Air Rear Shock — `230×65 mm` metric, MY2021–2025 Twin-Tube EVOL):**
   - High-volume positive/negative air chamber (`100–300 PSI`), volume spacers (`0–4` × `0.25 in³`), independent HSC (`8`), LSC (`16`), HSR (`8`), and LSR (`16`).
3. **RockShox Super Deluxe Coil Ultimate (Coil Rear Shock — `230×65 mm` metric, MY2023+ RC2T):**
   - Linear metric steel coil spring with selectable OEM spring weights (`300–650 lbs/in` strictly in `50 lb/in` increments) and preload collar adjustment (`2.0–5.0` turns, `1.0 mm/turn`).
   - **True-to-life RC2T controls:** `5-position` (`-2..+2`, 4 clicks) HSC & LSC, `20-click` **LSR only** (HSR hidden/fixed to factory shim), plus a `5-position` adjustable **Hydraulic Bottom Out (HBO)** dial and progressive elastomer bumper in the final `20%` of stroke. The threshold climb lever is a two-position switch (`T-12`).

---

### 3. Physics & Simulation Requirements
Design a deterministic, physically grounded suspension model decoupled from the rendering frame rate (`1,000 Hz` base RK4 with `4,000 Hz` adaptive substepping in stiff zones, `8,000 Hz` at a solid backstop):

- **DOF Scope & Upgrade Path:**
  - **Phase 1 / MVP:** Start with a **single-end 2-DOF quarter-bike model** (sprung rider/frame mass + unsprung wheel/lower mass with tyre compliance) so tuning effects on the selected component are isolated and clear.
  - **Phase 2 / Milestone 6 (built):** Replace the single-end model for in-frame runs with a **full-bike model**. It has four motions for the bike (frame height, frame pitch, front wheel, rear wheel) and two for the rider (height and pitch). See [full-bike-rider-terrain.md](./full-bike-rider-terrain.md).
    - **Both ends are always simulated.** The fork and the fitted shock both move in every in-frame run ([#88](https://github.com/Sp1kyB/suspension-simulator/issues/88)).
    - **Selecting a fork or shock changes only the graphs, dials and KPI cards.** It never changes the physics or restarts the run. Fitting a different shock (Float X2 or Super Deluxe Coil) is a setup change and does recompute.
    - **Rider model:** a rider mass carried on the pedals and bars by springy, damped legs and arms, not bolted to the frame ([#89](https://github.com/Sp1kyB/suspension-simulator/issues/89)). Rider constants are `[CALIBRATED ESTIMATE]`.
    - **`1:1 Direct Bench` stays single-end,** because it tests one component on its own.
- **Hybrid Execution Model:**
  - **Trail Run Mode (Pre-computed Deterministic):** Pre-compute the full run whenever parameters change so timeline scrubbing, A/B ghost curve alignment, and full-run summary KPIs are instant and exact.
  - **Live Dyno / Drop Test Mode (Real-Time Interactive):** Real-time physics stepping (`dt_wall <= 50 ms` tab-switch clamp) with a **Drop Height trigger (`0.5–2.0 m`)**, a **Dyno Shaker** (adjustable sine/chatter frequency `0.5–15 Hz` & amplitude), and live-tunable dials that take effect immediately without resetting.
- **Air Spring Physics:** Polytropic gas compression ($P V^\gamma = \text{const}$, isothermal $\gamma_{\text{static}} = 1.0$ for static sag equilibrium, polytropic $\gamma_{\text{dyn}} = 1.30$ for dynamic cycling) with a negative air chamber equalised across a transfer-port dimple near top-out, plus volume spacers reducing effective positive chamber volume $V_0$.
- **Coil Spring Physics:** Linear Hooke's law ($F = k(x + x_{\text{preload}})$) plus a constant damper-reservoir gas force (`~175 N`, `12.7 mm` shaft), combined with progressive velocity-sensitive Hydraulic Bottom Out (HBO) and an elastomer bumper in the final `20%` of stroke.
- **Velocity-Sensitive Damping:** zero-anchored dual-slope damping curves (smooth on each side of zero velocity, $C^0$ at zero) separating low-speed shaft velocities (chassis pitch, braking dive, G-outs) from high-speed velocities (square-edge hits, roots, landings) independently for compression and rebound, plus Stribeck seal friction and fork PTFE bushing drag.
- **Tyre Contact & External Loads:**
  - Tyre-ground contact must be **unilateral and non-adhesive** ($F_{\text{tyre}} \ge 0$, zero when airborne) so drops and big hits allow genuine airtime and unloaded top-out before landing.
  - Include an auxiliary **external vertical G-load channel** $g_{\text{ext}}(t)$ alongside terrain elevation $z_r(d)$ to model braking weight transfer in the single-end model. It no longer carries a berm cornering load (owner, 2027-01-02; deferred to `T-36`). The full bike applies braking at the contact patches, through the fork angle and rear linkage ([#91](https://github.com/Sp1kyB/suspension-simulator/issues/91)).
- **Decoupled 3D View vs. Mechanical Rig Context (ADR-02):**
  - Keep **3D Visualisation View** (`Full Bike` | `Isolated Component`) independent from **Mechanical Rig Coupling** (`In-Frame Kinematics` | `1:1 Direct Bench`).
  - **Trail Run** and **Live Drop Test** default to `In-Frame Kinematics` (closed-loop `2.80 → 2.22:1` 4-bar Horst-link for rear shocks; `63.9°` head-tube angle virtual-work projection for the fork) in both 3D views so OEM sag tables and pinned A/B ghost traces remain valid across view switches, with an optional `In-Frame | 1:1 Bench` override pill in Isolated view.
  - **Live Dyno Shaker** automatically engages `1:1 Direct Bench` (direct shaft actuator).

---

### 4. Core Features, Confirmed Decisions & UI Specification

#### Confirmed Technical & UX Constraints
- **Target Platform:** Desktop-first engineering dashboard (`≥1280×800`; mobile/tablet layouts out of scope).
- **3D Asset Strategy:** **Procedural Three.js geometry** (parametrically driven stroke, token stacks, and coil compression—zero `.glb`/CAD dependency).
- **X-Ray / Cutaway View:** Deferred to **post-MVP polish** (procedural rigs are structured cutaway-ready internally, shader deferred).
- **Charting Engine:** **Canvas-based charting** (`uPlot` + lightweight 60 fps overlay `<canvas>`) to guarantee 60 fps live operating dots alongside WebGL with zero React/SVG DOM overhead.
- **Units & Chart Axes:** Standard MTB mixed units (`mm` travel, `PSI` air pressure, `lbs/in` coil rate, `kg`/`lbs` rider weight toggle). Lock chart axes to fixed per-platform domains (with an out-of-range edge indicator rather than auto-scaling) so A/B tuning changes remain visually obvious.
- **Wheel Setup Baseline (`[29er | Mullet]`):** Top Control Bar exposes a `[29er | Mullet]` segmented selector switching between **Full 29er (`29" F / 29" R`, default)** and **Dedicated Mullet / MX (`29" F / 27.5" R`)** chassis geometry, rear unsprung mass, and wheel roll-over radius. Switching triggers a Trail Run recompute (or live parameter update) while preserving pinned A/B ghost traces for direct wheel-setup comparisons.

#### Functional Features
1. **Dual-Mode 3D Visualisation:**
   - **Isolated Component Mode:** Interactive 3D view of the selected fork or shock compressing through its stroke.
   - **Full Bike Mode:** Simplified, articulated 3D full-suspension MTB showing the selected suspension mounted in context, accurately reflecting static sag, exact closed-loop 4-bar linkage movement (zero eyelet detachment), and chassis reaction. (Both ends and a simple rider figure move from the solver. On the Live Dyno and the `1:1` bench, the unselected end stays passive at static sag.)
2. **Terrain & Obstacle Track (Input Signal + Basic Floor):**
   - Mathematical height-vs-distance profile (as a wheel of the fitted radius rolls over it) plus external G-load channel fed into the wheel contact patch.
   - **Basic 3D floor (Milestone 6):** Full Bike view shows a plain floor whose shape is the same terrain profile as the Travel vs. Time graph, moving under the wheels in step with the playhead. It is one simple surface: no scenery, textures or trail modelling. Its grid cells are squares, not rectangles (change request, 2027-01-01, built in `2.2.3`).
   - Selectable test scenarios: *Braking Bumps / Stutter Chatter* (packing & rebound), *Square-Edge Rock/Root Hits* (HSC), *Big Drop / Flat Landing* (bottom-out, HBO & tokens), *G-Outs* (mid-stroke support & LSC), *Mixed Trail Run*, *Rock Garden* (HSC & recovery on uneven hits), *Sloped Drop* (landing on a down slope) and *Jump Line* (three tabletops).
   - Playback controls: play/pause, slow-motion (`0.1×–1.0×`), scrubbable timeline, and rider forward speed—plus mode switch to **Live Dyno / Drop Test**.
3. **Suspension Selector & Context-Aware Tuning Controls:**
   - Switches between Fox 38 (with `GRIP2` / `GRIP X2` damper variant toggle), Fox Float X2, and RockShox Super Deluxe Coil Ultimate RC2T, dynamically updating 3D assets, physics constants, defaults, and active dials.
   - Conditional spring controls: **PSI + Volume Token count** for air models; **Spring Rate (`lbs/in`) + Preload** for coil.
   - Global **Rider Weight** input with an instant **Static Sag (`%` and `mm`)** readout.
4. **Real-Time Analytical Graphs (Canvas-Based):**
   - **Travel vs. Time (Run Trace):** Live chart tracking shaft travel (`%`) overlaid with terrain elevation, static sag reference line, and bottom-out threshold (`98%`).
   - **Spring Force vs. Travel Curve:** Baseline vs. current progression with a live moving operating dot.
   - **Damping Force vs. Shaft Velocity Curve (Shock Dyno):** Compression and rebound curves across LS/HS regimes (plus HBO zone shading on RC2T) with a live moving operating dot.
5. **A/B Setup Comparison & Diagnostic Telemetry:**
   - "Pin / Freeze" a baseline run as a ghost curve across all graphs and KPI deltas.
   - Summary KPI metrics per run: *Static Sag (`%` and `mm`)*, *Peak Travel Used (`%`)*, *Bottom-Out Count* (hysteresis-debounced), *Packing Indicator* (mean travel offset deeper than static sag during rapid-hit windows), and *Peak & RMS Chassis Acceleration / Harshness (`g`)*.

---

### 5. Research & Data Verification Checklist
All OEM specs and physics constants are tracked in [implementation_plan.md §2.9](./implementation_plan.md#29-verified-oem--calibrated-parameter-tables) and [DECISIONS_AND_RISKS.md](../DECISIONS_AND_RISKS.md) with explicit `[VERIFIED OEM]` vs. `[CALIBRATED ESTIMATE]` tags:
1. **OEM Click Ranges, Limits & Baselines:** Verified for Fox 38 GRIP2, Fox 38 GRIP X2, Fox Float X2 (`230×65`), and RockShox Super Deluxe Coil Ultimate RC2T (`230×65`), except the Float X2's `185 PSI` baseline (`[CALIBRATED ESTIMATE]`).
2. **Air Spring Geometry & Thermodynamics:** Verified air bore/rod areas; internal dead volumes (`V_pos_base`, `V_neg0`), `s_eq`, and `γ_dyn = 1.30` logged as `[CALIBRATED ESTIMATE]` pending Phase 1 validation.
3. **Shock Dyno Force-Velocity Envelopes:** Verified fork vs. shock velocity regimes and seal friction bounds; specific open/closed slopes, knee speeds, cross-talk `κ_ct`, and HBO coefficients logged as `[CALIBRATED ESTIMATE]` pending Gate 1 golden-scenario tuning.
4. **Enduro Geometry & Mass Constants (Dual `29er` / `mullet`):** Generic standard 4-bar Horst-link enduro class (`#90`, `[CALIBRATED ESTIMATE]` — not fitted to a named production bike): `29er` (`63.9°` HTA, `1266 mm` wheelbase, `440 mm` chainstay, `28 mm` BB drop, `344 mm` BB height) and `mullet` MX (`63.9°` HTA, `1269 mm` wheelbase, `435 mm` chainstay offset, `9 mm` BB drop, `344 mm` BB height); `mullet` rolling radius (`0.353 m`), rear unsprung mass (`5.20 kg`), weight split (`39/61%`), and tyre stiffness/damping (`85/95 N/mm`, `165/195 N·s/m`) are logged as `[CALIBRATED ESTIMATE]`.
5. **React / Three.js Version Compatibility:** Verified React 19 + R3F v9 + Drei v10 + Zustand v5 + uPlot 1.6.31 (no `@types/uplot`) + Vite 6 + Vitest 3 (upgraded to Vitest 5 in `v1.1.0`).

---

### 6. Top Technical Risks & Mandatory Verification Gates
Detailed pass/fail criteria are codified in [DECISIONS_AND_RISKS.md](../DECISIONS_AND_RISKS.md) and [implementation_plan.md §5](./implementation_plan.md#5-phased-implementation-roadmap-multi-agent-topology--verification-gates):
1. **Gate 1 — Numerical Instability & Stiff Contact/End-Stop Explosions:** Extreme dial/drop stress tests (`0` `NaN`s, bounded travel, monotonic post-impact energy decay) + `< 1.0%` convergence vs. uniform `4,000 Hz` reference.
2. **Gate 2 — 60 fps Performance Collapse:** `0` React `<Profiler>` commits across 300 frames of steady playback, `< 4.0 ms` average JS frame time, zero GC pauses, and `dt_wall <= 50 ms` Live Mode tab-switch survival.
3. **Gate 3 — Physically Realistic Tuning "Feel" & 3D Linkage Closure:** Automated golden-scenario assertions (tokens vs. PSI, LSR packing/pogo, HSC vs. LSC separation, HBO bottom-out protection) + `1,000`-point 4-bar sweep asserting `< 1e-6 mm` pin-to-pin error and exact `230.000 → 165.000 mm` eye-to-eye closure.
