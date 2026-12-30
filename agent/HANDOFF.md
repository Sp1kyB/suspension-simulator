# Agent Handoff Log
<!-- Keep ONLY the latest 5 entries (max 10 lines each); older history lives in git log -->

## [2026-12-30] Agent: Antigravity (Gemini Neon) | Branch: `feat/sim-implementation`
- **Completed:** `M5-02` (`5ef5781`) — **Verification Gate 2 PASSED.** Added `tests/zeroCommitPlayback.test.tsx` covering Trail Run & Live Dyno 300-frame 60 fps React `<Profiler>` 0-commit tests, `5 s`/`10 s` background tab-switch `dt_wall <= 50 ms` clamps, and `Isolated ↔ Full Bike` A/B ghost preservation.
- **Key Files:** `tests/zeroCommitPlayback.test.tsx` (`package.json`, `vite.config.ts`, `src/**` untouched).
- **Verification:** `npx vitest run tests/zeroCommitPlayback.test.tsx` (1 file, 4/4 passed, 187 ms) and `npm run typecheck` (0 errors).
- **Gotchas / Locked Decisions:** Node Vitest environment uses a clean in-file DOM shim (restoring globals in `afterAll`, including `HTMLIFrameElement` for React 19 `getActiveElementDeep`) and lightweight `vi.mock('uplot')` stub so no extra test DOM dependency was needed.
- **Unblocked Next:** `M5-03` (final release sign-off: full suite, production bundle & `1280×800–2560×1440` `< 4 ms` frame-budget smoke audit).

## [2026-12-30] Agent: Antigravity (Gemini Carbon) | Branch: `feat/sim-implementation`
- **Completed:** `M5-01` (`6feda5c`) — Wired end-to-end `App.tsx` orchestration connecting `useSimConfigStore`, `PhysicsWorkerClient`, `PlaybackController`, `DashboardLayout`, and `SimViewportCanvas`.
- **Key Files:** `src/App.tsx` (`src/ui/DashboardLayout.tsx` verified clean and untouched).
- **Verification:** `npm run typecheck` (0 errors) and `npm run build` (635 modules, worker 46.52 kB, index 1,310.40 kB, 3.30 s).
- **Gotchas / Locked Decisions:** `onLiveTick` strictly calls `playbackController.ingestLiveTick` (0 React/Zustand commits). Mount cleanup unsubscribes and calls `stopLive()` without `dispose()` for React 19 StrictMode safety. Live sessions track structural key `mode|platformId|damperVariantId|wheelSetup|rigMode`; slider drags patch in-place without resetting state, and Drop Height slider edits do not reset until **Drop Now**. `src/types/**`, `src/data/models.ts`, and `src/physics/**` untouched.
- **Unblocked Next:** `M5-02` (Verification Gate 2: React `<Profiler>` 0-commit 300-frame playback & `dt_wall` tab-switch clamp tests).

## [2026-12-30] Agent: Antigravity (Gemini Neon) | Branch: `feat/sim-implementation`
- **Completed:** `M4-02` (`828dd8c`) — **Milestone 4 (`M4-01`–`M4-02`) COMPLETE.** Built R3F viewport shell (`SimViewportCanvas`), articulated Full-Bike Enduro rig (`FullBikeEnduroRig` w/ exact 4-bar pivots, dual `29er`/`mullet` wheels flush on `Y=0` & sagged passive end), imperative `useImperativeRigSync` hook, and barrel `src/scene/index.ts`.
- **Key Files:** `src/scene/{SimViewportCanvas.tsx,index.ts}`, `src/scene/rigs/FullBikeEnduroRig.tsx`, `src/scene/hooks/useImperativeRigSync.ts`.
- **Verification:** `npx tsc --noEmit` (0 errors) and `npm run build` (clean Vite bundle, 224.46 kB).
- **Gotchas / Locked Decisions:** `src/types/**`, `src/data/models.ts`, `src/physics/**`, `src/App.tsx`, and `src/ui/**` untouched. `useImperativeRigSync` drives `playbackController.tick(delta)` and mutates rig handles directly inside `useFrame` (0 React/Zustand commits). Wheel torus major radius subtracts `TYRE_TUBE_RADIUS_M` (`0.032 m`) so both `372 mm` (29") and `353 mm` (27.5") tyres sit flush on `Y=0`. Stopped cleanly at last M4 task per user instruction.
- **Unblocked Next:** `M5-01` (end-to-end wiring: Trail Run, A/B ghosting, Live Dyno/Drop & `Isolated ↔ Full Bike` lockstep).

## [2026-12-30] Agent: Antigravity (Gemini Neon) | Branch: `feat/sim-implementation`
- **Completed:** `M4-01` (`0933311`) — Built isolated procedural Three.js rigs (`Fox38ProceduralRig`, `FloatX2ProceduralRig`, `SuperDeluxeCoilRig`) plus shared `rigTypes.ts` dimensions/palette (`ProceduralRigHandle`).
- **Key Files:** `src/scene/rigs/{rigTypes.ts,Fox38ProceduralRig.tsx,FloatX2ProceduralRig.tsx,SuperDeluxeCoilRig.tsx}`.
- **Verification:** `npx tsc --noEmit` passed with 0 errors.
- **Gotchas / Locked Decisions:** Added `import type {} from '@react-three/fiber'` in `rigTypes.ts` to activate R3F v9 `JSX.IntrinsicElements` without runtime side effects. Super Deluxe coil uses pre-allocated `Float32Array` vertices/normals with outward `(a, d, b)` winding for zero-GC analytic helix compression. `src/types/**`, `src/data/models.ts`, `src/physics/**`, `src/App.tsx`, and `src/ui/**` untouched.
- **Unblocked Next:** `M4-02` (R3F viewport shell, articulated Full-Bike Enduro rig & `useFrame` imperative sync).

## [2026-12-30] Agent: Antigravity (Gemini Neon) | Branch: `feat/m2-physics`
- **Completed:** `M3-04` (`22e4282`) — **Milestone 3 (`M3-01`–`M3-04`) COMPLETE.** Built `≥1280×800` 3-column dashboard UI (`DashboardLayout`, `TopControlBar` with `[29er | Mullet]`, context-aware `TuningSidebar`, `TransportAndLiveBar`, `KpiTelemetryStrip`, `styles.css`).
- **Key Files:** `src/ui/{styles.css,TopControlBar.tsx,TuningSidebar.tsx,TransportAndLiveBar.tsx,KpiTelemetryStrip.tsx,DashboardLayout.tsx,index.ts}`.
- **Verification:** `npx tsc --noEmit` (0 errors) and `npm run build` (clean Vite bundle, 224.46 kB).
- **Gotchas / Locked Decisions:** `src/types/**`, `src/data/models.ts`, `src/physics/**`, and `src/App.tsx` untouched. Viewport HUD, Live telemetry readout, and Trail Run scrubber update via DOM refs inside `playbackController.subscribeFrame` (0 React re-renders). Stopped cleanly at last M3 task per user instruction.
- **Unblocked Next:** `M4-01` (isolated procedural Three.js rigs: Fox 38, Float X2, Super Deluxe Coil).













