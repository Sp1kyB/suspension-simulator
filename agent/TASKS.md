# Task Board — MTB Suspension Simulator

Legend: `[ ]` Todo | `[~]` In Progress | `[x]` Done | `[!]` Blocked
Source Blueprint: [docs/plan/implementation_plan.md](../docs/plan/implementation_plan.md) §5 · Workflow Rules: [AGENTS.md](../AGENTS.md)

Milestones 1–6 are done. Milestone 7 is being built on the `feat/m7-realistic-models` branch and is not on `main`. Work after `v1.0.0` is tracked in [GitHub Issues](https://github.com/Sp1kyB/suspension-simulator/issues). Entries below record each task as it was built.

---

## Milestone 1: Foundation & Frozen Contracts
| ID | Task | Scope / Files | Verify Gate | Recommended Model | Status | Owner / Commit |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `M1-01` | Scaffold Vite 6 + React 19 + TS 5.7 + R3F v9 + uPlot + Zustand v5 + Vitest 3 | `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `src/main.tsx`, `src/App.tsx` | `npm install && npm run typecheck && npm run build` | Helium / Sonnet | `[x]` | Antigravity / `f98e333` |
| `M1-02` | Author & freeze shared TS contracts: branded SI types, 2-DOF/4-DOF ports, SoA `TelemetrySlab`, Worker RPC | `src/types/suspension.ts`, `src/types/telemetry.ts`, `src/types/terrain.ts`, `src/types/contracts.ts`, `src/data/models.ts` | `npx tsc --noEmit` | Carbon / Opus | `[x]` | Antigravity / `51afa59` |

---

## Milestone 2: Headless 2-DOF Physics Engine, 4-Bar Kinematics & Gate 1
| ID | Task | Scope / Files | Verify Gate | Recommended Model | Status | Owner / Commit |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `M2-01` | Encode verified OEM tables (Fox 38 GRIP2/X2, Float X2, RS Super Deluxe RC2T) & dual `29er`/`mullet` frame geometry | `src/physics/constants/oemSpecs.ts`, `src/physics/constants/frameGeometry.ts` | `npx tsc --noEmit` | Helium / Sonnet | `[x]` | Antigravity / `9935657` |
| `M2-02` | Closed-form 4-bar Horst-link solver (parameterized by `WheelSetupId`), 512-node Hermite LUT, kinematics adapter & Gate 3b closure test | `src/physics/kinematics/**`, `tests/kinematics/kinematicsClosure.test.ts` | `npx vitest run tests/kinematics/kinematicsClosure.test.ts` (`< 1e-6 mm`) | Carbon / Opus | `[x]` | Antigravity / `1ae70c1` |
| `M2-03` | EVOL air spring (`γ_static=1.0`, `γ_dyn=1.20`, transfer dimple, tokens) & coil + 5-pos HBO | `src/physics/components/airSpring.ts`, `src/physics/components/coilSpring.ts`, `tests/physics/springs.test.ts` | `npx vitest run tests/physics/springs.test.ts` | Carbon / Opus | `[x]` | Antigravity / `2f71414` |
| `M2-04` | $C^\infty$ zero-anchored dual-slope damper (cross-talk, fixed RC2T HSR), Stribeck/bushing friction, MCU bumpers & unilateral tyre | `src/physics/components/damper.ts`, `endStopsAndFriction.ts`, `tyreContact.ts`, `tests/physics/dampersAndTyre.test.ts` | `npx vitest run tests/physics/dampersAndTyre.test.ts` | Carbon / Opus | `[x]` | Antigravity / `c100d3d` |
| `M2-05` | 5 deterministic trail scenarios ($z_r(d) + g_{\text{ext}}(t)$ + per-setup `L_patch,r`: `65 mm` 29er / `63 mm` mullet) & hysteresis KPI calculator | `src/physics/tracks/scenarios.ts`, `src/physics/kpi/computeKpis.ts`, `tests/physics/scenariosAndKpis.test.ts` | `npx vitest run tests/physics/scenariosAndKpis.test.ts` | Neon / Sonnet | `[x]` | Antigravity / `80d48b1` |
| `M2-06` | Isothermal static sag root-finder, `1000/4000 Hz` adaptive RK4, 2-DOF quarter-bike solver & `dt_wall <= 50ms` Live stepper | `src/physics/solvers/**` | `npx tsc --noEmit` | Carbon / Opus | `[x]` | Antigravity / `ab63ed0` |
| `M2-07` | **Verification Gate 1:** Extreme dial + `2.0 m` drop stability (`0` NaNs), `4×` dt convergence (`< 1%`) & golden physics feel | `tests/physics/stabilityAndConvergence.test.ts`, `tests/physics/goldenPhysicsFeel.test.ts` | `npx vitest run tests/physics tests/kinematics` | Carbon / Opus | `[x]` | Antigravity / `43503a6` |

---

## Milestone 3: Worker Runtime, Canvas Charts & Dashboard UI
| ID | Task | Scope / Files | Verify Gate | Recommended Model | Status | Owner / Commit |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `M3-01` | Dedicated ES-module physics Web Worker & coalesced transferable SoA RPC bridge | `src/worker/physics.worker.ts`, `src/worker/workerClient.ts` | `npx tsc --noEmit` | Neon / Sonnet | `[x]` | Antigravity / `6914de6` |
| `M3-02` | Non-React `PlaybackController` singleton (play/scrub/A-B ghost across wheel setups) & low-frequency Zustand v5 config store (`wheelSetup`: `'29er' \| 'mullet'`) | `src/telemetry/playbackController.ts`, `src/store/useSimConfigStore.ts` | `npx tsc --noEmit` | Neon / Sonnet | `[x]` | Antigravity / `e860441` |
| `M3-03` | 3 fixed-axis `uPlot` charts + 60 fps imperative Canvas 2D operating-dot & cursor overlays | `src/charts/**` | `npx tsc --noEmit && npm run build` | Neon / Sonnet | `[x]` | Antigravity / `e292909` |
| `M3-04` | Context-aware tuning sidebar (Fox 38 GRIP2/X2 toggle, Air vs. Coil/RC2T HBO), `[29er \| Mullet]` TopControlBar selector, transport/live bar, KPI delta strip & `≥1280×800` grid | `src/ui/**` | `npx tsc --noEmit && npm run build` | Helium / Sonnet | `[x]` | Antigravity / `d660a2a` |

---

## Milestone 4: Procedural 3D Components & Articulated Full-Bike Rig
| ID | Task | Scope / Files | Verify Gate | Recommended Model | Status | Owner / Commit |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `M4-01` | Isolated procedural Three.js rigs: Fox 38 (cutaway-ready tokens), Float X2 & Super Deluxe dynamic helical coil | `src/scene/rigs/Fox38ProceduralRig.tsx`, `FloatX2ProceduralRig.tsx`, `SuperDeluxeCoilRig.tsx` | `npx tsc --noEmit` | Neon / Sonnet | `[x]` | Antigravity / `0933311` |
| `M4-02` | R3F viewport shell, articulated Full-Bike Enduro rig (exact 4-bar pivots, dual `29er`/`mullet` wheel radii flush on `z=0` & sagged passive end) & `useFrame` imperative sync | `src/scene/SimViewportCanvas.tsx`, `src/scene/rigs/FullBikeEnduroRig.tsx`, `src/scene/hooks/useImperativeRigSync.ts` | `npx tsc --noEmit && npm run build` | Carbon / Opus | `[x]` | Antigravity / `828dd8c` |

---

## Milestone 5: Integration, Live Mode & Gates 2 & 3 Release Sign-Off
| ID | Task | Scope / Files | Verify Gate | Recommended Model | Status | Owner / Commit |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `M5-01` | End-to-end wiring: Trail Run, A/B ghosting, Live Dyno/Drop Test & `Isolated ↔ Full Bike` single-frame lockstep | `src/App.tsx`, `src/ui/DashboardLayout.tsx` | `npm run typecheck && npm run build` | Carbon / Opus | `[x]` | Antigravity / `6feda5c` |
| `M5-02` | **Verification Gate 2:** React `<Profiler>` `0`-commit 300-frame playback test & `5 s` tab-switch `dt_wall` clamp test | `tests/zeroCommitPlayback.test.tsx` | `npx vitest run tests/zeroCommitPlayback.test.tsx` | Neon / Sonnet | `[x]` | Antigravity / `5ef5781` |
| `M5-03` | Final release sign-off: full test suite, production bundle & `1280×800–2560×1440` `< 4 ms` frame-budget smoke audit | `package.json` (scripts check only) | `npm run typecheck && npx vitest run && npm run build` | Helium / Sonnet | `[x]` | Antigravity / `d6c9003` |

---

## Milestone 6: Full-Bike Solver, Rider Model & Terrain Floor
Specification: [full-bike-rider-terrain.md](../docs/plan/full-bike-rider-terrain.md). Run in order; `M6-07` and `M6-08` can run side by side but both touch `FullBikeEnduroRig.tsx`.

| ID | Task | Scope / Files | Verify Gate | Recommended Model | Status | Owner / Commit |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `M6-01` | Add the full-bike, rider and both-ends contracts (plan §7). Owner approved changing `src/types/**` | `src/types/**` | `npm run typecheck` | Carbon / Opus | `[x]` | Antigravity / `f15e47b` |
| `M6-02` | `FullBikeSolver` with the rider locked to the frame, rear terrain delay (plan §2–3, [#88](https://github.com/Sp1kyB/suspension-simulator/issues/88)) | `src/physics/solvers/fullBikeSolver.ts`, `tests/physics/fullBikeSolver.test.ts` | `npx vitest run tests/physics/fullBikeSolver.test.ts` (Gate 4: 1, 3, 4) | Carbon / Opus | `[x]` | Antigravity / `e508697` |
| `M6-03` | Rider on sprung legs and arms (plan §4, [#89](https://github.com/Sp1kyB/suspension-simulator/issues/89)) | `src/physics/components/riderBody.ts`, `src/physics/solvers/fullBikeSolver.ts`, `src/physics/constants/oemSpecs.ts`, `tests/physics/riderModel.test.ts` | `npx vitest run tests/physics/riderModel.test.ts` (Gate 4: 2, 3, 5) | Carbon / Opus | `[x]` | Antigravity / `fade3e5` |
| `M6-04` | Live Drop Test on the full bike; Live Dyno stays single-end. Starting point: `FullBikeSolver.initializeForDrop(h, z)` and `patchSetup()` already exist (M6-02/03); add `FullBikeLiveStepper` | `src/physics/solvers/liveStepper.ts`, `tests/physics/fullBikeLive.test.ts` | `npx vitest run tests/physics/fullBikeLive.test.ts` | Carbon / Opus | `[x]` | Claude / `33a987b`, `db2ffab` |
| `M6-05` | Worker messages and KPIs for both ends, plus rider g | `src/worker/**`, `src/physics/kpi/**`, `tests/fullBikeWorker.test.ts` | `npx vitest run tests/fullBikeWorker.test.ts tests/workerClient.test.ts` (Gate 4: 8, solve time) | Neon / Sonnet | `[x]` | Claude / `ba518bc` |
| `M6-06` | Selector changes only graphs, dials and cards; store the fitted shock; pose from the solver; pins keep both ends; the old messages stay for Live Dyno and Direct Bench | `src/store/**`, `src/telemetry/**`, `src/ui/**`, `src/charts/**`, `src/scene/rigs/FullBikeEnduroRig.tsx`, `src/worker/**`, `src/types/contracts.ts`, `tests/selectionOnlyChangesGraphs.test.tsx` | `npx vitest run tests/selectionOnlyChangesGraphs.test.tsx tests/zeroCommitPlayback.test.tsx tests/fullBikeGrounding.test.tsx` (Gate 4: 6, 8) | Carbon / Opus | `[x]` | Claude / `de1f9ef` |
| `M6-07` | Basic terrain floor matching the graph (plan §6) | `src/scene/TerrainFloor.tsx`, `src/scene/SimViewportCanvas.tsx`, `src/scene/hooks/useImperativeRigSync.ts`, `src/scene/rigs/FullBikeEnduroRig.tsx`, `tests/terrainFloor.test.tsx` | `npx vitest run tests/terrainFloor.test.tsx tests/viewportFraming.test.tsx` (Gate 4: 7) | Neon / Sonnet | `[x]` | Claude (Sonnet 5.6) / `be66786` |
| `M6-08` | Simple rider figure driven by rider height and pitch | `src/scene/rigs/RiderFigure.tsx`, `src/scene/rigs/FullBikeEnduroRig.tsx`, `tests/riderFigure.test.tsx` | `npx vitest run tests/riderFigure.test.tsx` (feet and hands within `1 mm` of pedals and bars) | Neon / Sonnet | `[x]` | Claude (Sonnet 5.6) / `be66786` |
| `M6-09` | Recheck golden scenarios on the new model, retune estimates only, update docs and changelog | `src/physics/constants/oemSpecs.ts`, `src/data/models.ts`, `tests/**`, `docs/**`, `README.md`, `CHANGELOG.md` | `npm run lint && npm test && npm run build && npm run test:e2e` | Carbon / Opus | `[x]` | Claude / `3e3bd09`, `5bf9a07` |

---

## Milestone 7: Hybrid CAD 3D Models & Dual Linkage Toggle (on `feat/m7-realistic-models`)
Specification: [hybrid-cad-rigs-and-linkage.md](../docs/plan/hybrid-cad-rigs-and-linkage.md). `M7-01` and `M7-02` require no `src/types/**` changes and can run independently of Milestone 6; `M7-03` is blocked on owner sign-off for `src/types/**`.

> The status below is for the `feat/m7-realistic-models` branch. The owner moved the experimental models off `main` (#121), so do not rebuild these tasks on `main`, and do not merge `main` into that branch without keeping its models.

| ID | Task | Scope / Files | Verify Gate | Recommended Model | Status | Owner / Commit |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `M7-01` | Convert & rig 3 Draco `.glb` suspension assets (`public/models/`, `public/draco/`, `scripts/convert-cad/`), integrate hybrid `useGLTF` shells + `<Environment>` studio IBL + procedural `<Suspense>` fallbacks in `src/scene/**` | `scripts/convert-cad/**`, `public/models/**`, `public/draco/**`, `src/scene/**` | `npm run typecheck && npx vitest run && npm run build` (Gate 5: 1, 2, 4) | Neon / Sonnet | `[x]` | `d261d9e`, `66f2331` (branch) |
| `M7-02` | Convert & rig modular CAD bike chassis & wheels (`29er`/`mullet` scaled flush on `Y = 0`) and integrate into `FullBikeEnduroRig.tsx` with procedural fallbacks | `scripts/convert-cad/**`, `public/models/**`, `src/scene/rigs/**` | `npm run typecheck && npx vitest run && npm run build` (Gate 5: 1, 2, 4) | Neon / Sonnet | `[!]` CAD bike rejected by the owner and removed | `567818d` (branch) |
| `M7-03` | Add `[4-Bar Horst \| 6-Bar Enduro]` linkage toggle (`LinkageArchitectureId`, `sixBarEnduroSolver.ts`, dual 4-bar/6-bar CAD skins, TopControlBar toggle with A/B ghosting). **Blocked:** owner must approve changing `src/types/**` | `src/types/**`, `src/physics/constants/**`, `src/physics/kinematics/**`, `src/scene/rigs/**`, `src/store/**`, `src/ui/**`, `tests/kinematics/**` | `npm run typecheck && npx vitest run && npm run build` (Gate 5: 3, 4) | Carbon / Opus | `[!]` | — |
| `M7-04` | "Realistic models (experimental)" switch, off by default | `src/store/**`, `src/ui/**`, `src/scene/**`, `tests/**`, `e2e/**` | full suite | Neon / Sonnet | `[x]` | Claude / `0b4d17f` (branch) |
| `M7-05` | "Capra model (experimental)" switch, off by default | `scripts/capra-cad/**`, `public/models/**`, `src/**`, `tests/**`, `e2e/**` | full suite | Sonnet | `[x]` | Claude / `fb597da`, `5c1c5b0` (branch) |
| `M7-06` | "Horst bike (experimental)" switch, off by default | `scripts/horst-cad/**`, `public/models/**`, `src/**`, `tests/**`, `e2e/**` | full suite | Opus | `[x]` | Claude / `886583d` (branch) |

---

## Issue fixes after `v1.0.13`
- [x] #47: short-compression LSC golden test (`22bf1da`).
- [x] #80 and #81: Factory trim naming and `LICENSE` (`566fe67`).
- [x] #93, #94, #97: air exponent `1.3`, coil gas force `~108 N`, Fox 38 base volume `195 cc` (`8243d9d`).
- [x] #87, #95: GRIP2 base rebound LSR `6` / HSR `5` with stock damping unchanged; Float X2 pressure and click range retagged (`2f178cf`).
- [x] #88, #89: full-bike solver and rider (`de1f9ef`, `fade3e5`).
- [x] #92, #96: true square edges and bushing load (`2b1f4f4`, `223241d`).
- [x] #112, #113: lighter rebound damping (`b6ffd9d`).
- [x] #116 (branch only), #117: dials and coil spring (`66f2331`, `87673db`).
- [ ] #90: researched; not built. The owner wants it left open.
- [ ] #91 (pedalling) and #82: need owner sign-off to change `src/types/**`.
- [ ] #103, #104, #114: need a calibration decision. #105, #106: need timing on real hardware.
- [ ] #124 to #128, #130 to #136, #138: open. Work in the batch order in the [issue tracker](../docs/audits/ISSUE_TRACKER.md#batches).
