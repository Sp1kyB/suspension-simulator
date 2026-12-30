# Agent Handoff Log
<!-- Keep ONLY the latest 5 entries (max 10 lines each); older history lives in git log -->

## [2026-12-30] Agent: Antigravity (Gemini Neon) | Branch: `feat/m2-physics`
- **Completed:** `M2-06` (`b195d12`) — Implemented isothermal static sag root-finder, unloaded top-out equilibrium, 129-pt static curves, zero-alloc `1000/4000 Hz` adaptive RK4 `QuarterBikeSolver`, `runTrailSimulation`, and `dt_wall <= 50 ms` clamped `LiveSimulationStepper`.
- **Key Files:** `src/physics/solvers/{staticSagSolver,quarterBikeSolver,liveStepper,index}.ts`.
- **Verification:** `npx tsc --noEmit` passed with 0 errors.
- **Gotchas / Locked Decisions:** `src/types/**` untouched. `QuarterBikeSolver` initializes at `eqZ + terrainZ(0)` so `bigDrop` begins resting on the `1.35 m` platform; `patchTuning` mutates live coefficients in-place without resetting state `[z_s, v_s, z_u, v_u]`.
- **Unblocked Next:** `M2-07` (Verification Gate 1: extreme stability, `4×` convergence, and golden physics feel tests).

## [2026-12-30] Agent: Antigravity (Gemini Neon) | Branch: `feat/m2-physics`
- **Completed:** `M2-05` (`a3d9daf`) — Implemented all 5 deterministic trail scenarios (`brakingBumps`, `squareEdgeHits`, `bigDrop`, `bermsGOuts`, `mixedEnduro`) with 5-point Simpson contact-patch filter (`65 mm` 29er / `63 mm` mullet rear) and hysteresis-debounced KPI calculator.
- **Key Files:** `src/physics/tracks/scenarios.ts`, `src/physics/kpi/computeKpis.ts`, `tests/physics/scenariosAndKpis.test.ts`.
- **Verification:** `npx tsc --noEmit` (0 errors) and `npx vitest run tests/physics/scenariosAndKpis.test.ts` (4/4 tests passed).
- **Gotchas / Locked Decisions:** `src/types/**` untouched. Zero-alloc `sampleTerrainInto` provided for RK4 inner loops; bottom-out counter arms below `90%` and triggers at `>= 98%` stroke.
- **Unblocked Next:** `M2-06` (static sag root-finder, `1000/4000 Hz` adaptive RK4, 2-DOF quarter-bike solver & Live stepper).

## [2026-12-30] Agent: Antigravity (Gemini Neon) | Branch: `feat/m2-physics`
- **Completed:** `M2-04` (`e468f5f`) — Implemented `C^∞` zero-anchored dual-slope hydraulic damper (with bleed cross-talk & fixed RC2T HSR), Stribeck/bushing friction, quadratic MCU end-stops, unilateral softplus tyre contact, and unified `SuspensionShaftPort`.
- **Key Files:** `src/physics/components/{damper,endStopsAndFriction,tyreContact,shaftPort,index}.ts`, `tests/physics/dampersAndTyre.test.ts`.
- **Verification:** `npx tsc --noEmit` (0 errors) and `npx vitest run tests/physics/dampersAndTyre.test.ts` (7/7 tests passed).
- **Gotchas / Locked Decisions:** `src/types/**` untouched. `createSuspensionShaftPort` exposes zero-alloc `evaluateInto`, `evaluatePotentialEnergy`, and `patchTuning` for live dial updates without resetting state.
- **Unblocked Next:** `M2-05` (5 trail scenarios & hysteresis KPI calculator), then `M2-06` (static sag root-finder, adaptive RK4, 2-DOF solver & live stepper).

## [2026-12-30] Agent: Antigravity (Gemini Neon) | Branch: `feat/m2-physics`
- **Completed:** `M2-03` (`91d2a8e`) — Implemented EVOL dual-chamber air spring (isothermal `γ=1.0` / polytropic `γ=1.20`, `±0.5 mm` cubic-smoothstep transfer dimple, tokens, `0.992·S_max` stroke clamp) and linear steel coil + 5-pos RC2T HBO.
- **Key Files:** `src/physics/components/airSpring.ts`, `src/physics/components/coilSpring.ts`, `tests/physics/springs.test.ts`.
- **Verification:** `npx tsc --noEmit` (0 errors) and `npx vitest run tests/physics/springs.test.ts` (8/8 tests passed).
- **Gotchas / Locked Decisions:** `src/types/**` untouched. Zero-alloc factory models (`createAirSpringModel`, `createCoilSpringModel`, `createHboModel`) precompute gas/dimple/HBO coefficients for RK4 inner loops; `evaluatePotentialEnergy` helpers included for Gate 1 energy checks.
- **Unblocked Next:** `M2-04` (dual-slope damper, friction, MCU bumpers & unilateral tyre), `M2-05` (trail scenarios & KPIs).

## [2026-12-30] Agent: Antigravity (Gemini Carbon) | Branch: `feat/m2-physics`
- **Completed:** `M2-02` (`838d922`) — Implemented closed-form circle-circle 4-bar Horst-link solver with exact 1st/2nd-order analytical derivatives, bidirectional 512-node cubic-Hermite LUTs for `'29er'` and `'mullet'`, unified kinematics/virtual-work adapters (`1:1` Bench, `63.9°` Fork, `4-Bar` Rear), and Gate 3b closure suite.
- **Key Files:** `src/physics/kinematics/horstLinkSolver.ts`, `src/physics/kinematics/kinematicsAdapter.ts`, `src/physics/kinematics/index.ts`, `tests/kinematics/kinematicsClosure.test.ts`.
- **Verification:** `npx tsc --noEmit` (0 errors) and `npx vitest run tests/kinematics/kinematicsClosure.test.ts` (8/8 tests passed; `< 1e-11 mm` pin-to-pin & LUT round-trip error across 1,000 points for `29er` & `mullet`).
- **Gotchas / Locked Decisions:** `src/types/**` untouched. `feat/m2-physics` created from `feat/m2-01-oem-constants` HEAD (`e6785a0`, fast-forward above `main`) so `M2-01` constants remain intact. Rear adapter defaults `includePivots = true` on `FrameKinematicsPort` and supports `includePivots = false` for zero-alloc RK4 stages plus `C^1` linear extrapolation beyond `[-5, +68] mm` stroke.
- **Unblocked Next:** `M2-03` (EVOL air spring & coil + 5-pos HBO), `M2-04` (dual-slope damper, friction, bumpers & tyre), `M2-05` (trail scenarios & KPIs).




