# Task Board — MTB Suspension Simulator

Legend: `[ ]` Todo | `[~]` In Progress | `[x]` Done | `[!]` Blocked
Source Blueprint: [docs/implementation_plan.md](../docs/implementation_plan.md) §5 · Workflow Rules: [AGENTS.md](./AGENTS.md)

---

## Milestone 1: Foundation & Frozen Contracts (Phase 0 — Sequential Gate)
| ID | Task | Scope / Files | Verify Gate | Recommended Model | Status | Owner / Commit |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `M1-01` | Scaffold Vite 6 + React 19 + TS 5.7 + R3F v9 + uPlot + Zustand v5 + Vitest 3 (`P0.1`) | `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `src/main.tsx`, `src/App.tsx` | `npm install && npm run typecheck && npm run build` | Helium / Sonnet | `[x]` | Antigravity / `67beb77` |
| `M1-02` | Author & freeze shared TS contracts: branded SI types, 2-DOF/4-DOF ports, SoA `TelemetrySlab`, Worker RPC (`P0.2`) | `src/types/suspension.ts`, `src/types/telemetry.ts`, `src/types/terrain.ts`, `src/types/contracts.ts`, `src/data/models.ts` | `npx tsc --noEmit` | Carbon / Opus | `[x]` | Antigravity / `0b36965` |

---

## Milestone 2: Headless 2-DOF Physics Engine, 4-Bar Kinematics & Gate 1 (Phase 1 — Track A)
| ID | Task | Scope / Files | Verify Gate | Recommended Model | Status | Owner / Commit |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `M2-01` | Encode verified OEM tables (Fox 38 GRIP2/X2, Float X2, RS Super Deluxe RC2T) & dual `29er`/`mullet` frame geometry (`P1.1`) | `src/physics/constants/oemSpecs.ts`, `src/physics/constants/frameGeometry.ts` | `npx tsc --noEmit` | Helium / Sonnet | `[x]` | Antigravity / `8ef41e9` |
| `M2-02` | Closed-form 4-bar Horst-link solver (parameterized by `WheelSetupId`), 512-node Hermite LUT, kinematics adapter & Gate 3b closure test (`P1.2`) | `src/physics/kinematics/**`, `tests/kinematics/kinematicsClosure.test.ts` | `npx vitest run tests/kinematics/kinematicsClosure.test.ts` (`< 1e-6 mm`) | Carbon / Opus | `[x]` | Antigravity / `838d922` |
| `M2-03` | EVOL air spring (`γ_static=1.0`, `γ_dyn=1.20`, transfer dimple, tokens) & coil + 5-pos HBO (`P1.3a`) | `src/physics/components/airSpring.ts`, `src/physics/components/coilSpring.ts`, `tests/physics/springs.test.ts` | `npx vitest run tests/physics/springs.test.ts` | Carbon / Opus | `[x]` | Antigravity / `91d2a8e` |
| `M2-04` | $C^\infty$ zero-anchored dual-slope damper (cross-talk, fixed RC2T HSR), Stribeck/bushing friction, MCU bumpers & unilateral tyre (`P1.3b`) | `src/physics/components/damper.ts`, `endStopsAndFriction.ts`, `tyreContact.ts`, `tests/physics/dampersAndTyre.test.ts` | `npx vitest run tests/physics/dampersAndTyre.test.ts` | Carbon / Opus | `[x]` | Antigravity / `e468f5f` |
| `M2-05` | 5 deterministic trail scenarios ($z_r(d) + g_{\text{ext}}(t)$ + per-setup `L_patch,r`: `65 mm` 29er / `63 mm` mullet) & hysteresis KPI calculator (`P1.4`) | `src/physics/tracks/scenarios.ts`, `src/physics/kpi/computeKpis.ts`, `tests/physics/scenariosAndKpis.test.ts` | `npx vitest run tests/physics/scenariosAndKpis.test.ts` | Neon / Sonnet | `[x]` | Antigravity / `a3d9daf` |
| `M2-06` | Isothermal static sag root-finder, `1000/4000 Hz` adaptive RK4, 2-DOF quarter-bike solver & `dt_wall <= 50ms` Live stepper (`P1.5`) | `src/physics/solvers/**` | `npx tsc --noEmit` | Carbon / Opus | `[x]` | Antigravity / `b195d12` |
| `M2-07` | **Verification Gate 1:** Extreme dial + `2.0 m` drop stability (`0` NaNs), `4×` dt convergence (`< 1%`) & golden physics feel (`P1.6`) | `tests/physics/stabilityAndConvergence.test.ts`, `tests/physics/goldenPhysicsFeel.test.ts` | `npx vitest run tests/physics tests/kinematics` | Carbon / Opus | `[x]` | Antigravity / `70aea20` |

---

## Milestone 3: Worker Runtime, Canvas Charts & Dashboard UI (Phase 2A & 2C — Track C)
| ID | Task | Scope / Files | Verify Gate | Recommended Model | Status | Owner / Commit |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `M3-01` | Dedicated ES-module physics Web Worker & coalesced transferable SoA RPC bridge (`P2A.1`) | `src/worker/physics.worker.ts`, `src/worker/workerClient.ts` | `npx tsc --noEmit` | Neon / Sonnet | `[x]` | Antigravity / `4ce1612` |
| `M3-02` | Non-React `PlaybackController` singleton (play/scrub/A-B ghost across wheel setups) & low-frequency Zustand v5 config store (`wheelSetup`: `'29er' \| 'mullet'`) (`P2A.2`) | `src/telemetry/playbackController.ts`, `src/store/useSimConfigStore.ts` | `npx tsc --noEmit` | Neon / Sonnet | `[x]` | Antigravity / `6be40bd` |
| `M3-03` | 3 fixed-axis `uPlot` charts + 60 fps imperative Canvas 2D operating-dot & cursor overlays (`P2C.1`) | `src/charts/**` | `npx tsc --noEmit && npm run build` | Neon / Sonnet | `[x]` | Antigravity / `f21c887` |
| `M3-04` | Context-aware tuning sidebar (Fox 38 GRIP2/X2 toggle, Air vs. Coil/RC2T HBO), `[29er \| Mullet]` TopControlBar selector, transport/live bar, KPI delta strip & `≥1280×800` grid (`P2C.2`) | `src/ui/**` | `npx tsc --noEmit && npm run build` | Helium / Sonnet | `[x]` | Antigravity / `22e4282` |

---

## Milestone 4: Procedural 3D Components & Articulated Full-Bike Rig (Phase 2B — Track B)
| ID | Task | Scope / Files | Verify Gate | Recommended Model | Status | Owner / Commit |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `M4-01` | Isolated procedural Three.js rigs: Fox 38 (cutaway-ready tokens), Float X2 & Super Deluxe dynamic helical coil (`P2B.1`) | `src/scene/rigs/Fox38ProceduralRig.tsx`, `FloatX2ProceduralRig.tsx`, `SuperDeluxeCoilRig.tsx` | `npx tsc --noEmit` | Neon / Sonnet | `[ ]` | — |
| `M4-02` | R3F viewport shell, articulated Full-Bike Enduro rig (exact 4-bar pivots, dual `29er`/`mullet` wheel radii flush on `z=0` & sagged passive end) & `useFrame` imperative sync (`P2B.2`) | `src/scene/SimViewportCanvas.tsx`, `src/scene/rigs/FullBikeEnduroRig.tsx`, `src/scene/hooks/useImperativeRigSync.ts` | `npx tsc --noEmit && npm run build` | Carbon / Opus | `[ ]` | — |

---

## Milestone 5: Integration, Live Mode & Gates 2 & 3 Release Sign-Off (Phase 3)
| ID | Task | Scope / Files | Verify Gate | Recommended Model | Status | Owner / Commit |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `M5-01` | End-to-end wiring: Trail Run, A/B ghosting, Live Dyno/Drop Test & `Isolated ↔ Full Bike` single-frame lockstep (`P3.1`) | `src/App.tsx`, `src/ui/DashboardLayout.tsx` | `npm run typecheck && npm run build` | Carbon / Opus | `[ ]` | — |
| `M5-02` | **Verification Gate 2:** React `<Profiler>` `0`-commit 300-frame playback test & `5 s` tab-switch `dt_wall` clamp test (`P3.2`) | `tests/zeroCommitPlayback.test.tsx` | `npx vitest run tests/zeroCommitPlayback.test.tsx` | Neon / Sonnet | `[ ]` | — |
| `M5-03` | Final release sign-off: full test suite, production bundle & `1280×800–2560×1440` `< 4 ms` frame-budget smoke audit (`P3.3`) | `package.json` (scripts check only) | `npm run typecheck && npx vitest run && npm run build` | Helium / Sonnet | `[ ]` | — |
