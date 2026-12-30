# Agent Handoff Log
<!-- Keep ONLY the latest 5 entries (max 10 lines each); older history lives in git log -->

## [2026-12-30] Agent: Claude remediation lead (sonnet) | Branch: `fix/audit-remediation`
- **Completed:** ISS-045, ISS-046, ISS-059, ISS-060, ISS-061, ISS-062, ISS-063, ISS-064, ISS-065, ISS-066, ISS-067, ISS-068 (`d2a2511`), cluster WS-K. 3D, chart, physics-continuity and sidebar polish, with out-of-range markers on fixed axes.
- **Verification:** Tests 239 passed (239); typecheck and build pass.
- **Gotchas:** Table C ratios are 0.37-0.52 compression and 0.75-1.08 rebound on the stated basis (old targets 0.31-0.35 / 0.68-0.72), damping not retuned. Bumper hysteresis no longer in telemetry.
- **Next:** ISS-072, then final report.

## [2026-12-30] Agent: Claude remediation lead (opus+sonnet) | Branch: `fix/audit-remediation`
- **Completed:** ISS-040, ISS-041, ISS-069 (`8adf8da`), cluster WS-J. Ring-buffer live trace with delta messages (8.9 MB/s to 28 kB/s), throttled trace chart redraws, bundle split under 500 kB per chunk.
- **Verification:** Tests 218 passed (218); typecheck and build pass.
- **Gotchas:** packet.traceSlab is a view valid only until the next tick. Bundle split improves caching, not first load.
- **Next:** WS-K (ISS-045, 046, 059-068, 072).

## [2026-12-30] Agent: Claude remediation lead (sonnet+haiku) | Branch: `fix/audit-remediation`
- **Completed:** ISS-055, ISS-056, ISS-057, ISS-070 (`6da913f`), cluster WS-I. CI workflow, vitest 5 (npm audit 3 to 0), stale docs synced.
- **Verification:** Tests 213 passed (213); typecheck and build pass.
- **Gotchas:** Vitest 5 needs Node 22.12+. CI e2e frame-time limit (4 ms JS) could flake on slow runners.
- **Next:** Wave 3: WS-J (ISS-040, 041, 069).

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
