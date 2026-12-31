# Development Plan, Architecture & Roadmap

> **Scope:** Product goals, confirmed technical/UX constraints, zero-commit 60 fps architecture, verified tech stack, M1–M6 roadmap status, and post-MVP extensions.
> **Companion Docs:** [README.md](../../README.md) · [PHYSICS-SYSTEM.md](../PHYSICS-SYSTEM.md) · [Plan.md](../plan/Plan.md) · [implementation_plan.md](../plan/implementation_plan.md) · [DECISIONS_AND_RISKS.md](../DECISIONS_AND_RISKS.md) · [VERSIONING.md](../VERSIONING.md) · [TASKS.md](../../agent/TASKS.md)

---

## 1. Product Goals & Confirmed Decisions

The simulator demonstrates the real-world interdependencies between **air pressure (PSI) / coil spring rate, volume tokens, LSC/HSC, LSR/HSR, and RC2T HBO** across realistic trail scenarios with immediate visual and analytical feedback.

| Area | Confirmed Decision | Rationale |
| :--- | :--- | :--- |
| **Target Platform** | Desktop-first engineering dashboard (`≥1280×800`) | High-density telemetry + 3D viewport requires desktop width; mobile/tablet layouts out of scope. |
| **3D Asset Strategy** | Procedural Three.js geometry (zero `.glb`/CAD assets) | Parametric stanchion/body telescoping, `InstancedMesh` tokens, and shader/buffer-deformed helical coils eliminate rigging brittleness. |
| **Charting Engine** | `uPlot` (`^1.6.31`) + transparent 60 fps overlay `<canvas>` | Locked per-platform physical domains; static base canvas redraws only on parameter change while overlay draws moving dots in `< 0.15 ms`. |
| **State & Zero-Commit Pipeline** | Zustand v5 (config only) + non-React `PlaybackController` | Guarantees `0` React commits during steady `60 fps` playback and `dt_wall <= 50 ms` tab-switch resilience. |
| **Units & Wheel Setups** | Standard MTB mixed units (`mm`, `PSI`, `lbs/in`, `kg`/`lbs`) + `[29er \| Mullet]` toggle | Matches OEM tuning manuals and enables direct A/B ghost comparisons of `29" / 29"` vs. `29" / 27.5"`. |

---

## 2. Zero-Commit 60 fps Architecture

```mermaid
flowchart LR
  subgraph ReactUI["React 19 + Zustand v5 (Low-Frequency Config ONLY)"]
    Controls["Tuning Dials / Mode / Scenario"] --> Store["useSimConfigStore"]
    Store --> KPICards["5 KPI Telemetry Cards (A/B Deltas)"]
  end

  subgraph Worker["Dedicated Physics Web Worker (1000–8000 Hz RK4)"]
    Solver["Deterministic Trail Solver (~0.1-0.2 s)"]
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
  LiveLoop -->|"60 Hz Delta Packet"| Slab
  RAF -->|"O(1) Lerp"| Slab
  RAF -->|"Direct Matrix / Uniform Mutation"| ThreeRig
  RAF -->|"Canvas 2D Overlay (<0.15 ms)"| Canvas
```

- **Decoupled Viewport vs. Mechanical Rig (`ADR-02`):** Toggling between **Full Bike** and **Isolated Component** 3D views keeps `In-Frame Kinematics` active during Trail Runs and Drop Tests (preventing rear-shock static sag from collapsing under `1:1` leverage and preserving pinned A/B ghost traces). **Live Dyno Shaker** automatically engages `1:1 Direct Bench` (with an optional `In-Frame | 1:1 Bench` override pill in Isolated view). Travel and Static Sag always reference component shaft stroke $s / S_{\max}$.
- **No React Re-Renders on Playback:** Scrubber, viewport HUD, and Live telemetry readouts update via DOM refs inside `playbackController.subscribeFrame`, while chart overlays mutate `<canvas>` directly.

---

## 3. Verified Tech Stack

Version ranges are chosen to avoid React 19 / R3F v9 / Zustand v5 peer-dependency conflicts:

| Package | Version | Role |
| :--- | :--- | :--- |
| `react` / `react-dom` | `^19.0.0` | UI shell, tuning sidebar, and KPI readout cards |
| `three` / `@types/three` | `^0.172.0` | Procedural 3D geometry & imperative transforms |
| `@react-three/fiber` | `^9.0.0` | React 19 compatible WebGL reconciler |
| `@react-three/drei` | `^10.0.0` | Camera, lighting, and `OrbitControls` helpers |
| `uplot` | `^1.6.31` | Fast Canvas 2D charting (built-in `.d.ts` — do **not** install `@types/uplot`) |
| `zustand` | `^5.0.0` | Low-frequency config store (`useShallow`) |
| `vite` / `@vitejs/plugin-react` | `^6.0.0` / `^4.3.0` | Native ES-module Web Worker bundling & HMR |
| `typescript` | `^5.7.0` | Strict typing (`strict: true`, `noUncheckedIndexedAccess: true`) |
| `vitest` | `^5.1.2` | Headless deterministic physics, kinematics & React profiler tests (needs Node `22.12+`) |
| `@playwright/test` | `1.63.0` | Browser smoke tests against the production build |
| `eslint` / `typescript-eslint` | `10.17.0` / `8.79.0` | Linting (`npm run lint`) |

---

## 4. Roadmap & Milestones (M1–M6 Complete, M7 Planned)

| Milestone | Scope | Status | Tasks |
| :--- | :--- | :--- | :--- |
| **M1 — Foundation & Frozen Contracts** | Vite 6 / React 19 / TS 5.7 scaffold & frozen `src/types/**` contracts | **Done** (`2/2`) | `M1-01`–`M1-02` |
| **M2 — Headless 2-DOF Physics & Gate 1** | OEM specs, 4-bar Horst-link solver, EVOL/coil/HBO/damper/tyre laws, 5 scenarios, KPIs, RK4 solver & **Gate 1** | **Done** (`7/7`) | `M2-01`–`M2-07` |
| **M3 — Worker, Charts & Dashboard UI** | ES-module Web Worker, `PlaybackController`, Zustand v5 store, 3× `uPlot` + overlay charts & `≥1280×800` UI | **Done** (`4/4`) | `M3-01`–`M3-04` |
| **M4 — Procedural 3D & Full-Bike Rig** | Isolated Fox 38 / Float X2 / Super Deluxe Coil rigs + articulated 4-bar Enduro bike & `useFrame` sync | **Done** (`2/2`) | `M4-01`–`M4-02` |
| **M5 — Integration, Live Mode & Release** | End-to-end Trail/Live/A-B wiring, **Gate 2** (`0`-commit 300-frame profiler test), bundle & `< 4 ms` frame audit | **Done** (`3/3`) | `M5-01`–`M5-03` |
| **M6 — Full-Bike Solver, Rider & Terrain Floor** | Both ends always simulated, rider on legs and arms, floor matching the terrain graph, **Gate 4** | **Done** (`9/9`; solve time target not met on the test machine) | `M6-01`–`M6-09` |
| **M7 — Hybrid CAD Rigs & Dual Linkage Toggle** | Draco `.glb` suspension & bike skins with procedural fallbacks, `[4-Bar Horst \| 6-Bar Enduro]` toggle ([plan](../plan/hybrid-cad-rigs-and-linkage.md)), **Gate 5** | **Partly built**, behind experimental switches; see the [actions list](../../agent/TASKS.md) | `M7-01`–`M7-03` |

Remaining non-bug work is in [agent/TASKS.md](../../agent/TASKS.md), bugs are in [GitHub Issues](https://github.com/Sp1kyB/suspension-simulator/issues), and what is verified today is in the [README](../../README.md#verification-status).

---

## 5. Post-MVP Extensions

1. **Coupled Half-Bike Solver:** Built as Milestone 6, extended to 6-DOF with a rider model and a terrain floor ([#88](https://github.com/Sp1kyB/suspension-simulator/issues/88), [#89](https://github.com/Sp1kyB/suspension-simulator/issues/89)).
2. **X-Ray / Cutaway Shader View:** Procedural rigs in `M4-01` are structured cutaway-ready internally (air piston & `InstancedMesh` token stack hierarchy); adding the custom translucent/section shader is deferred to post-MVP polish.
3. **RC2T Threshold Climb Lever (`T`):** Adding the Open/Threshold hydraulic climb switch state on the RockShox Super Deluxe Coil Ultimate RC2T.
