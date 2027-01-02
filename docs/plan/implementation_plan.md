# Implementation Plan — Interactive MTB Suspension Simulator

> **Status:** Engineering Blueprint, implemented through `M5-03` and updated for the audit fixes up to `v1.0.13` (see `CHANGELOG.md`).
> **Source of Truth:** [Plan.md](./Plan.md) · **ADRs, Risk Register & Governance:** [DECISIONS_AND_RISKS.md](../DECISIONS_AND_RISKS.md)
> **Development Paradigm:** Contract-first, multi-agent parallel architecture with explicit `[Carbon]`, `[Neon]`, and `[Helium]` model routing tags across every implementation task.

---

## 0. Pre-Planning Engineering Audit: Resolved Traps & Architectural Defaults

Before locking the mathematical and software architecture, `Plan.md` was audited for hidden physical, numerical, and UI traps. All six structural risks below are resolved via explicit engineering defaults (no blocking product ambiguities remain):

1. **Decoupling 3D Viewport Mode from Mechanical Leverage Context (`1:1` vs. `In-Frame`):**
   - *Trap:* `Plan.md` §3 mentions a `1:1` ratio in isolated/dyno mode and `~2.8:1 → 2.2:1` linkage / `~64°` HTA in Full Bike Mode. If toggling the **3D camera/asset view** between *Isolated Component* and *Full Bike* during a Trail Run switched a `230×65 mm` rear shock (`185 PSI` Float X2 or `350 lb/in` coil) to `1:1` under a 75 kg rider's rear static weight (`~510 N`), static sag would collapse from `~30%` (`~19.5 mm`) down to `0.0%` (`185 PSI` Float X2 breakaway exceeds `510 N`) or `7.0%` (`4.6 mm` on `350 lb/in` coil), breaking OEM sag tables and invalidating pinned A/B ghost traces across view switches.
   - *Resolution:* Separate **3D Visualisation View** (`Full Bike` | `Isolated Component`) from **Mechanical Rig Coupling** (`In-Frame Kinematics` | `1:1 Direct Bench`):
     - **Trail Run** and **Live Drop Test** default to `In-Frame Kinematics` (`63.9°` HTA projection for Fox 38; closed-loop `2.80 → 2.22:1` 4-bar Horst-link for rear shocks) regardless of which 3D view is displayed, with an optional `Rig: [In-Frame | 1:1 Bench]` override pill in *Isolated Component* view.
     - **Live Dyno Shaker** automatically engages `1:1 Direct Bench` (kinematic actuator driving the damper shaft directly, matching real Roehrig/MTS shock dynos).
   - *Travel Convention:* `Travel (%)` and `Static Sag (% / mm)` always reference **component shaft stroke** $u = s / S_{\max} \in [0, 100\%]$ (matching stanchion sag O-rings and OEM manuals: `170 mm` Fox 38, `65 mm` Float X2 / Super Deluxe), while Full Bike telemetry also displays derived vertical wheel travel (`mm`).

2. **Explicit RK4 Eigenvalue Stability Under Simultaneous Closed HBO + Max HSC + Unilateral Tyre Impact:**
   - *Trap:* On a `2.0 m` flat landing (`v_impact ≈ 6.26 m/s`) with `0 clicks` (fully closed) HSC + `Position 5` HBO acting against light unsprung mass ($m_u \approx 3.85\text{–}5.35\text{ kg}$), the viscous eigenvalue $|\lambda| \approx c_{\text{eff}} / m_u$ exceeds $3{,}000\text{ s}^{-1}$, violating standard `500 Hz` explicit RK4 stability ($|h\lambda| \le 2.785$). Furthermore, discontinuous Coulomb friction $\operatorname{sgn}(\dot{s})$ chatters across RK4 sub-stages (corrupting the *Chassis Acceleration $g$* KPI), and naive Kelvin–Voigt tyre damping ($k_t\delta_t + c_t\dot{\delta}_t$) creates downward adhesive suction during rapid rebound liftoff.
   - *Resolution:*
     - Fixed base physics rate **$f_{\text{base}} = 1{,}000\text{ Hz}$ ($\Delta t = 1.0\text{ ms}$)** with automatic **$4\times$ local substepping ($4{,}000\text{ Hz}$, $\Delta t_{\text{sub}} = 0.25\text{ ms}$)** whenever entering tyre contact transitions, top-out ($s < 0.04\,S_{\max}$), or HBO/bottom-out ($s > 0.78\,S_{\max}$), and `8,000 Hz` when a solid backstop is within reach (predictive selection, §2.8). An eigenvalue guard halves the step further, to `16,000 Hz` at most, until $|h\lambda| \le 1.8$ ([#158](https://github.com/Sp1kyB/suspension-simulator/issues/158)).
     - Strict non-adhesive unilateral tyre contact $F_{\text{tyre}} = \max(0,\, k_t \delta_t + c_t \dot{\delta}_t)$ for $\delta_t > 0$ (with $C^1$ softplus contact onset), $\tanh(\dot{s}/v_{\text{fric}})$ friction regularisation, and `dt_wall <= 50 ms` frame clamping in Live Mode to survive browser tab-switching.

3. **Slack Head-Tube Angle ($\theta_{\text{HTA}} = 63.9^\circ$) Virtual-Work Projection & Bushing Normal Drag:**
   - *Trap:* Naive quarter-car fork models divide vertical sprung weight by $\sin\theta_{\text{HTA}}$ instead of projecting via virtual work, causing a `~24%` static sag error ($\sin^2 63.9^\circ = 0.8065$ vs. $1/\sin^2 63.9^\circ = 1.240$) and ignoring stanchion bending friction.
   - *Resolution:* Exact Lagrangian projection ($s_f = \Delta z_{\text{comp}} / \sin\theta_{\text{HTA}}$, vertical chassis support $F_{z,\text{fork}} = F_{\text{shaft}} / \sin\theta_{\text{HTA}}$, static balance $F_{\text{shaft,static}} = m_{s,f} g \sin\theta_{\text{HTA}}$) plus PTFE bushing normal-force friction $\mu_b N_{\text{bush}}$ from perpendicular stanchion shear $N_{\text{bush}} = |F_{\text{tyre}}|\cos\theta_{\text{HTA}}\,(1 + 2a/b)$ (§2.6C, which also adds the front brake force).

4. **Pre-Solved Closed-Loop 4-Bar Horst-Link Geometry (`230×65 mm` Closure):**
   - *Trap:* Arbitrary 4-bar coordinates or simple swingarm arcs either detach shock eyelets in 3D, pass through toggle singularities, or inflect mid-stroke.
   - *Resolution:* Analytically solved 2D circle–circle intersection Horst-link + rocker coordinates (Section 2.7) achieving exact `230.000 mm` unloaded → `165.000 mm` compressed eye-to-eye, pin-to-pin drift $< 10^{-12}\text{ mm}$, strictly monotonic progressive leverage $LR(s): 2.805 \to 2.217$, and `161.5 mm` vertical rear-wheel travel.

5. **Isothermal Static Sag ($\gamma_{\text{static}} = 1.0$) vs. Polytropic Dynamic Cycling ($\gamma_{\text{dyn}} = 1.30$):**
   - *Trap:* Computing static sag with dynamic $\gamma = 1.30$ under-predicts sag because real suspension equilibrates thermally with ambient aluminum walls over seconds after rider mounting.
   - *Resolution:* Solve static equilibrium isothermally ($\gamma_{\text{static}} = 1.0$) to establish baseline sag and chamber equilibrium pressures, then integrate dynamic trail/drop motion polytropically ($\gamma_{\text{dyn}} = 1.30$) with continuous transfer-dimple equalization across $0 \le s \le s_{\text{eq}}$.

6. **Zero-Rewrite 2-DOF → 4-DOF Upgrade Boundary:**
   - *Resolution:* Decouple all force laws behind a pure **1D Shaft Port** `(s, v_s) -> ShaftForceBreakdown` and a **Kinematics Transmission Adapter** `(chassisPose, wheelZ) <-> (s, J, pivots2D)`. Upgrading from 2-DOF Quarter-Bike heave to 4-DOF Half-Bike heave + pitch (`z_cg, theta_pitch, z_uf, z_ur` with wheelbase phase delay $\tau_{\text{wb}} = L_{\text{wb}} / v_{\text{rider}}$) replaces only the rigid-body chassis integrator. Milestone 6 extends this to 6-DOF with a moving rider, planned in [full-bike-rider-terrain.md](./full-bike-rider-terrain.md).

---

## 1. Recommended Tech Stack & Rationale

### 1.1 Verified Dependency Matrix (Zero Peer-Dependency Conflicts)

All versions below were verified against npm peer-dependency constraints to avoid the classic React 18/19 vs. R3F v8/v9 and Zustand v4/v5 conflicts:

| Package | Version | Role & Compatibility Rationale |
| :--- | :--- | :--- |
| `react` / `react-dom` | `^19.0.0` | UI shell, parameter controls, mode selectors, and static KPI readout cards. Paired with `@types/react@^19.0.0` and `@types/react-dom@^19.0.0`. |
| `three` / `@types/three` | `^0.172.0` | Procedural 3D geometry (`CylinderGeometry`, `TubeGeometry` helical coil, `ExtrudeGeometry` frame links, `InstancedMesh` volume tokens) with zero `.glb` assets. |
| `@react-three/fiber` | `^9.0.0` | Official React 19 compatible WebGL reconciler (`peerDependencies: react >=19.0.0`). Scene graph is mounted once; all 60 fps stroke/linkage transforms happen imperatively inside `useFrame` refs with **zero React state updates**. |
| `@react-three/drei` | `^10.0.0` | R3F v9 aligned camera/lighting helpers (`OrbitControls`, `OrthographicCamera` / `PerspectiveCamera`, `Environment` procedural lighting, `Line`). |
| `uplot` | `^1.6.31` | Ultra-fast HTML5 Canvas 2D charting (~45 KB, `<0.4 ms` redraw, **bundles built-in `dist/uPlot.d.ts` — do NOT install `@types/uplot`**). Locked axes + custom Canvas 2D cursor/dot plugin deliver 60 fps live operating dots alongside WebGL. |
| `zustand` | `^5.0.0` | React 19 compatible store (`import { create } from 'zustand'`, `useShallow`) holding **only** low-frequency tuning configuration, active scenario, and pinned A/B summary structs—never high-frequency playback `t` or physics state. |
| `vite` / `@vitejs/plugin-react` | `^6.0.0` / `^4.3.0` | Native ES-module Web Worker bundling (`new Worker(new URL('./physics.worker.ts', import.meta.url), { type: 'module' })`) and instant HMR. |
| `typescript` | `^5.7.0` | Strict typing (`strict: true`, `noUncheckedIndexedAccess: true`) across SI unit branded types, worker RPC messages, and SoA telemetry buffers. |
| `vitest` | `^5.1.2` | Headless deterministic physics stress tests, RK4 convergence checks, linkage closure sweeps, and React `<Profiler>` zero-commit assertions integrated natively with Vite 6. |

### 1.2 Web Worker & Hybrid Execution Runtime Strategy

To guarantee `<4 ms` main-thread JS frame budgets and zero GC churn while running a `1,000–8,000 Hz` stiff solver:

1. **Dedicated Module Web Worker (`physics.worker.ts`):**
   - Runs 100% of ODE integration, static sag root-finding, and KPI reduction off the main UI thread in pure TypeScript with pre-allocated `Float64Array` state registers (zero heap allocations inside the RK4 inner loop).
   - Uses standard transferable `ArrayBuffer` slabs (rather than requiring `SharedArrayBuffer`, avoiding COOP/COEP static-hosting deployment friction while remaining drop-in compatible with `SharedArrayBuffer` ring buffers).

2. **Mode A — Trail Run Mode (Pre-Computed Deterministic Slab):**
   - Whenever any tuning slider, rider weight, or trail scenario changes (debounced via `requestAnimationFrame` coalescing so rapid slider drags dispatch at most 1 job per frame; one solve is in flight at a time and only the newest waiting job is kept, so every finished solve is shown):
     - Worker solves isothermal static equilibrium $(z_{s,\text{eq}}, z_{u,\text{eq}}, s_{\text{sag}})$ via 60-iteration bracketed bisection in `<0.05 ms`.
     - Worker integrates the full `8.0–12.0 s` trail scenario at `1,000 Hz` (with `4,000–8,000 Hz` adaptive substepping in stiff zones), downsampling output telemetry to `500 Hz` into a contiguous **Struct-of-Arrays (SoA) `Float32Array` slab** (`16` channels × `4,000–6,000` samples × `4` bytes = `256–384 KB`).
     - Total compute wall time in V8: **`~20–50 ms`** for the single-end model (a `12 s` full-bike run takes about `0.1–0.2 s`), measured on the `8–12 s` runs (Node 22 warm median `22–35 ms`; Chromium worker `24–48 ms`). A Mixed Enduro run needs `~130,000` derivative evaluations, so the original `1.2–2.5 ms` target (`< 20 ns` each) is not reachable at this step rate. The buffer is transferred (`postMessage(msg, [slab.buffer])`) to the main thread's `PlaybackController`.
   - **Playback & Scrubbing:** The main-thread `PlaybackController` advances the playhead inside a single master `requestAnimationFrame` loop (synchronised with R3F's `useFrame`), performing O(1) index lookup + linear interpolation into the SoA slab to update Three.js `Object3D` matrices and `uPlot` Canvas 2D operating dots with **0 React commits**.
   - **A/B Ghost Pinning:** Clicking *"Pin Baseline (A)"* clones the current `TelemetrySlab` and `RunKpiSummary` as the baseline—zero recomputation required.

3. **Mode B — Live Dyno / Drop Test Mode (Real-Time Streaming Ring Buffer):**
   - Worker runs an asynchronous fixed-timestep accumulator loop (`1,000 Hz` physics ticks) driven by high-resolution `performance.now()` deltas, **clamped to $\Delta t_{\text{wall}} \le 50\text{ ms}$** so backgrounding the browser tab simply pauses simulation time rather than causing spiral-of-death catch-up spikes.
   - Live dial changes (`LSC`, `HSC`, `LSR`, `HSR`, `HBO`, `PSI`, `Shaker Hz/Amp`) post lightweight `PATCH_PARAMS` messages that mutate active solver coefficients in-place on the very next `1 ms` tick **without resetting state vector $\mathbf{y}$**.
   - Pausing the shaker sends `PAUSE_LIVE` / `RESUME_LIVE` (private to `src/worker`): time stands still, `PATCH_PARAMS` still updates curves and pose, and resuming continues from the paused timestamp. Any live error ends the session, and a crashed worker is respawned; the next live action rebuilds the session.
   - Clicking **Drop Trigger (`0.5–2.0 m`)** injects an atomic `TRIGGER_DROP` state reset ($z_u = h_{\text{drop}}$, $z_s = h_{\text{drop}} - \Delta z_{w,\text{topout}}$, $\dot{z}_s = \dot{z}_u = 0$, where $\Delta z_{w,\text{topout}} \le 0$ is the unloaded top-out bumper rest offset).
   - At `60 Hz`, the worker posts a compact delta (latest state, only the new trace samples, and the static curves after a parameter patch) back to the main thread, where `PhysicsWorkerClient` rebuilds the full `5.0 s` trace window. GC behaviour is not verified.

---

## 2. Physics Engine Mathematical Specification

### 2.1 Units, Coordinate Frames & Sign Conventions

All internal physics equations execute strictly in **base SI units** (`m`, `s`, `kg`, `N`, `Pa`, `rad`). Conversion to MTB mixed engineering units (`mm`, `PSI`, `lbs/in`, `kg`/`lbs`, `g`) occurs exclusively at the UI boundary.

| Quantity | Internal SI Unit | UI Display Unit | Conversion Factor & Sign Convention |
| :--- | :--- | :--- | :--- |
| Vertical Elevations ($z_r, z_u, z_s$) | `m` | `mm` | `+Z` **upward** from flat datum ($z_r = 0$). $1\text{ m} = 1000\text{ mm}$. |
| Damper Shaft Stroke ($s$) | `m` | `mm` & `%` | **$s = 0$ at full extension (top-out); $+s$ in compression**; $s = S_{\max}$ at bottom-out. |
| Damper Shaft Velocity ($v_s = \dot{s}$) | `m/s` | `m/s` (`mm/s`) | **$v_s > 0$ in compression**; **$v_s < 0$ in rebound (extension)**. |
| Suspension Forces ($F_{\text{spring}}, F_{\text{damp}}$) | `N` | `N` | **$+F$ resists compression** (pushes eyelets apart); $-F$ resists rebound extension. |
| Air Gauge Pressure ($P_{\text{psi}}$) | `Pa` (abs) | `PSI` (gauge) | $P_{\text{abs}} = P_{\text{psi}} \cdot 6894.75729 + P_{\text{atm}}$, where $P_{\text{atm}} = 101{,}325\text{ Pa}$. |
| Coil Spring Rate ($k_{\text{coil}}$) | `N/m` | `lbs/in` | $1\text{ lb/in} = 175.126835\text{ N/m}$ ($0.175127\text{ N/mm}$). |
| Rider Mass ($m_{\text{rider}}$) | `kg` | `kg` or `lbs` | $1\text{ kg} = 2.20462\text{ lbs}$. Equipped mass adds $m_{\text{gear}} = 3.5\text{ kg}$ (helmet/pack/shoes). |
| Chassis Acceleration ($a_s = \ddot{z}_s$) | `m/s²` | `g` | Dynamic harshness $a_g(t) = \ddot{z}_s(t) / g_0$, where $g_0 = 9.80665\text{ m/s}^2$. |
| Damper Adjuster Clicks ($n_{\text{out}}$) | integer | `clicks out` | **`0` = Fully Closed (clockwise / maximum damping)**; `N_max` = Fully Open (counter-clockwise). |

### 2.2 2-DOF Quarter-Bike State Vector & Governing Equations of Motion

For the active suspension end, total kitted mass is distributed before subtracting end-specific unsprung mass:
$$m_{s,\text{end}} = \big(m_{\text{rider}} + m_{\text{gear}} + m_{\text{bike}}\big)\,w_{\text{end}} - m_{u,\text{end}}$$
(`32.81 kg` front / `51.99 kg` rear for a `75.0 kg` rider with `3.5 kg` gear, `15.5 kg` bike, and `39% / 61%` weight split). Define the 4-element state vector:
$$\mathbf{y}(t) = \begin{bmatrix} z_s(t) \\ \dot{z}_s(t) \\ z_u(t) \\ \dot{z}_u(t) \end{bmatrix}$$
where $z_s$ is the vertical elevation of the sprung mass $m_s$ relative to its unloaded top-out datum ($z_{s,0} = 0$ when $z_u = 0$ and $s = 0$), and $z_u$ is the vertical elevation of the unsprung wheel axle mass $m_u$ relative to its unloaded tyre-touching datum ($z_{u,0} = 0$ when the tyre just kisses flat ground $z_r = 0$ with zero deflection).

Define relative vertical wheel-to-chassis compression $\Delta z_w \triangleq z_u - z_s$ and rate $\Delta \dot{z}_w \triangleq \dot{z}_u - \dot{z}_s$.

#### Unified Motion Ratio $MR(s) \triangleq \frac{\mathrm{d}(\Delta z_w)}{\mathrm{d}s}$ by Rig Context:
1. **`1:1 Direct Bench` Rig:**
   $$\Delta z_w = s, \qquad MR(s) \equiv 1.0, \qquad s = \Delta z_w, \qquad v_s = \Delta \dot{z}_w$$
2. **`In-Frame Fork` Rig (Head-Tube Angle $\theta_{\text{HTA}} = 63.9^\circ$ from horizontal):**
   The fork lowers telescope along the $63.9^\circ$ steering axis while the front wheel rolls freely forward by $\Delta x_u = s \cos\theta_{\text{HTA}}$. Thus vertical wheel-to-crown displacement is $\Delta z_w = s \sin\theta_{\text{HTA}}$ (`170.0 mm` axial stroke corresponds to `152.7 mm` vertical axle travel), giving constant motion ratio:
   $$MR_{\text{fork}} \equiv \sin\theta_{\text{HTA}} = 0.89803, \qquad s = \frac{\Delta z_w}{\sin\theta_{\text{HTA}}}, \qquad v_s = \frac{\Delta \dot{z}_w}{\sin\theta_{\text{HTA}}}$$
   By virtual work ($F_{w,\text{susp}}\,\delta(\Delta z_w) = F_{\text{shaft}}\,\delta s$), the vertical wheel-rate suspension reaction is $F_{w,\text{susp}} = \frac{F_{\text{shaft}}}{\sin\theta_{\text{HTA}}}$ (representing the combined vertical projection of axial spring/damper force $F_{\text{shaft}}\sin\theta_{\text{HTA}}$ and stanchion bushing normal reaction $N_{\text{bush}}\cos\theta_{\text{HTA}}$, where the bushing load $N_{\text{bush}}$ of §2.6C drives PTFE bushing friction $\mu_b N_{\text{bush}}$). At static equilibrium ($F_{w,\text{susp}} = m_{s,f} g_0$), required axial fork force is $F_{\text{shaft}}(s_{\text{sag}}, 0) = m_{s,f} g_0 \sin\theta_{\text{HTA}}$.
3. **`In-Frame Rear Linkage` Rig (Closed-Loop 4-Bar Horst-Link):**
   From the exact 4-bar kinematic mapping $s = \Phi_{\text{link}}(\Delta z_w)$ with progressive leverage ratio $LR(s) \triangleq \frac{\mathrm{d}(\Delta z_w)}{\mathrm{d}s} \in [2.217,\, 2.805]$:
   $$MR_{\text{rear}}(s) = LR(s), \qquad s = \Phi_{\text{link}}(\Delta z_w), \qquad v_s = \frac{\Delta \dot{z}_w}{LR(s)}$$

#### Unified 2-DOF Quarter-Bike ODE System:
With shaft state $(s, v_s) = \left(\Phi(\Delta z_w),\, \frac{\Delta \dot{z}_w}{MR(s)}\right)$ and vertical wheel-rate suspension force $F_{w,\text{susp}}(s, v_s) = \frac{F_{\text{shaft}}(s, v_s)}{MR(s)}$, all three rig contexts obey the single energy-consistent ODE system:

$$m_s \ddot{z}_s = +F_{w,\text{susp}}(s, v_s) - m_s g_0 \big(1 + g_{\text{ext}}(t)\big)$$
$$m_u \ddot{z}_u = -F_{w,\text{susp}}(s, v_s) + F_{\text{tyre}}\big(z_r(t) - z_u,\, \dot{z}_r(t) - \dot{z}_u\big) - m_u g_0$$

*(Invariance Check: At static equilibrium with $g_{\text{ext}} = 0$ and $\dot{z}_s = \dot{z}_u = 0$, $F_{\text{shaft}}(s_{\text{sag}}, 0) = MR(s_{\text{sag}}) \cdot m_s g_0$ and $F_{\text{tyre}} = (m_s + m_u) g_0$. Total Hamiltonian mechanical energy is strictly conserved whenever dissipative terms vanish.)*

#### Live Dyno Shaker & Drop Test Boundary Conditions:
- **Live Drop Test (`h_drop` $\in [0.5, 2.0]\text{ m}$):** First solves unloaded top-out equilibrium $s_{\text{topout}} \le 0$ from $F_{\text{spring}}(s_{\text{topout}}) + F_{\text{to}}(s_{\text{topout}}, 0) = 0$ (with $\Delta z_{w,\text{topout}} = MR(0)\,s_{\text{topout}}$), then initializes airborne free-fall at $z_u(0) = h_{\text{drop}}$, $z_s(0) = h_{\text{drop}} - \Delta z_{w,\text{topout}}$, $\dot{z}_s(0) = \dot{z}_u(0) = 0$, $z_r(t) \equiv 0$. During free-fall ($z_u > 0$), unilateral tyre force $F_{\text{tyre}} = 0$ and internal suspension forces are in quiet unloaded equilibrium until touchdown at $t_{\text{impact}} = \sqrt{2 h_{\text{drop}} / g_0}$.
- **Live Dyno Shaker (Direct 1:1 Kinematic Actuator):** Clamps sprung mount fixed ($z_s \equiv 0$) and drives shaft stroke kinematically around `40%` mid-stroke bias $s_0 = 0.40\,S_{\max}$ with user-adjustable frequency $f_{\text{shaker}} \in [0.5, 15.0]\text{ Hz}$ and amplitude $A_{\text{shaker}} \in [2.0, 35.0]\text{ mm}$ (fork) or $[1.0, 20.0]\text{ mm}$ (rear shock):
  $$s(t) = \text{clamp}\big(s_0 + A_{\text{shaker}} \sin(2\pi f_{\text{shaker}} t),\, 0.001\,S_{\max},\, 0.995\,S_{\max}\big), \qquad v_s(t) = 2\pi f_{\text{shaker}} A_{\text{shaker}} \cos(2\pi f_{\text{shaker}} t)$$
  The code accumulates the phase tick by tick, $\varphi \leftarrow (\varphi + 2\pi f_{\text{shaker}} \Delta t) \bmod 2\pi$, and uses $\sin\varphi$, $\cos\varphi$. At constant frequency this equals the formula above; when the frequency slider moves, the stroke stays continuous and the shaft speed scales with $f_{\text{shaker}}$.
  Directly evaluates $F_{\text{shaft}}(s(t), v_s(t))$ to trace live hysteretic shock-dyno loops while dials are adjusted in real time.

### 2.3 Terrain Profiles $z_r(d)$ & External G-Load Channel $g_{\text{ext}}(t)$

Given rider forward speed $v_{\text{rider}} \in [2.0, 15.0]\text{ m/s}$ (default `7.5 m/s` = `27 km/h`), horizontal distance is $d(t) = v_{\text{rider}} t$ and terrain vertical velocity is $\dot{z}_r(t) = v_{\text{rider}} \frac{\mathrm{d}z_r}{\mathrm{d}d}$ along the path a rigid wheel of radius $R_w$ (per end and wheel setup, Table A) follows over the ground $z_g$:
$$z_r(d) = \max_{|x| \le R_w}\left[z_g(d + x) + \sqrt{R_w^2 - x^2} - R_w\right]$$
It is built once per course and radius on a `1 mm` grid (`src/physics/tracks/axlePath.ts`), averaged over `20 mm` for the tread (`TREAD_SMOOTHING_M` `[CALIBRATED ESTIMATE]`), and read back so that velocity is the exact derivative of elevation. The `65 mm` contact-patch filter used up to `v2.0.0` is gone: on top of the rolling circle it would smooth each edge twice ([#92](https://github.com/Sp1kyB/suspension-simulator/issues/92)). Drop faces are read directly, not rolled over: even at `2 m/s` the wheel leaves the lip without touching the rounded corner.

1. **Braking Bumps / Stutter Chatter (Tests LSR Packing & Small-Bump Traction):**
   - Series of 18 rectified half-sine washboard bumps (`wavelength` $\lambda_b = 0.55\text{ m}$, `height` $H_b = 0.042\text{ m}$) for $d \in [4, 14]\text{ m}$, ridden on the brakes. The full bike applies the braking force at the contact patches, as described below ([#91](https://github.com/Sp1kyB/suspension-simulator/issues/91)). The single-end model has no frame geometry and keeps the G-load $g_{\text{ext}}(t) = +0.25\,\text{smoothstep}$ (front) / $-0.15$ (rear). The wheel cannot reach the bottom of the gaps, so its path is `31 mm` high.
2. **Square-Edge Rock / Root Hits (Tests HSC Spike Absorption vs. Harshness):**
   - Three spaced asymmetric steep-onset obstacles at $d \in \{5.0, 9.5, 14.5\}\text{ m}$ with heights $\{0.055, 0.085, 0.115\}\text{ m}$ and a true vertical step up. A flat top (`0.23 / 0.28 / 0.33 m`; Mixed Enduro roots `0.23 / 0.28 / 0.32 m`, layout `[CALIBRATED ESTIMATE]`) leads to a `0.8 m` cosine ramp down. A 29-inch wheel first touches a step of height $h$ at $\sqrt{2 R_w h - h^2}$ before it (`0.195 / 0.237 / 0.269 m`) and rises at up to `7.3 m/s` at `7.5 m/s`. Peak shaft speeds, 75 kg and stock dials: full bike `1.4–2.3 m/s` fork and `0.9–1.4 m/s` shock; single-end model `2.7–5.3 m/s` and `1.3–2.5 m/s`. Tests also hold the single-end peaks inside `2.5–5.5 m/s` (fork) and `1.1–2.7 m/s` (shock). These are results, not targets: the earlier `2.0–4.2` / `0.8–1.6 m/s` target is withdrawn because the edge had to be rounded to meet it. $g_{\text{ext}}(t) = 0$. Mixed Enduro uses the same edge shape.
3. **Big Drop / Flat Landing (Tests Tokens, Bottom-Out Elastomer, HBO & Rebound Pogo):**
   - Elevated takeoff platform $z_r = 1.35\text{ m}$ for $d \in [0, 5.0]\text{ m}$ dropping sharply to $z_r = 0\text{ m}$ for $d > 5.1\text{ m}$ (producing true unilateral airborne top-out followed by a `1.35 m` flat impact at $v_z \approx -5.15\text{ m/s}$), $g_{\text{ext}}(t) = 0$.
4. **Berms / G-Outs (Tests Mid-Stroke Air/Coil Support & LSC Platform):**
   - Smooth long-wavelength rollers ($\lambda = 8.0\text{ m}$, $H = 0.25\text{ m}$) coupled with two sustained centrifugal cornering pulses in $g_{\text{ext}}(t)$ peaking at $+1.35\,g$ (half-sine over $d \in [9.0, 19.5]$ and $[33.0, 43.5]\text{ m}$, $1.4\text{ s}$ each at `7.5 m/s`, [#161](https://github.com/Sp1kyB/suspension-simulator/issues/161)) that load suspension at low shaft velocity ($|v_s| < 0.18\text{ m/s}$).
5. **Mixed Enduro Trail Run (Full-Spectrum Benchmark, `12.0 s`):**
   - Fixed course in distance (layout `[CALIBRATED ESTIMATE]`; times are at the default `7.5 m/s`): High-Speed Chatter ($d \in [7.5, 26.25]\text{ m}$, `40 mm` / `0.55 m`, $1.0\text{–}3.5\text{ s}$) $\to$ `1.2 g` Berm with `180 mm` roller ($d \in [30, 43.5]\text{ m}$, $4.0\text{–}5.8\text{ s}$) $\to$ Square-Edge Root Garden ($d \in [47.25, 63.75]\text{ m}$, `55 / 80 / 105 mm` hits at $48.0, 53.25, 58.5\text{ m}$, $6.3\text{–}8.5\text{ s}$) $\to$ `1.2 m` Drop-to-Flat Recovery (lip at $d = 67.5\text{ m}$, `0.1 m` face, $9.0\text{–}12.0\text{ s}$).
   - The whole course before the lip sits on a flat deck at $z_r = 1.2\text{ m}$ (as in Big Drop), so there is no takeoff ramp or kicker. The berm load envelope follows distance; its `1.2 g` peak does not scale with speed.
   - The run is always `12.0 s`, so the lip is only reached at `5.7 m/s` or faster.
6. **Rock Garden (Tests HSC & Rebound Recovery on Uneven Hits, `T-09`):**
   - 20 rocks over $d \in [4.3, 18.0]\text{ m}$, each half an ellipse `40–95 mm` high and `0.24–0.60 m` long, `0.45–0.95 m` apart. $g_{\text{ext}}(t) = 0$.
7. **Sloped Drop / Downhill Landing (Compare With Big Drop, `T-09`):**
   - Deck at $z_r = 2.0\text{ m}$, a `1.0 m` step at $d = 5.0\text{ m}$ (`0.1 m` face, read directly) onto a shelf, a straight `25%` slope over $d \in [7, 10]\text{ m}$ and a `2 m` run-out that eases to flat. At `7.5 m/s` both wheels land on the slope. From about `10 m/s` they overshoot it. $g_{\text{ext}}(t) = 0$.
8. **Jump Line / Tabletops (Tests LSC Support, Pop & Landing Control, `T-09`):**
   - Three tabletops from $d = 6, 20, 35\text{ m}$. Each has a `3.4 m` kicker that curves up to a lip slope of `0.36 / 0.40 / 0.44` (`0.61 / 0.68 / 0.75 m` high), a `1.2 / 1.5 / 1.8 m` table and a `3.8 / 4.2 / 4.6 m` landing, steepest at the table and easing to flat. Both wheels clear every table at `7.5 m/s`. Rider speed is capped at `9 m/s`. $g_{\text{ext}}(t) = 0$.

   Courses 6 to 8 last `8.0 s` and their layouts are `[CALIBRATED ESTIMATE]`.

**Step impact and leaning fork (full bike, `F-06` and `F-08`, [#168](https://github.com/Sp1kyB/suspension-simulator/issues/168)):** on ground of slope $m$ the tyre is squeezed along the path's normal. Its vertical part is $F_{\text{tyre}}$ and it pushes the axle with $-m F_{\text{tyre}}$ (+ forward), which adds $-m F_{\text{tyre}}\,x'_{\text{axle}}$ of suspension compression. In frame, the fork's angle is $H = \theta_{\text{HTA}} - \theta_b$, so $\theta_{\text{HTA}}$ in the fork's motion ratio, bushing load and $\sigma$ becomes $H$, and diving shortens the wheelbase. The lean eases to a stop beyond `25°` nose-up and `45°` nose-down `[CALIBRATED ESTIMATE]`, which only happens in the air. The single-end model has neither.

**Braking and chain forces (full bike, [#91](https://github.com/Sp1kyB/suspension-simulator/issues/91)):** a ground force $X_i$ (+ forward) at each contact patch adds $X_i\sigma_i$ of suspension compression, where $\sigma_i$ is the forward patch travel per metre of wheel compression, and one pitch moment $H\sum_i X_i$. $\sigma$ comes from the head angle at the fork, and from the 4-bar linkage at the rear (512-node tables in `horstLinkSolver.ts`, one for the seatstay-mounted brake and one for the chain). All constants are `[CALIBRATED ESTIMATE]`:

| Constant | Value |
| :--- | :--- |
| Combined centre of mass height $H$ (`COMBINED_CG_HEIGHT_M`) | `1.1 m` |
| Braking asked for on Braking Bumps (`BRAKING_DECEL_G`) / front share (`BRAKE_FRONT_SHARE`) | `0.3 g` / `0.65` |
| Tyre grip limit (`TYRE_GRIP_COEFFICIENT`) | `0.7` |
| Gear for anti-squat (`CHAINRING_TEETH` / `REAR_COG_TEETH`) | `32 / 21` |

No course is pedalled. `FullBikeSolver` accepts a crank torque and cadence, but choosing pedalling in the app needs a new course or run setting in `src/types/**`.

### 2.4 Unilateral Tyre Contact Mechanics

Define tyre radial compression $\delta_t \triangleq z_r(t) - z_u(t)$ and compression rate $\dot{\delta}_t \triangleq \dot{z}_r(t) - \dot{z}_u(t)$. To guarantee:
1. Genuine airborne zero-force flight ($F_{\text{tyre}} = 0$ whenever $\delta_t \le -4\epsilon_t = -1\text{ mm}$),
2. Zero downward adhesive suction when the tyre rebounds off the ground faster than carcass expansion ($k_t \delta_t + c_t \dot{\delta}_t < 0$), and
3. $C^1$-smooth contact onset for RK4 convergence,

we use a softplus-gated non-adhesive Kelvin–Voigt contact law ($\epsilon_t = 0.25\text{ mm} = 2.5\times 10^{-4}\text{ m}$):
$$\delta_{\text{eff}}(\delta_t) = \epsilon_t \ln\!\left(1 + \exp\!\left(\frac{\delta_t}{\epsilon_t}\right)\right)$$
$$F_{\text{tyre}}(\delta_t, \dot{\delta}_t) = \begin{cases} 0 & \text{if } \delta_t \le -4\epsilon_t \\ \max\!\Big(0,\; k_t \,\delta_{\text{eff}}(\delta_t) + c_t \,\sigma\!\left(\frac{\delta_t}{\epsilon_t}\right) \dot{\delta}_t \Big) & \text{otherwise} \end{cases}$$
where $\sigma(x) = (1 + e^{-x})^{-1}$ smoothly gates tyre damping in across the first sub-millimetre of tread touch. For $-4\epsilon_t < \delta_t < -2\epsilon_t$ the bracketed force is multiplied by $\text{smoothstep}\big((\delta_t/\epsilon_t + 4)/2\big)$ `[CALIBRATED ESTIMATE]`, which removes the step the cutoff would otherwise leave (`0.4 N` at rest, about `15 N` at `5 m/s`).

### 2.5 Spring & Position-Dependent End-Stop Force Models

Total shaft force decomposes cleanly into conservative/position-dependent spring + end-stop terms and dissipative velocity/hydraulic terms:
$$F_{\text{shaft}}(s, v_s) = F_{\text{spring}}(s) + F_{\text{endstop}}(s, v_s) + F_{\text{damp}}(v_s) + F_{\text{HBO}}(s, v_s) + F_{\text{fric}}(v_s, N_{\text{bush}})$$

#### A. Polytropic EVOL Dual-Chamber Air Spring + Volume Spacers (Fox 38 & Float X2)
Given user gauge pressure $P_{\text{psi}}$, token count $N_{\text{tok}}$, positive piston area $A_{\text{pos}}$, effective negative annular area $A_{\text{neg}}$, rod/step differential area $A_{\text{eff}} = A_{\text{pos}} - A_{\text{neg}}$, base positive volume $V_{\text{pos,base}}$, initial negative volume $V_{\text{neg},0}$, and transfer-port dimple equalization stroke $s_{\text{eq}}$:

$$P_0 = P_{\text{psi}} \cdot 6894.75729 + P_{\text{atm}}, \qquad V_{\text{pos},0} = V_{\text{pos,base}} - N_{\text{tok}} V_{\text{tok}}, \qquad V_{\text{tot},0} = V_{\text{pos},0} + V_{\text{neg},0}$$

Clamp gas-law evaluation stroke to $s_g = \text{clamp}(s,\, 0,\, 1.05\,S_{\max})$ with a `1 cc` floor on the chamber volume, so the gas keeps stiffening through full travel and the law stays finite beyond the solid backstop ([#165](https://github.com/Sp1kyB/suspension-simulator/issues/165)). With thermodynamic exponent $\gamma = \gamma_{\text{static}} = 1.0$ during initial static-sag equilibration and $\gamma = \gamma_{\text{dyn}} = 1.30$ during dynamic simulation:

- **Transfer-Port Equalization Zone ($0 \le s_g \le s_{\text{eq}}$):** Positive and negative chambers communicate freely across the sleeve dimple:
  $$P_{\text{pos}}(s_g) = P_{\text{neg}}(s_g) = P_0 \left(\frac{V_{\text{tot},0}}{V_{\text{tot},0} - A_{\text{eff}} s_g}\right)^{\!\gamma}$$
- **Isolated Compression Zone ($s_g > s_{\text{eq}}$):** The piston seal passes the dimple at $P_{\text{eq}} = P_0 \left(\frac{V_{\text{tot},0}}{V_{\text{tot},0} - A_{\text{eff}} s_{\text{eq}}}\right)^{\!\gamma}$:
  $$P_{\text{pos}}(s_g) = P_{\text{eq}} \left(\frac{V_{\text{pos},0} - A_{\text{pos}} s_{\text{eq}}}{V_{\text{pos},0} - A_{\text{pos}} s_g}\right)^{\!\gamma}, \qquad P_{\text{neg}}(s_g) = P_{\text{eq}} \left(\frac{V_{\text{neg},0} + A_{\text{neg}} s_{\text{eq}}}{V_{\text{neg},0} + A_{\text{neg}} s_g}\right)^{\!\gamma}$$
- **Dynamic Charge Anchored at Static Sag:** The equations here describe gas settled at top-out. A run instead starts with gas settled at the isothermal static sag stroke $s_{\text{sag}}$, so each sealed chamber's polytropic constant is fixed there:
  $$P_j(s_g) = P_j^{\gamma=1}(s_{\text{sag}}) \left(\frac{V_j(s_{\text{sag}})}{V_j(s_g)}\right)^{\!\gamma_{\text{dyn}}}, \qquad j \in \{\text{pos}, \text{neg}\}$$
  Dynamic and static forces are then identical at $s_{\text{sag}}$: runs start in equilibrium and settle back to the displayed sag. Extending past the port mixes both chambers at constant internal energy, $P_{\text{mix}} = (P_{\text{pos}} V_{\text{pos}} + P_{\text{neg}} V_{\text{neg}}) / V_{\text{tot}}$ at $s_{\text{eq}}$. If $s_{\text{sag}} \le s_{\text{eq}}$, the common port pressure is anchored instead. The force remains a single-valued function of stroke; re-charging of the chambers on each port crossing is not modelled.
- **Dynamic Port Continuity:** A sag-anchored dynamic charge reaches $s_{\text{eq}}$ with the sealed branch below the port-open branch (up to tens of newtons). With $\Delta F = F_{\text{open}}(s_{\text{eq}}) - F_{\text{sealed}}(s_{\text{eq}})$, the sealed branch gains $\Delta F \big(1 - \text{smoothstep}\frac{s - s_{\text{eq}}}{s_{\text{sag}} - s_{\text{eq}}}\big)$ for $s < s_{\text{sag}}$ `[CALIBRATED ESTIMATE]`. The branches meet at the port; top-out force, sag force and the law beyond sag are unchanged, and only the dynamic force between the port and sag is raised. If $s_{\text{sag}}$ lies inside the blend, the whole curve is shifted (under `1 N`) so the anchor force still equals the isothermal one.
- **Net Axial Gas Spring Force ($C^0$-exact across $s = s_{\text{eq}}$, smoothed by a one-sided cubic `smoothstep` over $[s_{\text{eq}},\, s_{\text{eq}} + 1\text{ mm}]$ `[CALIBRATED ESTIMATE]`, so $dF/ds > 0$ and stiffness is $C^1$):**
  $$F_{\text{air}}(s) = P_{\text{pos}}(s_g)\,A_{\text{pos}} - P_{\text{neg}}(s_g)\,A_{\text{neg}} - P_{\text{atm}}\,A_{\text{eff}}$$

#### B. Linear Steel Coil Spring + Preload Collar (RockShox Super Deluxe Coil)
Given selected spring rate $k_{\text{coil}}$ (`300–650 lbs/in` in `50 lb/in` steps) and preload turns $N_{\text{turns}} \in [2.0, 5.0]$ (`1.0 mm` pitch per turn $\implies x_{\text{pre}} = N_{\text{turns}} \times 10^{-3}\text{ m}$):
$$F_{\text{coil}}(s) = k_{\text{coil}} \cdot \max(0,\, s + x_{\text{pre}}) + F_{\text{gas}}$$

The nitrogen in the damper reservoir pushes the shaft out with a constant force (`200 PSI` gauge `[VERIFIED OEM]`, `10 mm` shaft $d_{\text{shaft}}$ `[CALIBRATED ESTIMATE]`):
$$F_{\text{gas}} = P_{\text{res}} \cdot \tfrac{\pi}{4} d_{\text{shaft}}^2 \approx 175\text{ N}$$
It acts on the shaft, not the coil, so it stays outside the $\max(0, \cdot)$ and still pushes at $s \le 0$. The small rise as the shaft enters the reservoir is left out, because the reservoir volume is not published.

#### C. Progressive MCU Polyurethane Bottom-Out & Top-Out Elastomers (All Models)
Modeled as quadratic progressive elastomer springs with non-adhesive compression-only hysteresis damping ($S_{\text{bo}}$ = bumper engagement stroke):
$$F_{\text{bo}}(s, v_s) = \begin{cases} \max\!\big(0,\; k_{\text{bo}}(s - S_{\text{bo}})^2 + c_{\text{bo}}(s - S_{\text{bo}})\max(0, v_s)\big) & \text{if } s > S_{\text{bo}} \\ 0 & \text{otherwise} \end{cases}$$
$$F_{\text{to}}(s, v_s) = \begin{cases} -\max\!\big(0,\; k_{\text{to}}(-s)^2 + c_{\text{to}}(-s)\max(0, -v_s)\big) & \text{if } s < 0 \\ 0 & \text{otherwise} \end{cases}$$
$$F_{\text{endstop}}(s, v_s) = F_{\text{bo}}(s, v_s) + F_{\text{to}}(s, v_s)$$

**Solid backstop (`[CALIBRATED ESTIMATE]`, extreme overloads only).** Beyond full bumper compression ($s > S_{\max}$) and beyond the top-out pad ($s < -3\text{ mm}$, `TOP_OUT_BACKSTOP_START_M`) a $C^1$ quadratic contact is added, with $d_h$ the penetration past the threshold and $v_{\text{in}} \ge 0$ the penetrating speed:
$$F_{\text{backstop}} = k_h d_h^2 + c_h d_h v_{\text{in}}, \qquad k_h = 1.0\times 10^{10}\text{ N/m}^2, \quad c_h = 5.0\times 10^{6}\text{ N}\cdot\text{s/m}^2$$
(`BACKSTOP_K_N_M2 = 1.0e10`, `BACKSTOP_C_NS_M2 = 1.2e7`).
Its elastic force is at most `40 kN` at the `2 mm` envelope limit. At the default `7.5 m/s`, stock-tune `75 kg` runs are arrested by the MCU bumper alone; from about `12 m/s` Square-Edge hits can overload the bumper and touch the backstop.

### 2.6 Velocity-Sensitive Dual-Slope Damping, RC2T HBO & Friction

#### A. Zero-Anchored Dual-Slope Compression & Rebound Curves
$F_{\text{damp}}(v_s)$ is piecewise smooth: $C^\infty$ on each side of $v_s = 0$ and only $C^0$ at $v_s = 0$, where the compression and rebound slopes differ (the crisp transition is intended).

Define the smooth ramp $r_\delta(x) \triangleq \frac{1}{2}\left(x + \sqrt{x^2 + \delta^2}\right)$ and zero-anchored knee function $\tilde{h}_\delta(v, v_k) \triangleq r_\delta(v - v_k) - r_\delta(-v_k)$ with knee blend width $\delta_v = 0.035\text{ m/s}$ (fork) and $\delta_v = 0.015\text{ m/s}$ (rear shock). Because $\tilde{h}_\delta(0, v_k) \equiv 0$ identically, $F_{\text{damp}}(0^+) = F_{\text{damp}}(0^-) = 0$ with zero origin jump, while $\partial\tilde{h}_\delta/\partial v$ transitions smoothly from $\approx 0$ to $1$ across $v = v_k$:

- **Compression ($v_s \ge 0$):**
  $$F_{\text{damp}}(v_s) = c_{\text{LSC}}\,v_s + (c_{\text{HSC,eff}} - c_{\text{LSC}})\,\tilde{h}_{\delta_v}(v_s,\, v_{\text{knee},c})$$
- **Rebound ($v_s < 0$, let $u = -v_s > 0$):**
  $$F_{\text{damp}}(-u) = -\Big[c_{\text{LSR}}\,u + (c_{\text{HSR}} - c_{\text{LSR}})\,\tilde{h}_{\delta_v}(u,\, v_{\text{knee},r})\Big]$$

**Click-to-Coefficient Interpolation & Damper Architecture Fidelity:**
For any adjuster with $n_{\text{out}} \in [0, N_{\max}]$ clicks from closed (note: for RC2T's 5-position detents $d \in \{-2, -1, 0, +1, +2\}$ from open `-2` to firm `+2`, $n_{\text{out}} = 2 - d \in \{4, 3, 2, 1, 0\}$ with $N_{\max} = 4$), define normalised firmness $\alpha \triangleq 1 - \frac{n_{\text{out}}}{N_{\max}} \in [0, 1]$ ($\alpha = 0$ fully open, $\alpha = 1$ fully closed):
$$c(\alpha) = c_{\text{open}} + (c_{\text{closed}} - c_{\text{open}})\,\alpha^{p}, \qquad p = \frac{\ln\!\big[(c_{\text{base}} - c_{\text{open}}) / (c_{\text{closed}} - c_{\text{open}})\big]}{\ln \alpha_{\text{base}}}, \qquad v_{\text{knee}}(\alpha) = v_{\text{knee,open}} + (v_{\text{knee,closed}} - v_{\text{knee,open}})\,\alpha$$
The exponent $p$ is derived per channel, with $\alpha_{\text{base}}$ the firmness of the Table B base click setting, so every adjuster passes exactly through its Table C open, base and closed values.
To capture real hydraulic bleed-vs-shim cross-talk (`GRIP2` 20 mm VVC has `κ_ct = 0.18` LSC-to-HSC bleed interaction, whereas `GRIP X2` 24 mm 23-shim base valve reduces cross-talk to `κ_ct = 0.05`, and twin-tube `Float X2` / decoupled `RC2T` have `κ_ct = 0.03`):
$$c_{\text{HSC,eff}}(\alpha_{\text{HSC}}, \alpha_{\text{LSC}}) = c_{\text{HSC}}(\alpha_{\text{HSC}}) \cdot \big(1 + \kappa_{\text{ct}}\,\alpha_{\text{LSC}}\big)$$

#### B. RockShox Super Deluxe RC2T 5-Position Hydraulic Bottom Out (HBO)
Active **exclusively** on the Super Deluxe Coil RC2T during compression ($v_s > 0$) in the final `20%` of stroke ($s > S_{\text{HBO}} = 0.80\,S_{\max} = 0.052\text{ m}$, active needle cup depth $L_{\text{HBO}} = 0.013\text{ m}$):
$$F_{\text{HBO}}(s, v_s) = \begin{cases} c_{\text{HBO2}}(p_{\text{HBO}}) \left(\dfrac{s - S_{\text{HBO}}}{L_{\text{HBO}}}\right)^{\!2} v_s |v_s| & \text{if } s > S_{\text{HBO}} \text{ and } v_s > 0 \\ 0 & \text{otherwise} \end{cases}$$
where $p_{\text{HBO}} \in \{1, 2, 3, 4, 5\}$ (`Position 1` = open / `4 clicks out`, `Position 5` = closed / `0 clicks out`) selects $c_{\text{HBO2}} \in \{2000,\, 80000,\, 400000,\, 1200000,\, 3500000\}\text{ N}\cdot\text{s}^2/\text{m}^2$ `[CALIBRATED ESTIMATE]` ([#159](https://github.com/Sp1kyB/suspension-simulator/issues/159)). Oil forced past the needle is turbulent, so the force follows $v|v|$ and not $v$.

#### C. Regularised Stribeck Seal Stiction & Fork Bushing Friction
With smooth velocity threshold $v_{\text{fric}} = 0.003\text{ m/s}$ (`3 mm/s`) and Stribeck decay speed $v_{\text{brk}} = 0.012\text{ m/s}$:
$$F_{\text{fric}}(v_s, N_{\text{bush}}) = \Big[F_{\text{seal,dyn}} + (F_{\text{stiction}} - F_{\text{seal,dyn}}) e^{-(v_s / v_{\text{brk}})^2} + \mu_b N_{\text{bush}}\Big] \tanh\!\left(\frac{v_s}{v_{\text{fric}}}\right)$$
where $N_{\text{bush}} = 0$ for rear shocks and the 1:1 bench. For the Fox 38 in frame ($\mu_b = 0.05$) the load acts below both bushings, so they react it as a cantilever ([#96](https://github.com/Sp1kyB/suspension-simulator/issues/96)). With $X$ the horizontal ground force (+ forward), $R_w$ the front wheel radius, overhang $a = 0.24\text{ m}$ (axle to lower bushing, the same at every stroke because both bushings sit in the lowers of a right-side-up fork, [#160](https://github.com/Sp1kyB/suspension-simulator/issues/160)) and spacing $b = 0.14\text{ m}$, all `[CALIBRATED ESTIMATE]`:
$$F_\perp = F_{\text{tyre}}\cos\theta_{\text{HTA}} + X\sin\theta_{\text{HTA}}, \qquad R_{\text{up}} = \frac{F_\perp\,a + X R_w}{b}, \qquad N_{\text{bush}} = |R_{\text{up}}| + |F_\perp + R_{\text{up}}|$$
With $X = 0$ this is $|F_\perp|(1 + 2a/b)$: about `35 N` of drag at rest. The regularisation speed stays at $v_{\text{fric}}$ whatever the load ([#158](https://github.com/Sp1kyB/suspension-simulator/issues/158)); the eigenvalue guard shortens the step for the steep slope this gives.

### 2.7 Exact Closed-Loop 4-Bar Horst-Link Kinematics Specification

All 2D frame coordinates are defined in **millimetres relative to the Bottom Bracket `BB = (0.0, 0.0)`** (`+X` forward, `+Y` upward). Unloaded (`s = 0.000 mm`) configuration:

| Pivot / Point ID | Role | Coordinates `(X, Y)` [mm] | Mobility |
| :--- | :--- | :--- | :--- |
| `P_BB` | Bottom Bracket Datum | `(0.0, 0.0)` | Fixed on Front Triangle |
| `P_main` | Main Chainstay Pivot | `(-55.0, +62.0)` | Fixed on Front Triangle |
| `P_rf` | Rocker–Frame Pivot (Seat Tube) | `(-75.0, +279.7)` | Fixed on Front Triangle |
| `P_sl` | Lower Shock Eyelet Mount | `(-13.4342, +103.0305)` | Fixed on Front Triangle |
| `P_horst0` | Horst Chainstay–Seatstay Pivot ($s=0$) | `(-426.0, +14.0)` | Orbits `P_main` at $L_{\text{cs}} = 374.0922\text{ mm}$ |
| `P_axle0` | Rear Wheel Axle ($s=0$) | `29er`: `(-440.0, +28.0)` · `mullet`: `(-435.0, +9.0)` | Rigidly attached to Seatstay (`29er`: `AX_U = +1.6412 mm`, `AX_N = +19.7314 mm`; `mullet`: derived from `P_axle0` at init preserving `344 mm` BB height) |
| `P_rss0` | Rocker–Seatstay Pivot ($s=0$) | `(-210.0, +269.2)` | Rigidly attached to Rocker ($L_{\text{rf,rss}} = 135.4077\text{ mm}$) & Seatstay ($L_{\text{ss}} = 334.3397\text{ mm}$) |
| `P_su0` | Upper Shock Eyelet on Rocker ($s=0$) | `(-27.5, +332.6)` | Rigidly attached to Rocker ($L_{\text{rf,su}} = 71.0958\text{ mm}$, exact $E_0 = 230.0000\text{ mm}$) |

*(Implementation Rule: Derive invariant link lengths $L_{\text{cs}}, L_{\text{ss}}, L_{\text{rf,rss}}, L_{\text{rf,su}}$ and local seatstay axle projections $\text{AX\_U}, \text{AX\_N}$ directly via `Math.hypot` / dot-products from the unloaded primary coordinates at module init so pin-to-pin closure holds to IEEE-754 machine precision `< 1e-12 mm`.)*

**Spring-force telemetry and 3D legibility (`[CALIBRATED ESTIMATE]` dimensions).** `springForce_N` is the spring plus the *elastic* end-stop force, so the operating dot lies on the zero-velocity curve; bumper hysteresis damping still acts in the solver but is not recorded in a channel. Procedural rig sizes chosen for clearance: coil `5.5` turns with `4.5–5.5 mm` wire radius; coil-shock bumper `16 mm` long, meeting the body at `54 mm` and crushing to fit; Fox 38 arch half-torus flattened to `0.8`, centred `252 mm` below the crown, `8 mm` tube radius.

#### Closed-Form Circle–Circle Kinematics Solver (Zero Detachment):
1. Parameterise the 1-DOF mechanism by rocker rotation $\Delta\theta_r \in [-1.02\text{ rad},\, 0]$ clockwise around `P_rf` (`s = 65.000 mm` reached at $\Delta\theta_r = -1.00715\text{ rad}$):
   $$\mathbf{P}_{\text{rss}}(\Delta\theta_r) = \mathbf{P}_{\text{rf}} + \mathbf{R}(\Delta\theta_r)(\mathbf{P}_{\text{rss0}} - \mathbf{P}_{\text{rf}}), \qquad \mathbf{P}_{\text{su}}(\Delta\theta_r) = \mathbf{P}_{\text{rf}} + \mathbf{R}(\Delta\theta_r)(\mathbf{P}_{\text{su0}} - \mathbf{P}_{\text{rf}})$$
2. Solve Horst pivot $\mathbf{P}_{\text{horst}}(\Delta\theta_r)$ analytically as the lower-branch intersection of circle $(\mathbf{P}_{\text{main}}, L_{\text{cs}})$ and circle $(\mathbf{P}_{\text{rss}}, L_{\text{ss}})$:
   $$d = \|\mathbf{P}_{\text{rss}} - \mathbf{P}_{\text{main}}\|, \quad a = \frac{L_{\text{cs}}^2 - L_{\text{ss}}^2 + d^2}{2d}, \quad h = \sqrt{L_{\text{cs}}^2 - a^2}$$
   $$\mathbf{P}_{\text{horst}} = \mathbf{P}_{\text{main}} + \frac{a}{d}(\mathbf{P}_{\text{rss}} - \mathbf{P}_{\text{main}}) + \frac{h}{d}\begin{bmatrix}-(y_{\text{rss}} - y_{\text{main}}) \\ +(x_{\text{rss}} - x_{\text{main}})\end{bmatrix}$$
3. Reconstruct Rear Axle $\mathbf{P}_{\text{axle}} = \mathbf{P}_{\text{horst}} + \text{AX\_U}\,\hat{\mathbf{u}}_{\text{ss}} + \text{AX\_N}\,\hat{\mathbf{n}}_{\text{ss}}$ from seatstay unit vector $\hat{\mathbf{u}}_{\text{ss}} = (\mathbf{P}_{\text{rss}} - \mathbf{P}_{\text{horst}})/L_{\text{ss}}$, and compute exact shock eye-to-eye $E(\Delta\theta_r) = \|\mathbf{P}_{\text{su}} - \mathbf{P}_{\text{sl}}\|$ and stroke $s = 230.0 - E(\Delta\theta_r)$.
4. **Pre-verified Performance (`29er` baseline; `mullet` derived identically from `P_axle0`):** At initialization, tabulate 512 cubic-Hermite nodes mapping $\Delta z_w = y_{\text{axle}} - y_{\text{axle},0} \leftrightarrow (s, LR(s), \Delta\theta_r, \text{pivots})$:
   - $s = 0.00\text{ mm}$: $E = 230.000\text{ mm}$, $\Delta z_w = 0.00\text{ mm}$, **$LR = 2.805:1$**
   - $s = 19.50\text{ mm}$ (`30%` sag): $E = 210.500\text{ mm}$, $\Delta z_w = 52.91\text{ mm}$, **$LR = 2.608:1$**
   - $s = 32.50\text{ mm}$ (`50%` stroke): $E = 197.500\text{ mm}$, $\Delta z_w = 85.89\text{ mm}$, **$LR = 2.467:1$**
   - $s = 52.00\text{ mm}$ (`80%` HBO onset): $E = 178.000\text{ mm}$, $\Delta z_w = 132.22\text{ mm}$, **$LR = 2.294:1$**
   - $s = 65.00\text{ mm}$ (`100%` bottom-out): $E = 165.000\text{ mm}$, $\Delta z_w = 161.50\text{ mm}$, **$LR = 2.217:1$**
   - Maximum pin-to-pin length error across `0–100%`: **`2.3 × 10⁻¹³ mm`**.

### 2.8 Numerical Integration, Stabilisation & Diagnostic KPI Equations

- **Adaptive Substepped RK4 Integrator:**
  - Base step $\Delta t = 0.001\text{ s}$ (`1,000 Hz`), split into `MAX_SUBSTEPS = 16` ticks. Before **every substep** the stage-1 derivative is used to look ahead over the interval reachable at the current velocity ($s + v_s\Delta t + \tfrac12 \dot v_s\Delta t^2$, the same for $\delta_t$, and $v_s + \dot v_s\Delta t$), and the substep is the coarsest of (all thresholds `[CALIBRATED ESTIMATE]`):
    - **`8,000 Hz`** (`WALL_SUBSTEPS = 8`) if $s$ or $s + v_s\Delta t/4$ lies past a solid backstop ($s > S_{\max}$ or $s < -3\text{ mm}$);
    - **`4,000 Hz`** (`STIFF_SUBSTEPS = 4`) if the reachable interval touches $|\delta_t| < 0.004\text{ m}$ (`STIFF_TYRE_BAND_M`), $s < 0.04\,S_{\max}$ (`STIFF_STROKE_LOW_FRACTION`), $s > 0.78\,S_{\max}$ (`STIFF_STROKE_HIGH_FRACTION`) or $|v_s| < 0.015\text{ m/s}$ (`STIFF_SHAFT_VEL_BAND_MPS`);
    - **`1,000 Hz`** otherwise.
  - **Eigenvalue guard ([#158](https://github.com/Sp1kyB/suspension-simulator/issues/158)):** the chosen step $h$ is then halved until $|h\lambda| \le 1.8$ (`EIGENVALUE_STEP_LIMIT`) or `16,000 Hz` is reached. $\lambda$ uses an upper bound of the damper, HBO, end-stop and friction slope over the stroke and speed range of that step, taken to the wheel by $1/MR^2$ and multiplied by the inverse mass between wheel and frame; the full bike uses the larger root of the coupled front and rear pair. At the cap a fork reversing under more than about `10 kN` of bushing load can still exceed `1.8`; `docs/DECISIONS_AND_RISKS.md` gives the figures.
  - **Inclined fork (`F-07`, [#168](https://github.com/Sp1kyB/suspension-simulator/issues/168)):** the wheel rolls fore-aft as the fork slides, so an inertia $J = m_{u,f}/\tan^2\theta_{\text{HTA}}$ acts on the wheel's vertical acceleration relative to the frame, and the sliding mode carries $m_{u,f}/\sin^2\theta_{\text{HTA}}$.
  - Finite-value guard: assert `Number.isFinite` on all 4 state derivatives at each RK4 stage and on every telemetry sample (throw, never substitute an earlier value); clamp extreme hypothetical velocities to $|v_s| \le 25\text{ m/s}$.

- **Diagnostic KPI Definitions:**
  1. **Static Sag (`mm` & `%`):** Isothermal ($\gamma = 1.0$) root $s_{\text{sag}}$ of $F_{\text{spring}}(s_{\text{sag}}) + F_{\text{endstop}}(s_{\text{sag}}, 0) - MR(s_{\text{sag}})\,m_s g_0 = 0$; $\text{Sag}_{\%} = 100 \cdot s_{\text{sag}} / S_{\max}$.
  2. **Peak Travel Used (`%`):** $100 \cdot \max_{t} s(t) / S_{\max}$ (clamped display `0–100%+` if elastomer compresses past nominal stroke).
  3. **Bottom-Out Count:** Number of distinct hysteresis-debounced excursions where $s(t) \ge 0.98\,S_{\max}$ (re-arms only after $s(t)$ drops below $0.90\,S_{\max}$ so a single deep hit never double-counts).
  4. **Packing Indicator (`mm` & `% stroke`):** Mean signed travel offset relative to static sag evaluated across active rapid-hit windows $\mathcal{W}_{\text{hit}}$ (`DEC-08`):
     $$I_{\text{pack}} = \frac{1}{|\mathcal{W}_{\text{hit}}|} \int_{\mathcal{W}_{\text{hit}}} \frac{s(t) - s_{\text{sag}}}{S_{\max}} \cdot 100\,\mathrm{d}t$$
     *(Positive values `+8%` indicate packing down into mid-stroke; near `0%` indicates balanced recovery).*
  5. **Chassis Acceleration / Harshness (`Peak g` & `RMS g`):**
     $$a_{\text{peak},g} = \max_{t} \frac{|\ddot{z}_s(t)|}{g_0}, \qquad a_{\text{RMS},g} = \sqrt{\frac{1}{T} \int_0^T \left(\frac{\ddot{z}_s(t)}{g_0}\right)^{\!2} \mathrm{d}t}$$
     Both are accumulated at every integration substep (RMS by time-weighted trapezoid), not from the `500 Hz` telemetry, which misses short impact spikes.

### 2.9 Verified OEM & Calibrated Parameter Tables

#### Table A — Global Enduro Chassis, Mass & Tyre Constants (Dual Wheel-Setup Profiles: `29er` | `mullet`)

| Parameter | Symbol | `29er` Profile (Default: `29" F / 29" R`) | `mullet` Profile (Dedicated MX: `29" F / 27.5" R`) | Verification Status & Source / Target |
| :--- | :--- | :--- | :--- | :--- |
| Reference Chassis / Linkage | — | Generic standard 4-bar Horst-link enduro (29er, Size L) | Generic standard 4-bar Horst-link enduro (Mullet, Size L) | `[CALIBRATED ESTIMATE]` Original 4-bar linkage (`LR: 2.80 → 2.22:1`, `161.5 mm` travel, `230×65` shock); not fitted to a named bike's curve (`#90`) |
| Head-Tube Angle | $\theta_{\text{HTA}}$ | `63.9°` (`1.1153 rad`) | `63.9°` (`1.1153 rad`) | `[CALIBRATED ESTIMATE]` Modern Size L enduro class (`#90`) |
| Wheelbase / Chainstay / BB Drop | $L_{\text{wb}}, L_{\text{rc}}, z_{\text{bb}}$ | `1266 mm` / `440 mm` / `28 mm` | `1269 mm` / `435 mm` offset / `344 mm` BB height | `[CALIBRATED ESTIMATE]` Generic Size L enduro geometry (`#90`); `P_axle0 = (-435.0, +9.0) mm` |
| Unloaded Rear Axle Offset | `P_axle0` | `(-440.0, +28.0) mm` | `(-435.0, +9.0) mm` *(preserves `344 mm` BB height w/ `353 mm` rear radius)* | `[CALIBRATED ESTIMATE]` (`#90`) |
| Front / Rear Wheel Rolling Radius | $R_{w,f} / R_{w,r}$ | `0.372 m` / `0.372 m` (`29" / 29"`) | `0.372 m` / `0.353 m` (`29" / 27.5"`, `~19 mm` smaller) | `29er` `[VERIFIED]`; `mullet` `R_{w,r}` `[CALIBRATED ESTIMATE]` |
| Complete Bike Mass | $m_{\text{bike}}$ | `15.5 kg` | `15.35 kg` (`-0.15 kg` rear wheel/tyre) | `29er` `[VERIFIED]`; `mullet` delta `[CALIBRATED ESTIMATE]` |
| Default Rider Mass (+ Gear) | $m_{\text{rider}}$ (+$m_{\text{gear}}$) | `75.0 kg` (`+3.5 kg` gear) | `75.0 kg` (`+3.5 kg` gear) | UI slider `45–120 kg` (`100–265 lbs`); gear offset aligns naked weight to kitted load |
| Static Weight Split (Front / Rear) | $w_f / w_r$ | `39.0%` Front / `61.0%` Rear | `39.0%` Front / `61.0%` Rear | `[CALIBRATED ESTIMATE]` Neutral trail stance matching Fox/RS front & rear sag charts simultaneously |
| Unsprung Mass (Front / Rear) | $m_{u,f} / m_{u,r}$ | `3.85 kg` / `5.35 kg` | `3.85 kg` / `5.20 kg` (`-0.15 kg` 27.5" wheel/tyre) | `29er` `[VERIFIED]`; `mullet` `m_{u,r}` `[CALIBRATED ESTIMATE]` |
| Tyre Radial Stiffness (Front / Rear) | $k_{t,f} / k_{t,r}$ | `85,000 N/m` / `95,000 N/m` | `85,000 N/m` / `95,000 N/m` | `[CALIBRATED ESTIMATE]` (`T-08`; published Dressel & Sadauckas / Padova lab range `~20–60 N/mm` linear progressive @ 20–25 PSI) |
| Tyre Vertical Damping (Front / Rear) | $c_{t,f} / c_{t,r}$ | `165 N·s/m` / `195 N·s/m` | `165 N·s/m` / `195 N·s/m` | `[CALIBRATED ESTIMATE]` Targets MTB tyre drop-bounce COR $e \approx 0.65$ ($\zeta_t \approx 0.14$) |

#### Table B — Suspension Spring, Volume, Click & Limit Specifications

| Parameter | Fox 38 GRIP2 (21–24) | Fox 38 GRIP X2 (25+) | Fox Float X2 (230×65) | RS Super Deluxe Coil RC2T | Status & Source |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Nominal Stroke $S_{\max}$** | `170.0 mm` | `170.0 mm` | `65.0 mm` (`230 mm` E2E) | `65.0 mm` (`230 mm` E2E) | `[VERIFIED OEM]` Fox / SRAM |
| **Spring Type** | Float NA2 EVOL Air | Float NA2 EVOL Air | EVOL Twin-Tube Air | Linear Steel Metric Coil | `[VERIFIED OEM]` |
| **PSI Range / Coil Rates** | `50–140 PSI` (`89` @ 75kg) | `50–140 PSI` (`89` @ 75kg) | `100–300 PSI` (`185` @ 75kg) | `300–650 lb/in` (`50 lb` step; `350` @ 75kg) | `[VERIFIED OEM]` `ridefox.com` / `sram.com`; X2 `185 PSI` `[CALIBRATED ESTIMATE]` (Fox starts at body weight in lb) |
| **Tokens / Preload Range** | `0–5` tokens (`2` stock) | `0–5` tokens (`2` stock) | `0–4` tokens (`1` stock) | `2.0–5.0 turns` (`1.0 mm/turn`, `2.0` stock) | `[VERIFIED OEM]` Fox NA2 / X2 & RS Manual |
| **Token Volume $V_{\text{tok}}$** | `10.0 cc` (`234-44-189`) | `10.0 cc` (`234-44-189`) | `4.097 cc` (`0.25 in³`, `233-00-240`) | N/A | `[VERIFIED OEM]` Fox Parts Drawings |
| **Air Bore $D_{\text{pos}}$ / $A_{\text{pos}}$** | `30.836 mm` / `746.78 mm²` | `30.836 mm` / `746.78 mm²` | `40.64 mm` / `1297.17 mm²` | N/A | `[VERIFIED OEM]` Fox `1.214"` & `1.600"` sleeves |
| **Negative Area $A_{\text{neg}}$** | `668.24 mm²` (`10 mm` rod) | `668.24 mm²` (`10 mm` rod) | `845.00 mm²` (EVOL stepped) | N/A | Fox 38 `[VERIFIED OEM]`; X2 `[CALIBRATED ESTIMATE]` (29.6% sag @ 185 PSI) |
| **Base Volumes $V_{\text{pos,base}} / V_{\text{neg},0}$** | `195.0 cc` / `40.0 cc` | `195.0 cc` / `40.0 cc` | `113.0 cc` / `42.0 cc` | N/A | `[CALIBRATED ESTIMATE]` (`20.0%` & `29.6%` sag @ 75kg; Fox 38 `8.0:1` compression at 5 tokens; X2 `0 → 3` tokens `> 35%` ramp) |
| **Dimple Port $s_{\text{eq}}$ & $\gamma_{\text{dyn}}$** | `3.0 mm`, $\gamma = 1.30$ | `3.0 mm`, $\gamma = 1.30$ | `2.5 mm`, $\gamma = 1.30$ | N/A | `[CALIBRATED ESTIMATE]` |
| **Reservoir Gas $P_{\text{res}}$ / Shaft $d_{\text{shaft}}$** | N/A | N/A | N/A | `200 PSI` / `12.7 mm` (`175 N`) | RockShox service manual, as read in the `v2.2.6` audit (`26.3%` sag @ 75kg, `#162`) |
| **HSC Clicks (Base @ 75kg)** | `8 clicks` (`5 out`) | `8 clicks` (`5 out`) | `8 clicks` (`5 out`) | `5 pos / 4 clicks` (`2 out` / `0`) | `[VERIFIED OEM]` Fox & RockShox Guides |
| **LSC Clicks (Base @ 75kg)** | **`16 clicks`** (`10 out`) | **`18 clicks`** (`10 out`) | `18 clicks` (`12 out`) | `5 pos / 4 clicks` (`2 out` / `0`) | `[VERIFIED OEM]` Note GRIP2 `16` vs GRIP X2 `18`! Float X2 `18` is the top of the `16–18` range in the RideFox manuals (`DEC-06`, `#164`) |
| **HSR Clicks (Base @ 75kg)** | `8 clicks` (`5 out`) | `8 clicks` (`6 out`) | `8 clicks` (`4 out`) | **Hidden / Fixed Factory Shim** | `[VERIFIED OEM]` Fox & RockShox Guides |
| **LSR Clicks (Base @ 75kg)** | `16 clicks` (`6 out`) | `16 clicks` (`7 out`) | `18 clicks` (`9 out`) | **`20 clicks`** (`10 out`) | `[VERIFIED OEM]` RS Coil Ultimate = `20` clicks. Float X2 `18` as for LSC |
| **External HBO Dial** | None | None | None | **`5 positions`** (`Pos 3` base, last `20%` stroke) | `[VERIFIED OEM]` RS Super Deluxe Coil RC2T |
| **Seal Breakaway / Dynamic** | `26 N` / `16 N` (+$\mu_b N_b$) | `26 N` / `16 N` (+$\mu_b N_b$) | `28 N` / `18 N` | `16 N` / `11 N` | `[CALIBRATED ESTIMATE]` SKF/Shockcraft `15–40 N` |
| **Bottom-Out Bumper ($S_{\text{bo}}, k_{\text{bo}}, c_{\text{bo}}$)** | `156 mm`, $1.0\times 10^7\text{ N/m}^2$, $2.0\times 10^4\text{ N}\cdot\text{s/m}^2$ | `156 mm`, $1.0\times 10^7\text{ N/m}^2$, $2.0\times 10^4\text{ N}\cdot\text{s/m}^2$ | `56 mm`, $1.3\times 10^8\text{ N/m}^2$, $2.0\times 10^5\text{ N}\cdot\text{s/m}^2$ | `54 mm`, $1.3\times 10^8\text{ N/m}^2$, $2.0\times 10^5\text{ N}\cdot\text{s/m}^2$ | `[CALIBRATED ESTIMATE]` MCU durometer curve |
| **Top-Out Bumper ($k_{\text{to}}, c_{\text{to}}$)** | $6.25\times 10^7\text{ N/m}^2$, $5.0\times 10^4\text{ N}\cdot\text{s/m}^2$ | $6.25\times 10^7\text{ N/m}^2$, $5.0\times 10^4\text{ N}\cdot\text{s/m}^2$ | $1.5\times 10^8\text{ N/m}^2$, $1.2\times 10^5\text{ N}\cdot\text{s/m}^2$ | $1.5\times 10^8\text{ N/m}^2$, $1.2\times 10^5\text{ N}\cdot\text{s/m}^2$ | `[CALIBRATED ESTIMATE]` NBR/MCU top-out pad |

#### Table C — Calibrated Damper Force-Velocity Envelope Constants (`[CALIBRATED ESTIMATE]` to Published Dyno Ratios)

| Damper Model | $c_{\text{LSC}}$ `[Open → Base → Closed]` (N·s/m) | $c_{\text{HSC}}$ `[Open → Base → Closed]` (N·s/m) & $v_{\text{knee},c}$ (m/s) | $c_{\text{LSR}}$ `[Open → Base → Closed]` (N·s/m) | $c_{\text{HSR}}$ `[Open → Base → Closed]` (N·s/m) & $v_{\text{knee},r}$ (m/s) | Cross-Talk $\kappa_{\text{ct}}$ |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Fox 38 GRIP2** | `220 → 400 → 780` ($\zeta=0.48$) | `140 → 230 → 420` ($v_k: 0.22 \to 0.45$) | `384 → 735 → 1280` ($\zeta=0.85$) | `168 → 280 → 490` ($v_k: 0.21875 \to 0.46875$) | `0.18` (20mm VVC) |
| **Fox 38 GRIP X2** | `180 → 440 → 920` ($\zeta=0.53$) | `125 → 285 → 540` ($v_k: 0.20 \to 0.52$) | `368 → 736 → 1320` ($\zeta=0.88$) | `161 → 266 → 504` ($v_k: 0.25 \to 0.50$) | `0.05` (24mm 23-shim) |
| **Fox Float X2** | `1900 → 3100 → 10000` ($\zeta=0.38$ base, $1.21$ closed) | `850 → 1450 → 2800` ($v_k: 0.09 \to 0.20$) | `3800 → 6800 → 12500` ($\zeta=0.82$) | `700 → 1050 → 1800` ($v_k: 0.075 \to 0.165$) | `0.03` (Twin-Tube) |
| **RS Super Deluxe RC2T** | `2200 → 3400 → 5400` ($\zeta=0.36$) | `800 → 1250 → 2200` ($v_k: 0.09 \to 0.18$) | `3600 → 7050 → 13000` ($\zeta=0.75$) | **Fixed:** `1650` ($v_k = 0.105$) | `0.03` (+HBO `2000..3500000` N·s²/m²) |

**Stiffness basis for $\zeta$.** $\zeta = c_{\text{base}} (ds/dz_w)^2 / \big(2\sqrt{k_{\text{eq}} m_s}\big)$, with the low-speed base coefficient (`LSC` or `LSR`), $k_{\text{eq}}$ the **tangent isothermal wheel rate of the spring alone at static sag** and the stock `75 kg`, `29er` setup. $k_{\text{eq}}$ / $m_s$: Fox 38 `8.1 kN/m` / `32.8 kg`, Float X2 `7.0 kN/m` / `52.0 kg`, Super Deluxe `8.9 kN/m` / `52.0 kg`. These ratios are a description of the current coefficients. Earlier revisions quoted `0.31–0.35` compression and `0.68–0.72` rebound without a basis; those figures are not reproduced on this one. The rebound coefficients were lowered to match measured rebound speeds ([#112](https://github.com/Sp1kyB/suspension-simulator/issues/112), [#113](https://github.com/Sp1kyB/suspension-simulator/issues/113)); before that the ratios were `1.06`, `1.11`, `0.83` and `0.75`.

---

## 3. System Architecture & Data Flow

### 3.1 Module Boundaries & File Tree

```text
suspension-simulator/
├── index.html
├── package.json
├── tsconfig.json
├── vite.config.ts
├── src/
│   ├── types/                        # FROZEN FIRST
│   │   ├── contracts.ts              # 2-DOF/4-DOF ports & worker RPC; re-exports the files below
│   │   ├── suspension.ts             # Branded SI types, model specs & tuning parameters
│   │   ├── telemetry.ts              # TelemetrySlab, KPI & pose types
│   │   └── terrain.ts                # Trail scenario types
│   ├── data/
│   │   └── models.ts                 # Table A/B/C model specs, defaults & scenario metadata
│   ├── physics/                      # Pure deterministic TS (zero DOM / React / Three imports — runs in Worker & Vitest)
│   │   ├── constants/
│   │   │   ├── oemSpecs.ts           # Unit constants, wheel-setup chassis profiles, rider-weight recommendations
│   │   │   └── frameGeometry.ts      # 29er Enduro geometry & exact 4-bar Horst-link pivot coordinates
│   │   ├── components/
│   │   │   ├── airSpring.ts          # EVOL polytropic/isothermal dual-chamber + transfer dimple + tokens
│   │   │   ├── coilSpring.ts         # Hooke's law + preload + 5-position velocity/position-sensitive HBO
│   │   │   ├── damper.ts             # Dual-slope (C0 at v=0) LSC/HSC/LSR/HSR + cross-talk + fixed RC2T HSR
│   │   │   ├── endStopsAndFriction.ts# MCU progressive bumpers + Stribeck seal & PTFE bushing friction
│   │   │   ├── shaftPort.ts          # Composes spring, damper, end stops & friction into SuspensionShaftPort
│   │   │   └── tyreContact.ts        # Softplus-gated non-adhesive unilateral Kelvin-Voigt contact
│   │   ├── kinematics/
│   │   │   ├── horstLinkSolver.ts    # Closed-form circle-circle 4-bar solver + 512-node Hermite table
│   │   │   └── kinematicsAdapter.ts  # Unified TransmissionPort (1:1 Bench, 63.9° Fork, 4-Bar Rear, future 4-DOF)
│   │   ├── tracks/
│   │   │   ├── scenarios.ts          # 8 deterministic trail z_r(d) + g_ext(t) generators
│   │   │   └── axlePath.ts           # Path of a rigid wheel rolling over the ground
│   │   ├── solvers/
│   │   │   ├── staticSagSolver.ts    # Isothermal (gamma=1.0) bracketed root finder
│   │   │   ├── quarterBikeSolver.ts  # 2-DOF ChassisDynamicsSolver with 1000 Hz base + adaptive substepped RK4
│   │   │   ├── liveTraceWindow.ts    # 5 s ring buffer for the live trace
│   │   │   └── liveStepper.ts        # Real-time Drop & Dyno Shaker fixed-step accumulator (dt_wall <= 50ms)
│   │   └── kpi/
│   │       └── computeKpis.ts        # Sag, Peak %, Hysteresis Bottom-Out Counter, Packing, Peak/RMS g
│   ├── worker/
│   │   ├── physics.worker.ts         # Web Worker entry
│   │   ├── requestHandler.ts         # Handles requests & live session (shared with the no-Worker fallback)
│   │   └── workerClient.ts           # Main-thread typed RPC bridge & request coalescer
│   ├── telemetry/
│   │   └── playbackController.ts     # Non-React singleton: owns active/ghost TelemetrySlabs, playhead clock & subscriber callbacks
│   ├── store/
│   │   └── useSimConfigStore.ts      # Zustand v5 store: low-frequency UI settings, A/B KPI summary structs ONLY
│   ├── scene/                        # Procedural Three.js / R3F v9 (zero React re-renders during playback)
│   │   ├── SimViewportCanvas.tsx     # R3F <Canvas>, lights, OrbitControls
│   │   ├── cameraFraming.ts          # Fits the camera to the model bounds & aspect
│   │   ├── ViewportErrorBoundary.tsx # Fallback view that keeps playback running if WebGL fails
│   │   ├── rigs/
│   │   │   ├── Fox38ProceduralRig.tsx       # Parametric lowers, 38mm Kashima/black stanchions, cutaway-ready token stack
│   │   │   ├── FloatX2ProceduralRig.tsx     # EVOL stepped sleeve, piggyback reservoir, HSC/LSC/HSR/LSR anodized dials
│   │   │   ├── SuperDeluxeCoilRig.tsx       # Dynamic helical coil deformation, preload collar, piggyback + HBO dial
│   │   │   └── FullBikeEnduroRig.tsx        # Articulated front triangle, chainstay, seatstay, rocker, dual 29er/mullet wheels flush on z=0, sagged passive end
│   │   └── hooks/
│   │       └── useImperativeRigSync.ts      # R3F useFrame hook reading playbackController directly into Object3D matrices
│   ├── charts/                       # Canvas-based uPlot charts with locked component domains
│   │   ├── uPlotTheme.ts             # Engineering dark-mode palette, fixed domain scales per suspension unit
│   │   ├── TravelTraceChart.tsx      # Travel (%) + Terrain z_r + Sag/Bottom-out guides + Ghost A + scrub cursor
│   │   ├── SpringCurveChart.tsx      # Static/Dynamic Force (N) vs Stroke (mm) + Ghost A + 60fps Canvas operating dot
│   │   └── DamperDynoChart.tsx       # Force (N) vs Shaft Velocity (m/s) + HBO envelope + Ghost A + 60fps operating dot
│   ├── ui/
│   │   ├── DashboardLayout.tsx       # >=1280x800 CSS Grid engineering layout
│   │   ├── TopControlBar.tsx         # Model selector, Mode switch, View/Rig toggles, Rider Weight + instant Sag, A/B Pin
│   │   ├── TuningSidebar.tsx         # Fox 38 GRIP2/X2 toggle, conditional Air/Coil & RC2T HBO/hidden-HSR dials
│   │   ├── TransportAndLiveBar.tsx   # Trail scenario/speed/scrubber OR Live Drop Height trigger + Dyno Shaker sliders
│   │   └── KpiTelemetryStrip.tsx     # 5 KPI cards with delta comparison badges against Pinned Baseline A
│   ├── App.tsx
│   └── main.tsx
├── e2e/                              # Playwright smoke tests against the production build
└── tests/
    ├── physics/
    │   ├── stabilityAndConvergence.test.ts # Risk Gate 1: 0%/100% dial extremes + 2m flat drop + 4x dt convergence (<1%)
    │   ├── goldenPhysicsFeel.test.ts       # Risk Gate 3a: Tokens vs PSI, LSR packing, HSC vs LSC, HBO bottom-out assertions
    │   └── ...                             # Springs, dampers, scenarios/KPIs, end stops, solver regressions
    ├── kinematics/
    │   └── kinematicsClosure.test.ts       # Risk Gate 3b: 0-100% 4-bar sweep (<1e-6 mm pin error, 230->165mm eye closure)
    ├── zeroCommitPlayback.test.tsx         # Risk Gate 2: React <Profiler> 0-commit assertion during 300-frame 60fps playback
    └── ...                                 # Worker client, live session, charts, scene & UI regressions
```

### 3.2 Zero-React-Re-Render 60 fps Synchronization Pipeline

```mermaid
flowchart LR
  subgraph ReactUI["React 19 + Zustand v5 (Event-Driven ONLY)"]
    Controls["Tuning Dials / Mode / Scenario"] -->|"User input only"| Store["useSimConfigStore"]
    Store -->|"KPI Summary & Static Curve Arrays"| KPICards["KpiTelemetryStrip"]
  end

  subgraph WebWorker["Dedicated Physics Web Worker (1000–8000 Hz RK4)"]
    Solver["Substepped RK4 + 4-Bar Kinematics"]
    LiveLoop["Live Accumulator (dt_wall <= 50ms)"]
  end

  subgraph FastPath["Zero-Commit Imperative 60 fps Fast Path"]
    Slab["PlaybackController\n(SoA Float32Array Slab + Ghost A)"]
    RAF["R3F useFrame Master Tick (60 Hz)"]
    ThreeRig["Three.js Object3D Refs\n(Stanchions, 4-Bar Pivots, Coil)"]
    CanvasOverlay["3x uPlot Canvas 2D\n(Overlay Cursor & Operating Dots)"]
  end

  Store -->|"Coalesced RPC"| Solver
  Store -->|"PATCH_PARAMS / TRIGGER_DROP"| LiveLoop
  Solver -->|"Transferable ArrayBuffer (~0.1-0.2 s solve)"| Slab
  LiveLoop -->|"60 Hz Delta Packet"| Slab
  RAF -->|"O(1) SoA Lerp"| Slab
  RAF -->|"Direct Matrix/Uniform Mutation"| ThreeRig
  RAF -->|"Canvas 2D clearRect + arc()"| CanvasOverlay
```

- **Struct-of-Arrays (`TelemetrySlab`) Layout (`500 Hz` sample grid):**
  Contiguous typed channels (`time_s`, `stroke_m`, `strokePct`, `shaftVel_mps`, `wheelTravel_m`, `terrainZ_m`, `sprungZ_m`, `unsprungZ_m`, `sprungAccG`, `springForce_N`, `dampingForce_N`, `hboForce_N`, `tyreForce_N`, `rockerAngle_rad`, `wheelOmega_radps`, `tyreSlipRatio`) stored inside a single transferable `ArrayBuffer`.
- **Why `0` React Commits Are Guaranteed:**
  1. `PlaybackController` is a plain TypeScript class outside React state. `play()`, `pause()`, `scrub(t)`, and `tick(dt)` never call `setState` or `zustand.setState`.
  2. Each `uPlot` chart mounts **two stacked `<canvas>` layers**: the bottom `uPlot` canvas renders static/precomputed curves (redrawn only on parameter change), while a lightweight top transparent `<canvas>` overlay (`pointer-events: none`) redraws **only the moving operating dot `(x, y)` and playhead hairline** inside the master `useFrame` callback in `<0.15 ms` per frame.
  3. Three.js procedural helical coils deform via a custom vertex shader uniform `uCompressionRatio` (or pre-allocated buffer attribute scale along local `Y` with constant wire radius via analytical helix update), avoiding geometry reconstruction or GC allocation on every frame.

### 3.3 Clean 2-DOF → 4-DOF Half-Bike Extension Interface (`contracts.ts`)

To ensure upgrading from the **2-DOF Quarter-Bike MVP** to a **coupled 4-DOF Half-Bike (Heave $z_{\text{cg}}$ + Pitch $\theta_{\text{pitch}}$ + Front Wheel $z_{u,f}$ + Rear Wheel $z_{u,r}$)** requires **zero changes** to spring/damper models, linkage kinematics, or 3D procedural rigs:

```typescript
// 1. Component-Level 1D Shaft Port (Unchanged between 2-DOF and 4-DOF)
export interface SuspensionShaftPort {
  readonly id: 'fox38' | 'floatX2' | 'superDeluxeCoil';
  readonly maxStroke_m: number;
  evaluateShaftForces(stroke_m: number, shaftVel_mps: number, normalLoad_N: number): ShaftForceBreakdown;
}

// 2. Geometric Transmission Adapter (Maps Chassis Mount Pose + Wheel Z <-> 1D Shaft Port)
export interface FrameKinematicsPort {
  solveFromWheelCompression(deltaZw_m: number, deltaZwVel_mps: number): {
    stroke_m: number;
    shaftVel_mps: number;
    motionRatio: number;         // d(deltaZw)/ds
    pivots2D_mm?: HorstLinkPivots;
  };
}

// 3. Pluggable Chassis Dynamics Integrator
// - MVP 2-DOF: state = [z_s, v_s, z_u, v_u]; active end articulates, passive end fixed at static sag.
// - Future 4-DOF: state = [z_cg, v_cg, pitch_rad, omega_pitch, z_uf, v_uf, z_ur, v_ur]
//   with deltaZw_front = z_uf - (z_cg + L_f * sin(pitch)) and rear terrain phase delay z_r(d - L_wb).
export interface ChassisDynamicsSolver {
  readonly dof: 2 | 4;
  stepRK4(t_s: number, dt_s: number): void;
  writeTelemetrySample(out: TelemetrySampleCursor): void;
}
```

In `FullBikeEnduroRig.tsx`, the 3D bike reads a `BikePoseSnapshot` containing `{ chassisHeave_m, chassisPitch_rad, frontStroke_m, rearRockerAngle_rad, rearPivots }`. In 2-DOF MVP, the unselected suspension end holds its isothermal `staticSag` value and `chassisHeave_m` / `chassisPitch_rad` are solved in closed form from both axle positions so both tyres share the active wheel's ground clearance (zero in contact); in 4-DOF, all four fields animate simultaneously without changing a single mesh or bone in the rig. That was built in Milestone 6 with six motions: see [full-bike-rider-terrain.md](./full-bike-rider-terrain.md).

---

## 4. UI/UX Layout Wireframe (Desktop Engineering Dashboard `≥1280×800`)

```text
+----------------------------------------------------------------------------------------------------------------------+
| [MTB SUSPENSION LAB]   Component: (•) Fox 38 170mm  ( ) Fox Float X2 230x65  ( ) RS Super Deluxe Coil 230x65         |
| Mode: [Trail Run | Live Dyno/Drop]   Wheels: [29er | Mullet]   Rider: [ 75.0 ] [kg|lb] -> SAG: 20.0% (34.0 mm)  [Pin A] |
+---------------------------------------------------+-----------------------------------+------------------------------+
| 3D VIEWPORT (WebGL / Procedural Three.js)         | CONTEXT-AWARE TUNING CONTROLS     | SPRING FORCE vs. STROKE      |
| +-----------------------------------------------+ |                                   | Fixed: X[0..170mm] Y[0..6kN] |
| | View: [Full Bike | Isolated]  Rig: [In-Frame] | | Damper Variant (Fox 38 Only):     |  F(N)                        |
| |                                               | | [ GRIP2 (21-24) | • GRIP X2 25+ ] | 6000|                   /    |
| |             __o                               | | --------------------------------- |     |                 ./     |
| |           _ \<_     Active: Fox 38 (170mm)    | | SPRING SETUP (Air: NA2 EVOL)      | 3000|            ..--/ (B)   |
| |          (_)/(_)    Passive Rear: 29.6% Sag   | | Air Pressure: [===•====]  89 PSI  |     |     ..--(•)---'  (A)   |
| |         ~~~~~~~~~~~~                          | |   (Range: 50 - 140 PSI)           |    0+------------------------|
| |                                               | | Volume Tokens: [0][1][•2][3][4][5]|     0      50     100   170mm|
| |  Live Stroke:  68.4 mm (40.2%)                | |   (10.0 cc/tok | Stock: 2)        |                              |
| |  Shaft Speed: +1.42 m/s (Comp)                | |   [Coil Only: 300-650 lb/in @50   |------------------------------+
| |  Tyre State:  IN CONTACT (612 N)              | |    + Preload 2.0-5.0 turns]       | DAMPING FORCE vs. VELOCITY   |
| +-----------------------------------------------+ | --------------------------------- | Fixed: X[±3.5m/s] Y[-3..+2.5k]|
|                                                   | COMPRESSION (Clicks Out fr Closed)| +2.5k|              /--- (B) |
| TRANSPORT / LIVE EXCITATION BAR                   | LSC (0-18):   [====•===] 10 out   |      |          (•)/..-- (A) |
| Trail: [Mixed Enduro Run v]  Speed: [7.5 m/s]     | HSC (0-8):    [====•===]  5 out   |    0 +----------+----------- |
| [|> Play] [0.1x|0.25x|0.5x|1x] [====•=======] 4.8s| --------------------------------- |      |    ..--/              |
| (In Live Mode: [DROP: 1.2m (0.5-2.0m) Go!]        | REBOUND (Clicks Out fr Closed)    | -3.0k|---/                   |
|  Shaker: Freq [3.5Hz (0.5-15)] Amp [15mm] [On])   | LSR (0-16):   [===•====]  7 out   |     -3.5   0.0 (m/s)    +3.5 |
+---------------------------------------------------+ HSR (0-8):    [=====•==]  6 out   | (RC2T shows HBO zone shading)|
| DIAGNOSTIC KPI TELEMETRY (Current vs. Pinned A)   |   [RC2T Only: HSR = "Factory Shim"|                              |
| +---------+ +---------+ +---------+ +-----------+ |    (Hidden) + HBO: [1][2][•3][4][5]|                              |
| |STATIC   | |PEAK     | |BOTTOM-  | |PACKING    | |    Final 20% Stroke Hydraulic BO] |                              |
| |SAG      | |TRAVEL   | |OUTS     | |OFFSET     | +-----------------------------------+------------------------------+
| | 20.0 %  | | 97.7 %  | |   0     | | +5.9 %    | | TRAVEL (%) & TERRAIN z_r vs. TIME (Fixed Y: 0..100% Stroke)    |
| |(34.0mm) | |(-6.2% A)| | (-2 A)  | |(-4.1% A)  | | 100% |======================================== Bottom-Out (98%)  |
| +---------+ +---------+ +---------+ +-----------+ |  75% |          /\        ..          /\                         |
| +-----------------------------------------------+ |  50% |   /\    /  \      /  \        /  \    <- Travel % (Solid) |
| |CHASSIS HARSHNESS: Peak 11.3 g    | RMS 1.07g| |  20% |--/--\--/----\----/----\------/----\-- <- Static Sag Line  |
| +-----------------------------------------------+ |   0% +..~~~~..~~~~~~....~~~~~~......~~~~~~.. <- Terrain z_r(t)   |
|                                                   |      0.0s      3.0s      6.0s     ^4.8s    9.0s            12.0s |
+---------------------------------------------------+------------------------------------------------------------------+
```

### Dynamic Context-Aware Control Rules:
1. **Fox 38 Selected:** Displays the `[GRIP2 (21-24) | GRIP X2 (25+)]` segmented damper toggle. Switching `GRIP2 ↔ GRIP X2` dynamically updates `LSC` max clicks (`16 ↔ 18`), cross-talk $\kappa_{\text{ct}}$ (`0.18 ↔ 0.05`), and dyno slope envelopes while keeping `PSI` (`50–140`), `Tokens` (`0–5`), and pinned A/B ghost traces intact so users can directly A/B test GRIP2 vs. GRIP X2!
2. **Fox Float X2 Selected:** Hides fork damper variant toggle; switches air range to `100–300 PSI`, tokens to `0–4` (`0.25 in³`), dials to `8 / 16 / 8 / 16` clicks, and locks chart axes to rear-shock domains (`X: 0..65 mm`, `Vel: ±1.6 m/s`, `Force: 0..14 kN` spring / `-6.5..+4.5 kN` damper; extreme out-of-domain forces clamp with an edge indicator pill).
3. **RockShox Super Deluxe Coil Ultimate RC2T Selected:** Replaces PSI/Token controls with discrete **Coil Spring Rate selector (`300–650 lbs/in` in `50 lb` steps)** + **Preload Collar slider (`2.0–5.0 turns` / `2.0–5.0 mm`, warning badge if sag outside `25–33%`)**; switches `LSC`/`HSC` to `5-position (-2..+2)` detents, `LSR` to `0–20 clicks`, replaces `HSR` slider with a read-only `"Internal Factory Shim (Fixed)"` pill, and reveals the **5-Position Hydraulic Bottom Out (`HBO 1..5`)** dial.

---

## 5. Phased Implementation Roadmap, Multi-Agent Topology & Verification Gates

### 5.1 Multi-Agent Execution Strategy & Ownership Rules

To maximise build velocity and prevent merge conflicts, execution is structured around **Contract-First Parallel Delegation**:

```mermaid
flowchart TD
  M1["Milestone 1: Foundation & Contracts\nM1-01..M1-02"] --> M2["Milestone 2: Core Physics Engine\nM2-01..M2-07"]
  M2 --> Gate1{"Gate 1: Stability,\nConvergence & Kinematics"}
  Gate1 -->|"contracts.ts FROZEN"| M3["Milestone 3: Worker, Charts & UI\nM3-01..M3-04 (Track C)"]
  Gate1 -->|"contracts.ts FROZEN"| M4["Milestone 4: Procedural 3D Rigs\nM4-01..M4-02 (Track B)"]
  M3 & M4 --> M5["Milestone 5: Integration & Sign-Off\nM5-01..M5-03"]
  M5 --> Gate23{"Gates 2 & 3: 0-Commit 60fps\n& Golden Physics Feel"}
```

- **Strict File-Ownership Rule for Parallel Sub-Agents (Milestones 3 & 4):**
  - **Agent A (`Systems & Worker Engineer`):** Owns `src/worker/**`, `src/telemetry/**`, `src/store/**`.
  - **Agent B (`3D Procedural Rig Engineer`):** Owns `src/scene/**`.
  - **Agent C (`Canvas Telemetry & Dashboard UI Engineer`):** Owns `src/charts/**`, `src/ui/**`.
  - **Shared Read-Only Contract:** `src/types/contracts.ts` and `src/physics/**` are **read-only** during Milestones 3 & 4; any contract amendment requires Lead Architect (`[Carbon]`) coordination.

---

### 5.2 Milestone-by-Milestone Build Plan & Model Delegation Tags

#### Milestone 1 — Foundation & Frozen Type Contracts
- **`M1-01` `[Helium]` Scaffold Vite 6 + React 19 + TS 5.7 + Vitest Workspace:** Create `package.json` using the exact Section 1.1 version matrix, strict `tsconfig.json`, `vite.config.ts`, and verify clean `npm install` with zero `ERESOLVE` warnings.
- **`M1-02` `[Carbon]` Author & Freeze `src/types/contracts.ts`:** Define branded SI types, `SuspensionPlatformId`, `DamperVariantId`, `SuspensionParams`, `TelemetrySlab` SoA schema, `WorkerRequest` / `WorkerResponse` discriminated unions, and the 2-DOF/4-DOF `SuspensionShaftPort` + `FrameKinematicsPort` + `ChassisDynamicsSolver` interfaces.

#### Milestone 2 — Headless 2-DOF Physics Engine, 4-Bar Kinematics & Gate 1
- **`M2-01` `[Helium]` Encode Verified OEM Tables (`oemSpecs.ts`, `frameGeometry.ts`):** Transcribe Tables A, B, and C, rider-weight baseline auto-setup interpolators, and exact 4-bar Horst-link pivot coordinates.
- **`M2-02` `[Carbon]` Implement Closed-Loop 4-Bar Horst-Link Solver & Kinematics Adapter (`horstLinkSolver.ts`, `kinematicsAdapter.ts`):** Implement analytical circle–circle solver, 512-node cubic-Hermite lookup table, `63.9°` fork virtual-work adapter, and `1:1` bench adapter.
- **`M2-03` `[Carbon]` Implement Spring Modules (`airSpring.ts`, `coilSpring.ts`):** Implement EVOL transfer-port gas spring ($\gamma_{\text{static}}=1.0$, $\gamma_{\text{dyn}}=1.30$) and coil + 5-pos HBO.
- **`M2-04` `[Carbon]` Implement Damper, Friction, Bumpers & Unilateral Tyre (`damper.ts`, `endStopsAndFriction.ts`, `tyreContact.ts`):** Implement zero-anchored dual-slope damper with cross-talk, fixed RC2T HSR, Stribeck/bushing friction, MCU quadratic bumpers, and softplus non-adhesive tyre contact.
- **`M2-05` `[Neon]` Implement 5 Deterministic Trail Scenarios & KPI Calculator (`scenarios.ts`, `computeKpis.ts`):** Build *Braking Bumps*, *Square-Edge Hits*, *Big Drop*, *Berms / G-Outs*, and *Mixed Trail Run* with $g_{\text{ext}}(t)$ and rolling-wheel terrain input, plus hysteresis-debounced KPIs.
- **`M2-06` `[Carbon]` Implement Static Sag Root-Finder, Substepped RK4 & Live Stepper (`src/physics/solvers/**`):** Build `1,000 Hz` / `4,000 Hz` adaptive substepped RK4 solver, 2-DOF Quarter-Bike integrator, and `dt_wall <= 50 ms` clamped Live Dyno/Drop stepper.
- **`M2-07` `[Carbon]` Author Milestone 2 Headless Verification Suite (`stabilityAndConvergence.test.ts`, `goldenPhysicsFeel.test.ts`):** Lock all mathematical invariants before any UI work begins.

> **VERIFICATION GATE 1 (Must Pass 100% Before Spawning Parallel Milestone 3 & 4 Sub-Agents):**
> - **Command:** `npx vitest run tests/physics tests/kinematics`
> - **Pass Criteria:**
>   1. *Extreme Stress Stability (Section 6 Risk 1):* All 4 models tested across every corner combination (`0%` and `100%` of PSI/coil, tokens/preload, LSC, HSC, LSR, HSR, HBO) on a `2.0 m` flat drop (`54–115 kg` rider) produce **`0` `NaN`/`Infinity` values**, bounded stroke $s \in [-5\text{ mm},\, S_{\max} + 2\text{ mm}]$, and strictly monotonic post-landing mechanical energy decay (rise `< 1e-6 J` per `1 ms`) once $t > t_{\text{impact}} + 0.15\text{ s}$.
>   2. *Timestep Convergence (Section 6 Risk 1):* Peak stroke and RMS sprung acceleration at `1,000 Hz` (with `4,000 Hz` stiff substepping) differ by **`< 1.0%`** against a uniform `4,000 Hz` (`4×` finer base step) reference integration, and against `16–32 kHz` references across rider mass and speed.
>   3. *Analytical Linkage Closure (Section 6 Risk 3b):* `0–100%` travel sweep (`1,000` points) asserts chainstay/seatstay/rocker pin-to-pin length drift **`< 1e-6 mm`**, exact shock eye-to-eye `230.000 mm → 165.000 mm`, and strictly decreasing $LR(s)$ from `2.80 ± 0.02` to `2.21 ± 0.02`.
>   4. *Golden Physics Assertions (Section 6 Risk 3a):*
>      - Adding `+3` tokens on Fox 38 / Float X2, both from the stock count (`2` / `1`) and from empty (`0`), at static sag matched to the nearest whole PSI changes static sag by `< 0.5%` while increasing `90%`-stroke spring force by `> 35%` and reducing bottom-out depth on *Big Drop*.
>      - Closing LSR (`0 clicks out`) vs. baseline on *Braking Bumps* increases Packing Indicator $I_{\text{pack}}$ by `> +5% stroke`; opening LSR (`max clicks out`) on *Big Drop* with HSR held at base produces more post-landing rebound overshoot (`pogo`) above static sag than base or closed LSR.
>      - Closing HSC (`0 out`) vs. open increases peak shaft damping force on *Square-Edge Hits* by `> 2.5×` more than on low-speed *Berms / G-Outs*, whereas closing LSC primarily reduces peak mid-stroke dive on *Berms / G-Outs*.
>      - Switching Super Deluxe Coil HBO from `Position 1` to `Position 5` on *Big Drop* reduces peak bottom-out bumper force / bottom-out count without altering mid-stroke (`< 75%` travel) force.

---

#### Milestone 3 — Worker Runtime, Canvas Charts & Dashboard UI

*(Can execute in parallel with Milestone 4 against frozen `contracts.ts`)*

- **Worker & Zero-Commit Telemetry Pipeline:**
  - **`M3-01` `[Neon]` Build Physics Web Worker & Coalesced RPC Bridge (`physics.worker.ts`, `workerClient.ts`):** Handle transferable `TelemetrySlab` pre-computation (`~20–50 ms`) and `60 Hz` Live Dyno/Drop delta streaming.
  - **`M3-02` `[Neon]` Build Imperative `PlaybackController` & `useSimConfigStore.ts` (`src/telemetry/`, `src/store/`):** Implement play/pause/slow-mo (`0.1×–1.0×`), timeline scrubbing, A/B baseline slab pinning, and Zustand UI configuration store.

- **Fixed-Axis `uPlot` Canvas Charts & Engineering Dashboard UI:**
  - **`M3-03` `[Neon]` Build 3 Fixed-Axis `uPlot` Charts + 60 fps Canvas Overlay (`TravelTraceChart.tsx`, `SpringCurveChart.tsx`, `DamperDynoChart.tsx`):** Lock X/Y domains per component platform, render baseline ghost A curves, and draw live operating dots + scrub cursor on a dedicated overlay `<canvas>` subscribed to `PlaybackController`.
  - **`M3-04` `[Helium]` Build Context-Aware Tuning Controls, KPI Strip & `≥1280×800` Grid (`src/ui/**`):** Implement `kg/lbs` rider unit toggle, instant static sag badge, Fox 38 `GRIP2 / GRIP X2` damper variant toggle, conditional Air (`PSI + Tokens`) vs. Coil (`Rate + Preload + 5-pos HBO + hidden HSR`) controls, and 5 KPI delta cards.

---

#### Milestone 4 — Procedural 3D Components & Articulated Full-Bike Rig

- **Procedural Three.js / R3F v9 Visualisation:**
  - **`M4-01` `[Neon]` Build Isolated Component Procedural Rigs (`Fox38ProceduralRig.tsx`, `FloatX2ProceduralRig.tsx`, `SuperDeluxeCoilRig.tsx`):** Parametric stanchion/body telescoping, cutaway-ready internal air piston + `InstancedMesh` token stack hierarchy (ready for post-MVP X-ray shader toggle), dynamic helical coil compression, and visual adjuster caps.
  - **`M4-02` `[Carbon]` Build Viewport Shell, Articulated Full-Bike 3D Enduro Rig & Imperative `useFrame` Sync (`SimViewportCanvas.tsx`, `FullBikeEnduroRig.tsx`, `useImperativeRigSync.ts`):** Drive front triangle heave, `63.9°` fork lowers, and 4-bar chainstay/seatstay/rocker/shock eyelets directly from exact `HorstLinkPivots` in `useFrame` (zero eyelet detachment; unselected end held cleanly at static sag).

---

#### Milestone 5 — Integration, Live Mode & Gates 2 & 3 Release Sign-Off
- **`M5-01` `[Carbon]` Wire End-to-End Trail Run, A/B Ghosting & Live Dyno/Drop Flows (`App.tsx`, `DashboardLayout.tsx`):** Connect Zustand parameter updates $\to$ Worker pre-compute / live hot-patch $\to$ `PlaybackController` $\to$ R3F `useFrame` master clock driving both 3D rigs and the 3 Canvas 2D chart overlays in single-frame lockstep.
- **`M5-02` `[Neon]` Author Automated Zero-Commit & Tab-Switch Resilience Tests (`zeroCommitPlayback.test.tsx`):** Wrap `<DashboardLayout />` in React `<Profiler>` during simulated 300-frame `60 fps` playback and `5,000 ms` simulated background tab jump (`dt_wall` clamp check).
- **`M5-03` `[Helium]` Production Build, Bundle Audit & Visual Smoke Check:** Verify `tsc --noEmit` and `vite build` pass cleanly and inspect layout responsiveness across `1280×800` to `2560×1440`.

> **VERIFICATION GATES 2 & 3 (Final Release Sign-Off):**
> - **Automated Commands:**
>   - `npm run typecheck` (`tsc --noEmit` $\to$ 0 errors)
>   - `npx vitest run` (the whole suite passes)
>   - `npm run build` (Clean Vite production bundle)
> - **Performance & UX Pass Criteria (Section 6 Risk 2):**
>   1. **Zero React Commits During Steady Playback:** React `<Profiler onRender>` records **`0` commits** across `5.0 s` (`300` frames) of active Trail Run playback and Live Dyno Shaker oscillation.
>   2. **Frame Budget & GC Stability:** Chrome DevTools Performance recording over `10 s` simultaneous 3D Full Bike articulation + 3 live `uPlot` operating dots shows **`< 4.0 ms` average JS frame execution time** at `60 fps` and zero sawtooth major-GC pauses.
>   3. **Tab-Switch & Mode-Switch Integrity:** Backgrounding the browser tab for `10 s` during Live Dyno / Drop Mode produces zero solver blowup (`dt_wall` clamped to `50 ms`), and toggling `Isolated ↔ Full Bike` 3D view preserves active physics state and pinned A/B ghost traces without drift.

---

#### Milestone 6 — Full-Bike Solver, Rider Model & Terrain Floor *(built)*

The specification, tasks and Verification Gate 4 are in [full-bike-rider-terrain.md](./full-bike-rider-terrain.md).
