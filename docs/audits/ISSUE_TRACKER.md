# Issue Tracker

Every [GitHub issue](https://github.com/Sp1kyB/suspension-simulator/issues) in one place, with its working status. `[ ]` open, `[~]` in progress, `[x]` resolved or closed.

127 issues: 5 open, 122 closed as of 2027-01-02. This tracker is for bugs; features and other work are in the local task lists (`Claudehandoff.md` / `Geminihandoff.md`), and 11 issues were moved there. Release notes are in [CHANGELOG.md](../../CHANGELOG.md). The `v1.0.0` records and the superseded `v1.1.0` physics review are historical: [Claude-issue-tracker.md](../archive/Claude-issue-tracker.md), [antigravity-v1.0.0-audit.md](../archive/antigravity-v1.0.0-audit.md) (each uses its own `ISS` numbering), [v1.0.0-triage-and-strategy.md](../archive/v1.0.0-triage-and-strategy.md), and [physics-review-v1.1.0.md](../archive/physics-review-v1.1.0.md). Current physics audit: [physics-review-v2.2.6.md](./physics-review-v2.2.6.md).

## Master Summary Table

| ID | Issue | Priority | Status | Title | Commit |
| :--- | :---: | :---: | :---: | :--- | :---: |
| AUD-158 | [#158](https://github.com/Sp1kyB/suspension-simulator/issues/158) | `P0` | `[x]` | Loaded front-fork Stribeck regularization escapes substepping (RK4 unstable) and erases stiction (`N-01`, `F-02`) | `aaee9bf` (PR #174) |
| AUD-159 | [#159](https://github.com/Sp1kyB/suspension-simulator/issues/159) | `P0` | `[x]` | Super Deluxe Coil HBO Pos 5 is RK4-unstable at `8 kHz` and uses linear `v` instead of turbulent `v\|v\|` (`N-02`, `F-03`) | `aaee9bf` (PR #174) |
| AUD-160 | [#160](https://github.com/Sp1kyB/suspension-simulator/issues/160) | `P1` | `[x]` | Fox 38 bushing overhang (`0.36 - stroke_m`) models an inverted USD fork instead of lower-casting bushings (`F-01`) | `aaee9bf` (PR #174) |
| AUD-161 | [#161](https://github.com/Sp1kyB/suspension-simulator/issues/161) | `P1` | `[x]` | Rear-delayed global `externalG` injects spurious `±6.26°` pitch swings on `bermsGOuts` (`F-05`) | `aaee9bf` (PR #174) |
| AUD-162 | [#162](https://github.com/Sp1kyB/suspension-simulator/issues/162) | `P1` | `[x]` | Super Deluxe Coil damper shaft diameter is `10.0 mm` vs. OEM `12.7 mm` (`1/2"`), understating gas force `38%` | `aaee9bf` (PR #174) |
| AUD-163 | [#163](https://github.com/Sp1kyB/suspension-simulator/issues/163) | `P1` | `[x]` | Float X2 HSR click curve has dead open half (`p = 5.267`, clicks `6–8` out flat at `1030 N·s/m`) (`F-10`) | `aaee9bf` (PR #174) |
| AUD-164 | [#164](https://github.com/Sp1kyB/suspension-simulator/issues/164) | `P2` | `[x]` | Float X2 LSC/LSR click range (`16`) conflicts with RideFox 2021–2024 manuals (`16–18` clicks out) | `aaee9bf` (PR #174) |
| AUD-165 | [#165](https://github.com/Sp1kyB/suspension-simulator/issues/165) | `P2` | `[x]` | Obsolete `AIR_STROKE_CLAMP_FRACTION` (`0.992`) creates a `1,559 N` bottom-out stiffness cliff on Float X2 (`F-09`) | `aaee9bf` (PR #174) |
| AUD-166 | [#166](https://github.com/Sp1kyB/suspension-simulator/issues/166) | `P2` | `[x]` | `500 Hz` slab aliasing in `computeKpis.ts` misses sub-millisecond bottom-out pulses and peaks (`N-05`) | `aaee9bf` (PR #174) |
| AUD-167 | [#167](https://github.com/Sp1kyB/suspension-simulator/issues/167) | `P2` | `[x]` | `LiveDyno` leaves `shaftVel_mps` nonzero when stroke is clamped at `[0.001, 0.995] * S_max` | `aaee9bf` (PR #174) |
| AUD-168 | [#168](https://github.com/Sp1kyB/suspension-simulator/issues/168) | `P2` | `[x]` | 6-DOF fidelity gaps: missing horizontal step impact (`F-06`), `+24%` fork unsprung KE (`F-07`), fixed HTA (`F-08`). `F-07` fixed in Stage 2.5; `F-06` and `F-08` in Stage 4 | `aaee9bf` (PR #174, `F-07`), `a34b038` (PR #184) |
| AUD-169 | [#169](https://github.com/Sp1kyB/suspension-simulator/issues/169) | `P3` | `[x]` | Stale `[VERIFIED]`/`VERIFIED_OEM` tags and contradicted spec/decision tables across docs and constants | PR-0 |
| AUD-177 | [#177](https://github.com/Sp1kyB/suspension-simulator/issues/177) | `P2` | `[x]` | Stage 3 test limits were loosened and hide wheel-speed jitter on a stationary bike | `13a8ec9` (PR #190) |
| AUD-178 | [#178](https://github.com/Sp1kyB/suspension-simulator/issues/178) | `P3` | `[ ]` | Pedalling does not deliver full torque at every speed and cadence, as the docs claim |  |
| GH-189 | [#189](https://github.com/Sp1kyB/suspension-simulator/issues/189) | `P3` | `[ ]` | Substep guard runs out of steps when spun wheels land on stationary ground |  |
| GH-183 | [#183](https://github.com/Sp1kyB/suspension-simulator/issues/183) | `P3` | `[ ]` | 3D camera refit distance varies with the bike's pose |  |
| GH-187 | [#187](https://github.com/Sp1kyB/suspension-simulator/issues/187) | `P3` | `[ ]` | Jump Line at 9 m/s: overshoots the first landing and the last touchdown pitches about 40 degrees nose-up |  |
| GH-155 | [#155](https://github.com/Sp1kyB/suspension-simulator/issues/155) | `P3` | `[ ]` | 3D view controls overlap the rig coupling buttons at `1280` and `1440 px` wide |  |
| GH-152 | [#152](https://github.com/Sp1kyB/suspension-simulator/issues/152) | `P2` | `[x]` | Full Bike floor grid shimmers at speed | `0a8b00f` |
| PHY-01 | [#88](https://github.com/Sp1kyB/suspension-simulator/issues/88) | `P0` | `[x]` | Unselected fork or shock is frozen at sag instead of simulated | `de1f9ef` |
| PHY-02 | [#89](https://github.com/Sp1kyB/suspension-simulator/issues/89) | `P0` | `[x]` | Rider is a rigid part of the frame, so impacts use too much travel | `fade3e5` |
| GH-138 | [#138](https://github.com/Sp1kyB/suspension-simulator/issues/138) | `P1` | `[x]` | Rebound physics seem off, too much bounce | `6fe4164` |
| PHY-03 | [#90](https://github.com/Sp1kyB/suspension-simulator/issues/90) | `P1` | `[x]` | Rear leverage curve does not match the bikes it is named after | `7f15b3e` |
| PHY-04 | [#91](https://github.com/Sp1kyB/suspension-simulator/issues/91) | `P2` | `[x]` | Pedalling and braking forces never reach the suspension | `90f44e9` (PR #176) |
| PHY-05 | [#92](https://github.com/Sp1kyB/suspension-simulator/issues/92) | `P2` | `[x]` | Square-edge terrain input is about half as abrupt as a real step | `2b1f4f4` |
| GH-103 | [#103](https://github.com/Sp1kyB/suspension-simulator/issues/103) | `P1` | `[x]` | Nothing bottoms out on stock settings with the full-bike model | `a34b038` (PR #184) |
| GH-104 | [#104](https://github.com/Sp1kyB/suspension-simulator/issues/104) | `P3` | `[x]` | Coil hydraulic bottom-out dial has almost no effect on the full bike | `6ce8d21` |
| GH-124 | [#124](https://github.com/Sp1kyB/suspension-simulator/issues/124) | `P2` | `[x]` | Rider's feet do not sit on the pedals of the experimental bike model | `2b54da5` |
| GH-125 | [#125](https://github.com/Sp1kyB/suspension-simulator/issues/125) | `P3` | `[x]` | Model wheel rotation so the simulator can show wheelspin | moved to `T-10` |
| GH-127 | [#127](https://github.com/Sp1kyB/suspension-simulator/issues/127) | `P2` | `[x]` | Sag O-rings on fork and shock should track maximum travel and reset each run | moved to `T-01` |
| GH-130 | [#130](https://github.com/Sp1kyB/suspension-simulator/issues/130) | `P2` | `[x]` | 29er/mullet selector does not change the Capra model | `2b54da5` |
| GH-131 | [#131](https://github.com/Sp1kyB/suspension-simulator/issues/131) | `P3` | `[x]` | Add physics modelling for different wheelset sizes | moved to `T-11` |
| GH-132 | [#132](https://github.com/Sp1kyB/suspension-simulator/issues/132) | `P2` | `[x]` | Draw the floor as a mesh grid so obstacles are easier to see | moved to `T-02` |
| GH-134 | [#134](https://github.com/Sp1kyB/suspension-simulator/issues/134) | `P2` | `[x]` | Add more terrain: 3D bumps, rocks, more preset trail runs and jump lines | moved to `T-09`; built in PR #181 |
| ISS-073 | [#82](https://github.com/Sp1kyB/suspension-simulator/issues/82) | `P3` | `[x]` | ISS-073: Branded SI unit types declared in `src/types/suspension.ts` but unused *(frozen contract)* | moved to `T-13` |
| ISS-074 | [#83](https://github.com/Sp1kyB/suspension-simulator/issues/83) | `P3` | `[x]` | ISS-074: Rig, controller & telemetry assume single active end *(4-DOF prep; frozen contract)* | `33a987b` |
| ISS-075 | [#84](https://github.com/Sp1kyB/suspension-simulator/issues/84) | `P3` | `[x]` | ISS-075: Duplicate M2–M3 commits in `git log` from merge `332bddf` & `2` stale archive links |  |
| PHY-09 | [#96](https://github.com/Sp1kyB/suspension-simulator/issues/96) | `P3` | `[x]` | Fork bushing friction is probably several times too low under load | `223241d` |
| GH-105 | [#105](https://github.com/Sp1kyB/suspension-simulator/issues/105) | `P3` | `[x]` | 12 s trail solve takes longer than the 100 ms target | moved to `T-16` |
| GH-106 | [#106](https://github.com/Sp1kyB/suspension-simulator/issues/106) | `P3` | `[x]` | Check Full Bike frame rate on a real graphics card | moved to `T-15` |
| GH-135 | [#135](https://github.com/Sp1kyB/suspension-simulator/issues/135) | `P2` | `[x]` | Browser tests time out on slow CI runners; fixed in `7095461` (PR #149) |  |
| GH-136 | [#136](https://github.com/Sp1kyB/suspension-simulator/issues/136) | `P3` | `[x]` | Capra model: no brake hose reaches the front caliper and the caliper overlaps the left fork leg | `2b54da5` |
| GH-126 | [#126](https://github.com/Sp1kyB/suspension-simulator/issues/126) | `P3` | `[x]` | Fine-tune the 3D bike model | dropped by the owner (`T-20`) |
| GH-128 | [#128](https://github.com/Sp1kyB/suspension-simulator/issues/128) | `P3` | `[x]` | Lower the saddle on the bike model | moved to `T-04` |
| GH-133 | [#133](https://github.com/Sp1kyB/suspension-simulator/issues/133) | `P3` | `[x]` | Add a toggle for realistic ground | moved to `T-05` |
| ISS-001 | [#10](https://github.com/Sp1kyB/suspension-simulator/issues/10) | `P0` | `[x]` | ISS-001: `SpringCurveChart` & `DamperDynoChart` go permanently blank on platform switch | `090f288` |
| ISS-002 | [#11](https://github.com/Sp1kyB/suspension-simulator/issues/11) | `P0` | `[x]` | ISS-002: Non-finite acceleration crash on Fox 38 GRIP X2 `115 kg / 50 PSI / 2.0 m` drop | `2ad1d66` |
| ISS-003 | [#12](https://github.com/Sp1kyB/suspension-simulator/issues/12) | `P0` | `[x]` | ISS-003: End-stop wall injects `> 1 J` energy in `40/768` corners (up to `+543.5 J`) | `2ad1d66` |
| ISS-004 | [#13](https://github.com/Sp1kyB/suspension-simulator/issues/13) | `P0` | `[x]` | ISS-004: Hidden ultra-stiff solid wall carries default `75 kg` hits (`134 g` spike on Super Deluxe) | `2ad1d66` |
| ISS-005 | [#14](https://github.com/Sp1kyB/suspension-simulator/issues/14) | `P0` | `[x]` | ISS-005: Rear shock lower eyelet detaches in Full Bike + Live Dyno (`1:1 Direct Bench`) | `090f288` |
| ISS-006 | [#15](https://github.com/Sp1kyB/suspension-simulator/issues/15) | `P0` | `[x]` | ISS-006: Full Bike Trail Run stays stuck on `1:1 Bench` after Live Dyno round-trip (ADR-02 break) | `090f288` |
| ISS-007 | [#16](https://github.com/Sp1kyB/suspension-simulator/issues/16) | `P1` | `[x]` | ISS-007: Rapid slider drags drop all overtaken worker replies (`3.6 s` KPI stall) | `249684d` |
| ISS-008 | [#17](https://github.com/Sp1kyB/suspension-simulator/issues/17) | `P1` | `[x]` | ISS-008: Air springs start at isothermal sag (`γ=1.0`) but run polytropic (`γ=1.2`) from top-out | `c1e4049` |
| ISS-009 | [#18](https://github.com/Sp1kyB/suspension-simulator/issues/18) | `P1` | `[x]` | ISS-009: Packing KPI biased by up to `-3.8%` on air models due to static vs. dynamic rest sag | `c1e4049` |
| ISS-010 | [#19](https://github.com/Sp1kyB/suspension-simulator/issues/19) | `P1` | `[x]` | ISS-010: Peak `g` and RMS computed from `500 Hz` output, missing ~30% of true impact peaks | `c1e4049` |
| ISS-011 | [#20](https://github.com/Sp1kyB/suspension-simulator/issues/20) | `P1` | `[x]` | ISS-011: `mixedEnduro` trail scenario cancels out Rider Speed slider (`2.0–15.0 m/s`) | `c1e4049` |
| ISS-012 | [#21](https://github.com/Sp1kyB/suspension-simulator/issues/21) | `P1` | `[x]` | ISS-012: Table C `base_Ns_m` never read; GRIP X2 / GRIP2 damping off by up to `17%` | `c1e4049` |
| ISS-013 | [#22](https://github.com/Sp1kyB/suspension-simulator/issues/22) | `P1` | `[x]` | ISS-013: Super Deluxe Coil HBO `1–5` cuts bumper force only `6%` and still bottoms out twice | `2ad1d66` |
| ISS-014 | [#23](https://github.com/Sp1kyB/suspension-simulator/issues/23) | `P1` | `[x]` | ISS-014: Convergence fails on `8/176` mass/speed runs (up to `23.1%` RMS `g` error vs. `32 kHz`) | `2ad1d66` |
| ISS-015 | [#24](https://github.com/Sp1kyB/suspension-simulator/issues/24) | `P1` | `[x]` | ISS-015: Trail solve takes `67–132 ms` (`93 ms` browser) vs. `1.2–2.5 ms` documented target | `249684d` |
| ISS-016 | [#25](https://github.com/Sp1kyB/suspension-simulator/issues/25) | `P1` | `[x]` | ISS-016: `1280×800` & `1440×900` Live viewport overflow, truncated KPI/Pin labels & topbar wrap | `5451e08` |
| ISS-017 | [#26](https://github.com/Sp1kyB/suspension-simulator/issues/26) | `P1` | `[x]` | ISS-017: Fox 38 crown bridge rotated `90°` perpendicular to stanchions | `5451e08` |
| ISS-018 | [#27](https://github.com/Sp1kyB/suspension-simulator/issues/27) | `P1` | `[x]` | ISS-018: Terrain height lifts Full Bike off static ground plane & out of frame (`IN CONTACT` hover) | `5451e08` |
| ISS-019 | [#28](https://github.com/Sp1kyB/suspension-simulator/issues/28) | `P1` | `[x]` | ISS-019: Full Bike pitch fixed at `0`; passive tyre hovers `18.8 mm` or sinks `28.9 mm` at sag | `5451e08` |
| ISS-020 | [#29](https://github.com/Sp1kyB/suspension-simulator/issues/29) | `P1` | `[x]` | ISS-020: Rider weight input clamps on every keystroke, breaking multi-digit typing | `54375c5` |
| ISS-021 | [#30](https://github.com/Sp1kyB/suspension-simulator/issues/30) | `P1` | `[x]` | ISS-021: Pinning Baseline A in Live mode pairs live buffer with stale Trail KPIs | `54375c5` |
| ISS-022 | [#31](https://github.com/Sp1kyB/suspension-simulator/issues/31) | `P1` | `[x]` | ISS-022: Live Dyno `1:1` shows `-1.0%` sag on Float X2 & keeps stale Trail KPI cards visible | `54375c5` |
| ISS-023 | [#32](https://github.com/Sp1kyB/suspension-simulator/issues/32) | `P1` | `[x]` | ISS-023: Baseline A deltas compare mismatched platform, scenario, and speed without flagging | `54375c5` |
| ISS-024 | [#33](https://github.com/Sp1kyB/suspension-simulator/issues/33) | `P1` | `[x]` | ISS-024: Unrecoverable Live mode freeze after worker error ("Drop Now" stops responding) | `249684d` |
| ISS-025 | [#34](https://github.com/Sp1kyB/suspension-simulator/issues/34) | `P1` | `[x]` | ISS-025: Paused Live shaker stops worker; dial/model edits ignored & resume resets to `t=0` | `249684d` |
| ISS-026 | [#35](https://github.com/Sp1kyB/suspension-simulator/issues/35) | `P1` | `[x]` | ISS-026: Timeline scrubber does not pause playback while dragging thumb | `54375c5` |
| ISS-027 | [#36](https://github.com/Sp1kyB/suspension-simulator/issues/36) | `P1` | `[x]` | ISS-027: Stability test checks only `8` correlated cases on `29er` (missed `ISS-002` crash) | `326b577` |
| ISS-028 | [#37](https://github.com/Sp1kyB/suspension-simulator/issues/37) | `P1` | `[x]` | ISS-028: Gate 2 test mocks `uPlot` & omits real App, 3D canvas, worker, store & rig invariants | `326b577` |
| ISS-029 | [#38](https://github.com/Sp1kyB/suspension-simulator/issues/38) | `P2` | `[x]` | ISS-029: In-flight `RUN_COMPLETE` overwrites `staticSag` after switching to Live mode | `5a59d69` |
| ISS-030 | [#39](https://github.com/Sp1kyB/suspension-simulator/issues/39) | `P2` | `[x]` | ISS-030: Full Bike wheels clip edges, Drop Test spawns above frame & dark frame low contrast | `e3de4b4` |
| ISS-031 | [#40](https://github.com/Sp1kyB/suspension-simulator/issues/40) | `P2` | `[x]` | ISS-031: Isolated Fox 38 steerer, dials, and dropouts cropped at top and bottom | `e3de4b4` |
| ISS-032 | [#41](https://github.com/Sp1kyB/suspension-simulator/issues/41) | `P2` | `[x]` | ISS-032: Live Dyno shaker frequency changes cause a phase discontinuity jump | `bbcecf7` |
| ISS-033 | [#42](https://github.com/Sp1kyB/suspension-simulator/issues/42) | `P2` | `[x]` | ISS-033: Ghost dot freezes at stale Trail Run position and keeps drawing in Live mode | `5a59d69` |
| ISS-034 | [#43](https://github.com/Sp1kyB/suspension-simulator/issues/43) | `P2` | `[x]` | ISS-034: `KpiTelemetryStrip` colors all metrics as "lower is better" (sag, travel, packing) | `5a59d69` |
| ISS-035 | [#44](https://github.com/Sp1kyB/suspension-simulator/issues/44) | `P2` | `[x]` | ISS-035: `SpringCurveChart` sag line misses redraw in Live when weight/wheel changes sag | `5a59d69` |
| ISS-036 | [#45](https://github.com/Sp1kyB/suspension-simulator/issues/45) | `P2` | `[x]` | ISS-036: Square-edge hits produce ~2× spec shaft velocities (`8.7–8.9` fork / `3.6 m/s` shock) | `bbcecf7` |
| ISS-037 | [#46](https://github.com/Sp1kyB/suspension-simulator/issues/46) | `P2` | `[x]` | ISS-037: `mixedEnduro` has undocumented ramp at `8.3 s` overlapping root garden before drop | `c1e4049` |
| ISS-038 | [#47](https://github.com/Sp1kyB/suspension-simulator/issues/47) | `P2` | `[x]` | ISS-038: Closing LSC does not reduce berm dive on Float X2 (`63.82%` open vs. `63.97%` closed) | `22bf1da` |
| ISS-039 | [#48](https://github.com/Sp1kyB/suspension-simulator/issues/48) | `P2` | `[x]` | ISS-039: Telemetry writer silently substitutes prior acceleration on non-finite value | `bbcecf7` |
| ISS-040 | [#49](https://github.com/Sp1kyB/suspension-simulator/issues/49) | `P2` | `[x]` | ISS-040: Live trace `copyWithin` shifts at `500 Hz` & clones `140 KB` + curves at `60 Hz` | `8adf8da` |
| ISS-041 | [#50](https://github.com/Sp1kyB/suspension-simulator/issues/50) | `P2` | `[x]` | ISS-041: `TravelTraceChart` rebuilds full trace `60×/s` in Live & allocates ghost array per frame | `8adf8da` |
| ISS-042 | [#51](https://github.com/Sp1kyB/suspension-simulator/issues/51) | `P2` | `[x]` | ISS-042: Per-stage object allocations in `kinematicsAdapter` RK4 loop & per-frame pivot objects | `249684d` |
| ISS-043 | [#52](https://github.com/Sp1kyB/suspension-simulator/issues/52) | `P2` | `[x]` | ISS-043: Playback clock coupled solely to 3D canvas with no ErrorBoundary fallback | `5a59d69` |
| ISS-044 | [#53](https://github.com/Sp1kyB/suspension-simulator/issues/53) | `P2` | `[x]` | ISS-044: Unlabeled tuning sliders, missing `aria-pressed`, and removed focus outlines | `5a59d69` |
| ISS-045 | [#54](https://github.com/Sp1kyB/suspension-simulator/issues/54) | `P2` | `[x]` | ISS-045: Fox 38 lacks rebound dials; internal air tokens invisible with no cutaway/indicator | `d2a2511` |
| ISS-046 | [#55](https://github.com/Sp1kyB/suspension-simulator/issues/55) | `P2` | `[x]` | ISS-046: Float X2 LSC and LSR dials lack pointer marks, hiding rotation | `d2a2511` |
| ISS-047 | [#56](https://github.com/Sp1kyB/suspension-simulator/issues/56) | `P2` | `[x]` | ISS-047: Full Bike passive end uses hard-coded setup instead of user's `perPlatformTuning` | `e3de4b4` |
| ISS-048 | [#57](https://github.com/Sp1kyB/suspension-simulator/issues/57) | `P2` | `[x]` | ISS-048: Golden feel LSR pogo test passes even with rebound fully closed (and opens HSR) | `bbcecf7` |
| ISS-049 | [#58](https://github.com/Sp1kyB/suspension-simulator/issues/58) | `P2` | `[x]` | ISS-049: Token progression test circular on matched sag & misses `0→3` token baseline | `bbcecf7` |
| ISS-050 | [#59](https://github.com/Sp1kyB/suspension-simulator/issues/59) | `P2` | `[x]` | ISS-050: Golden LSR packing & HSC separation tests run on GRIP X2 only | `bbcecf7` |
| ISS-051 | [#60](https://github.com/Sp1kyB/suspension-simulator/issues/60) | `P2` | `[x]` | ISS-051: Energy decay test allows `+0.05 J/ms` vs. `7e-10 J` measured numerical noise | `bbcecf7` |
| ISS-052 | [#61](https://github.com/Sp1kyB/suspension-simulator/issues/61) | `P2` | `[x]` | ISS-052: Loose tolerances in `springs`, `kinematicsClosure`, and `scenariosAndKpis` tests | `bbcecf7` |
| ISS-053 | [#62](https://github.com/Sp1kyB/suspension-simulator/issues/62) | `P2` | `[x]` | ISS-053: `README.md` prematurely claims "Gates 1–3 Passed" and "locked 60 fps" | `326b577` |
| ISS-054 | [#63](https://github.com/Sp1kyB/suspension-simulator/issues/63) | `P2` | `[x]` | ISS-054: Five wall constants & `16×` substep tier untagged (`[CALIBRATED ESTIMATE]`, Rule 4) | `2ad1d66` |
| ISS-055 | [#64](https://github.com/Sp1kyB/suspension-simulator/issues/64) | `P2` | `[x]` | ISS-055: `implementation_plan.md` wireframe `~3.18 g` peak contradicts `12.25 g` default run | `6da913f` |
| ISS-056 | [#65](https://github.com/Sp1kyB/suspension-simulator/issues/65) | `P2` | `[x]` | ISS-056: Missing `.github/` CI workflow enforcing typecheck, tests, and build on PRs | `6da913f` |
| ISS-057 | [#66](https://github.com/Sp1kyB/suspension-simulator/issues/66) | `P2` | `[x]` | ISS-057: `npm audit` reports `2` critical & `1` moderate vulnerabilities in Vitest dev chain | `6da913f` |
| GH-087 | [#87](https://github.com/Sp1kyB/suspension-simulator/issues/87) | `P2` | `[x]` | Fox 38 GRIP2 rebound and Float X2 click range do not match Fox's manuals | `2f178cf` |
| PHY-06 | [#93](https://github.com/Sp1kyB/suspension-simulator/issues/93) | `P2` | `[x]` | Air spring exponent of 1.2 is too low for fast hits | `8243d9d` |
| PHY-07 | [#94](https://github.com/Sp1kyB/suspension-simulator/issues/94) | `P2` | `[x]` | Coil shock leaves out the push from its gas reservoir | `8243d9d` |
| PHY-08 | [#95](https://github.com/Sp1kyB/suspension-simulator/issues/95) | `P2` | `[x]` | Float X2 pressure and low-speed rebound are tagged verified but differ from Fox | `2f178cf` |
| ISS-058 | [#67](https://github.com/Sp1kyB/suspension-simulator/issues/67) | `P3` | `[x]` | ISS-058: `staticSagSolver` omits `model.maxStroke_m` on `evaluateEndStopForce` | `bbcecf7` |
| ISS-059 | [#68](https://github.com/Sp1kyB/suspension-simulator/issues/68) | `P3` | `[x]` | ISS-059: Air spring dimple blend creates small negative-stiffness notch (`0.5–1.6 N`) | `d2a2511` |
| ISS-060 | [#69](https://github.com/Sp1kyB/suspension-simulator/issues/69) | `P3` | `[x]` | ISS-060: Damper zero-velocity slope jump contradicts `C-infinity` wording in docs/comments | `d2a2511` |
| ISS-061 | [#70](https://github.com/Sp1kyB/suspension-simulator/issues/70) | `P3` | `[x]` | ISS-061: Tyre contact cutoff introduces small `0.4 N` step (`15 N` at `5 m/s` closing speed) | `d2a2511` |
| ISS-062 | [#71](https://github.com/Sp1kyB/suspension-simulator/issues/71) | `P3` | `[x]` | ISS-062: Table C damping ratios do not state their stiffness basis | `d2a2511` |
| ISS-063 | [#72](https://github.com/Sp1kyB/suspension-simulator/issues/72) | `P3` | `[x]` | ISS-063: Super Deluxe Coil self-intersects past `~53 mm` & bumper enters body past `~34 mm` | `d2a2511` |
| ISS-064 | [#73](https://github.com/Sp1kyB/suspension-simulator/issues/73) | `P3` | `[x]` | ISS-064: Fox 38 arch touches crown near full travel; GRIP2 vs. GRIP X2 visual diff too subtle | `d2a2511` |
| ISS-065 | [#74](https://github.com/Sp1kyB/suspension-simulator/issues/74) | `P3` | `[x]` | ISS-065: Out-of-range ghost dot clamped to chart border with no edge marker | `d2a2511` |
| ISS-066 | [#75](https://github.com/Sp1kyB/suspension-simulator/issues/75) | `P3` | `[x]` | ISS-066: Spring chart dot includes bumper damping omitted by curve, lifting off near bottom-out | `d2a2511` |
| ISS-067 | [#76](https://github.com/Sp1kyB/suspension-simulator/issues/76) | `P3` | `[x]` | ISS-067: `TravelTraceChart` `SAG` label under trace, last time tick clipped, low-contrast ghost | `d2a2511` |
| ISS-068 | [#77](https://github.com/Sp1kyB/suspension-simulator/issues/77) | `P3` | `[x]` | ISS-068: At `2560 px`, sidebar stretches wide and leaves half its vertical height empty | `d2a2511` |
| ISS-069 | [#78](https://github.com/Sp1kyB/suspension-simulator/issues/78) | `P3` | `[x]` | ISS-069: Production bundle `index-*.js` is `1,310.40 kB` (Vite `>500 kB` warning) | `8adf8da` |
| ISS-070 | [#79](https://github.com/Sp1kyB/suspension-simulator/issues/79) | `P3` | `[x]` | ISS-070: Stale Gate 2/M3 notes, commit SHAs, file tree, M4 UI placeholder & `HANDOFF` whitespace | `6da913f` |
| ISS-071 | [#80](https://github.com/Sp1kyB/suspension-simulator/issues/80) | `P3` | `[x]` | ISS-071: Naming & finish mismatch: `Performance Elite` (docs) vs. `Factory` / Kashima (code/3D) | `566fe67` |
| ISS-072 | [#81](https://github.com/Sp1kyB/suspension-simulator/issues/81) | `P3` | `[x]` | ISS-072: `--passWithNoTests` allows empty suite; missing lint script, `engines`, and `LICENSE` | `566fe67` |
| PHY-10 | [#97](https://github.com/Sp1kyB/suspension-simulator/issues/97) | `P3` | `[x]` | Five fork spacers leave only 5 cc of air at full travel | `8243d9d` |
| PHY-11 | [#112](https://github.com/Sp1kyB/suspension-simulator/issues/112) | `P2` | `[x]` | Fork rebound shaft speed is well below real ride data | `b6ffd9d` |
| PHY-12 | [#113](https://github.com/Sp1kyB/suspension-simulator/issues/113) | `P3` | `[x]` | Rear shock rebound shaft speed is below real ride data | `b6ffd9d` |
| PHY-13 | [#114](https://github.com/Sp1kyB/suspension-simulator/issues/114) | `P3` | `[x]` | Rear shock fastest compression is about twice real ride data | `a34b038` (PR #184) |
| GH-116 | [#116](https://github.com/Sp1kyB/suspension-simulator/issues/116) | `P2` | `[x]` | Experimental CAD models: dials do not turn and setup details are missing. CAD models are on `main` since `2.2.0`, switched off | `66f2331` |
| GH-117 | [#117](https://github.com/Sp1kyB/suspension-simulator/issues/117) | `P3` | `[x]` | Coil spring disappears when the camera is close to the shock | `66f2331`, `87673db` on `main` |

## Issue Details

Open issues carry their full write-up. Closed issues link to theirs.

### AUD-177: Stage 3 test limits were loosened and hide wheel-speed jitter on a stationary bike

**Priority / Status / Target:** `P2` / `[x]` / [#177](https://github.com/Sp1kyB/suspension-simulator/issues/177) · Resolved in `13a8ec9` (PR [#190](https://github.com/Sp1kyB/suspension-simulator/pull/190))

- **Sources / Evidence:** Review of PR #176 at `2951908`. With the old limit restored, the energy check fails at `2.5e-9 J`.
- **Affected Files:** `tests/physics/stage3ForcesAndWheels.test.tsx`, `src/physics/solvers/fullBikeSolver.ts`, `docs/plan/physics-overhaul.md`
- **Problem & Details:** `af488fe` raised the wheel kinetic energy limit from `1e-9` to `1e-7 J` and the finest-substep `|hλ|` limit from `1.8` to `3.6`, while the plan says no tolerance changed. The wheel-spin step guard switches off below `1e-6 rad/s`, so on a stationary bike with loaded tyres `|hλ|` reaches `12.4`.
- **Effect:** Wheel speed jitters at about `2e-6 rad/s` instead of settling to zero. No effect on app results is expected, because Live Drop keeps the wheels at exactly zero.
- **High-Level Approach:** Skip the guard only when wheel speed is exactly zero, restore both limits, and check that a spun wheel settles to zero.

### AUD-178: Pedalling does not deliver full torque at every speed and cadence, as the docs claim

**Priority / Status / Target:** `P3` / `[ ]` / [#178](https://github.com/Sp1kyB/suspension-simulator/issues/178)

- **Sources / Evidence:** Review of PR #176 at `2951908`, flat ground, `75 kg`, `29er`.
- **Affected Files:** `docs/DECISIONS_AND_RISKS.md`, `src/physics/solvers/fullBikeSolver.ts`, pedal sliders in the sidebar
- **Problem & Details:** `DECISIONS_AND_RISKS.md` says full torque is delivered across trail speeds and cadences. The default (`7.5 m/s`, `80 rpm`) delivers `100%`, but `7.5 m/s` at `60 rpm` delivers `0%` and `10 m/s` at `100 rpm` delivers `61–92%`.
- **Effect:** The `0%` cases are realistic (out of gears), but the slider gives no hint. In the partial cases, tyre slip uses up the `1.0 rad/s` margin in the gear choice.
- **High-Level Approach:** Correct the claim, show a hint when the bike is spun out, and consider allowing for tyre slip when choosing the cog.

### GH-189: Substep guard runs out of steps when spun wheels land on stationary ground

**Priority / Status / Target:** `P3` / `[ ]` / [#189](https://github.com/Sp1kyB/suspension-simulator/issues/189)

- **Sources / Evidence:** Found while fixing `#177`; forcing the guard always on gives the same figures.
- **Affected Files:** `src/physics/solvers/fullBikeSolver.ts`
- **Problem & Details:** A `0.5 m` drop with spun wheels on stationary ground reaches `|hλ| = 4.05` on the finest substep, above RK4's `2.785` (rear tyre load about `2.8 kN`).
- **Effect:** Only tests can set up this state. Wheel speed grows by at most `3.6e-4 rad/s` in one step.
- **High-Level Approach:** Treat the slip torque implicitly, or raise the low-speed slip floor on stationary ground.

### GH-183: 3D camera refit distance varies with the bike's pose

**Priority / Status / Target:** `P3` / `[ ]` / [#183](https://github.com/Sp1kyB/suspension-simulator/issues/183)

- **Sources / Evidence:** Browser check while building `T-34` (PR #182); also seen with the berm camera removed.
- **Affected Files:** `src/scene/cameraFraming.ts`
- **Problem & Details:** A refit (resize, course or mode change) can land about `12%` nearer or farther. A guess: wheel rotation inflates the bounding boxes used for fitting.
- **High-Level Approach:** Fit on a pose-independent size.

### GH-187: Jump Line at 9 m/s: overshoots the first landing and the last touchdown pitches about 40 degrees nose-up

**Priority / Status / Target:** `P3` / `[ ]` / [#187](https://github.com/Sp1kyB/suspension-simulator/issues/187)

- **Sources / Evidence:** Found in PR #182. Measured 2027-01-02 with stock GRIP2 + Float X2, 75 kg, 29er.
- **Affected Files:** Not yet traced.
- **Problem & Details:** On the Jump Line course the first jump touches down at `15.0 m`, against a landing that ends at `14.4 m`. The largest nose-up frame pitch is `41.2 deg` at `44.6 m` on `feat/physics-overhaul-2.3` (`4aa82ec`), and `39.3 deg` at `44.7 m` after PR #184 (`180f556`). At `7.5 m/s` the largest pitch is `21.7 deg`.
- **High-Level Approach:** Not decided. `T-35` rider technique may change the result, so re-measure after it lands.

### PHY-01: Unselected fork or shock is frozen at sag instead of simulated

**Priority / Status / Target:** `P0` / `[x]` / [#88](https://github.com/Sp1kyB/suspension-simulator/issues/88) · Resolved in `de1f9ef`

- **Sources / Evidence:** Physics review of `v1.0.13`, then numbered `v1.1.0` (`8c960b7`). Reported by Ben: selecting a fork or shock makes the other one rigid.
- **Affected Files:** `src/physics/solvers/quarterBikeSolver.ts`, `src/physics/solvers/liveStepper.ts`, `src/worker/requestHandler.ts`, `src/telemetry/playbackController.ts`, `src/scene/rigs/FullBikeEnduroRig.tsx`, `src/types/contracts.ts`, `src/types/telemetry.ts`
- **Problem & Details:** The worker request carries one component's settings, and the solver has four states: one body mass and one wheel. The other end is drawn at a constant `passiveEndSag_m`, and pitch is worked out from geometry. Selection should only change which end the graphs show.
- **Effect:** The two ends of a real bike affect each other. In the reference model, closing fork compression changed shock stroke by up to 2 points of travel on Square-Edge Hits.
- **High-Level Approach:** One full-bike solver holding fork and shock together, with results for both ends in every run. The selector then only picks which end the graphs and cards show. Needs changes to the frozen types, so it depends on #83. Build together with the rider model.

### PHY-02: Rider is a rigid part of the frame, so impacts use too much travel

**Priority / Status / Target:** `P0` / `[x]` / [#89](https://github.com/Sp1kyB/suspension-simulator/issues/89) · Resolved in `fade3e5`

- **Sources / Evidence:** Physics review. App compared with a reference model that uses the app's own springs, dampers, tyres and linkage, with the rider on legs and arms.
- **Affected Files:** `src/physics/solvers/**`, `src/physics/constants/oemSpecs.ts`, `src/physics/kpi/computeKpis.ts`
- **Problem & Details:** About 78 of the 85 kg of sprung mass is rider and gear, carried on bent legs and arms. The app bolts it to the frame.

| Course at 7.5 m/s | App, fork / shock peak travel | Rider on legs and arms |
| :--- | :--- | :--- |
| Braking Bumps | 44% / 52% | 33% / 46% |
| Square-Edge Hits | 71% / 84% | 35% / 53% |
| Big Drop | 98% / 99% | 71% / 79% |
| Berms | 51% / 66% | 50% / 67% |

- **Limits:** The rider values are estimates and the reference model has not been checked against a real bike. The direction is reliable; the exact figures are not.
- **Also:** The peak g card shows 13-15 g on the Big Drop for rider and frame as one block. It should say whether it means rider or frame.
- **High-Level Approach:** Add a rider mass with height and pitch, joined to the frame by spring-dampers at the pedals and bars. Log every rider constant as `[CALIBRATED ESTIMATE]`.

### PHY-03: Rear leverage curve does not match the bikes it is named after

**Priority / Status / Target:** `P1` / `[x]` / [#90](https://github.com/Sp1kyB/suspension-simulator/issues/90)

- **Sources / Evidence:** Physics review, against independent linkage analyses.
- **Affected Files:** `src/physics/constants/frameGeometry.ts`, `docs/plan/implementation_plan.md` Table A

| Bike | Leverage, start to end | Change | Rear travel | Shock |
| :--- | :--- | :--- | :--- | :--- |
| App, 29er | 2.80 to 2.22 | 21% | 161 mm | 230x65 |
| [Specialized Enduro 2020](https://linkagedesign.blogspot.com/2019/12/specialized-enduro-2020.html) | 3.3 to 2.4 | 27% | 170 mm | 205x60 |
| [Santa Cruz Nomad 6](https://linkagedesign.blogspot.com/search/label/Santa%20Cruz) | 3.05 to 2.25 | 26% | 170 mm (approximate) | 230x65 |
| [Santa Cruz Megatower, first version](https://www.pinkbike.com/news/behind-the-numbers-santa-cruz-megatower-suspension-analysis.html) | Average 2.78 to 2.85 | 27-32% | 160-164 mm | 57.5 mm stroke |

- **Problem & Details:** Head angle and wheelbase follow the named bikes, but the linkage is an original four-bar design. Both Santa Cruz bikes use a different linkage type (VPP). Spring advice from the app does not carry over: 30% sag for a 75 kg rider needs about 353 lb/in here, 381 on a Nomad 6 and 441 on an Enduro.
- **High-Level Approach:** Either fit the pivots to one bike's published curve, or rename the linkage as a generic design.

### PHY-04: Pedalling and braking forces never reach the suspension

**Priority / Status / Target:** `P2` / `[x]` / [#91](https://github.com/Sp1kyB/suspension-simulator/issues/91) · Resolved in `90f44e9` (PR [#176](https://github.com/Sp1kyB/suspension-simulator/pull/176), Stage 3: rider horizontal braking inertia `F-04` + pedalling `TrailRunConfig` / UI controls; contact-patch braking landed in `16c6d01`)

- **Sources / Evidence:** Physics review. Values below are estimates from the app's own pivot geometry.
- **Affected Files:** `src/physics/solvers/**`, `src/physics/tracks/scenarios.ts`, `src/physics/kinematics/horstLinkSolver.ts`
- **Pedalling:** About 105% anti-squat at sag (32/21 gear, 1,100 mm centre of mass), falling to 15% at full travel. The solver never uses it, so the app cannot show pedal bob.
- **Rear braking:** The geometry gives about 33% anti-rise at sag. The app applies a fixed load change whatever the frame.
- **Front braking:** At 350 N, braking adds about 150 N along the fork, half its static load. This matters most on Braking Bumps.
- **High-Level Approach:** Add chain and brake forces at the contact patches after the full-bike solver exists.

### PHY-05: Square-edge terrain input is about half as abrupt as a real step

**Priority / Status / Target:** `P2` / `[x]` / [#92](https://github.com/Sp1kyB/suspension-simulator/issues/92) · Resolved in `2b1f4f4`

- **Sources / Evidence:** Physics review. Follows from the fix for ISS-036.
- **Affected Files:** `src/physics/tracks/scenarios.ts`
- **Square edges:** The app rounds each edge so fork speeds land in a target range. A rigid 29-inch wheel meeting the same true steps rises at 7.2 m/s, against 3.8 m/s in the app. With the true step, peak travel goes from 71% to 78% at the fork and 84% to 91% at the shock.
- **Braking bumps:** The wheel cannot reach the bottom of the gaps, so its real path is 31 mm high, not 38 mm. This changes fork travel by about 3 points.
- **High-Level Approach:** Replace the tuned rounding with the path a rigid wheel of the right radius would follow. Do this with or after the rider model, because the two errors partly cancel.

### GH-103: Nothing bottoms out on stock settings with the full-bike model

**Priority / Status / Target:** `P1` / `[x]` / [#103](https://github.com/Sp1kyB/suspension-simulator/issues/103)

**2027-01-02, Stage 4 (PR #184):** the measured rides (S1) never bottom out either. Fork peak is `70.0%` against S1's `86%`, and travel p95 `30.7%` against `57%`. Cornering load moves p95, but it was removed with the berms (`T-34`) until `T-36`. See [Stage 4 Sign-Off](../plan/physics-overhaul.md#stage-4-sign-off). Owner approved closing on 2027-01-02. Resolved in `a34b038`.

Found while finishing Milestone 6 (v2.0.0, #101).

On stock dials with a 75 kg rider, no course bottoms out the fork, Float X2 or coil at its minimum, default or maximum speed. Peak travel at 7.5 m/s on the 29er (old single-end model in brackets):

| Course | Fork | Float X2 | Coil |
|---|---|---|---|
| Braking Bumps | 34% (45) | 45% (52) | 44% (51) |
| Square-Edge | 36% (72) | 53% (83) | 53% (86) |
| Big Drop | 72-73% (99) | 77% (98) | 87% (99) |
| Berms | 51% (52) | 65% (64) | 77% (75) |
| Mixed Enduro | 70-71% (98) | 76% (97) | 87% (98) |

The lower travel comes from the rider's legs absorbing impacts, and the 29er results match the reference model (`half.mjs`). Nothing was retuned because there is no ride data to tune against. The numbers are pinned in `tests/physics/goldenFullBike.test.ts`.

Related: #92 (square edges are softer than a real step).

To decide: whether the rider constants or course inputs should be calibrated, and against what data.

### GH-104: Coil hydraulic bottom-out dial has almost no effect on the full bike

**Priority / Status / Target:** `P3` / `[x]` / [#104](https://github.com/Sp1kyB/suspension-simulator/issues/104)

Found while finishing Milestone 6 (v2.0.0, #101).

Moving the Super Deluxe Coil HBO dial from position 1 to 5 changes peak travel on Big Drop by 0.3 points. It was calibrated on the old single-end model, where position 1 bottomed out. With the rider on sprung legs the shock peaks around 87%, so it barely reaches the hydraulic zone.

To decide: recalibrate the HBO constants, or leave them until travel on the full bike is calibrated.

### ISS-073: ISS-073: Branded SI unit types declared in `src/types/suspension.ts` but unused *(frozen contract)*

**Priority / Status / Target:** `P3` / `[x]` / [#82](https://github.com/Sp1kyB/suspension-simulator/issues/82)

Not a bug: moved to the local task list as `T-13`.

**2027-01-01:** the owner deferred this to the [physics overhaul](../plan/physics-overhaul.md).

- **Sources / Evidence:** `CL-052` (`FIX-14`) · Static audit
- **Affected Files:** `src/types/suspension.ts`
- **Problem & Details:** Branded SI unit types are declared in `src/types/suspension.ts` but never applied outside `src/types`; public contracts pass plain `number`s.
- **High-Level Approach:** Obtain explicit user sign-off before modifying frozen `src/types/**` (`AGENTS.md` Rule 3), then either adopt branded SI types incrementally across physics boundaries or remove the dead brand declarations to avoid false safety impressions.

### ISS-074: ISS-074: Rig, controller & telemetry assume single active end *(4-DOF prep; frozen contract)*

**Priority / Status / Target:** `P3` / `[x]` / [#83](https://github.com/Sp1kyB/suspension-simulator/issues/83) · Resolved in `33a987b`

- **Sources / Evidence:** `CL-053` (`FIX-14`) · Static audit
- **Affected Files:** `src/scene/rigs/FullBikeEnduroRig.tsx:385-448`, `src/telemetry/playbackController.ts:575-598`, `src/types/**`
- **Problem & Details:** While physics force models and kinematics are decoupled, `BikePoseSnapshot`, `PlaybackController`, and `FullBikeEnduroRig` assume a single active suspension end, which would require contract changes before introducing a coupled 4-DOF full-bike solver.
- **High-Level Approach:** Defer to `v2.0` 4-DOF planning and obtain frozen-contract sign-off (`AGENTS.md` Rule 3) to extend `BikePoseSnapshot` and telemetry channels with symmetric per-end stroke, velocity, and bottom-out fields.

### ISS-075: ISS-075: Duplicate M2–M3 commits in `git log` from merge `332bddf` & `2` stale archive links

**Priority / Status / Target:** `P3` / `[x]` / [#84](https://github.com/Sp1kyB/suspension-simulator/issues/84)

- **Re-checked after `v1.0.13`:** neither part is visible on GitHub now. No two commits on `main` share a title or a patch, and `docs/archive/` is not in the repository or its history.
- **Sources / Evidence:** `IT-018` · Repo/git audit
- **Affected Files:** Git history (`332bddf`), `docs/archive/Carbon_Plan_Context.md`
- **Problem & Details:** Merging `origin/main` into a rebased feature branch created duplicate commit pairs across M2–M3 (functional code is unaffected), and an archived context doc holds `2` pre-reorg `file:///` links.
- **High-Level Approach:** Do **not** rewrite or force-push `main`; simply enforce squash or fast-forward merges on future PRs and leave archived docs as historical record (or optionally update the 2 archive paths if ever touched).

### PHY-09: Fork bushing friction is probably several times too low under load

**Priority / Status / Target:** `P3` / `[x]` / [#96](https://github.com/Sp1kyB/suspension-simulator/issues/96) · Resolved in `223241d`

- **Sources / Evidence:** Physics review estimate; no public measurement found.
- **Affected Files:** `src/physics/kinematics/kinematicsAdapter.ts` (`computeBushingNormalLoad`), `src/physics/components/endStopsAndFriction.ts`
- **Problem & Details:** The app uses the sideways wheel load once, giving about 8 N at rest. In a real fork that load acts well below the bushings, so they push back several times harder. With an estimated 300-350 mm overhang and 130-150 mm bushing spacing, the same friction coefficient gives 40-50 N.
- **High-Level Approach:** Multiply the bushing load by an overhang factor that changes with stroke, tagged `[CALIBRATED ESTIMATE]`.

### GH-105: 12 s trail solve takes longer than the 100 ms target

**Priority / Status / Target:** `P3` / `[x]` / [#105](https://github.com/Sp1kyB/suspension-simulator/issues/105)

Not a bug: moved to the local task list as `T-16`.

Milestone 6 Gate 4 item 8 (`docs/plan/full-bike-rider-terrain.md`) asks for a 12 s trail solve under 100 ms in the worker.

Measured on a 4-core cloud container: about 125 ms warm in Node, about 135 ms warm and 165 ms on the first run in Chromium. The commit that added the rider model (`fade3e5`, first reported as 94 ms elsewhere) times the same on that machine, so this is not a later regression. Time is spread across the spring, terrain and tyre maths; no cheap optimisation was found.

Not yet measured on the owner's machine.

Measured on the owner's machine (Node `v26.14.0`, `fix/perf-ci-batch`): `fox38 + floatX2 / mixedEnduro (12 s)` warm median `52.4–55.3 ms` (cold `92.6–109.9 ms`, median `96.8 ms`; `91.5 ms` once `sag`/`curves` warmed); `superDeluxeCoil / mixedEnduro` cold `88.2 ms`, warm median `58.9 ms`; `floatX2 / brakingBumps` cold `84.2 ms`, warm median `56.9 ms`.

### GH-106: Check Full Bike frame rate on a real graphics card

**Priority / Status / Target:** `P3` / `[x]` / [#106](https://github.com/Sp1kyB/suspension-simulator/issues/106)

Not a bug: moved to the local task list as `T-15`.

The terrain floor and rider figure added in Milestone 6 (#101) have only been checked with software WebGL, where frame time matches the previous release after the floor mesh was simplified.

To do: run Trail Run in Full Bike view on real hardware and confirm it holds 60 fps, including on Mixed Enduro and Big Drop.

### ISS-001: ISS-001: `SpringCurveChart` & `DamperDynoChart` go permanently blank on platform switch

**Priority / Status / Target:** `P0` / `[x]` / [#10](https://github.com/Sp1kyB/suspension-simulator/issues/10) · Resolved in `090f288`

### ISS-002: ISS-002: Non-finite acceleration crash on Fox 38 GRIP X2 `115 kg / 50 PSI / 2.0 m` drop

**Priority / Status / Target:** `P0` / `[x]` / [#11](https://github.com/Sp1kyB/suspension-simulator/issues/11) · Resolved in `2ad1d66`

### ISS-003: ISS-003: End-stop wall injects `> 1 J` energy in `40/768` corners (up to `+543.5 J`)

**Priority / Status / Target:** `P0` / `[x]` / [#12](https://github.com/Sp1kyB/suspension-simulator/issues/12) · Resolved in `2ad1d66`

### ISS-004: ISS-004: Hidden ultra-stiff solid wall carries default `75 kg` hits (`134 g` spike on Super Deluxe)

**Priority / Status / Target:** `P0` / `[x]` / [#13](https://github.com/Sp1kyB/suspension-simulator/issues/13) · Resolved in `2ad1d66`

### ISS-005: ISS-005: Rear shock lower eyelet detaches in Full Bike + Live Dyno (`1:1 Direct Bench`)

**Priority / Status / Target:** `P0` / `[x]` / [#14](https://github.com/Sp1kyB/suspension-simulator/issues/14) · Resolved in `090f288`

### ISS-006: ISS-006: Full Bike Trail Run stays stuck on `1:1 Bench` after Live Dyno round-trip (ADR-02 break)

**Priority / Status / Target:** `P0` / `[x]` / [#15](https://github.com/Sp1kyB/suspension-simulator/issues/15) · Resolved in `090f288`

### ISS-007: ISS-007: Rapid slider drags drop all overtaken worker replies (`3.6 s` KPI stall)

**Priority / Status / Target:** `P1` / `[x]` / [#16](https://github.com/Sp1kyB/suspension-simulator/issues/16) · Resolved in `249684d`

### ISS-008: ISS-008: Air springs start at isothermal sag (`γ=1.0`) but run polytropic (`γ=1.2`) from top-out

**Priority / Status / Target:** `P1` / `[x]` / [#17](https://github.com/Sp1kyB/suspension-simulator/issues/17) · Resolved in `c1e4049`

### ISS-009: ISS-009: Packing KPI biased by up to `-3.8%` on air models due to static vs. dynamic rest sag

**Priority / Status / Target:** `P1` / `[x]` / [#18](https://github.com/Sp1kyB/suspension-simulator/issues/18) · Resolved in `c1e4049`

### ISS-010: ISS-010: Peak `g` and RMS computed from `500 Hz` output, missing ~30% of true impact peaks

**Priority / Status / Target:** `P1` / `[x]` / [#19](https://github.com/Sp1kyB/suspension-simulator/issues/19) · Resolved in `c1e4049`

### ISS-011: ISS-011: `mixedEnduro` trail scenario cancels out Rider Speed slider (`2.0–15.0 m/s`)

**Priority / Status / Target:** `P1` / `[x]` / [#20](https://github.com/Sp1kyB/suspension-simulator/issues/20) · Resolved in `c1e4049`

### ISS-012: ISS-012: Table C `base_Ns_m` never read; GRIP X2 / GRIP2 damping off by up to `17%`

**Priority / Status / Target:** `P1` / `[x]` / [#21](https://github.com/Sp1kyB/suspension-simulator/issues/21) · Resolved in `c1e4049`

### ISS-013: ISS-013: Super Deluxe Coil HBO `1–5` cuts bumper force only `6%` and still bottoms out twice

**Priority / Status / Target:** `P1` / `[x]` / [#22](https://github.com/Sp1kyB/suspension-simulator/issues/22) · Resolved in `2ad1d66`

### ISS-014: ISS-014: Convergence fails on `8/176` mass/speed runs (up to `23.1%` RMS `g` error vs. `32 kHz`)

**Priority / Status / Target:** `P1` / `[x]` / [#23](https://github.com/Sp1kyB/suspension-simulator/issues/23) · Resolved in `2ad1d66`

### ISS-015: ISS-015: Trail solve takes `67–132 ms` (`93 ms` browser) vs. `1.2–2.5 ms` documented target

**Priority / Status / Target:** `P1` / `[x]` / [#24](https://github.com/Sp1kyB/suspension-simulator/issues/24) · Resolved in `249684d`

### ISS-016: ISS-016: `1280×800` & `1440×900` Live viewport overflow, truncated KPI/Pin labels & topbar wrap

**Priority / Status / Target:** `P1` / `[x]` / [#25](https://github.com/Sp1kyB/suspension-simulator/issues/25) · Resolved in `5451e08`

### ISS-017: ISS-017: Fox 38 crown bridge rotated `90°` perpendicular to stanchions

**Priority / Status / Target:** `P1` / `[x]` / [#26](https://github.com/Sp1kyB/suspension-simulator/issues/26) · Resolved in `5451e08`

### ISS-018: ISS-018: Terrain height lifts Full Bike off static ground plane & out of frame (`IN CONTACT` hover)

**Priority / Status / Target:** `P1` / `[x]` / [#27](https://github.com/Sp1kyB/suspension-simulator/issues/27) · Resolved in `5451e08`

### ISS-019: ISS-019: Full Bike pitch fixed at `0`; passive tyre hovers `18.8 mm` or sinks `28.9 mm` at sag

**Priority / Status / Target:** `P1` / `[x]` / [#28](https://github.com/Sp1kyB/suspension-simulator/issues/28) · Resolved in `5451e08`

### ISS-020: ISS-020: Rider weight input clamps on every keystroke, breaking multi-digit typing

**Priority / Status / Target:** `P1` / `[x]` / [#29](https://github.com/Sp1kyB/suspension-simulator/issues/29) · Resolved in `54375c5`

### ISS-021: ISS-021: Pinning Baseline A in Live mode pairs live buffer with stale Trail KPIs

**Priority / Status / Target:** `P1` / `[x]` / [#30](https://github.com/Sp1kyB/suspension-simulator/issues/30) · Resolved in `54375c5`

### ISS-022: ISS-022: Live Dyno `1:1` shows `-1.0%` sag on Float X2 & keeps stale Trail KPI cards visible

**Priority / Status / Target:** `P1` / `[x]` / [#31](https://github.com/Sp1kyB/suspension-simulator/issues/31) · Resolved in `54375c5`

### ISS-023: ISS-023: Baseline A deltas compare mismatched platform, scenario, and speed without flagging

**Priority / Status / Target:** `P1` / `[x]` / [#32](https://github.com/Sp1kyB/suspension-simulator/issues/32) · Resolved in `54375c5`

### ISS-024: ISS-024: Unrecoverable Live mode freeze after worker error ("Drop Now" stops responding)

**Priority / Status / Target:** `P1` / `[x]` / [#33](https://github.com/Sp1kyB/suspension-simulator/issues/33) · Resolved in `249684d`

### ISS-025: ISS-025: Paused Live shaker stops worker; dial/model edits ignored & resume resets to `t=0`

**Priority / Status / Target:** `P1` / `[x]` / [#34](https://github.com/Sp1kyB/suspension-simulator/issues/34) · Resolved in `249684d`

### ISS-026: ISS-026: Timeline scrubber does not pause playback while dragging thumb

**Priority / Status / Target:** `P1` / `[x]` / [#35](https://github.com/Sp1kyB/suspension-simulator/issues/35) · Resolved in `54375c5`

### ISS-027: ISS-027: Stability test checks only `8` correlated cases on `29er` (missed `ISS-002` crash)

**Priority / Status / Target:** `P1` / `[x]` / [#36](https://github.com/Sp1kyB/suspension-simulator/issues/36) · Resolved in `326b577`

### ISS-028: ISS-028: Gate 2 test mocks `uPlot` & omits real App, 3D canvas, worker, store & rig invariants

**Priority / Status / Target:** `P1` / `[x]` / [#37](https://github.com/Sp1kyB/suspension-simulator/issues/37) · Resolved in `326b577`

### ISS-029: ISS-029: In-flight `RUN_COMPLETE` overwrites `staticSag` after switching to Live mode

**Priority / Status / Target:** `P2` / `[x]` / [#38](https://github.com/Sp1kyB/suspension-simulator/issues/38) · Resolved in `5a59d69`

### ISS-030: ISS-030: Full Bike wheels clip edges, Drop Test spawns above frame & dark frame low contrast

**Priority / Status / Target:** `P2` / `[x]` / [#39](https://github.com/Sp1kyB/suspension-simulator/issues/39) · Resolved in `e3de4b4`

### ISS-031: ISS-031: Isolated Fox 38 steerer, dials, and dropouts cropped at top and bottom

**Priority / Status / Target:** `P2` / `[x]` / [#40](https://github.com/Sp1kyB/suspension-simulator/issues/40) · Resolved in `e3de4b4`

### ISS-032: ISS-032: Live Dyno shaker frequency changes cause a phase discontinuity jump

**Priority / Status / Target:** `P2` / `[x]` / [#41](https://github.com/Sp1kyB/suspension-simulator/issues/41) · Resolved in `bbcecf7`

### ISS-033: ISS-033: Ghost dot freezes at stale Trail Run position and keeps drawing in Live mode

**Priority / Status / Target:** `P2` / `[x]` / [#42](https://github.com/Sp1kyB/suspension-simulator/issues/42) · Resolved in `5a59d69`

### ISS-034: ISS-034: `KpiTelemetryStrip` colors all metrics as "lower is better" (sag, travel, packing)

**Priority / Status / Target:** `P2` / `[x]` / [#43](https://github.com/Sp1kyB/suspension-simulator/issues/43) · Resolved in `5a59d69`

### ISS-035: ISS-035: `SpringCurveChart` sag line misses redraw in Live when weight/wheel changes sag

**Priority / Status / Target:** `P2` / `[x]` / [#44](https://github.com/Sp1kyB/suspension-simulator/issues/44) · Resolved in `5a59d69`

### ISS-036: ISS-036: Square-edge hits produce ~2× spec shaft velocities (`8.7–8.9` fork / `3.6 m/s` shock)

**Priority / Status / Target:** `P2` / `[x]` / [#45](https://github.com/Sp1kyB/suspension-simulator/issues/45) · Resolved in `bbcecf7`

### ISS-037: ISS-037: `mixedEnduro` has undocumented ramp at `8.3 s` overlapping root garden before drop

**Priority / Status / Target:** `P2` / `[x]` / [#46](https://github.com/Sp1kyB/suspension-simulator/issues/46) · Resolved in `c1e4049`

### ISS-038: ISS-038: Closing LSC does not reduce berm dive on Float X2 (`63.82%` open vs. `63.97%` closed)

**Priority / Status / Target:** `P2` / `[x]` / [#47](https://github.com/Sp1kyB/suspension-simulator/issues/47) · Resolved in `22bf1da`

### ISS-039: ISS-039: Telemetry writer silently substitutes prior acceleration on non-finite value

**Priority / Status / Target:** `P2` / `[x]` / [#48](https://github.com/Sp1kyB/suspension-simulator/issues/48) · Resolved in `bbcecf7`

### ISS-040: ISS-040: Live trace `copyWithin` shifts at `500 Hz` & clones `140 KB` + curves at `60 Hz`

**Priority / Status / Target:** `P2` / `[x]` / [#49](https://github.com/Sp1kyB/suspension-simulator/issues/49) · Resolved in `8adf8da`

### ISS-041: ISS-041: `TravelTraceChart` rebuilds full trace `60×/s` in Live & allocates ghost array per frame

**Priority / Status / Target:** `P2` / `[x]` / [#50](https://github.com/Sp1kyB/suspension-simulator/issues/50) · Resolved in `8adf8da`

### ISS-042: ISS-042: Per-stage object allocations in `kinematicsAdapter` RK4 loop & per-frame pivot objects

**Priority / Status / Target:** `P2` / `[x]` / [#51](https://github.com/Sp1kyB/suspension-simulator/issues/51) · Resolved in `249684d`

### ISS-043: ISS-043: Playback clock coupled solely to 3D canvas with no ErrorBoundary fallback

**Priority / Status / Target:** `P2` / `[x]` / [#52](https://github.com/Sp1kyB/suspension-simulator/issues/52) · Resolved in `5a59d69`

### ISS-044: ISS-044: Unlabeled tuning sliders, missing `aria-pressed`, and removed focus outlines

**Priority / Status / Target:** `P2` / `[x]` / [#53](https://github.com/Sp1kyB/suspension-simulator/issues/53) · Resolved in `5a59d69`

### ISS-045: ISS-045: Fox 38 lacks rebound dials; internal air tokens invisible with no cutaway/indicator

**Priority / Status / Target:** `P2` / `[x]` / [#54](https://github.com/Sp1kyB/suspension-simulator/issues/54) · Resolved in `d2a2511`

### ISS-046: ISS-046: Float X2 LSC and LSR dials lack pointer marks, hiding rotation

**Priority / Status / Target:** `P2` / `[x]` / [#55](https://github.com/Sp1kyB/suspension-simulator/issues/55) · Resolved in `d2a2511`

### ISS-047: ISS-047: Full Bike passive end uses hard-coded setup instead of user's `perPlatformTuning`

**Priority / Status / Target:** `P2` / `[x]` / [#56](https://github.com/Sp1kyB/suspension-simulator/issues/56) · Resolved in `e3de4b4`

### ISS-048: ISS-048: Golden feel LSR pogo test passes even with rebound fully closed (and opens HSR)

**Priority / Status / Target:** `P2` / `[x]` / [#57](https://github.com/Sp1kyB/suspension-simulator/issues/57) · Resolved in `bbcecf7`

### ISS-049: ISS-049: Token progression test circular on matched sag & misses `0→3` token baseline

**Priority / Status / Target:** `P2` / `[x]` / [#58](https://github.com/Sp1kyB/suspension-simulator/issues/58) · Resolved in `bbcecf7`

### ISS-050: ISS-050: Golden LSR packing & HSC separation tests run on GRIP X2 only

**Priority / Status / Target:** `P2` / `[x]` / [#59](https://github.com/Sp1kyB/suspension-simulator/issues/59) · Resolved in `bbcecf7`

### ISS-051: ISS-051: Energy decay test allows `+0.05 J/ms` vs. `7e-10 J` measured numerical noise

**Priority / Status / Target:** `P2` / `[x]` / [#60](https://github.com/Sp1kyB/suspension-simulator/issues/60) · Resolved in `bbcecf7`

### ISS-052: ISS-052: Loose tolerances in `springs`, `kinematicsClosure`, and `scenariosAndKpis` tests

**Priority / Status / Target:** `P2` / `[x]` / [#61](https://github.com/Sp1kyB/suspension-simulator/issues/61) · Resolved in `bbcecf7`

### ISS-053: ISS-053: `README.md` prematurely claims "Gates 1–3 Passed" and "locked 60 fps"

**Priority / Status / Target:** `P2` / `[x]` / [#62](https://github.com/Sp1kyB/suspension-simulator/issues/62) · Resolved in `326b577`

### ISS-054: ISS-054: Five wall constants & `16×` substep tier untagged (`[CALIBRATED ESTIMATE]`, Rule 4)

**Priority / Status / Target:** `P2` / `[x]` / [#63](https://github.com/Sp1kyB/suspension-simulator/issues/63) · Resolved in `2ad1d66`

### ISS-055: ISS-055: `implementation_plan.md` wireframe `~3.18 g` peak contradicts `12.25 g` default run

**Priority / Status / Target:** `P2` / `[x]` / [#64](https://github.com/Sp1kyB/suspension-simulator/issues/64) · Resolved in `6da913f`

### ISS-056: ISS-056: Missing `.github/` CI workflow enforcing typecheck, tests, and build on PRs

**Priority / Status / Target:** `P2` / `[x]` / [#65](https://github.com/Sp1kyB/suspension-simulator/issues/65) · Resolved in `6da913f`

### ISS-057: ISS-057: `npm audit` reports `2` critical & `1` moderate vulnerabilities in Vitest dev chain

**Priority / Status / Target:** `P2` / `[x]` / [#66](https://github.com/Sp1kyB/suspension-simulator/issues/66) · Resolved in `6da913f`

### GH-087: Fox 38 GRIP2 rebound and Float X2 click range do not match Fox's manuals

**Priority / Status / Target:** `P2` / `[x]` / [#87](https://github.com/Sp1kyB/suspension-simulator/issues/87) · Resolved in `2f178cf`

### PHY-06: Air spring exponent of 1.2 is too low for fast hits

**Priority / Status / Target:** `P2` / `[x]` / [#93](https://github.com/Sp1kyB/suspension-simulator/issues/93) · Resolved in `8243d9d`

### PHY-07: Coil shock leaves out the push from its gas reservoir

**Priority / Status / Target:** `P2` / `[x]` / [#94](https://github.com/Sp1kyB/suspension-simulator/issues/94) · Resolved in `8243d9d`

### PHY-08: Float X2 pressure and low-speed rebound are tagged verified but differ from Fox

**Priority / Status / Target:** `P2` / `[x]` / [#95](https://github.com/Sp1kyB/suspension-simulator/issues/95) · Resolved in `2f178cf`

### ISS-058: ISS-058: `staticSagSolver` omits `model.maxStroke_m` on `evaluateEndStopForce`

**Priority / Status / Target:** `P3` / `[x]` / [#67](https://github.com/Sp1kyB/suspension-simulator/issues/67) · Resolved in `bbcecf7`

### ISS-059: ISS-059: Air spring dimple blend creates small negative-stiffness notch (`0.5–1.6 N`)

**Priority / Status / Target:** `P3` / `[x]` / [#68](https://github.com/Sp1kyB/suspension-simulator/issues/68) · Resolved in `d2a2511`

### ISS-060: ISS-060: Damper zero-velocity slope jump contradicts `C-infinity` wording in docs/comments

**Priority / Status / Target:** `P3` / `[x]` / [#69](https://github.com/Sp1kyB/suspension-simulator/issues/69) · Resolved in `d2a2511`

### ISS-061: ISS-061: Tyre contact cutoff introduces small `0.4 N` step (`15 N` at `5 m/s` closing speed)

**Priority / Status / Target:** `P3` / `[x]` / [#70](https://github.com/Sp1kyB/suspension-simulator/issues/70) · Resolved in `d2a2511`

### ISS-062: ISS-062: Table C damping ratios do not state their stiffness basis

**Priority / Status / Target:** `P3` / `[x]` / [#71](https://github.com/Sp1kyB/suspension-simulator/issues/71) · Resolved in `d2a2511`

### ISS-063: ISS-063: Super Deluxe Coil self-intersects past `~53 mm` & bumper enters body past `~34 mm`

**Priority / Status / Target:** `P3` / `[x]` / [#72](https://github.com/Sp1kyB/suspension-simulator/issues/72) · Resolved in `d2a2511`

### ISS-064: ISS-064: Fox 38 arch touches crown near full travel; GRIP2 vs. GRIP X2 visual diff too subtle

**Priority / Status / Target:** `P3` / `[x]` / [#73](https://github.com/Sp1kyB/suspension-simulator/issues/73) · Resolved in `d2a2511`

### ISS-065: ISS-065: Out-of-range ghost dot clamped to chart border with no edge marker

**Priority / Status / Target:** `P3` / `[x]` / [#74](https://github.com/Sp1kyB/suspension-simulator/issues/74) · Resolved in `d2a2511`

### ISS-066: ISS-066: Spring chart dot includes bumper damping omitted by curve, lifting off near bottom-out

**Priority / Status / Target:** `P3` / `[x]` / [#75](https://github.com/Sp1kyB/suspension-simulator/issues/75) · Resolved in `d2a2511`

### ISS-067: ISS-067: `TravelTraceChart` `SAG` label under trace, last time tick clipped, low-contrast ghost

**Priority / Status / Target:** `P3` / `[x]` / [#76](https://github.com/Sp1kyB/suspension-simulator/issues/76) · Resolved in `d2a2511`

### ISS-068: ISS-068: At `2560 px`, sidebar stretches wide and leaves half its vertical height empty

**Priority / Status / Target:** `P3` / `[x]` / [#77](https://github.com/Sp1kyB/suspension-simulator/issues/77) · Resolved in `d2a2511`

### ISS-069: ISS-069: Production bundle `index-*.js` is `1,310.40 kB` (Vite `>500 kB` warning)

**Priority / Status / Target:** `P3` / `[x]` / [#78](https://github.com/Sp1kyB/suspension-simulator/issues/78) · Resolved in `8adf8da`

### ISS-070: ISS-070: Stale Gate 2/M3 notes, commit SHAs, file tree, M4 UI placeholder & `HANDOFF` whitespace

**Priority / Status / Target:** `P3` / `[x]` / [#79](https://github.com/Sp1kyB/suspension-simulator/issues/79) · Resolved in `6da913f`

### ISS-071: ISS-071: Naming & finish mismatch: `Performance Elite` (docs) vs. `Factory` / Kashima (code/3D)

**Priority / Status / Target:** `P3` / `[x]` / [#80](https://github.com/Sp1kyB/suspension-simulator/issues/80) · Resolved in `566fe67`

### ISS-072: ISS-072: `--passWithNoTests` allows empty suite; missing lint script, `engines`, and `LICENSE`

**Priority / Status / Target:** `P3` / `[x]` / [#81](https://github.com/Sp1kyB/suspension-simulator/issues/81) · Resolved in `566fe67`

### PHY-10: Five fork spacers leave only 5 cc of air at full travel

**Priority / Status / Target:** `P3` / `[x]` / [#97](https://github.com/Sp1kyB/suspension-simulator/issues/97) · Resolved in `8243d9d`

### PHY-11: Fork rebound shaft speed is well below real ride data

**Priority / Status / Target:** `P2` / `[x]` / [#112](https://github.com/Sp1kyB/suspension-simulator/issues/112) · Resolved in `b6ffd9d`

- **Sources / Evidence:** [Real ride data review](./telemetry-review-v2.1.1.md).
- **Affected Files:** `src/data/models.ts` (rebound envelopes)
- **Problem & Details:** At stock clicks the simulated GRIP X2 reaches `450 mm/s` rebound at p95, against `651–730` in real enduro data.
- **High-Level Approach:** Rebound plan, phase 2. See the review's fix plan.

### PHY-12: Rear shock rebound shaft speed is below real ride data

**Priority / Status / Target:** `P3` / `[x]` / [#113](https://github.com/Sp1kyB/suspension-simulator/issues/113) · Resolved in `b6ffd9d`

- **Sources / Evidence:** [Real ride data review](./telemetry-review-v2.1.1.md).
- **Affected Files:** `src/data/models.ts` (rebound envelopes)
- **Problem & Details:** At stock clicks the simulated Float X2 reaches `178 mm/s` rebound at p95, against `240–248` in the one real dataset.
- **High-Level Approach:** Rebound plan, phase 2. See the review's fix plan.

### PHY-13: Rear shock fastest compression is about twice real ride data

**Priority / Status / Target:** `P3` / `[x]` / [#114](https://github.com/Sp1kyB/suspension-simulator/issues/114)

**2027-01-02, Stage 4 (PR #184):** on the trail courses p99.9 is `1219 mm/s` (X2), `4%` over S1. The high pooled figure comes from flat landings. Owner approved closing on 2027-01-02. Resolved in `a34b038`.

**2027-01-01:** the owner deferred this to the [physics overhaul](../plan/physics-overhaul.md).

- **Sources / Evidence:** [Real ride data review](./telemetry-review-v2.1.1.md).
- **Affected Files:** Not yet known
- **Problem & Details:** The simulated Float X2 reaches `2042 mm/s` compression at p99.9, against `1053–1170` in the one real dataset.
- **High-Level Approach:** Investigate, phase 3. See the review's fix plan.

### GH-124: Rider's feet do not sit on the pedals of the experimental bike model

**Priority / Status / Target:** `P2` / `[x]` / [#124](https://github.com/Sp1kyB/suspension-simulator/issues/124)

**Applies to:** the experimental models, switched off by default (label `experimental`)

Owner request: pedal and foot placement.

From reading the code: the rider figure puts the feet at fixed spindle positions taken from the simple bike, with diagonal cranks at x ±0.135 m, y ∓0.105 m (`PEDALS` in `src/scene/rigs/RiderFigure.tsx`). The Capra CAD model has level cranks, 170 mm from the bottom bracket (`scripts/capra-cad/build_capra.py`), so the two cannot line up.

### GH-125: Model wheel rotation so the simulator can show wheelspin

**Priority / Status / Target:** `P3` / `[x]` / [#125](https://github.com/Sp1kyB/suspension-simulator/issues/125)

Not a bug: moved to the local task list as `T-10`.

**Applies to:** `main`

Owner request: wheelspin, with unsprung and rotating mass modelled.

What the code does on `main` today:

- **Unsprung mass is modelled**, as vertical motion on the tyre spring and damper: 3.85 kg front, 5.35 kg rear (29er) or 5.20 kg (mullet).
- **Rotating mass is not modelled.** Wheels have no rotational inertia or angular speed, and there is no tyre slip. Brake and drive forces are only capped at grip times tyre load, so a wheel cannot spin up, lock or spin.
- The pedalling input in `fullBikeSolver.ts` is never set by the app (#91).
- The 3D wheels move with the suspension but do not turn.

Adding this is new simulated behaviour and is likely to need new fields in the locked `src/types/**` contracts, which needs owner sign-off.

### GH-126: Fine-tune the 3D bike model

**Priority / Status / Target:** `P3` / `[x]` / [#126](https://github.com/Sp1kyB/suspension-simulator/issues/126)

Not a bug: dropped by the owner on 2027-01-01 (was `T-20`).

**Applies to:** the experimental models, switched off by default (label `experimental`)

Owner request: model fine tuning. Logged as visual tuning of the experimental 3D bike model. The specific changes are still to be listed.

### GH-127: Sag O-rings on fork and shock should track maximum travel and reset each run

**Priority / Status / Target:** `P2` / `[x]` / [#127](https://github.com/Sp1kyB/suspension-simulator/issues/127)

Not a bug: moved to the local task list as `T-01`.

**Applies to:** the default and experimental models

Owner request:

- The fork O-ring should be pushed up the stanchion to the furthest travel reached, and stay there.
- Add the same indicator to the shock.
- Both reset when a new run starts.

Current state: the Fox 38 and Float X2 rigs (procedural and CAD) draw an O-ring at a fixed place, so it records nothing. The Super Deluxe Coil rig has none.

### GH-128: Lower the saddle on the bike model

**Priority / Status / Target:** `P3` / `[x]` / [#128](https://github.com/Sp1kyB/suspension-simulator/issues/128)

Not a bug: moved to the local task list as `T-04`.

**Applies to:** the default and experimental models

Owner request: lower the seat.

The saddle is drawn at a fixed height on both the simple bike (`saddlePos` in `FullBikeEnduroRig.tsx`) and the Capra CAD model (`scripts/capra-cad/build_capra.py`).

### GH-130: 29er/mullet selector does not change the Capra model

**Priority / Status / Target:** `P2` / `[x]` / [#130](https://github.com/Sp1kyB/suspension-simulator/issues/130)

**Applies to:** the experimental models, switched off by default (label `experimental`)

Owner report: the 29er/mullet setting does not work on the Capra.

From reading the code: `CapraBike` is never given the wheel setup, and the CAD model is built only as a mullet, with a 376 mm front and 358 mm rear tyre radius (`scripts/capra-cad/build_capra.py`). Choosing 29er changes the physics but not the model on screen.

### GH-131: Add physics modelling for different wheelset sizes

**Priority / Status / Target:** `P3` / `[x]` / [#131](https://github.com/Sp1kyB/suspension-simulator/issues/131)

Not a bug: moved to the local task list as `T-11`.

**Applies to:** `main`

Owner request: physics modelling for different sized wheelsets.

What the code does today: two setups only, 29er and mullet. They already differ in frame geometry, rear wheel radius, rear unsprung mass (5.35 or 5.20 kg), weight split and tyre damping. Other sizes (for example 27.5 front and rear) are not available, and wheel rotational inertia is not modelled (#125).

New sizes are likely to need changes to the locked `src/types/**` contracts, which needs owner sign-off.

### GH-132: Draw the floor as a mesh grid so obstacles are easier to see

**Priority / Status / Target:** `P2` / `[x]` / [#132](https://github.com/Sp1kyB/suspension-simulator/issues/132)

Not a bug: moved to the local task list as `T-02`.

**Applies to:** `main`

Owner request: make the floor mesh-based, because obstacle lines are hard to spot.

Today `src/scene/TerrainFloor.tsx` draws a dark surface with a cross line every 0.5 m in a low-contrast colour.

### GH-133: Add a toggle for realistic ground

**Priority / Status / Target:** `P3` / `[x]` / [#133](https://github.com/Sp1kyB/suspension-simulator/issues/133)

Not a bug: moved to the local task list as `T-05`.

**Applies to:** `main`

Owner request: a toggle for a realistic ground option, alongside the plain floor.

### GH-134: Add more terrain: 3D bumps, rocks, more preset trail runs and jump lines

**Priority / Status / Target:** `P2` / `[x]` / [#134](https://github.com/Sp1kyB/suspension-simulator/issues/134)

Not a bug: moved to the local task list as `T-09`. Built in PR #181: Rock Garden, Sloped Drop and Jump Line.

**Applies to:** `main`

Owner request: more terrain options, such as proper 3D bumps, rocks, more preset trail runs and jump lines.

Today there are five presets (braking bumps, square-edge hits, big drop, berms and G-outs, mixed enduro), each a single height profile along the course. New presets need new `TrailScenarioId` values in the locked `src/types/**` contracts, which needs owner sign-off.

### GH-152: Full Bike floor grid shimmers at speed

**Priority / Status / Target:** `P2` / `[x]` / [#152](https://github.com/Sp1kyB/suspension-simulator/issues/152) · Resolved in `0a8b00f`

Cross lines `0.25 m` apart alias against the display rate: at `7.5 m/s` on 60 Hz the floor moves half a cell per frame. A 30 fps recording moves one whole cell, so it does not show the fault. Fix: square cells sized by rider speed (ADR-P14). Regression test in `tests/terrainFloor.test.tsx`.

### GH-135: Browser tests time out on slow CI runners (Live Dyno, Live Drop)

**Priority / Status / Target:** `P2` / `[x]` / [#135](https://github.com/Sp1kyB/suspension-simulator/issues/135) · Resolved in `7095461` (PR #149)

**Applies to:** `main`

On slow GitHub runners the software-rendered browser tests exceeded their limits (`Live Dyno`, `Realistic models playback`, and `Horst bike` second switch-on in CI run `53013062025`). Resolved in `adee1da` without loosening any assertions or frame-budget limits: reduced `DYNO_BUDGET_FRAMES` `120 -> 90` and added `REALISTIC_BUDGET_FRAMES = 90` (waiting for `fox-fork.glb` and `float-x2.glb` before `settleCommits`), added `aria-selected` + `settleCommits` + `waitForFrames` before `expectChartsDrawn` on Live Dyno model switches and before Capra/Horst `pixelDifference` polls, and relaxed poll intervals to avoid starving SwiftShader. All 13/13 Playwright browser tests pass locally in `1.4m`.

**Reopened 2026-12-31:** on slow runners the Live Dyno test still fails: "Spring Force vs Stroke Chart: dynamic curve extent, on the dyno with Float X2" (PR #143 and the first run of PR #144). Not reproduced locally with a throttled CPU.

**Fixed 2027-01-01 (`7095461`, PR #149):** the cause was in the app, not the tests. The worker ticks at 60 Hz and every tick redrew the charts; past a certain slowness the queue never drained and the page stopped answering. Reproduced on a GitHub runner limited to two cores (Live Dyno 5 of 5 failed) and locally at 20x CPU throttling. The page now publishes only the newest tick each frame (`src/telemetry/frameCoalescer.ts`, regression test `tests/frameCoalescer.test.ts`). On the same two-core setup all 6 live-test runs passed. No test limit changed.

### GH-136: Capra model brake hose and caliper

**Priority / Status / Target:** `P3` / `[x]` / [#136](https://github.com/Sp1kyB/suspension-simulator/issues/136)

**Applies to:** the experimental models, switched off by default (label `experimental`)

Left over from #122: no brake hose reaches the front caliper, and the caliper slightly overlaps the left fork leg. Look only.

### GH-138: Rebound physics seem off, too much bounce

**Priority / Status / Target:** `P1` / `[x]` / [#138](https://github.com/Sp1kyB/suspension-simulator/issues/138) · Resolved in `6fe4164`

**Applies to:** `main`

Owner-approved Option A: retuned split LSR/HSR rebound envelopes across all 4 damper variants (`src/data/models.ts`) so `bigDrop` has `0 ms` post-landing top-out on all 4 pairs, full-integral GRIP2 pogo separation is restored, rear `p95` stays in `[240, 248] mm/s`, and front `p95` lands in `[550, 620] mm/s` (`tests/physics/reboundShaftSpeed.test.ts`). Float X2 open HSR set to `1030 N·s/m` to keep all 384 extreme `2.0 m` drop corners inside `-5.0 mm`. Updated ride-data comparison recorded in `docs/audits/telemetry-review-v2.1.1.md` (`T-03`).

## Batches (Active Overhaul Plan, 2027-01-01)

All pre-`v2.2.6` batches (`#138`, `#104`, `#90`, `#135`, `#124`, `#130`, `#136`) are closed; `#82`, `#105`, `#125`–`#128`, `#131`–`#134` moved to the local task lists (`T-01`–`T-20`). Stage 2.5 (`#158`–`#167`, `F-07` of `#168`) is fixed in PR #174, Stage 3 (`#91`) is fixed in PR #176, and Stage 4 (`#103`, `#114`, `F-06` and `F-08` of `#168`) in PR #184. Active open bug batches follow [physics-overhaul.md](../plan/physics-overhaul.md) (`DEC-01`–`DEC-16` approved 2027-01-01):

| Order | Stage | Open Issues | Focus |
| :---: | :--- | :--- | :--- |
| 1 | **Stage 3 follow-ups** | `#178`, `#189` | Pedalling claim and spun-out hint; substep guard on a spun-wheel landing |
| 2 | **UI** | `#155`, `#183` | Isolated view rig-coupling button overlap at `1280/1440 px` and 3D camera refit distance (both independent of physics) |
| 3 | **Jump Line landing** | `#187` | Re-measure after `T-35` rider technique |

## Change Log

| Date | Change | Model | Commit |
| :--- | :--- | :--- | :--- |
| 2026-12-31 | Rebuilt the tracker from all GitHub issues | Sonnet 5.6 | |
| 2026-12-31 | Checked Milestone 6 resolves #88, #89 and #83; closed #84 as nothing left to fix | Sonnet 5.6 | `33a987b` |
| 2026-12-31 | Square edges and bumps follow a rigid wheel's path (#92); packing limit 5 to 4 approved by the owner | Opus | `2b1f4f4` |
| 2026-12-31 | Braking forces at the contact patches (#91, pedalling blocked on `src/types/**`) | Opus | `16c6d01` |
| 2026-12-31 | Faster full-bike solve (#105, first run still over 100 ms) | Opus | `559b3c2` |
| 2026-12-31 | Fork bushings loaded through their overhang (#96); GRIP2 dive limit 5 to 4.4 approved by the owner | Sonnet | `223241d` |
| 2026-12-31 | Logged #112, #113 and #114 from the real ride data review | Sonnet 5.6 | |
| 2026-12-31 | Logged #124 to #128 from the owner's model and physics requests | Sonnet 5.6 | |
| 2026-12-31 | Logged #130 and #131 (wheel sizes) | Sonnet 5.6 | |
| 2026-12-31 | Logged #132 to #134 (ground and terrain) | Sonnet 5.6 | |
| 2026-12-31 | Resolved #112 and #113 (rebound retune, PR #118) | Opus | `b6ffd9d` |
| 2026-12-31 | Resolved #117 (coil spring visible up close) | Opus | `87673db` |
| 2026-12-31 | Records catch-up: logged #135 and #136, corrected the #112 and #113 SHA and the counts | Sonnet 5.6 | |
| 2026-12-31 | Logged #138; reviewed priorities of all open issues and grouped them into batches | Sonnet 5.6 | |
| 2026-12-31 | Versions split into finer numbers (see [VERSIONING.md](../VERSIONING.md)) | Sonnet 5.6 | |
| 2026-12-31 | Cut redundant frames in Playwright browser tests and parallelized CI (#135, `T-14`); benchmarked `T-16` on owner's machine | Neon (Medium) | `75af837` |
| 2026-12-31 | Merged `main` into PR #141; reopened #135 (CI e2e still red on the PR and on `main`, 3 of 13 tests) | Haiku 5.5 (Medium) | |
| 2027-01-01 | `v2.2.6` physics, maths & data provenance audit ([physics-review-v2.2.6.md](./physics-review-v2.2.6.md)); archived superseded `v1.1.0` review; logged `#158`–`#169`, added missing `#155`, updated `#91`/`#103`/`#114` and header counts (`122` total: `16` open, `106` closed). **Code untouched.** | Helium (Medium) | `7945695` |
| 2027-01-01 | PR-0 docs & tag hygiene (`#169`, `T-31`): updated `physics-overhaul.md` (`DEC-01`–`DEC-16` locked, hold lifted, Stage 2.5 added), cleaned `DECISIONS_AND_RISKS.md` / `Plan.md` / `implementation_plan.md` / `PHYSICS-SYSTEM.md` / `full-bike-rider-terrain.md` / `VERSIONING.md` / `oemSpecs.ts` & `frameGeometry.ts` tags, rebuilt `Batches` table (`122` total: `15` open, `107` closed). | Neon (Medium) | |
| 2027-01-01 | Stage 2.5 (PR #174): fixed `#158`–`#167` and `F-07` of `#168`; `#168` stays open for `F-06`/`F-08` (`122` total: `5` open, `117` closed) | Opus (Medium) | `aaee9bf` |
| 2027-01-02 | Stage 3 (PR #176): fixed `#91` (`F-04` rider braking inertia + pedalling controls), `T-10` wheel spin & slip, `T-11` `27.5"` wheelset (`122` total: `4` open, `118` closed) | Carbon (High) / Neon (Medium) | `90f44e9` |
| 2027-01-02 | Logged `#177` and `#178` from the review of PR #176 (`124` total: `6` open, `118` closed) | Opus 5.6 | |
| 2027-01-02 | Logged `#183`, found while building `T-34` (`125` total: `7` open, `118` closed) | Sonnet 5.6 | |
| 2027-01-02 | Stage 4 (PR #184): fixed `F-06` and `F-08` of `#168`; `#103` and `#114` calibrated and closed with the owner's approval (`125` total: `4` open, `121` closed) | Opus 5.6 | `a34b038` |
| 2027-01-02 | Logged `#187` (Jump Line landing), found in PR #182 (`126` total: `5` open, `121` closed) | Sonnet 5.6 lead, Haiku 5.5 edits | |
| 2027-01-02 | Fixed `#177` (wheel-spin step guard, original test limits restored); logged `#189` (`127` total: `5` open, `122` closed) | Opus 5.6 | `13a8ec9` |
