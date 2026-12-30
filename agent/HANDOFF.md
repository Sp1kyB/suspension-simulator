# Agent Handoff Log
<!-- Keep ONLY the latest 5 entries (max 10 lines each); older history lives in git log -->

## [2026-12-30] Agent: Claude remediation lead (sonnet) | Branch: `fix/audit-remediation`
- **Completed:** ISS-029, ISS-033, ISS-034, ISS-035, ISS-043, ISS-044 (`5a59d69`), cluster WS-F. Late replies can't overwrite Live state, ghost dot hidden in Live, KPI colours by target, sag line redraws, 3D error boundary, a11y labels and focus.
- **Verification:** Tests 153 passed (153); typecheck and build pass.
- **Gotchas:** Silent WebGL context loss has no fallback UI (untested).
- **Next:** WS-G (ISS-030, 031, 047).

## [2026-12-30] Agent: Claude remediation lead (opus+haiku) | Branch: `fix/audit-remediation`
- **Completed:** ISS-027, ISS-028, ISS-053 (`326b577`), cluster 1G. Full 1,536-drop Gate 1 matrix, 8 Playwright smoke tests on the real app (npm run test:e2e), README claims made accurate.
- **Verification:** Tests 143 passed (143); typecheck and build pass.
- **Gotchas:** Wave 1 (v1.0.1) complete. Real-GPU 60 fps and GC pauses still unverified; no CI yet (ISS-056).
- **Next:** Wave 2: WS-F (ISS-029, 033, 034, 035, 043, 044).

## [2026-12-30] Agent: Claude remediation lead (sonnet+opus) | Branch: `fix/audit-remediation`
- **Completed:** ISS-016, ISS-017, ISS-018, ISS-019 (`5451e08`), cluster 1F. One-row top bar with no overflow at 1280/1440, Fox 38 crown fixed, terrain-relative heave, analytic pitch from both axles.
- **Verification:** Tests 140 passed (140); typecheck and build pass.
- **Gotchas:** Live Dyno moves the Full Bike chassis now; default Full Bike camera still clips the rear wheel (ISS-030). types/telemetry.ts comment still says pitch = 0 (needs sign-off).
- **Next:** Cluster 1G (Gate 1/2 verification, README).

## [2026-12-30] Agent: Claude remediation lead (sonnet) | Branch: `fix/audit-remediation`
- **Completed:** ISS-020, ISS-021, ISS-022, ISS-023, ISS-026 (`54375c5`), cluster 1E. Weight field commits on blur, Baseline A is one trail snapshot with context, N/A for bench/live KPIs, scrub pauses playback.
- **Verification:** Tests 117 passed (117); typecheck and build pass.
- **Gotchas:** Baseline A ghost traces still draw across mismatched platform/scenario; only deltas are guarded.
- **Next:** Cluster 1F (3D geometry, grounding, layout).

## [2026-12-30] Agent: Claude remediation lead (opus) | Branch: `fix/audit-remediation`
- **Completed:** ISS-007, ISS-015, ISS-024, ISS-025, ISS-042 (`249684d`), cluster 1D. One-in-flight worker queue with latest-wins, live pause keeps the session, crash recovery, hot loop 20-40% faster.
- **Verification:** Tests 102 passed (102); typecheck and build pass.
- **Gotchas:** Trail solve is 20-50 ms, not 1.2-2.5 ms (docs corrected). PAUSE_LIVE/RESUME_LIVE are private to src/worker/requestHandler.ts, outside the frozen contract.
- **Next:** Cluster 1E (inputs, Baseline A, scrubbing).
