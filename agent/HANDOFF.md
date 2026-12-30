# Agent Handoff Log
<!-- Keep ONLY the latest 5 entries (max 10 lines each); older history lives in git log -->

## [2026-12-30] Agent: Claude remediation lead (opus) | Branch: `fix/audit-remediation`
- **Completed:** ISS-032, ISS-036, ISS-039, ISS-048, ISS-049, ISS-050, ISS-051, ISS-052, ISS-058 (`bbcecf7`), cluster WS-H. Continuous shaker phase, rounded square edges, Float X2 closed LSC 10000, strict non-finite check, hardened golden/energy/tolerance tests. ISS-038 partial (75 kg only).
- **Verification:** Tests 213 passed (213); typecheck and build pass.
- **Gotchas:** ISS-038: closing LSC still adds 0.2-0.5 pp berm dive at 95-115 kg. Square-Edge HBO test now runs at 15 m/s, same thresholds.
- **Next:** WS-I (ISS-055, 056, 057, 070).

## [2026-12-30] Agent: Claude remediation lead (sonnet) | Branch: `fix/audit-remediation`
- **Completed:** ISS-030, ISS-031, ISS-047 (`e3de4b4`), cluster WS-G. Camera fitted to model bounds and aspect, lighter frame, passive end uses stored tuning.
- **Verification:** Tests 165 passed (165); typecheck and build pass.
- **Gotchas:** Passive rear with fork active is always Float X2 (product decision). Window resize refits the camera and resets manual orbit.
- **Next:** WS-H (ISS-032, 036, 038, 039, 048-052, 058).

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
