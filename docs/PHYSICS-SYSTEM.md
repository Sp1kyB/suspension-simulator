# Physics System Reference — MTB Suspension Simulator

> **Scope:** Complete mathematical and numerical reference for the deterministic suspension engine (2-DOF quarter bike and 6-DOF full bike with rider), closed-loop 4-bar Horst-link kinematics, trail scenarios, KPIs, and verified/calibrated parameters.
> **Companion Docs:** [README.md](../README.md) · [DEVELOPMENT-PLAN.md](./archive/DEVELOPMENT-PLAN.md) (archived) · [DECISIONS_AND_RISKS.md](./DECISIONS_AND_RISKS.md) · [implementation_plan.md](./plan/implementation_plan.md)

---

## 1. Units, Coordinate Frames & Sign Conventions

All internal physics calculations execute strictly in **base SI units** (`m`, `s`, `kg`, `N`, `Pa`, `rad`). Conversion to MTB engineering units (`mm`, `PSI`, `lbs/in`, `kg`/`lbs`, `g`) occurs exclusively at the UI boundary.

| Quantity | Internal SI Unit | UI Display Unit | Conversion & Sign Convention |
| :--- | :--- | :--- | :--- |
| Vertical Elevations ($z_r, z_u, z_s$) | `m` | `mm` | `+Z` **upward** from flat datum ($z_r = 0$). $1\text{ m} = 1000\text{ mm}$. |
| Damper Shaft Stroke ($s$) | `m` | `mm` & `%` | **$s = 0$ at full extension (top-out); $+s$ in compression**; $s = S_{\max}$ at bottom-out. |
| Damper Shaft Velocity ($v_s = \dot{s}$) | `m/s` | `m/s` (`mm/s`) | **$v_s > 0$ in compression**; **$v_s < 0$ in rebound (extension)**. |
| Suspension Forces ($F_{\text{spring}}, F_{\text{damp}}$) | `N` | `N` | **$+F$ resists compression** (pushes eyelets apart); $-F$ resists rebound extension. |
| Air Gauge Pressure ($P_{\text{psi}}$) | `Pa` (abs) | `PSI` (gauge) | $P_{\text{abs}} = P_{\text{psi}} \cdot 6894.75729 + P_{\text{atm}}$, where $P_{\text{atm}} = 101{,}325\text{ Pa}$. |
| Coil Spring Rate ($k_{\text{coil}}$) | `N/m` | `lbs/in` | $1\text{ lb/in} = 175.126835\text{ N/m}$ ($0.175127\text{ N/mm}$). |
| Rider Mass ($m_{\text{rider}}$) | `kg` | `kg` or `lbs` | $1\text{ kg} = 2.20462\text{ lbs}$. Equipped mass adds $m_{\text{gear}} = 3.5\text{ kg}$. |
| Chassis Acceleration ($a_s = \ddot{z}_s$) | `m/s²` | `g` | Dynamic harshness $a_g(t) = \ddot{z}_s(t) / g_0$, where $g_0 = 9.80665\text{ m/s}^2$. |
| Damper Adjuster Clicks ($n_{\text{out}}$) | integer | `clicks out` | **`0` = Fully Closed (max damping)**; `N_max` = Fully Open. |

---

## 2. Decoupled 2-DOF → 4-DOF Port Architecture

All component force laws and linkage solvers sit behind frozen 1D port interfaces (`src/types/contracts.ts`, ADR-03) so upgrading from the **2-DOF Quarter-Bike MVP** to a **coupled 4-DOF Half-Bike** (heave $z_{\text{cg}}$ + pitch $\theta_{\text{pitch}}$ + wheelbase phase delay $\tau_{\text{wb}} = L_{\text{wb}} / v_{\text{rider}}$) requires **zero rewrites** to spring/damper math, linkage kinematics, or 3D procedural rigs:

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
export interface ChassisDynamicsSolver {
  readonly dof: 2 | 6;
  stepRK4(t_s: number, dt_s: number): void;
  writeTelemetrySample(out: TelemetrySampleCursor): void;
}
```

- **2-DOF single end (Live Dyno and `1:1 Direct Bench`):** State vector $[z_s, \dot{z}_s, z_u, \dot{z}_u]$; the active end articulates while the unselected end holds its isothermal `staticSag` value.
- **6-DOF full bike (Trail Run and Drop Test, `FullBikeSolver`):** frame height and pitch, both wheels, and rider height and pitch, with the rider on sprung legs and arms and rear terrain delayed by $L_{\text{wb}} / v$. Equations, constants and golden results are in [full-bike-rider-terrain.md](./plan/full-bike-rider-terrain.md).
- **Original 4-DOF design, superseded by the 6-DOF model:** State vector $[z_{\text{cg}}, \dot{z}_{\text{cg}}, \theta_{\text{pitch}}, \dot{\theta}_{\text{pitch}}, z_{u,f}, \dot{z}_{u,f}, z_{u,r}, \dot{z}_{u,r}]$ with $\Delta z_{w,f} = z_{u,f} - (z_{\text{cg}} + L_f \sin\theta_{\text{pitch}})$ and rear terrain phase delay $z_r(d - L_{\text{wb}})$.

---

## 3. Hybrid Execution Modes

1. **Trail Run Mode (Pre-Computed Deterministic Slab):**
   - Parameter edits dispatch an rAF-coalesced job to a dedicated ES-module Web Worker (`src/worker/physics.worker.ts`). One solve runs at a time; the newest waiting edit starts as soon as it returns, so drags update continuously.
   - Solves isothermal static equilibrium $(z_{s,\text{eq}}, z_{u,\text{eq}}, s_{\text{sag}})$ via bracketed root-finding (`< 0.05 ms`).
   - Integrates the full `8–12 s` scenario at `1,000 Hz` (with `4,000–16,000 Hz` adaptive substepping) and downsamples telemetry to `500 Hz` into a contiguous transferable Struct-of-Arrays `Float32Array` slab (`14` channels; `224 KB` for `8 s` runs, `336 KB` for `12 s`; measured wall time `~20–50 ms`). A full-bike run returns one slab per end plus a `7`-channel chassis slab (`840 KB` for `12 s`) and takes about `0.1–0.2 s`.
   - Enables instant timeline scrubbing, exact A/B ghost alignment, and upfront KPI readouts.

2. **Live Dyno / Drop Test Mode (Real-Time Interactive Accumulator):**
   - Runs a fixed `1,000 Hz` accumulator inside the Web Worker driven by `performance.now()` deltas clamped to **`dt_wall <= 50 ms`** so tab-switching pauses simulation time rather than triggering catch-up spikes.
   - Live dial changes send `PATCH_PARAMS` (`PATCH_BIKE_PARAMS` on the full bike) to mutate solver coefficients in-place on the next `1 ms` tick **without resetting state vector $\mathbf{y}$**.
   - Pausing the shaker freezes simulation time but keeps the session: patches still refresh curves and pose, and resuming continues from the paused timestamp. After a solver error or worker crash, the next live action rebuilds the session.
   - **Live Drop Test (`0.5–2.0 m`):** Pre-solves unloaded top-out equilibrium $s_{\text{topout}} \le 0$ and injects free-fall $z_u(0) = h_{\text{drop}}$, $z_s(0) = h_{\text{drop}} - \Delta z_{w,\text{topout}}$, $\dot{z}_s(0) = \dot{z}_u(0) = 0$.
   - **Live Dyno Shaker (`1:1 Direct Bench`):** Clamps $z_s \equiv 0$ and drives shaft stroke kinematically around `40%` mid-stroke bias ($s_0 = 0.40\,S_{\max}$) at user frequency $f_{\text{shaker}} \in [0.5, 15.0]\text{ Hz}$ and amplitude $A_{\text{shaker}} \in [2, 35]\text{ mm}$ (fork) or $[1, 20]\text{ mm}$ (rear shock):
     $$s(t) = \text{clamp}\big(s_0 + A_{\text{shaker}} \sin(2\pi f_{\text{shaker}} t),\, 0.001\,S_{\max},\, 0.995\,S_{\max}\big), \qquad v_s(t) = 2\pi f_{\text{shaker}} A_{\text{shaker}} \cos(2\pi f_{\text{shaker}} t)$$
   - Streams compact `60 Hz` `LIVE_TICK` packets (on the wire only the new trace samples, plus the static curves after a parameter patch; `PhysicsWorkerClient` rebuilds the full `5 s` window on the main thread).

---

## 4. Governing Equations of Motion

Total kitted sprung mass for the active end is:
$$m_{s,\text{end}} = \big(m_{\text{rider}} + m_{\text{gear}} + m_{\text{bike}}\big)\,w_{\text{end}} - m_{u,\text{end}}$$
(`32.81 kg` front / `51.99 kg` rear for a `75.0 kg` rider with `3.5 kg` gear, `15.5 kg` `29er` bike, and `39% / 61%` split). With state vector $\mathbf{y}(t) = [z_s, \dot{z}_s, z_u, \dot{z}_u]^T$, relative vertical compression $\Delta z_w \triangleq z_u - z_s$, and compression rate $\Delta \dot{z}_w \triangleq \dot{z}_u - \dot{z}_s$:

### Unified Motion Ratio $MR(s) \triangleq \frac{\mathrm{d}(\Delta z_w)}{\mathrm{d}s}$

1. **`1:1 Direct Bench`:** $\Delta z_w = s,\; MR(s) \equiv 1.0,\; v_s = \Delta \dot{z}_w$.
2. **`In-Frame Fork` ($\theta_{\text{HTA}} = 63.9^\circ$):** By virtual work, vertical wheel travel is $\Delta z_w = s\sin\theta_{\text{HTA}}$ (`170.0 mm` axial stroke = `152.7 mm` vertical travel):
   $$MR_{\text{fork}} \equiv \sin\theta_{\text{HTA}} = 0.89803, \qquad s = \frac{\Delta z_w}{\sin\theta_{\text{HTA}}}, \qquad v_s = \frac{\Delta \dot{z}_w}{\sin\theta_{\text{HTA}}}, \qquad F_{w,\text{susp}} = \frac{F_{\text{shaft}}}{\sin\theta_{\text{HTA}}}$$
   Static axial equilibrium satisfies $F_{\text{shaft}}(s_{\text{sag}}, 0) = m_{s,f} g_0 \sin\theta_{\text{HTA}}$, avoiding the `~24%` sag error of naive non-virtual-work projections.
3. **`In-Frame Rear Linkage` (4-Bar Horst-Link):**
   $$MR_{\text{rear}}(s) = LR(s) \in [2.217,\, 2.805], \qquad s = \Phi_{\text{link}}(\Delta z_w), \qquad v_s = \frac{\Delta \dot{z}_w}{LR(s)}$$

### 2-DOF Quarter-Bike ODE System

With vertical wheel-rate reaction $F_{w,\text{susp}}(s, v_s) = F_{\text{shaft}}(s, v_s) / MR(s)$:
$$m_s \ddot{z}_s = +F_{w,\text{susp}}(s, v_s) - m_s g_0 \big(1 + g_{\text{ext}}(t)\big)$$
$$m_u \ddot{z}_u = -F_{w,\text{susp}}(s, v_s) + F_{\text{tyre}}\big(z_r(t) - z_u,\, \dot{z}_r(t) - \dot{z}_u\big) - m_u g_0$$

At static equilibrium ($g_{\text{ext}} = 0$, zero velocity), $F_{\text{shaft}}(s_{\text{sag}}, 0) = MR(s_{\text{sag}}) \cdot m_s g_0$ and $F_{\text{tyre}} = (m_s + m_u) g_0$.

---

## 5. Adaptive Substepped RK4 Integrator & Solid Backstops

- **Base Step:** Fixed $\Delta t = 0.001\text{ s}$ (`1,000 Hz`).
- **Predictive Substepping:**
  - Base step $\Delta t = 0.001\text{ s}$ (`1,000 Hz`), split into `WALL_SUBSTEPS = 8` ticks. Before **every substep** the stage-1 derivative is used to look ahead over the interval reachable at the current velocity ($s + v_s\Delta t$, $\delta_t + \dot\delta_t\Delta t$, $v_s + \dot v_s\Delta t$), and the substep is the coarsest of (all thresholds `[CALIBRATED ESTIMATE]`):
    - **`8,000 Hz`** if $s$ or $s + v_s\Delta t/4$ lies past a solid backstop ($s > S_{\max}$ or $s < -3\text{ mm}$);
    - **`4,000 Hz`** (`STIFF_SUBSTEPS = 4`) if the reachable interval touches $|\delta_t| < 0.004\text{ m}$ (`STIFF_TYRE_BAND_M`), $s < 0.04\,S_{\max}$ (`STIFF_STROKE_LOW_FRACTION`), $s > 0.78\,S_{\max}$ (`STIFF_STROKE_HIGH_FRACTION`) or $|v_s| < 0.015\text{ m/s}$ (`STIFF_SHAFT_VEL_BAND_MPS`);
    - **`1,000 Hz`** otherwise.
    - Any of these is then halved, to `16,000 Hz` at most, until $|h\lambda| \le 1.8$ for the steepest damping or friction slope in reach ([#158](https://github.com/Sp1kyB/suspension-simulator/issues/158)).
- **Solid Backstops:** A $C^1$ quadratic contact outside `[-3 mm, S_max]` bounds extreme overloads only (see §2.5C of [implementation_plan.md](./plan/implementation_plan.md)). It holds `2.0 m` / `115 kg` drops inside `[-5 mm, S_max + 2 mm]`; stock `75 kg` hits at the default `7.5 m/s` are arrested by the MCU bumper.
- **Safety Guards:** `Number.isFinite` checks on all 4 stage derivatives and velocity clamping to $|v_s| \le 25\text{ m/s}$.

---

## 6. Spring & End-Stop Force Laws

Total shaft force decomposes cleanly as:
$$F_{\text{shaft}}(s, v_s) = F_{\text{spring}}(s) + F_{\text{endstop}}(s, v_s) + F_{\text{damp}}(v_s) + F_{\text{HBO}}(s, v_s) + F_{\text{fric}}(v_s, N_{\text{bush}})$$

### 6.1 EVOL Dual-Chamber Air Spring (Fox 38 & Float X2)

Given gauge pressure $P_{\text{psi}}$, token count $N_{\text{tok}}$, positive piston area $A_{\text{pos}}$, negative annular area $A_{\text{neg}}$, differential area $A_{\text{eff}} = A_{\text{pos}} - A_{\text{neg}}$, base positive volume $V_{\text{pos,base}}$, initial negative volume $V_{\text{neg},0}$, and transfer-port dimple stroke $s_{\text{eq}}$:
$$P_0 = P_{\text{psi}} \cdot 6894.75729 + P_{\text{atm}}, \qquad V_{\text{pos},0} = V_{\text{pos,base}} - N_{\text{tok}} V_{\text{tok}}, \qquad V_{\text{tot},0} = V_{\text{pos},0} + V_{\text{neg},0}$$

Stroke is clamped to $s_g = \text{clamp}(s,\, 0,\, 1.05\,S_{\max})$, with a `1 cc` floor on the chamber volume, to prevent zero-volume singularities without softening the last of the travel ([#165](https://github.com/Sp1kyB/suspension-simulator/issues/165)). Static sag is solved **isothermally** ($\gamma_{\text{static}} = 1.0$, matching real thermal equilibration when mounting the bike); dynamic cycling integrates **polytropically** ($\gamma_{\text{dyn}} = 1.30$):

- **Transfer-Port Equalization Zone ($0 \le s_g \le s_{\text{eq}}$):**
  $$P_{\text{pos}}(s_g) = P_{\text{neg}}(s_g) = P_0 \left(\frac{V_{\text{tot},0}}{V_{\text{tot},0} - A_{\text{eff}} s_g}\right)^{\!\gamma}$$
- **Isolated Compression Zone ($s_g > s_{\text{eq}}$):** With $P_{\text{eq}} = P_0 \left(\frac{V_{\text{tot},0}}{V_{\text{tot},0} - A_{\text{eff}} s_{\text{eq}}}\right)^{\!\gamma}$:
  $$P_{\text{pos}}(s_g) = P_{\text{eq}} \left(\frac{V_{\text{pos},0} - A_{\text{pos}} s_{\text{eq}}}{V_{\text{pos},0} - A_{\text{pos}} s_g}\right)^{\!\gamma}, \qquad P_{\text{neg}}(s_g) = P_{\text{eq}} \left(\frac{V_{\text{neg},0} + A_{\text{neg}} s_{\text{eq}}}{V_{\text{neg},0} + A_{\text{neg}} s_g}\right)^{\!\gamma}$$
- **Dynamic Charge Anchored at Static Sag:** The equations here describe gas settled at top-out. A run instead starts with gas settled at the isothermal static sag stroke $s_{\text{sag}}$, so each sealed chamber's polytropic constant is fixed there:
  $$P_j(s_g) = P_j^{\gamma=1}(s_{\text{sag}}) \left(\frac{V_j(s_{\text{sag}})}{V_j(s_g)}\right)^{\!\gamma_{\text{dyn}}}, \qquad j \in \{\text{pos}, \text{neg}\}$$
  Dynamic and static forces are then identical at $s_{\text{sag}}$: runs start in equilibrium and settle back to the displayed sag. Extending past the port mixes both chambers at constant internal energy, $P_{\text{mix}} = (P_{\text{pos}} V_{\text{pos}} + P_{\text{neg}} V_{\text{neg}}) / V_{\text{tot}}$ at $s_{\text{eq}}$. If $s_{\text{sag}} \le s_{\text{eq}}$, the common port pressure is anchored instead. The force remains a single-valued function of stroke; re-charging of the chambers on each port crossing is not modelled.
- **Dynamic Port Continuity:** A sag-anchored dynamic charge reaches $s_{\text{eq}}$ with the sealed branch below the port-open branch (up to tens of newtons). With $\Delta F = F_{\text{open}}(s_{\text{eq}}) - F_{\text{sealed}}(s_{\text{eq}})$, the sealed branch gains $\Delta F \big(1 - \text{smoothstep}\frac{s - s_{\text{eq}}}{s_{\text{sag}} - s_{\text{eq}}}\big)$ for $s < s_{\text{sag}}$ `[CALIBRATED ESTIMATE]`. The branches meet at the port; top-out force, sag force and the law beyond sag are unchanged, and only the dynamic force between the port and sag is raised. If $s_{\text{sag}}$ lies inside the blend, the whole curve is shifted (under `1 N`) so the anchor force still equals the isothermal one.
- **Net Axial Air Force** (smoothed by a one-sided cubic `smoothstep` over $[s_{\text{eq}},\, s_{\text{eq}} + 1\text{ mm}]$ `[CALIBRATED ESTIMATE]`, so $dF/ds > 0$ and stiffness is $C^1$):
  $$F_{\text{air}}(s) = P_{\text{pos}}(s_g)\,A_{\text{pos}} - P_{\text{neg}}(s_g)\,A_{\text{neg}} - P_{\text{atm}}\,A_{\text{eff}}$$

*(Exact analytic air-spring potential energy tails are implemented for mechanical energy-decay diagnostics in Gate 1.)*

### 6.2 Linear Steel Coil + Preload (RockShox Super Deluxe Coil RC2T)

With OEM rate $k_{\text{coil}}$ (`300–650 lbs/in` in `50 lb/in` steps) and preload turns $N_{\text{turns}} \in [2.0, 5.0]$ (`1.0 mm/turn` $\implies x_{\text{pre}} = N_{\text{turns}} \times 10^{-3}\text{ m}$):
$$F_{\text{coil}}(s) = k_{\text{coil}} \cdot \max(0,\, s + x_{\text{pre}}) + F_{\text{gas}}$$

The nitrogen in the damper reservoir pushes the shaft out with a constant force (`200 PSI` gauge `[VERIFIED OEM]`, `12.7 mm` shaft $d_{\text{shaft}}$, [#162](https://github.com/Sp1kyB/suspension-simulator/issues/162)):
$$F_{\text{gas}} = P_{\text{res}} \cdot \tfrac{\pi}{4} d_{\text{shaft}}^2 \approx 175\text{ N}$$
It acts on the shaft, not the coil, so it stays outside the $\max(0, \cdot)$ and still pushes at $s \le 0$. The small rise as the shaft enters the reservoir is left out, because the reservoir volume is not published.

### 6.3 Progressive MCU Top-Out & Bottom-Out Elastomers

$$F_{\text{bo}}(s, v_s) = \begin{cases} \max\!\big(0,\; k_{\text{bo}}(s - S_{\text{bo}})^2 + c_{\text{bo}}(s - S_{\text{bo}})\max(0, v_s)\big) & \text{if } s > S_{\text{bo}} \\ 0 & \text{otherwise} \end{cases}$$
$$F_{\text{to}}(s, v_s) = \begin{cases} -\max\!\big(0,\; k_{\text{to}}(-s)^2 + c_{\text{to}}(-s)\max(0, -v_s)\big) & \text{if } s < 0 \\ 0 & \text{otherwise} \end{cases}$$
$$F_{\text{endstop}}(s, v_s) = F_{\text{bo}}(s, v_s) + F_{\text{to}}(s, v_s)$$

---

## 7. Damping, RC2T HBO & Friction Models

### 7.1 Zero-Anchored Dual-Slope Damping
The force is $C^\infty$ on each side of $v_s = 0$ and $C^0$ at $v_s = 0$, where compression and rebound slopes differ.

Using smooth ramp $r_\delta(x) \triangleq \frac{1}{2}(x + \sqrt{x^2 + \delta^2})$ and zero-anchored knee $\tilde{h}_\delta(v, v_k) \triangleq r_\delta(v - v_k) - r_\delta(-v_k)$ ($\delta_v = 0.035\text{ m/s}$ fork, $0.015\text{ m/s}$ rear shock), $\tilde{h}_\delta(0, v_k) \equiv 0$ ensures zero origin jump ($F_{\text{damp}}(0^+) = F_{\text{damp}}(0^-) = 0$):

- **Compression ($v_s \ge 0$):**
  $$F_{\text{damp}}(v_s) = c_{\text{LSC}}\,v_s + (c_{\text{HSC,eff}} - c_{\text{LSC}})\,\tilde{h}_{\delta_v}(v_s,\, v_{\text{knee},c})$$
- **Rebound ($v_s < 0$, $u = -v_s > 0$):**
  $$F_{\text{damp}}(-u) = -\Big[c_{\text{LSR}}\,u + (c_{\text{HSR}} - c_{\text{LSR}})\,\tilde{h}_{\delta_v}(u,\, v_{\text{knee},r})\Big]$$

**Click Interpolation & Bleed Cross-Talk:** For normalised firmness $\alpha \triangleq 1 - n_{\text{out}} / N_{\max} \in [0, 1]$ (RC2T detents $d \in \{-2..+2\}$ map via $n_{\text{out}} = 2 - d$, $N_{\max} = 4$):
$$c(\alpha) = c_{\text{open}} + (c_{\text{closed}} - c_{\text{open}})\,\alpha^{p}, \qquad p = \frac{\ln\!\big[(c_{\text{base}} - c_{\text{open}}) / (c_{\text{closed}} - c_{\text{open}})\big]}{\ln \alpha_{\text{base}}}, \qquad v_{\text{knee}}(\alpha) = v_{\text{knee,open}} + (v_{\text{knee,closed}} - v_{\text{knee,open}})\,\alpha$$
The exponent $p$ is derived per channel, with $\alpha_{\text{base}}$ the firmness of the base click setting, so every adjuster passes exactly through its calibrated open, base and closed values.
$$c_{\text{HSC,eff}}(\alpha_{\text{HSC}}, \alpha_{\text{LSC}}) = c_{\text{HSC}}(\alpha_{\text{HSC}}) \cdot \big(1 + \kappa_{\text{ct}}\,\alpha_{\text{LSC}}\big)$$

Cross-talk $\kappa_{\text{ct}}$ captures real hydraulic architecture differences: `0.18` (Fox 38 GRIP2 20 mm VVC), `0.05` (Fox 38 GRIP X2 24 mm 23-shim base valve), and `0.03` (twin-tube Float X2 / decoupled RC2T). RC2T HSR is fixed to a factory internal shim (`1650 N·s/m`, $v_k = 0.105\text{ m/s}$, post-`#138`).

### 7.2 RockShox RC2T 5-Position Hydraulic Bottom Out (HBO)

Active exclusively on Super Deluxe Coil RC2T during compression ($v_s > 0$) in the final `20%` of stroke ($s > S_{\text{HBO}} = 0.80\,S_{\max} = 0.052\text{ m}$, needle cup depth $L_{\text{HBO}} = 0.013\text{ m}$):
$$F_{\text{HBO}}(s, v_s) = \begin{cases} c_{\text{HBO2}}(p_{\text{HBO}}) \left(\dfrac{s - S_{\text{HBO}}}{L_{\text{HBO}}}\right)^{\!2} v_s |v_s| & \text{if } s > S_{\text{HBO}} \text{ and } v_s > 0 \\ 0 & \text{otherwise} \end{cases}$$
where $p_{\text{HBO}} \in \{1..5\}$ selects $c_{\text{HBO2}} \in \{2000,\, 80000,\, 400000,\, 1200000,\, 3500000\}\text{ N}\cdot\text{s}^2/\text{m}^2$ `[CALIBRATED ESTIMATE]` ([#159](https://github.com/Sp1kyB/suspension-simulator/issues/159)). Oil forced past the needle is turbulent, so the force follows $v|v|$ and not $v$.

### 7.3 Stribeck Seal Stiction & Fork PTFE Bushing Drag

With $v_{\text{fric}} = 0.003\text{ m/s}$ and Stribeck decay speed $v_{\text{brk}} = 0.012\text{ m/s}$:
$$F_{\text{fric}}(v_s, N_{\text{bush}}) = \Big[F_{\text{seal,dyn}} + (F_{\text{stiction}} - F_{\text{seal,dyn}}) e^{-(v_s / v_{\text{brk}})^2} + \mu_b N_{\text{bush}}\Big] \tanh\!\left(\frac{v_s}{v_{\text{fric}}}\right)$$
where $N_{\text{bush}} = 0$ for rear shocks and the 1:1 bench. For the Fox 38 in frame ($\mu_b = 0.05$) the load acts below both bushings, so they react it as a cantilever ([#96](https://github.com/Sp1kyB/suspension-simulator/issues/96)). With $X$ the horizontal ground force (+ forward), $R_w$ the front wheel radius, overhang $a = 0.24\text{ m}$ (axle to lower bushing, the same at every stroke because both bushings sit in the lowers of a right-side-up fork, [#160](https://github.com/Sp1kyB/suspension-simulator/issues/160)) and spacing $b = 0.14\text{ m}$, all `[CALIBRATED ESTIMATE]`:
$$F_\perp = F_{\text{tyre}}\cos\theta_{\text{HTA}} + X\sin\theta_{\text{HTA}}, \qquad R_{\text{up}} = \frac{F_\perp\,a + X R_w}{b}, \qquad N_{\text{bush}} = |R_{\text{up}}| + |F_\perp + R_{\text{up}}|$$
With $X = 0$ this is $|F_\perp|(1 + 2a/b)$: about `35 N` of drag at rest. The regularisation speed stays at $v_{\text{fric}}$ whatever the load ([#158](https://github.com/Sp1kyB/suspension-simulator/issues/158)); the eigenvalue guard shortens the step for the steep slope this gives.

---

## 8. Unilateral Tyre Contact & External G-Load Channel

With tyre compression $\delta_t \triangleq z_r(t) - z_u(t)$, rate $\dot{\delta}_t \triangleq \dot{z}_r(t) - \dot{z}_u(t)$, and softplus smoothing $\epsilon_t = 0.25\text{ mm}$:
$$\delta_{\text{eff}}(\delta_t) = \epsilon_t \ln\!\left(1 + \exp\!\left(\frac{\delta_t}{\epsilon_t}\right)\right)$$
$$F_{\text{tyre}}(\delta_t, \dot{\delta}_t) = \begin{cases} 0 & \text{if } \delta_t \le -4\epsilon_t \\ \max\!\Big(0,\; k_t \,\delta_{\text{eff}}(\delta_t) + c_t \,\sigma\!\left(\frac{\delta_t}{\epsilon_t}\right) \dot{\delta}_t \Big) & \text{otherwise} \end{cases}$$

This guarantees true zero-force airborne flight ($F_{\text{tyre}} = 0$ for $\delta_t \le -4\epsilon_t$), zero downward adhesive suction on rebound liftoff, and $C^1$-smooth contact onset. Alongside terrain elevation $z_r(d)$, an auxiliary vertical G-load channel $g_{\text{ext}}(t)$ drives centrifugal cornering loads. In the single-end model it also stands in for braking; the full bike brakes at the contact patches instead (below). A `smoothstep` fade over $-4\epsilon_t < \delta_t < -2\epsilon_t$ `[CALIBRATED ESTIMATE]` removes any force step at the cutoff.

### Step Impact & Leaning Fork (Full Bike)

**Step impact and leaning fork (full bike, `F-06` and `F-08`, [#168](https://github.com/Sp1kyB/suspension-simulator/issues/168)):** on ground of slope $m$ the tyre is squeezed along the path's normal. Its vertical part is $F_{\text{tyre}}$ and it pushes the axle with $-m F_{\text{tyre}}$ (+ forward), which adds $-m F_{\text{tyre}}\,x'_{\text{axle}}$ of suspension compression. In frame, the fork's angle is $H = \theta_{\text{HTA}} - \theta_b$, so $\theta_{\text{HTA}}$ in the fork's motion ratio, bushing load and $\sigma$ becomes $H$, and diving shortens the wheelbase. The lean eases to a stop beyond `25°` nose-up and `45°` nose-down `[CALIBRATED ESTIMATE]`, which only happens in the air. The single-end model has neither.

### Braking & Chain Forces at the Contact Patches (Full Bike)

Each tyre can also push along the ground with a force $X_i$ (+ forward), limited by grip and so zero in the air. With $\sigma_i = \mathrm{d}x_{\text{patch},i} / \mathrm{d}\Delta z_{w,i}$, how far the contact patch moves forward per metre of wheel compression, virtual work gives a compression force $X_i \sigma_i$ beside the spring's, and the pitch moment is the whole weight transfer, counted once:
$$F_{w,i} = \frac{F_{\text{shaft},i}}{MR_i} - X_i \sigma_i, \qquad M_{\text{nose-up}} = H \sum_i X_i, \qquad |X_i| \le \mu F_{\text{tyre},i}$$

- **Fork:** $\sigma_f = -\cot\theta_{\text{HTA}}$. `350 N` of front braking pushes `154 N` along the fork.
- **Rear brake:** the caliper is on the seatstay, so $\sigma_{\text{brake}} = x'_{\text{axle}} + R_w \theta'_{\text{ss}}$. Anti-rise is $-\sigma L_{\text{wb}} / H$: `33%` at 30% sag.
- **Chain:** the wheel turns with the taut upper chain run, $\sigma_{\text{drive}} = x'_{\text{axle}} + R_w (\mathbf{v}_{\text{axle}} \cdot \hat{\mathbf{u}}_{\text{chain}}) / r_{\text{cog}}$. Anti-squat with 32/21 gearing is `105%` at 30% sag and `15%` at full travel (29er); `77%` and `8%` on the mullet.
- **Where it applies:** Braking Bumps asks for `0.3 g`, 65% at the front. No course is pedalled, so chain force acts only through the solver's `pedalling` option.
- **Not modelled:** the rider holds their posture, so their inertia goes straight to the frame; speed stays constant, as if gravity on a descent balanced the brakes; wheel inertia in the linkage terms (under 6 N).

---

## 9. Closed-Loop 4-Bar Horst-Link Kinematics

Coordinates are in **millimetres relative to the Bottom Bracket `BB = (0.0, 0.0)`** (`+X` forward, `+Y` upward), unloaded ($s = 0.000\text{ mm}$):

| Pivot ID | Role | Coordinates `(X, Y)` [mm] | Mobility |
| :--- | :--- | :--- | :--- |
| `P_BB` | Bottom Bracket Datum | `(0.0, 0.0)` | Fixed |
| `P_main` | Main Chainstay Pivot | `(-55.0, +62.0)` | Fixed |
| `P_rf` | Rocker–Frame Pivot | `(-75.0, +279.7)` | Fixed |
| `P_sl` | Lower Shock Eyelet Mount | `(-13.4342, +103.0305)` | Fixed |
| `P_horst0` | Horst Pivot ($s=0$) | `(-426.0, +14.0)` | Orbits `P_main` ($L_{\text{cs}} = 374.0922\text{ mm}$) |
| `P_axle0` | Rear Axle ($s=0$) | `29er`: `(-440.0, +28.0)` · `mullet`: `(-435.0, +9.0)` | Rigid on Seatstay (`AX_U`, `AX_N` derived at init) |
| `P_rss0` | Rocker–Seatstay Pivot ($s=0$) | `(-210.0, +269.2)` | Rocker ($L_{\text{rf,rss}} = 135.4077\text{ mm}$) / Seatstay ($L_{\text{ss}} = 334.3397\text{ mm}$) |
| `P_su0` | Upper Shock Eyelet ($s=0$) | `(-27.5, +332.6)` | Rocker ($L_{\text{rf,su}} = 71.0958\text{ mm}$, $E_0 = 230.0000\text{ mm}$) |

- **Analytical Solution:** Sweeps rocker angle $\Delta\theta_r \in [-1.02\text{ rad},\, 0]$ clockwise around `P_rf`, computes `P_horst` via exact 2D circle–circle intersection of $(\mathbf{P}_{\text{main}}, L_{\text{cs}})$ and $(\mathbf{P}_{\text{rss}}, L_{\text{ss}})$, reconstructs `P_axle` from seatstay unit vectors, and tabulates **512 cubic-Hermite nodes** mapping $\Delta z_w \leftrightarrow (s, LR(s), \Delta\theta_r, \text{pivots})$.
- **Verified `29er` Performance (`mullet` derived identically):**
  - `s = 0.00 mm` (`0%`): `E = 230.000 mm`, `Δz_w = 0.00 mm`, **`LR = 2.805:1`**
  - `s = 19.50 mm` (`30%` sag): `E = 210.500 mm`, `Δz_w = 52.91 mm`, **`LR = 2.608:1`**
  - `s = 32.50 mm` (`50%`): `E = 197.500 mm`, `Δz_w = 85.89 mm`, **`LR = 2.467:1`**
  - `s = 52.00 mm` (`80%` HBO onset): `E = 178.000 mm`, `Δz_w = 132.22 mm`, **`LR = 2.294:1`**
  - `s = 65.00 mm` (`100%`): `E = 165.000 mm`, `Δz_w = 161.50 mm`, **`LR = 2.217:1`**
  - Maximum pin-to-pin length drift across `0–100%`: **`2.3 × 10⁻¹³ mm`** (Gate 3b limit: `< 1e-6 mm`).

---

## 10. Trail Scenarios & Diagnostic KPIs

Terrain profiles $z_r(d)$ run at rider forward speed $v_{\text{rider}} \in [2.0, 15.0]\text{ m/s}$ (default `7.5 m/s`) as the path a rigid wheel follows over the ground $z_g$, $z_r(d) = \max_x [z_g(d+x) + \sqrt{R_w^2 - x^2} - R_w]$, with the wheel radius of each end and a `20 mm` tread average `[CALIBRATED ESTIMATE]`. Drops are read directly, since the wheel is airborne at the lip:

| Scenario | Primary Tuning Target | Input Profile |
| :--- | :--- | :--- |
| **Braking Bumps / Stutter Chatter** | LSR packing & small-bump traction | 18 rectified half-sine bumps ($\lambda = 0.55\text{ m}$, $H = 0.042\text{ m}$; the wheel's path is `31 mm` high), braking at the contact patches (`0.3 g` asked for, §8); the single-end model uses $g_{\text{ext}}$ `+0.25 g` F / `-0.15 g` R |
| **Square-Edge Rock / Root Hits** | HSC spike absorption vs. harshness | 3 vertical steps (`0.055`, `0.085`, `0.115 m`) with a `0.8 m` ramp down; the wheel starts to climb $\sqrt{2 R_w h - h^2}$ before each (`0.195–0.269 m`) |
| **Big Drop / Flat Landing** | Tokens, bottom-out, HBO & pogo | `1.35 m` takeoff shelf dropping to `z_r = 0` (airborne top-out + `~5.15 m/s` landing) |
| **Berms / G-Outs** | Mid-stroke support & LSC platform | Smooth rollers ($\lambda = 8.0\text{ m}$, $H = 0.25\text{ m}$) + two `+1.35 g` cornering bell pulses over `9.0–19.5 m` and `33.0–43.5 m` (`1.4 s` each at `7.5 m/s`) |
| **Mixed Enduro Trail Run (`12 s`)** | Full-spectrum benchmark | Chatter (`1–3.5 s`) → `1.2 g` Berm (`4–5.8 s`) → Square-Edge Roots (`6.3–8.5 s`) → `1.2 m` Drop (`9–12 s`), laid out in distance (times at `7.5 m/s`) on a flat `1.2 m` deck |
| **Rock Garden** | HSC & rebound recovery on uneven hits | 20 half-ellipse rocks, `40–95 mm` high, `0.45–0.95 m` apart, over `4.3–18 m` |
| **Sloped Drop / Downhill Landing** | Landing on a slope, against Big Drop | `1.0 m` step onto a shelf, a `25%` slope over `7–10 m` and a `2 m` run-out; `2.0 m` in all |
| **Jump Line / Tabletops** | LSC support, pop & landing control | Three tabletops, `0.61 / 0.68 / 0.75 m` high, with curved `3.4 m` kickers and easing down slopes; `9 m/s` at most |

**KPI Definitions:**
1. **Static Sag (`mm` & `%`):** Isothermal ($\gamma = 1.0$) equilibrium root $s_{\text{sag}}$; $\text{Sag}_{\%} = 100 \cdot s_{\text{sag}} / S_{\max}$.
2. **Peak Travel Used (`%`):** $100 \cdot \max_t s(t) / S_{\max}$.
3. **Bottom-Out Count:** Hysteresis-debounced excursions crossing $s(t) \ge 0.98\,S_{\max}$ (re-arms below $0.90\,S_{\max}$), counted at every integration substep, like peak travel and peak tyre force ([#166](https://github.com/Sp1kyB/suspension-simulator/issues/166)).
4. **Packing Indicator (`%` stroke):** $I_{\text{pack}} = \frac{1}{|\mathcal{W}_{\text{hit}}|} \int_{\mathcal{W}_{\text{hit}}} \frac{s(t) - s_{\text{sag}}}{S_{\max}} \cdot 100\,\mathrm{d}t$.
5. **Chassis Harshness (`Peak g` & `RMS g`):** $a_{\text{peak},g} = \max_t |\ddot{z}_s(t)|/g_0$ and $a_{\text{RMS},g} = \sqrt{\frac{1}{T}\int_0^T (\ddot{z}_s(t)/g_0)^2\,\mathrm{d}t}$, accumulated at every integration substep. A full-bike run shows the rider's g on the card instead, because the light frame sees short spikes of tens of g at the axles.

---

## 11. OEM & `[CALIBRATED ESTIMATE]` Parameter Reference

Full source citations and rationale for every empirical constant are maintained in [DECISIONS_AND_RISKS.md §3](./DECISIONS_AND_RISKS.md#3-calibrated-estimate-parameter-ledger).

### Global Chassis, Mass & Tyre Constants

| Parameter | `29er` (Default) | `mullet` (MX) | Status |
| :--- | :--- | :--- | :--- |
| Head-Tube Angle $\theta_{\text{HTA}}$ | `63.9°` | `63.9°` | `[CALIBRATED ESTIMATE]` (generic Size L enduro class, `#90`) |
| Wheelbase / Chainstay / BB Drop | `1266` / `440` / `28 mm` | `1269` / `435` offset / `344 mm` BB height | `[CALIBRATED ESTIMATE]` (`#90`) |
| Wheel Rolling Radius ($R_{w,f} / R_{w,r}$) | `0.372 / 0.372 m` | `0.372 / 0.353 m` | `29er` `[VERIFIED]`; `mullet` `R_{w,r}` `[CALIBRATED ESTIMATE]` |
| Bike Mass / Default Rider (+ Gear) | `15.5 kg` / `75.0 (+3.5) kg` | `15.35 kg` / `75.0 (+3.5) kg` | `29er` `[VERIFIED]`; `mullet` `-0.15 kg` `[CALIBRATED ESTIMATE]` |
| Static Weight Split (F / R) | `39.0% / 61.0%` | `39.0% / 61.0%` | `[CALIBRATED ESTIMATE]` |
| Unsprung Mass ($m_{u,f} / m_{u,r}$) | `3.85 / 5.35 kg` | `3.85 / 5.20 kg` | `29er` `[VERIFIED]`; `mullet` `m_{u,r}` `[CALIBRATED ESTIMATE]` |
| Tyre Stiffness ($k_{t,f} / k_{t,r}$) | `85,000 / 95,000 N/m` | `85,000 / 95,000 N/m` | `[CALIBRATED ESTIMATE]` (`T-08`; lab literature `~20–60 N/mm` linear progressive) |
| Tyre Damping ($c_{t,f} / c_{t,r}$) | `165 / 195 N·s/m` | `165 / 195 N·s/m` | `[CALIBRATED ESTIMATE]` (COR ≈ `0.65`) |

### Suspension Hardware & Calibrated Damper Envelopes

| Parameter | Fox 38 GRIP2 | Fox 38 GRIP X2 | Fox Float X2 (230×65) | RS Super Deluxe RC2T | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| Stroke $S_{\max}$ | `170.0 mm` | `170.0 mm` | `65.0 mm` | `65.0 mm` | `[VERIFIED OEM]` |
| Spring Range (Base @ 75kg) | `50–140 PSI` (`89`) | `50–140 PSI` (`89`) | `100–300 PSI` (`185`) | `300–650 lb/in` (`350`) | `[VERIFIED OEM]`; X2 `185 PSI` `[CALIBRATED ESTIMATE]` |
| Tokens / Preload (Stock) | `0–5 × 10 cc` (`2`) | `0–5 × 10 cc` (`2`) | `0–4 × 4.097 cc` (`1`) | `2.0–5.0 turns` (`2.0`) | `[VERIFIED OEM]` |
| $A_{\text{pos}}$ / $A_{\text{neg}}$ (`mm²`) | `746.78 / 668.24` | `746.78 / 668.24` | `1297.17 / 845.00` | N/A | Fox 38 `[VERIFIED OEM]`; X2 $A_{\text{neg}}$ `[CALIBRATED ESTIMATE]` |
| $V_{\text{pos,base}} / V_{\text{neg},0}$ / $s_{\text{eq}}$ | `195 / 40 cc` / `3.0 mm` | `195 / 40 cc` / `3.0 mm` | `113 / 42 cc` / `2.5 mm` | N/A | `[CALIBRATED ESTIMATE]` |
| Dynamic Air Exponent $\gamma_{\text{dyn}}$ | `1.30` | `1.30` | `1.30` | N/A | `[CALIBRATED ESTIMATE]` |
| Reservoir Gas Pressure / Shaft | N/A | N/A | N/A | `200 PSI` / `12.7 mm` (`175 N`) | RockShox service manual, as read in the `v2.2.6` audit |
| Static Sag @ 75 kg, stock (`29er`) | `20.0%` (`34.0 mm`) | `20.0%` (`34.0 mm`) | `29.6%` (`19.2 mm`) | `27.8%` (`18.1 mm`) | Computed |
| Clicks HSC / LSC / HSR / LSR | `8 / 16 / 8 / 16` | `8 / 18 / 8 / 16` | `8 / 16 / 8 / 16` | `5-pos / 5-pos / Fixed / 20` | `[VERIFIED OEM]`; X2 `16` LSC/LSR reported by reviews, Fox states no total |
| $c_{\text{LSC}}$ `[Open→Base→Closed]` | `220→400→780` | `180→440→920` | `1900→3100→10000` | `2200→3400→5400` | `[CALIBRATED ESTIMATE]` (N·s/m) |
| $c_{\text{HSC}}$ `[Open→Base→Closed]` | `140→230→420` | `125→285→540` | `850→1450→2800` | `800→1250→2200` | `[CALIBRATED ESTIMATE]` (N·s/m) |
| $c_{\text{LSR}}$ `[Open→Base→Closed]` | `384→704→1280` | `368→736→1320` | `3800→6800→12500` | `3600→7000→13000` | `[CALIBRATED ESTIMATE]` (N·s/m) |
| $c_{\text{HSR}}$ `[Open→Base→Closed]` | `168→280→490` | `161→266→504` | `1030→1050→1800` | **Fixed:** `1650` | `[CALIBRATED ESTIMATE]` (N·s/m) |
| Cross-Talk $\kappa_{\text{ct}}$ / HBO | `0.18` / — | `0.05` / — | `0.03` / — | `0.03` / `2000..3500000` N·s²/m² | `[CALIBRATED ESTIMATE]` |
| Seal Breakaway / Dynamic | `26 N / 16 N` | `26 N / 16 N` | `28 N / 18 N` | `16 N / 11 N` | `[CALIBRATED ESTIMATE]` |
| Bottom-Out MCU ($S_{\text{bo}}, k_{\text{bo}}, c_{\text{bo}}$) | `156 mm`, `1e7`, `2e4` | `156 mm`, `1e7`, `2e4` | `56 mm`, `1.3e8`, `2e5` | `54 mm`, `1.3e8`, `2e5` | `[CALIBRATED ESTIMATE]` |
| Top-Out MCU ($k_{\text{to}}, c_{\text{to}}$) | `6.25e7`, `5e4` | `6.25e7`, `5e4` | `1.5e8`, `1.2e5` | `1.5e8`, `1.2e5` | `[CALIBRATED ESTIMATE]` |
