# Issue Tracker

Issues are tracked in [GitHub Issues](https://github.com/Sp1kyB/suspension-simulator/issues). Audit findings carry the [`audit` label](https://github.com/Sp1kyB/suspension-simulator/issues?q=label%3Aaudit), and their full write-ups live there. File new issues there, not in this file.

This page is a snapshot taken at `v1.1.0` that maps the `v1.0.0` audit IDs to issue numbers. Release notes are in [CHANGELOG.md](../../CHANGELOG.md). The underlying `v1.0.0` records are historical and their statuses are not updated: raw reports [Claude-issue-tracker.md](./Claude-issue-tracker.md) and [antigravity-v1.0.0-audit.md](./antigravity-v1.0.0-audit.md) (each uses its own `ISS` numbering), plus the merged [v1.0.0-triage-and-strategy.md](./v1.0.0-triage-and-strategy.md) that deduplicated them into the 75 canonical audit IDs below.

## Open (6)

| Audit ID | Issue | Priority | Title |
| :--- | :---: | :---: | :--- |
| ISS-038 | [#47](https://github.com/Sp1kyB/suspension-simulator/issues/47) | `P2` | Closing LSC does not reduce berm dive on Float X2 (`63.82%` open vs. `63.97%` closed) |
| ISS-071 | [#80](https://github.com/Sp1kyB/suspension-simulator/issues/80) | `P3` | Naming & finish mismatch: `Performance Elite` (docs) vs. `Factory` / Kashima (code/3D) |
| ISS-072 | [#81](https://github.com/Sp1kyB/suspension-simulator/issues/81) | `P3` | `--passWithNoTests` allows empty suite; missing lint script, `engines`, and `LICENSE` |
| ISS-073 | [#82](https://github.com/Sp1kyB/suspension-simulator/issues/82) | `P3` | Branded SI unit types declared in `src/types/suspension.ts` but unused *(frozen contract)* |
| ISS-074 | [#83](https://github.com/Sp1kyB/suspension-simulator/issues/83) | `P3` | Rig, controller & telemetry assume single active end *(4-DOF prep; frozen contract)* |
| ISS-075 | [#84](https://github.com/Sp1kyB/suspension-simulator/issues/84) | `P3` | Duplicate M2–M3 commits in `git log` from merge `332bddf` & `2` stale archive links |

## Solved (69)

| Audit ID | Issue | Priority | Title | Commit |
| :--- | :---: | :---: | :--- | :---: |
| ISS-001 | [#10](https://github.com/Sp1kyB/suspension-simulator/issues/10) | `P0` | `SpringCurveChart` & `DamperDynoChart` go permanently blank on platform switch | `090f288` |
| ISS-002 | [#11](https://github.com/Sp1kyB/suspension-simulator/issues/11) | `P0` | Non-finite acceleration crash on Fox 38 GRIP X2 `115 kg / 50 PSI / 2.0 m` drop | `2ad1d66` |
| ISS-003 | [#12](https://github.com/Sp1kyB/suspension-simulator/issues/12) | `P0` | End-stop wall injects `> 1 J` energy in `40/768` corners (up to `+543.5 J`) | `2ad1d66` |
| ISS-004 | [#13](https://github.com/Sp1kyB/suspension-simulator/issues/13) | `P0` | Hidden ultra-stiff solid wall carries default `75 kg` hits (`134 g` spike on Super Deluxe) | `2ad1d66` |
| ISS-005 | [#14](https://github.com/Sp1kyB/suspension-simulator/issues/14) | `P0` | Rear shock lower eyelet detaches in Full Bike + Live Dyno (`1:1 Direct Bench`) | `090f288` |
| ISS-006 | [#15](https://github.com/Sp1kyB/suspension-simulator/issues/15) | `P0` | Full Bike Trail Run stays stuck on `1:1 Bench` after Live Dyno round-trip (ADR-02 break) | `090f288` |
| ISS-007 | [#16](https://github.com/Sp1kyB/suspension-simulator/issues/16) | `P1` | Rapid slider drags drop all overtaken worker replies (`3.6 s` KPI stall) | `249684d` |
| ISS-008 | [#17](https://github.com/Sp1kyB/suspension-simulator/issues/17) | `P1` | Air springs start at isothermal sag (`γ=1.0`) but run polytropic (`γ=1.2`) from top-out | `c1e4049` |
| ISS-009 | [#18](https://github.com/Sp1kyB/suspension-simulator/issues/18) | `P1` | Packing KPI biased by up to `-3.8%` on air models due to static vs. dynamic rest sag | `c1e4049` |
| ISS-010 | [#19](https://github.com/Sp1kyB/suspension-simulator/issues/19) | `P1` | Peak `g` and RMS computed from `500 Hz` output, missing ~30% of true impact peaks | `c1e4049` |
| ISS-011 | [#20](https://github.com/Sp1kyB/suspension-simulator/issues/20) | `P1` | `mixedEnduro` trail scenario cancels out Rider Speed slider (`2.0–15.0 m/s`) | `c1e4049` |
| ISS-012 | [#21](https://github.com/Sp1kyB/suspension-simulator/issues/21) | `P1` | Table C `base_Ns_m` never read; GRIP X2 / GRIP2 damping off by up to `17%` | `c1e4049` |
| ISS-013 | [#22](https://github.com/Sp1kyB/suspension-simulator/issues/22) | `P1` | Super Deluxe Coil HBO `1–5` cuts bumper force only `6%` and still bottoms out twice | `2ad1d66` |
| ISS-014 | [#23](https://github.com/Sp1kyB/suspension-simulator/issues/23) | `P1` | Convergence fails on `8/176` mass/speed runs (up to `23.1%` RMS `g` error vs. `32 kHz`) | `2ad1d66` |
| ISS-015 | [#24](https://github.com/Sp1kyB/suspension-simulator/issues/24) | `P1` | Trail solve takes `67–132 ms` (`93 ms` browser) vs. `1.2–2.5 ms` documented target | `249684d` |
| ISS-016 | [#25](https://github.com/Sp1kyB/suspension-simulator/issues/25) | `P1` | `1280×800` & `1440×900` Live viewport overflow, truncated KPI/Pin labels & topbar wrap | `5451e08` |
| ISS-017 | [#26](https://github.com/Sp1kyB/suspension-simulator/issues/26) | `P1` | Fox 38 crown bridge rotated `90°` perpendicular to stanchions | `5451e08` |
| ISS-018 | [#27](https://github.com/Sp1kyB/suspension-simulator/issues/27) | `P1` | Terrain height lifts Full Bike off static ground plane & out of frame (`IN CONTACT` hover) | `5451e08` |
| ISS-019 | [#28](https://github.com/Sp1kyB/suspension-simulator/issues/28) | `P1` | Full Bike pitch fixed at `0`; passive tyre hovers `18.8 mm` or sinks `28.9 mm` at sag | `5451e08` |
| ISS-020 | [#29](https://github.com/Sp1kyB/suspension-simulator/issues/29) | `P1` | Rider weight input clamps on every keystroke, breaking multi-digit typing | `54375c5` |
| ISS-021 | [#30](https://github.com/Sp1kyB/suspension-simulator/issues/30) | `P1` | Pinning Baseline A in Live mode pairs live buffer with stale Trail KPIs | `54375c5` |
| ISS-022 | [#31](https://github.com/Sp1kyB/suspension-simulator/issues/31) | `P1` | Live Dyno `1:1` shows `-1.0%` sag on Float X2 & keeps stale Trail KPI cards visible | `54375c5` |
| ISS-023 | [#32](https://github.com/Sp1kyB/suspension-simulator/issues/32) | `P1` | Baseline A deltas compare mismatched platform, scenario, and speed without flagging | `54375c5` |
| ISS-024 | [#33](https://github.com/Sp1kyB/suspension-simulator/issues/33) | `P1` | Unrecoverable Live mode freeze after worker error ("Drop Now" stops responding) | `249684d` |
| ISS-025 | [#34](https://github.com/Sp1kyB/suspension-simulator/issues/34) | `P1` | Paused Live shaker stops worker; dial/model edits ignored & resume resets to `t=0` | `249684d` |
| ISS-026 | [#35](https://github.com/Sp1kyB/suspension-simulator/issues/35) | `P1` | Timeline scrubber does not pause playback while dragging thumb | `54375c5` |
| ISS-027 | [#36](https://github.com/Sp1kyB/suspension-simulator/issues/36) | `P1` | Stability test checks only `8` correlated cases on `29er` (missed `ISS-002` crash) | `326b577` |
| ISS-028 | [#37](https://github.com/Sp1kyB/suspension-simulator/issues/37) | `P1` | Gate 2 test mocks `uPlot` & omits real App, 3D canvas, worker, store & rig invariants | `326b577` |
| ISS-029 | [#38](https://github.com/Sp1kyB/suspension-simulator/issues/38) | `P2` | In-flight `RUN_COMPLETE` overwrites `staticSag` after switching to Live mode | `5a59d69` |
| ISS-030 | [#39](https://github.com/Sp1kyB/suspension-simulator/issues/39) | `P2` | Full Bike wheels clip edges, Drop Test spawns above frame & dark frame low contrast | `e3de4b4` |
| ISS-031 | [#40](https://github.com/Sp1kyB/suspension-simulator/issues/40) | `P2` | Isolated Fox 38 steerer, dials, and dropouts cropped at top and bottom | `e3de4b4` |
| ISS-032 | [#41](https://github.com/Sp1kyB/suspension-simulator/issues/41) | `P2` | Live Dyno shaker frequency changes cause a phase discontinuity jump | `bbcecf7` |
| ISS-033 | [#42](https://github.com/Sp1kyB/suspension-simulator/issues/42) | `P2` | Ghost dot freezes at stale Trail Run position and keeps drawing in Live mode | `5a59d69` |
| ISS-034 | [#43](https://github.com/Sp1kyB/suspension-simulator/issues/43) | `P2` | `KpiTelemetryStrip` colors all metrics as "lower is better" (sag, travel, packing) | `5a59d69` |
| ISS-035 | [#44](https://github.com/Sp1kyB/suspension-simulator/issues/44) | `P2` | `SpringCurveChart` sag line misses redraw in Live when weight/wheel changes sag | `5a59d69` |
| ISS-036 | [#45](https://github.com/Sp1kyB/suspension-simulator/issues/45) | `P2` | Square-edge hits produce ~2× spec shaft velocities (`8.7–8.9` fork / `3.6 m/s` shock) | `bbcecf7` |
| ISS-037 | [#46](https://github.com/Sp1kyB/suspension-simulator/issues/46) | `P2` | `mixedEnduro` has undocumented ramp at `8.3 s` overlapping root garden before drop | `c1e4049` |
| ISS-039 | [#48](https://github.com/Sp1kyB/suspension-simulator/issues/48) | `P2` | Telemetry writer silently substitutes prior acceleration on non-finite value | `bbcecf7` |
| ISS-040 | [#49](https://github.com/Sp1kyB/suspension-simulator/issues/49) | `P2` | Live trace `copyWithin` shifts at `500 Hz` & clones `140 KB` + curves at `60 Hz` | `8adf8da` |
| ISS-041 | [#50](https://github.com/Sp1kyB/suspension-simulator/issues/50) | `P2` | `TravelTraceChart` rebuilds full trace `60×/s` in Live & allocates ghost array per frame | `8adf8da` |
| ISS-042 | [#51](https://github.com/Sp1kyB/suspension-simulator/issues/51) | `P2` | Per-stage object allocations in `kinematicsAdapter` RK4 loop & per-frame pivot objects | `249684d` |
| ISS-043 | [#52](https://github.com/Sp1kyB/suspension-simulator/issues/52) | `P2` | Playback clock coupled solely to 3D canvas with no ErrorBoundary fallback | `5a59d69` |
| ISS-044 | [#53](https://github.com/Sp1kyB/suspension-simulator/issues/53) | `P2` | Unlabeled tuning sliders, missing `aria-pressed`, and removed focus outlines | `5a59d69` |
| ISS-045 | [#54](https://github.com/Sp1kyB/suspension-simulator/issues/54) | `P2` | Fox 38 lacks rebound dials; internal air tokens invisible with no cutaway/indicator | `d2a2511` |
| ISS-046 | [#55](https://github.com/Sp1kyB/suspension-simulator/issues/55) | `P2` | Float X2 LSC and LSR dials lack pointer marks, hiding rotation | `d2a2511` |
| ISS-047 | [#56](https://github.com/Sp1kyB/suspension-simulator/issues/56) | `P2` | Full Bike passive end uses hard-coded setup instead of user's `perPlatformTuning` | `e3de4b4` |
| ISS-048 | [#57](https://github.com/Sp1kyB/suspension-simulator/issues/57) | `P2` | Golden feel LSR pogo test passes even with rebound fully closed (and opens HSR) | `bbcecf7` |
| ISS-049 | [#58](https://github.com/Sp1kyB/suspension-simulator/issues/58) | `P2` | Token progression test circular on matched sag & misses `0→3` token baseline | `bbcecf7` |
| ISS-050 | [#59](https://github.com/Sp1kyB/suspension-simulator/issues/59) | `P2` | Golden LSR packing & HSC separation tests run on GRIP X2 only | `bbcecf7` |
| ISS-051 | [#60](https://github.com/Sp1kyB/suspension-simulator/issues/60) | `P2` | Energy decay test allows `+0.05 J/ms` vs. `7e-10 J` measured numerical noise | `bbcecf7` |
| ISS-052 | [#61](https://github.com/Sp1kyB/suspension-simulator/issues/61) | `P2` | Loose tolerances in `springs`, `kinematicsClosure`, and `scenariosAndKpis` tests | `bbcecf7` |
| ISS-053 | [#62](https://github.com/Sp1kyB/suspension-simulator/issues/62) | `P2` | `README.md` prematurely claims "Gates 1–3 Passed" and "locked 60 fps" | `326b577` |
| ISS-054 | [#63](https://github.com/Sp1kyB/suspension-simulator/issues/63) | `P2` | Five wall constants & `16×` substep tier untagged (`[CALIBRATED ESTIMATE]`, Rule 4) | `2ad1d66` |
| ISS-055 | [#64](https://github.com/Sp1kyB/suspension-simulator/issues/64) | `P2` | `implementation_plan.md` wireframe `~3.18 g` peak contradicts `12.25 g` default run | `6da913f` |
| ISS-056 | [#65](https://github.com/Sp1kyB/suspension-simulator/issues/65) | `P2` | Missing `.github/` CI workflow enforcing typecheck, tests, and build on PRs | `6da913f` |
| ISS-057 | [#66](https://github.com/Sp1kyB/suspension-simulator/issues/66) | `P2` | `npm audit` reports `2` critical & `1` moderate vulnerabilities in Vitest dev chain | `6da913f` |
| ISS-058 | [#67](https://github.com/Sp1kyB/suspension-simulator/issues/67) | `P3` | `staticSagSolver` omits `model.maxStroke_m` on `evaluateEndStopForce` | `bbcecf7` |
| ISS-059 | [#68](https://github.com/Sp1kyB/suspension-simulator/issues/68) | `P3` | Air spring dimple blend creates small negative-stiffness notch (`0.5–1.6 N`) | `d2a2511` |
| ISS-060 | [#69](https://github.com/Sp1kyB/suspension-simulator/issues/69) | `P3` | Damper zero-velocity slope jump contradicts `C-infinity` wording in docs/comments | `d2a2511` |
| ISS-061 | [#70](https://github.com/Sp1kyB/suspension-simulator/issues/70) | `P3` | Tyre contact cutoff introduces small `0.4 N` step (`15 N` at `5 m/s` closing speed) | `d2a2511` |
| ISS-062 | [#71](https://github.com/Sp1kyB/suspension-simulator/issues/71) | `P3` | Table C damping ratios do not state their stiffness basis | `d2a2511` |
| ISS-063 | [#72](https://github.com/Sp1kyB/suspension-simulator/issues/72) | `P3` | Super Deluxe Coil self-intersects past `~53 mm` & bumper enters body past `~34 mm` | `d2a2511` |
| ISS-064 | [#73](https://github.com/Sp1kyB/suspension-simulator/issues/73) | `P3` | Fox 38 arch touches crown near full travel; GRIP2 vs. GRIP X2 visual diff too subtle | `d2a2511` |
| ISS-065 | [#74](https://github.com/Sp1kyB/suspension-simulator/issues/74) | `P3` | Out-of-range ghost dot clamped to chart border with no edge marker | `d2a2511` |
| ISS-066 | [#75](https://github.com/Sp1kyB/suspension-simulator/issues/75) | `P3` | Spring chart dot includes bumper damping omitted by curve, lifting off near bottom-out | `d2a2511` |
| ISS-067 | [#76](https://github.com/Sp1kyB/suspension-simulator/issues/76) | `P3` | `TravelTraceChart` `SAG` label under trace, last time tick clipped, low-contrast ghost | `d2a2511` |
| ISS-068 | [#77](https://github.com/Sp1kyB/suspension-simulator/issues/77) | `P3` | At `2560 px`, sidebar stretches wide and leaves half its vertical height empty | `d2a2511` |
| ISS-069 | [#78](https://github.com/Sp1kyB/suspension-simulator/issues/78) | `P3` | Production bundle `index-*.js` is `1,310.40 kB` (Vite `>500 kB` warning) | `8adf8da` |
| ISS-070 | [#79](https://github.com/Sp1kyB/suspension-simulator/issues/79) | `P3` | Stale Gate 2/M3 notes, commit SHAs, file tree, M4 UI placeholder & `HANDOFF` whitespace | `6da913f` |
