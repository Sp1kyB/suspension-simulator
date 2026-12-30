# Agent Handoff Log
<!-- Keep ONLY the latest 5 entries (max 10 lines each); older history lives in git log -->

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

## [2026-12-30] Agent: Antigravity (Gemini Helium) | Branch: `feat/m2-01-oem-constants`
- **Completed:** `M2-01` (`8ef41e9`) — Encoded verified OEM tables, SI conversion constants, dual `29er`/`mullet` chassis profiles, rider-weight interpolators, and exact 4-bar Horst-link coordinates with runtime-derived invariant link lengths.
- **Key Files:** `src/physics/constants/oemSpecs.ts`, `src/physics/constants/frameGeometry.ts`.
- **Verification:** `npx tsc --noEmit` passed with 0 errors.
- **Gotchas / Locked Decisions:** `src/types/**` untouched. `oemSpecs.ts` re-exports frozen `src/data/models.ts` tables so physics modules import solely from `src/physics/constants/**`. `frameGeometry.ts` derives `lCs_mm`, `lSs_mm`, `lRfRss_mm`, `lRfSu_mm`, `lShock0_mm`, `axU_mm`, `axN_mm` via `Math.hypot` and dot products at init for machine-precision closure.
- **Unblocked Next:** `M2-02` (closed-form 4-bar Horst-link solver, 512-node Hermite LUT, kinematics adapter & Gate 3b closure test).



