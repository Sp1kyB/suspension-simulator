# Changelog

All notable changes to the **MTB Suspension Simulator** are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [Unreleased]

Pending milestones tracked in [TASKS.md](./TASKS.md):

- **Milestone 4 — Procedural 3D Components & Articulated Full-Bike Rig (`M4-01`–`M4-02`):**
  - `M4-01`: Isolated procedural Three.js rigs (`Fox38ProceduralRig.tsx`, `FloatX2ProceduralRig.tsx`, `SuperDeluxeCoilRig.tsx`).
  - `M4-02`: R3F viewport shell (`SimViewportCanvas.tsx`), articulated full-bike Enduro rig with exact 4-bar pivots and dual `29er`/`mullet` wheel radii (`FullBikeEnduroRig.tsx`), and `useFrame` imperative sync (`useImperativeRigSync.ts`).
- **Milestone 5 — Integration, Live Mode & Gates 2 & 3 Release Sign-Off (`M5-01`–`M5-03`):**
  - `M5-01`: End-to-end wiring of Trail Run, A/B ghosting, Live Dyno/Drop Test, and `Isolated ↔ Full Bike` single-frame lockstep in `src/App.tsx` and `src/ui/DashboardLayout.tsx`.
  - `M5-02`: Verification Gate 2 — React `<Profiler>` 0-commit 300-frame playback test and 5 s tab-switch `dt_wall` clamp test (`tests/zeroCommitPlayback.test.tsx`).
  - `M5-03`: Final release sign-off — full test suite, production bundle, and `1280×800–2560×1440` `< 4 ms` frame-budget smoke audit.

---

## [0.3.0] — 2026-12-30

**Milestone 3: Worker Runtime, Canvas Charts & Dashboard UI (`M3-01`–`M3-04`)**

### Added
- **Dedicated Physics Web Worker & Coalesced RPC (`M3-01`):** ES-module worker (`src/worker/physics.worker.ts`) and rAF-coalesced typed RPC bridge (`src/worker/workerClient.ts`, `src/worker/index.ts`) with transferable `TelemetrySlab` buffers, stale `requestId` filtering, Node/Vitest inline fallback, and `LIVE_TICK` buffer cloning so internal stepper buffers are never detached.
- **Playback Controller & Config Store (`M3-02`):** Non-React `PlaybackController` singleton (`src/telemetry/playbackController.ts`) supporting play/pause/rate/scrub, O(1) SoA interpolation, cloned A/B ghost baselines surviving wheel-setup and damper swaps, and passive-end 3D pose; plus low-frequency Zustand v5 config store (`src/store/useSimConfigStore.ts`) with `wheelSetup: '29er' | 'mullet'`, ADR-02 rig decoupling, and instant static sag.
- **Fixed-Axis uPlot Charts & 60 fps Canvas Overlays (`M3-03`):** Three fixed-axis `uPlot` charts (`SpringCurveChart.tsx`, `DamperDynoChart.tsx`, `TravelTraceChart.tsx`), shared dark theme (`uPlotTheme.ts`), and barrel (`src/charts/index.ts`) with imperative Canvas 2D operating-dot/playhead overlays, out-of-range edge clamp pills, RC2T HBO zone shading, Ghost A curves, Live Dyno hysteresis loop, and pointer scrubbing.
- **Dashboard UI & Controls (`M3-04`):** `≥1280×800` 3-column layout (`DashboardLayout.tsx`), `TopControlBar.tsx` with `[29er | Mullet]` selector, context-aware `TuningSidebar.tsx` (Fox 38 GRIP2/X2 toggle, Air vs. Coil/RC2T HBO), `TransportAndLiveBar.tsx`, `KpiTelemetryStrip.tsx`, dark theme styles (`styles.css`), and barrel (`src/ui/index.ts`). Viewport HUD, Live telemetry readout, and Trail Run scrubber update via DOM refs inside `playbackController.subscribeFrame` with 0 React re-renders.

### Changed
- Updated `TASKS.md` and `HANDOFF.md` after each Milestone 3 task (`M3-01` through `M3-04`).

### Verified
- `M3-01` (`4ce1612`): `npx tsc --noEmit` (0 errors).
- `M3-02` (`6be40bd`): `npx tsc --noEmit` (0 errors).
- `M3-03` (`f21c887`): `npx tsc --noEmit && npm run build` (0 errors; Vite bundle `224.46 kB`).
- `M3-04` (`22e4282`): `npx tsc --noEmit && npm run build` (0 errors; Vite bundle `224.46 kB`).

### Commit-by-Commit Log

| Short SHA | Type | Summary | Files Touched / Stats | Details |
| :--- | :--- | :--- | :--- | :--- |
| `4ce1612` | `feat(M3-01)` | Add dedicated physics Web Worker and coalesced RPC bridge | 3 files (`+637`) | Added `src/worker/index.ts` (+5), `src/worker/physics.worker.ts` (+216), and `src/worker/workerClient.ts` (+416) with transferable SoA buffers, stale `requestId` filtering, Node/Vitest inline fallback, and `LIVE_TICK` buffer cloning. |
| `7e61ba8` | `chore(M3-01)` | Update `TASKS.md` and `HANDOFF.md` | 2 files (`+8/-7`) | Marked `M3-01` complete (`4ce1612`) and recorded handoff state. |
| `6be40bd` | `feat(M3-02)` | Add `PlaybackController` singleton and Zustand v5 config store | 2 files (`+1122`) | Added `src/store/useSimConfigStore.ts` (+496) with `wheelSetup: '29er' \| 'mullet'`, ADR-02 rig decoupling, and instant static sag; added `src/telemetry/playbackController.ts` (+626) with O(1) SoA interpolation, cloned A/B ghost baselines, and passive-end 3D pose. |
| `48e9773` | `chore(M3-02)` | Update `TASKS.md` and `HANDOFF.md` | 2 files (`+8/-7`) | Marked `M3-02` complete (`6be40bd`) and recorded handoff state. |
| `f21c887` | `feat(M3-03)` | Add 3 fixed-axis `uPlot` charts with 60 fps Canvas 2D overlays | 5 files (`+1338`) | Added `src/charts/DamperDynoChart.tsx` (+348), `SpringCurveChart.tsx` (+307), `TravelTraceChart.tsx` (+431), `uPlotTheme.ts` (+244), and `index.ts` (+8) with stacked Canvas 2D overlays, OOR clamp pills, HBO shading, Ghost A curves, Live Dyno loop, and pointer scrubbing. |
| `b2114f5` | `chore(M3-03)` | Update `TASKS.md` and `HANDOFF.md` | 2 files (`+8/-7`) | Marked `M3-03` complete (`f21c887`) and recorded handoff state. |
| `22e4282` | `feat(M3-04)` | Add dashboard UI, tuning sidebar, `TopControlBar`, transport bar, and KPI strip | 7 files (`+1952`) | Added `src/ui/DashboardLayout.tsx` (+178), `KpiTelemetryStrip.tsx` (+169), `TopControlBar.tsx` (+208), `TransportAndLiveBar.tsx` (+269), `TuningSidebar.tsx` (+305), `styles.css` (+814), and `index.ts` (+9) with DOM-ref frame updates for 0 React re-renders. |
| `fc01f18` | `chore(M3-04)` | Update `TASKS.md` and `HANDOFF.md` | 2 files (`+8/-7`) | Marked `M3-04` complete (`22e4282`), noted Milestone 3 completion, and recorded handoff state. |

---

## [0.2.0] — 2026-12-30

**Milestone 2: Headless 2-DOF Physics Engine, 4-Bar Kinematics & Gate 1 (`M2-01`–`M2-07` + 29er/Mullet CR)**

### Added
- **OEM Spec Tables & Dual Wheel-Setup Geometry (`M2-01`):** Verified OEM lookup tables (`src/physics/constants/oemSpecs.ts`) for Fox 38 GRIP2/X2, Float X2, and RS Super Deluxe RC2T, plus dual `29er`/`mullet` frame geometry (`src/physics/constants/frameGeometry.ts`).
- **Closed-Form 4-Bar Horst-Link Kinematics (`M2-02`):** Closed-form solver parameterized by `WheelSetupId` (`src/physics/kinematics/horstLinkSolver.ts`), 512-node Hermite LUT and kinematics adapters (`kinematicsAdapter.ts`, `index.ts`), and closure test (`tests/kinematics/kinematicsClosure.test.ts`).
- **Air & Coil Springs (`M2-03`):** EVOL air spring (`src/physics/components/airSpring.ts`) with `γ_static=1.0`, `γ_dyn=1.20`, transfer dimple, and volume tokens; coil spring and 5-position HBO (`coilSpring.ts`); and unit tests (`tests/physics/springs.test.ts`).
- **Dampers, Friction, End-Stops, Tyre & Shaft Port (`M2-04`):** `C^∞` zero-anchored dual-slope damper with cross-talk and fixed RC2T HSR (`damper.ts`), Stribeck/bushing friction and MCU bumpers (`endStopsAndFriction.ts`), unilateral tyre contact (`tyreContact.ts`), shaft port composer (`shaftPort.ts`, `index.ts`), and unit tests (`tests/physics/dampersAndTyre.test.ts`).
- **Trail Scenarios & KPI Calculator (`M2-05`):** Five deterministic trail scenarios with contact-patch filter (`src/physics/tracks/scenarios.ts`), hysteresis KPI calculator (`src/physics/kpi/computeKpis.ts`), and unit tests (`tests/physics/scenariosAndKpis.test.ts`).
- **Solvers & Live Stepper (`M2-06`):** Isothermal static sag root-finder (`staticSagSolver.ts`), adaptive `1000/4000 Hz` RK4 2-DOF quarter-bike solver (`quarterBikeSolver.ts`), `dt_wall <= 50 ms` live stepper (`liveStepper.ts`), and barrel (`src/physics/solvers/index.ts`).
- **Verification Gate 1 Suite (`M2-07`):** Extreme dial + `2.0 m` drop stability and `4×` dt convergence suite (`tests/physics/stabilityAndConvergence.test.ts`) and golden physics feel tests (`tests/physics/goldenPhysicsFeel.test.ts`).

### Changed
- **Hardening for Gate 1 (`M2-07`):**
  - `src/physics/components/airSpring.ts`: Added exact constant-force potential energy tails for `s < 0` and `s > maxGasStroke_m`.
  - `src/physics/components/endStopsAndFriction.ts`: Added `C^1` mechanical solid-stop walls strictly outside `[−3 mm, maxStroke_m]` (`HARD_BO_K_N_M2 = 6.0e11`, `HARD_BO_C_NS_M2 = 3.0e7`, `HARD_TO_THRESHOLD_M = -0.003`, `HARD_TO_K_N_M2 = 2.0e11`, `HARD_TO_C_NS_M2 = 2.0e7`) and included them in `evaluateEndStopPotentialEnergy`.
  - `src/physics/components/shaftPort.ts`: Passed `model.maxStroke_m` into `evaluateEndStopForce` and `evaluateEndStopPotentialEnergy`.
  - `src/physics/solvers/quarterBikeSolver.ts`: Replaced `isStiffRegime` with `getSubstepCount`, adding `16×` RK4 substepping when `stroke_m > maxStroke_m - 0.001` or `stroke_m < -0.0025`.
  - `src/physics/solvers/liveStepper.ts`: Added `1e-12` IEEE-754 accumulator epsilon and clamped remaining accumulator at `>= 0`.
- **29er/Mullet Change Request (`800ee18`):** Added `wheelSetup` selector contract and spec updates across `src/types/suspension.ts` (+3) and `src/data/models.ts` (+1).
- Updated `TASKS.md` and `HANDOFF.md` after each Milestone 2 task (`M2-01` through `M2-07`).

### Documentation
- Propagated the 29er/Mullet wheel-setup selector CR and CR protocol across `AGENTS.md`, `Plan.md`, `implementation_plan.md`, `docs/DECISIONS_AND_RISKS.md`, `docs/WORKFLOW.md`, `TASKS.md`, and `HANDOFF.md` (`800ee18`).

### Verified
- `M2-07` / Verification Gate 1 (`70aea20`): `npx tsc --noEmit` (0 errors) and `npx vitest run tests/physics tests/kinematics` (6/6 test files, 37/37 tests passed).

### Commit-by-Commit Log

| Short SHA | Type | Summary | Files Touched / Stats | Details |
| :--- | :--- | :--- | :--- | :--- |
| `800ee18` | `docs(cr)` | Add 29er/Mullet wheel-setup selector spec and CR protocol | 9 files (`+60/-23`) | Updated `AGENTS.md` (+1), `HANDOFF.md` (+7), `Plan.md` (+2/-1), `TASKS.md` (+6/-6), `docs/DECISIONS_AND_RISKS.md` (+2), `docs/WORKFLOW.md` (+18), `implementation_plan.md` (+20/-16), `src/data/models.ts` (+1), and `src/types/suspension.ts` (+3). |
| `8ef41e9` | `feat(M2-01)` | Encode verified OEM tables and dual 29er/mullet frame geometry | 2 files (`+535`) | Added `src/physics/constants/frameGeometry.ts` (+209) and `src/physics/constants/oemSpecs.ts` (+326). |
| `e6785a0` | `chore(M2-01)` | Update `TASKS.md` and `HANDOFF.md` | 2 files (`+8/-1`) | Marked `M2-01` complete (`8ef41e9`) and recorded handoff state. |
| `838d922` | `feat(M2-02)` | Implement closed-form Horst-link solver, 512-node Hermite LUT, and kinematics adapters | 4 files (`+1292`) | Added `src/physics/kinematics/horstLinkSolver.ts` (+705), `kinematicsAdapter.ts` (+289), `index.ts` (+6), and `tests/kinematics/kinematicsClosure.test.ts` (+292). |
| `bfc9ca8` | `chore(M2-02)` | Update `TASKS.md` and `HANDOFF.md` | 2 files (`+8/-1`) | Marked `M2-02` complete (`838d922`) and recorded handoff state. |
| `91d2a8e` | `feat(M2-03)` | Implement EVOL air spring, coil spring, and 5-pos HBO | 3 files (`+563`) | Added `src/physics/components/airSpring.ts` (+248), `coilSpring.ts` (+139), and `tests/physics/springs.test.ts` (+176). |
| `c9e1b1c` | `chore(M2-03)` | Update `TASKS.md` and `HANDOFF.md` | 2 files (`+9/-8`) | Marked `M2-03` complete (`91d2a8e`) and recorded handoff state. |
| `e468f5f` | `feat(M2-04)` | Implement dual-slope damper, friction, MCU bumpers, tyre contact, and shaft port | 6 files (`+738`) | Added `src/physics/components/damper.ts` (+166), `endStopsAndFriction.ts` (+94), `index.ts` (+10), `shaftPort.ts` (+203), `tyreContact.ts` (+79), and `tests/physics/dampersAndTyre.test.ts` (+186). |
| `b2095c7` | `chore(M2-04)` | Update `TASKS.md` and `HANDOFF.md` | 2 files (`+9/-8`) | Marked `M2-04` complete (`e468f5f`) and recorded handoff state. |
| `a3d9daf` | `feat(M2-05)` | Implement 5 trail scenarios with contact-patch filter and hysteresis KPI calculator | 3 files (`+540`) | Added `src/physics/kpi/computeKpis.ts` (+136), `src/physics/tracks/scenarios.ts` (+254), and `tests/physics/scenariosAndKpis.test.ts` (+150). |
| `a19c455` | `chore(M2-05)` | Update `TASKS.md` and `HANDOFF.md` | 2 files (`+9/-8`) | Marked `M2-05` complete (`a3d9daf`) and recorded handoff state. |
| `b195d12` | `feat(M2-06)` | Implement static sag root-finder, adaptive RK4 2-DOF solver, and live stepper | 4 files (`+1011`) | Added `src/physics/solvers/index.ts` (+7), `liveStepper.ts` (+307), `quarterBikeSolver.ts` (+517), and `staticSagSolver.ts` (+180). |
| `d13ed2f` | `chore(M2-06)` | Update `TASKS.md` and `HANDOFF.md` | 2 files (`+9/-8`) | Marked `M2-06` complete (`b195d12`) and recorded handoff state. |
| `70aea20` | `feat(M2-07)` | Complete Verification Gate 1 stability, convergence, and golden physics suite | 7 files (`+451/-20`) | Added `tests/physics/goldenPhysicsFeel.test.ts` (+166) and `stabilityAndConvergence.test.ts` (+223); updated `airSpring.ts` (+10/-2), `endStopsAndFriction.ts` (+35/-7), `shaftPort.ts` (+2/-2), `liveStepper.ts` (+2/-2), and `quarterBikeSolver.ts` (+12/-8) with solid-stop walls, exact PE tails, `16×` RK4 substepping, and accumulator epsilon. |
| `298656b` | `chore(M2-07)` | Update `TASKS.md` and `HANDOFF.md` | 2 files (`+8/-7`) | Marked `M2-07` and Verification Gate 1 complete (`70aea20`) and recorded handoff state. |

---

## [0.1.0] — 2026-12-30

**Milestone 1: Foundation, Frozen TypeScript Contracts & Planning (`M1-01`–`M1-02`, Stake 1 architecture/docs)**

### Added
- **Repository Initialization:** `.gitignore` and starter `README.md` (`9d3da3f`).
- **Workspace Scaffold (`M1-01`):** Vite 6 + React 19 + TypeScript 5.7 + R3F v9 (`@react-three/fiber`, `@react-three/drei`, `three`) + `uPlot` + Zustand v5 + Vitest 3 workspace (`package.json`, `package-lock.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `src/main.tsx`, `src/App.tsx`).
- **Frozen Shared TS Contracts (`M1-02`):** Branded SI types, 2-DOF/4-DOF ports, SoA `TelemetrySlab`, Worker RPC contracts (`src/types/suspension.ts`, `src/types/telemetry.ts`, `src/types/terrain.ts`, `src/types/contracts.ts`), and OEM model configurations (`src/data/models.ts`).

### Documentation
- Added `Plan.md`, `implementation_plan.md`, `docs/DECISIONS_AND_RISKS.md`, and updated `README.md` (`7c7eddb`).
- Added multi-agent governance and workflow files: `AGENTS.md`, `CLAUDE.md`, `HANDOFF.md`, `TASKS.md`, `docs/WORKFLOW.md`, and `README.md` update (`eb9c645`).
- Expanded `README.md` to showcase the physics model, architecture, OEM specs, and verification gates (`82c19db`).
- Updated `TASKS.md` and `HANDOFF.md` for `M1-01` and `M1-02` (`1724ab4`).

### Commit-by-Commit Log

| Short SHA | Type | Summary | Files Touched / Stats | Details |
| :--- | :--- | :--- | :--- | :--- |
| `9d3da3f` | `chore` | Initial repository setup | 2 files (`+47`) | Added `.gitignore` (+44) and `README.md` (+3). |
| `7c7eddb` | `docs` | Add project spec, blueprint, ADRs, and risk register | 4 files (`+802/-2`) | Added `Plan.md` (+96), `docs/DECISIONS_AND_RISKS.md` (+75), `implementation_plan.md` (+594), and expanded `README.md` (+37/-2). |
| `eb9c645` | `docs` | Add Claude + Antigravity multi-agent governance, task board, and workflow playbook | 6 files (`+166`) | Added `AGENTS.md` (+23), `CLAUDE.md` (+3), `HANDOFF.md` (+9), `TASKS.md` (+52), `docs/WORKFLOW.md` (+75), and updated `README.md` (+4). |
| `1635350` | `merge` | Merge PR #1 from `Sp1kyB/docs/stake-1-architecture-and-plan` | Merge commit | Merged Stake 1 project specification, engineering blueprint, ADRs, and risk register. |
| `82c19db` | `docs` | Expand README to showcase physics model, architecture, OEM specs, and verification gates | 1 file (`+108/-26`) | Reworked `README.md` to highlight the physics model, architecture, OEM specs, and verification gates. |
| `5fdaf7d` | `merge` | Merge PR #2 from `Sp1kyB/docs/stake-1-architecture-and-plan` | Merge commit | Merged expanded `README.md` documentation. |
| `67beb77` | `feat(M1-01)` | Scaffold Vite 6 + React 19 + R3F v9 + uPlot + Zustand v5 + Vitest 3 workspace | 7 files (`+3140`) | Added `index.html` (+12), `package-lock.json` (+3027), `package.json` (+31), `src/App.tsx` (+22), `src/main.tsx` (+14), `tsconfig.json` (+21), and `vite.config.ts` (+13). |
| `0b36965` | `feat(M1-02)` | Freeze shared TS contracts, 2-DOF/4-DOF ports, SoA `TelemetrySlab`, Worker RPC & OEM model configs | 5 files (`+891`) | Added `src/data/models.ts` (+354), `src/types/contracts.ts` (+128), `src/types/suspension.ts` (+210), `src/types/telemetry.ts` (+148), and `src/types/terrain.ts` (+51). |
| `1724ab4` | `chore(M1)` | Update `TASKS.md` and `HANDOFF.md` for `M1-01` and `M1-02` | 2 files (`+9/-2`) | Marked `M1-01` (`67beb77`) and `M1-02` (`0b36965`) complete and logged handoff state. |
| `fd80d62` | `merge` | Merge PR #3 from `Sp1kyB/feat/m1-foundation` | Merge commit | Merged Milestone 1 foundation scaffold and frozen TypeScript contracts. |
