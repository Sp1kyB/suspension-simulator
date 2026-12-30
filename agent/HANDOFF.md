# Agent Handoff Log
<!-- Keep ONLY the latest 5 entries (max 10 lines each); older history lives in git log -->

## [2026-12-30] Agent: Claude remediation lead (opus) | Branch: `fix/audit-remediation`
- **Completed:** ISS-002, ISS-003, ISS-004, ISS-013, ISS-014, ISS-054 (`2ad1d66`), cluster 1B. Predictive substepping, softer documented backstop, stiffer rear bumpers, recalibrated coil HBO; 768-corner energy/NaN tests.
- **Verification:** Tests 70 passed (70); typecheck and build pass.
- **Gotchas:** 95/115 kg can still bottom out at HBO 5. Rear spring curve and HBO 5 dyno curve may exceed locked chart axes (check in ISS-065/066).
- **Next:** Cluster 1C (air sag, KPIs, scenarios).

## [2026-12-30] Agent: Claude remediation lead (sonnet) | Branch: `fix/audit-remediation`
- **Completed:** ISS-001, ISS-005, ISS-006 (`090f288`), cluster 1A. Charts survive platform switches; rocker angle follows shock stroke on the bench; Trail Run/Full Bike force In-Frame.
- **Verification:** Tests 55 passed (55); typecheck and build pass.
- **Gotchas:** Test DOM shim now lives in tests/helpers/minimalDomShim.ts.
- **Next:** Cluster 1B (end-stop, RK4 stability, HBO).

## [2026-12-30] Agent: Antigravity (Gemini Helium) | Branch: `feat/sim-implementation`
- **Completed:** `M5-03` (audit-pass, no code edits) — **Milestone 5 (`M5-01`–`M5-03`) & ALL TASKS (`M1-01`–`M5-03`) COMPLETE.** Final release sign-off, `package.json` scripts check, `1280×800–2560×1440` responsive CSS audit, full test suite, production bundle, and `< 4.0 ms` frame-budget smoke check all passed.
- **Key Files:** Audited `package.json`, `src/ui/styles.css` (zero source/config changes; `src/types/**`, `src/data/models.ts` untouched).
- **Verification:** `npm run typecheck` (0 errors); `npx vitest run` (7/7 files, 41/41 tests, 1.50 s); `npm run build` (635 modules, worker 46.52 kB, css 13.22 kB, index 1,310.40 kB / gzip 373.21 kB, 2.99 s).
- **Frame Budget (600 frames @ 60 fps):** Trail Run tick `0.0012 ms`, Live Drop advance+tick `0.0677 ms`, Live Dyno advance+tick `0.0089 ms` (all well under `< 4.0 ms`; one-shot Trail Run compute `38.7 ms`). Note: minor non-blocking ultrawide sidebar expansion (`~624 px` @ `2560 px`) and standard Vite >500 kB chunk warning on Three.js/R3F bundle.
- **Unblocked Next:** None — all tasks in `agent/TASKS.md` are `[x]`. Ready for PR / merge review and manual browser DevTools visual check.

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
