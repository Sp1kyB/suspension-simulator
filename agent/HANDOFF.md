# Agent Handoff Log
<!-- Keep ONLY the latest 5 entries (max 10 lines each); older history lives in git log -->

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

## [2026-12-30] Agent: Claude remediation lead (opus) | Branch: `fix/audit-remediation`
- **Completed:** ISS-008, ISS-009, ISS-010, ISS-011, ISS-012, ISS-037 (`c1e4049`), cluster 1C. Air charge anchored at static sag, full-rate peak/RMS g, spatial mixedEnduro, Table C base damping honoured.
- **Verification:** Tests 85 passed (85); typecheck and build pass.
- **Gotchas:** Calibration side effects to review: fork hangs ~5 mm short of top-out in the air; air springs softer deep (Fox 38 12 m/s square-edge peak g 40 to 82); HBO 5 is now 48000.
- **Next:** Cluster 1D (worker flow, solve speed).

## [2026-12-30] Agent: Claude remediation lead (opus) | Branch: `fix/audit-remediation`
- **Completed:** ISS-002, ISS-003, ISS-004, ISS-013, ISS-014, ISS-054 (`2ad1d66`), cluster 1B. Predictive substepping, softer documented backstop, stiffer rear bumpers, recalibrated coil HBO; 768-corner energy/NaN tests.
- **Verification:** Tests 70 passed (70); typecheck and build pass.
- **Gotchas:** 95/115 kg can still bottom out at HBO 5. Rear spring curve and HBO 5 dyno curve may exceed locked chart axes (check in ISS-065/066).
- **Next:** Cluster 1C (air sag, KPIs, scenarios).
