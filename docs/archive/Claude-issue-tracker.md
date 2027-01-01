# Claude Issue Tracker: MTB Suspension Simulator

> **Historical.** This is the raw audit report. Its statuses are out of date, and its `ISS` numbers are its own: they do not match the audit IDs in [GitHub Issues](https://github.com/Sp1kyB/suspension-simulator/issues?q=label%3Aaudit) or [ISSUE_TRACKER.md](../audits/ISSUE_TRACKER.md).

Log of every finding from the read-only audit of `main` at `87cb54b` on 2026-12-30.
Nothing in the repository was changed. Every issue starts as **Open**.

**Totals:** 72 issues: 6 P0 (Critical / Blocker), 26 P1 (Major), 27 P2 (Minor), 13 P3 (Polish)

**Status values:** Open, In progress, Fixed, Verified, Won't fix

**Evidence:** *Runtime, reproduced by lead* = I ran it myself in the built app, a script or the shell. *Runtime, audit probe* = measured by a script in one of the three audit passes. *Static only* = read from code, not executed.

**Fix** refers to the FIX tasks in the audit report.

## Index

| ID | Severity | Domain | Issue file | Fix | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| ISS-001 | P0 | Charts | `src/charts/SpringCurveChart.tsx:182-186` | FIX-01 | Open |
| ISS-002 | P0 | Physics | `src/physics/solvers/quarterBikeSolver.ts:292-331` | FIX-02 | Open |
| ISS-003 | P0 | Physics | `src/physics/solvers/quarterBikeSolver.ts:292-331` | FIX-02 | Open |
| ISS-004 | P0 | Physics | `src/physics/components/endStopsAndFriction.ts:10-14` | FIX-02 | Open |
| ISS-005 | P0 | 3D models | `src/physics/solvers/liveStepper.ts:251` | FIX-03 | Open |
| ISS-006 | P0 | Web interface | `src/store/useSimConfigStore.ts:309-332` | FIX-03 | Open |
| ISS-007 | P1 | Code, runtime and tests | `src/worker/workerClient.ts:227-250` | FIX-04 | Open |
| ISS-008 | P1 | Physics | `src/physics/solvers/quarterBikeSolver.ts:496-508` | FIX-05 | Open |
| ISS-009 | P1 | Physics | `src/physics/kpi/computeKpis.ts:98-103` | FIX-05 | Open |
| ISS-010 | P1 | Physics | `src/physics/kpi/computeKpis.ts:105-108` | FIX-06 | Open |
| ISS-011 | P1 | Physics | `src/physics/tracks/scenarios.ts:102-134` | FIX-07 | Open |
| ISS-012 | P1 | Physics | `src/physics/constants/oemSpecs.ts:233-246` | FIX-06 | Open |
| ISS-013 | P1 | Physics | `src/physics/components/coilSpring.ts` | FIX-02 | Open |
| ISS-014 | P1 | Code, runtime and tests | `tests/physics/stabilityAndConvergence.test.ts:47-51` | FIX-08 | Open |
| ISS-015 | P1 | Code, runtime and tests | `tests/physics/goldenPhysicsFeel.test.ts:92-95` | FIX-08 | Open |
| ISS-016 | P1 | Code, runtime and tests | `tests/zeroCommitPlayback.test.tsx:82` | FIX-09 | Open |
| ISS-017 | P1 | Physics | `src/physics/solvers/quarterBikeSolver.ts:292-319` | FIX-02, FIX-08 | Open |
| ISS-018 | P1 | Web interface | `src/ui/TopControlBar.tsx:57-66` | FIX-10 | Open |
| ISS-019 | P1 | Web interface | `src/store/useSimConfigStore.ts:450` | FIX-10 | Open |
| ISS-020 | P1 | Charts | `src/telemetry/playbackController.ts:436` | FIX-03 | Open |
| ISS-021 | P1 | Web interface | `src/store/useSimConfigStore.ts:309-332` | FIX-10 | Open |
| ISS-022 | P1 | Web interface | `src/ui/KpiTelemetryStrip.tsx:67-86` | FIX-10 | Open |
| ISS-023 | P1 | Web interface | `src/ui/KpiTelemetryStrip.tsx:67-86` | FIX-10 | Open |
| ISS-024 | P1 | Web interface | `src/worker/physics.worker.ts:138-150` | FIX-04 | Open |
| ISS-025 | P1 | Web interface | `src/App.tsx:111-117` | FIX-04 | Open |
| ISS-026 | P1 | Web interface | `src/ui/TransportAndLiveBar.tsx:60-66` | FIX-10 | Open |
| ISS-027 | P1 | 3D models | `src/telemetry/playbackController.ts:581` | FIX-11 | Open |
| ISS-028 | P1 | 3D models | `src/telemetry/playbackController.ts:582` | FIX-11 | Open |
| ISS-029 | P1 | 3D models | `src/scene/SimViewportCanvas.tsx:39-43` | FIX-12 | Open |
| ISS-030 | P1 | Code, runtime and tests | `src/physics/solvers/quarterBikeSolver.ts:461-520` | FIX-04, FIX-13 | Open |
| ISS-031 | P1 | Repo and docs | `README.md:5` | FIX-13 | Open |
| ISS-032 | P1 | Repo and docs | `src/physics/components/endStopsAndFriction.ts:9-14` | FIX-13 | Open |
| ISS-033 | P2 | Physics | `src/physics/tracks/scenarios.ts:33-54` | FIX-07 | Open |
| ISS-034 | P2 | Physics | `src/physics/tracks/scenarios.ts:127-134` | FIX-07 | Open |
| ISS-035 | P2 | Physics | `src/physics/constants/oemSpecs.ts` | FIX-06, FIX-08 | Open |
| ISS-036 | P2 | Repo and docs | `docs/implementation_plan.md §4 wireframe` | FIX-13 | Open |
| ISS-037 | P2 | Code, runtime and tests | `tests/physics/goldenPhysicsFeel.test.ts:44-47` | FIX-08 | Open |
| ISS-038 | P2 | Code, runtime and tests | `tests/physics/goldenPhysicsFeel.test.ts:81` | FIX-08 | Open |
| ISS-039 | P2 | Code, runtime and tests | `tests/physics/stabilityAndConvergence.test.ts:139` | FIX-08 | Open |
| ISS-040 | P2 | Code, runtime and tests | `tests/physics/springs.test.ts:84` | FIX-08 | Open |
| ISS-041 | P2 | Physics | `src/physics/solvers/liveStepper.ts:224-233` | FIX-06 | Open |
| ISS-042 | P2 | Physics | `src/physics/solvers/quarterBikeSolver.ts:367` | FIX-02 | Open |
| ISS-043 | P2 | Code, runtime and tests | `src/worker/physics.worker.ts:96-121` | FIX-04 | Open |
| ISS-044 | P2 | Charts | `src/charts/TravelTraceChart.tsx:176-229` | FIX-04 | Open |
| ISS-045 | P2 | Code, runtime and tests | `src/physics/kinematics/kinematicsAdapter.ts:88-94` | FIX-04 | Open |
| ISS-046 | P2 | Charts | `src/charts/SpringCurveChart.tsx:241-248` | FIX-03 | Open |
| ISS-047 | P2 | Web interface | `src/ui/TuningSidebar.tsx:73` | FIX-10 | Open |
| ISS-048 | P2 | Web interface | `src/ui/styles.css` | FIX-12 | Open |
| ISS-049 | P2 | 3D models | `src/scene/rigs/Fox38ProceduralRig.tsx:12-20` | FIX-12 | Open |
| ISS-050 | P2 | 3D models | `src/scene/rigs/FloatX2ProceduralRig.tsx:273-275` | FIX-12 | Open |
| ISS-051 | P2 | 3D models | `src/scene/rigs/FullBikeEnduroRig.tsx:589-592` | FIX-11 | Open |
| ISS-052 | P2 | Code, runtime and tests | `src/types/suspension.ts` | FIX-14 | Open |
| ISS-053 | P2 | Code, runtime and tests | `src/scene/rigs/FullBikeEnduroRig.tsx:385-448` | FIX-14 | Open |
| ISS-054 | P2 | Code, runtime and tests | `src/scene/SimViewportCanvas.tsx:181` | FIX-09 | Open |
| ISS-055 | P2 | Repo and docs | `agent/AGENT-DEVELOPMENT.md:62-67` | FIX-13 | Open |
| ISS-056 | P2 | Repo and docs | `docs/implementation_plan.md:3` | FIX-13 | Open |
| ISS-057 | P2 | Repo and docs | `.github/ (missing)` | FIX-09 | Open |
| ISS-058 | P2 | Repo and docs | `package.json` | FIX-09 | Open |
| ISS-059 | P2 | Repo and docs | `package.json:11` | FIX-13 | Open |
| ISS-060 | P3 | Physics | `src/physics/components/airSpring.ts:93-104` | FIX-06 | Open |
| ISS-061 | P3 | Physics | `src/physics/components/damper.ts:148-159` | FIX-13 | Open |
| ISS-062 | P3 | Physics | `src/physics/components/tyreContact.ts:23-25` | FIX-06 | Open |
| ISS-063 | P3 | Physics | `src/data/models.ts:86-106` | FIX-06 | Open |
| ISS-064 | P3 | 3D models | `src/scene/rigs/SuperDeluxeCoilRig.tsx:23` | FIX-12 | Open |
| ISS-065 | P3 | 3D models | `src/scene/rigs/Fox38ProceduralRig.tsx:332-338` | FIX-12 | Open |
| ISS-066 | P3 | Charts | `src/charts/uPlotTheme.ts:157` | FIX-12 | Open |
| ISS-067 | P3 | Charts | `src/physics/solvers/quarterBikeSolver.ts:368` | FIX-12 | Open |
| ISS-068 | P3 | Charts | `src/charts/TravelTraceChart.tsx` | FIX-12 | Open |
| ISS-069 | P3 | 3D models | `src/scene/SimViewportCanvas.tsx:33-37` | FIX-12 | Open |
| ISS-070 | P3 | Web interface | `src/ui/styles.css` | FIX-12 | Open |
| ISS-071 | P3 | Repo and docs | `src/data/models.ts:50` | FIX-13 | Open |
| ISS-072 | P3 | Repo and docs | `agent/HANDOFF.md:38-51` | FIX-13 | Open |

## P0: Critical / Blocker

| ID | Domain | File:Line | Expected vs. actual | Concrete fix | Evidence | Fix | Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| ISS-001 | Charts | src/charts/SpringCurveChart.tsx:182-186, src/charts/DamperDynoChart.tsx:188-189 | Expected: both charts show curves, sag line and live dot for every model. Actual: after any model switch both go blank (no curves, no dot, no x-axis labels) and stay blank even back on Fox 38, until reload. `redraw(true)` runs before uPlot's first commit and overwrites the pending fixed x-range with null. | Replace `plot.redraw(true, false)` with `plot.setScale('x', {min, max})` using the locked domain. Proven in a scratch copy: curves return on all three models. | Runtime, reproduced by lead | FIX-01 | Open |
| ISS-002 | Physics | src/physics/solvers/quarterBikeSolver.ts:292-331, src/physics/components/endStopsAndFriction.ts:10-14 | Expected: Gate 1, zero NaN/Infinity at every dial corner. Actual: Fox 38 GRIP X2, 29er, 115 kg, 50 PSI, 0 tokens, LSC 18, HSC 8, LSR 0, HSR 8, 2.0 m drop throws `Non-finite acceleration at t=0.712031s`. Substep count is chosen once per 1 ms, so the step enters the 6e11 N/m² wall at only 4x. | Choose substeps from predicted stroke (s + v·dt) and re-check per substep; replace the wall with a softer physical stop. | Runtime, reproduced by lead | FIX-02 | Open |
| ISS-003 | Physics | src/physics/solvers/quarterBikeSolver.ts:292-331 | Expected: impacts only dissipate energy. Actual: the wall injects more than 1 J in a single ms in 40 of 768 corners (17 GRIP2, 23 GRIP X2, one of them the crash above); worst finite case +543.5 J. With 64 substeps: 0 cases. | Same fix as ISS-002, plus an energy-gain assertion from impact onward. | Runtime, audit probe | FIX-02 | Open |
| ISS-004 | Physics | src/physics/components/endStopsAndFriction.ts:10-14,32-36 | Expected: §2.5C has only the progressive MCU bumpers. Actual: a hidden solid wall carries default 75 kg hits. Super Deluxe on Square-Edge reports 134 g (wall 143 kN vs bumper 4.3 kN). Without the wall, 769 of 1,152 corners overshoot the Smax + 2 mm limit. | Recalibrate k_bo/c_bo so the bumper stops normal hits; cap any backstop at a physical stiffness. | Runtime, reproduced by lead | FIX-02 | Open |
| ISS-005 | 3D models | src/physics/solvers/liveStepper.ts:251, src/telemetry/playbackController.ts:591-596 | Expected: zero eyelet detachment. Actual: Live Dyno writes `rockerAngle_rad = 0` while the shock strokes, so in Full Bike the lower eyelet hangs in mid-air away from its mount by the full stroke (about 26 mm at mid-stroke). | In `updateBikePose`, derive rocker angle from stroke with `lut.evaluateFromStrokeMm`. | Runtime, reproduced by lead | FIX-03 | Open |
| ISS-006 | Web interface | src/store/useSimConfigStore.ts:309-332, src/ui/DashboardLayout.tsx:116-120 | Expected: ADR-02, Full Bike Trail Run is always In-Frame. Actual: Isolated, 1:1 Bench, Live Dyno, Full Bike, Trail Run leaves the physics on the 1:1 bench. Float X2 sag reads -1.0% while the pill says "Rig: In-Frame". | Force `inFrame` when Full Bike leaves dyno; render the pill from `tuning.rigMode`. | Runtime, reproduced by lead | FIX-03 | Open |

## P1: Major

| ID | Domain | File:Line | Expected vs. actual | Concrete fix | Evidence | Fix | Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| ISS-007 | Code, runtime and tests | src/worker/workerClient.ts:227-250,277 | Expected: live feedback while dragging. Actual: a job is posted every frame, solves take longer than a frame, and every overtaken reply is dropped. A 4 s, 126-input drag produced no KPI update until 3.6 s after release. | Allow one job in flight plus one latest-pending; accept the in-flight reply. | Runtime, reproduced by lead | FIX-04 | Open |
| ISS-008 | Physics | src/physics/solvers/quarterBikeSolver.ts:496-508, src/physics/components/airSpring.ts:132-140 | Expected: §0.5, isothermal sag sets the chamber pressures for the dynamic phase. Actual: the run starts at the γ=1.0 root but uses γ=1.2 from top-out pressure. Air models start 0.15 g / 0.12 g out of balance and rest at 16.2% (Fox 38) and 25.9% (X2), not the displayed 19.3% and 29.7%. | Anchor the polytrope at static sag per chamber. | Runtime, reproduced by lead | FIX-05 | Open |
| ISS-009 | Physics | src/physics/kpi/computeKpis.ts:98-103 | Expected: packing measured from the true rest position. Actual: it uses static sag, which air models never return to, biasing packing by up to -3.1% (Fox 38) and -3.8% (X2) and skewing air vs coil. | Resolved by ISS-008, or reference the dynamic rest stroke. | Runtime, audit probe | FIX-05 | Open |
| ISS-010 | Physics | src/physics/kpi/computeKpis.ts:105-108, src/physics/solvers/quarterBikeSolver.ts:42 | Expected: peak g is the maximum over the run. Actual: it is read from the 500 Hz output, missing peaks. X2 Mixed Enduro 19.64 g vs 27.87 g at 16 kHz; coil Big Drop 22.27 vs 31.54 g. | Accumulate peak and RMS inside the integration loop. | Runtime, reproduced by lead | FIX-06 | Open |
| ISS-011 | Physics | src/physics/tracks/scenarios.ts:102-134 | Expected: §2.3, terrain is a function of distance, so speed matters. Actual: Mixed Enduro converts back to time and cancels speed. At 2, 7.5 and 15 m/s peak travel is 97.20, 97.21 and 97.21%. | Define features in metres, or disable and label the slider for this scenario. | Runtime, reproduced by lead | FIX-07 | Open |
| ISS-012 | Physics | src/physics/constants/oemSpecs.ts:233-246 | Expected: Table C base coefficients at base clicks. Actual: `base_Ns_m` is never read. GRIP X2 is off by LSC +7%, HSC -9%, LSR +17%, HSR -13%; GRIP2 LSR +12%, HSR -17%. | Interpolate through open, base and closed, or correct Table C. | Runtime, audit probe | FIX-06 | Open |
| ISS-013 | Physics | src/physics/components/coilSpring.ts, tests/physics/goldenPhysicsFeel.test.ts:150-152 | Expected: §5.2, HBO 1 to 5 cuts bottom-out force or count. Actual: Big Drop bottoms out twice at every position; bumper force falls only 6% (4,157 to 3,898 N). The test checks peak travel only, which moves 0.1 mm. | Recalibrate HBO so position 5 prevents bottom-out; assert force and count. | Runtime, audit probe | FIX-02 | Open |
| ISS-014 | Code, runtime and tests | tests/physics/stabilityAndConvergence.test.ts:47-51 | Expected: every corner combination, all wheel setups. Actual: 8 correlated cases per damper, 29er only, so it misses the crash in ISS-002. | Run the full 2^6 corners x 54/75/115 kg x both wheels. | Runtime, audit probe | FIX-08 | Open |
| ISS-015 | Code, runtime and tests | tests/physics/goldenPhysicsFeel.test.ts:92-95 | Expected: open LSR proves pogo. Actual: the assertion also passes with rebound fully closed (min stroke 6.3 mm vs 32.8 mm sag), so it cannot fail. It also opens HSR, which the gate does not mention. | Compare open vs closed overshoot, changing LSR only. | Runtime, reproduced by lead | FIX-08 | Open |
| ISS-016 | Code, runtime and tests | tests/zeroCommitPlayback.test.tsx:82,812,908,940-942 | Expected: Gate 2 covers the real app and the <4 ms budget. Actual: mounts only DashboardLayout with a mocked uPlot, no 3D canvas, no worker, no App, no frame-time or scrub assertion. The 3D view and blank-chart bug are invisible to it. | Add a Playwright test on the built app: commits, frame time, scrub, model switch. | Static only | FIX-09 | Open |
| ISS-017 | Physics | src/physics/solvers/quarterBikeSolver.ts:292-319, tests/physics/stabilityAndConvergence.test.ts:192-196 | Expected: <1.0% convergence. Actual: passes at defaults, but 8 of 176 runs across the rider mass and speed range fail; GRIP2 54 kg at 10 m/s Square-Edge is 23.1% off on RMS g against 32 kHz. The test covers 3 hand-picked pairs. | Fix the wall trigger (ISS-002); test the full matrix against 16 kHz or finer. | Runtime, audit probe | FIX-02, FIX-08 | Open |
| ISS-018 | Web interface | src/ui/TopControlBar.tsx:57-66,139, src/store/useSimConfigStore.ts:240 | Expected: type any weight from 45 to 120 kg. Actual: each keystroke is clamped, so typing 90 gives 45.0 kg. | Keep a draft string; clamp on blur or Enter. | Runtime, reproduced by lead | FIX-10 | Open |
| ISS-019 | Web interface | src/store/useSimConfigStore.ts:450, src/telemetry/playbackController.ts:465-485 | Expected: Baseline A is one run and its KPIs. Actual: pinning in Live stores the 5 s live buffer with the last trail run's KPIs. Back in Trail Run, a bogus drop trace is the ghost while all deltas read 0. | Disable Pin in Live, or pin the last trail snapshot atomically. | Runtime, reproduced by lead | FIX-10 | Open |
| ISS-020 | Charts | src/telemetry/playbackController.ts:436,602-610 | Expected: ghost dot tracks or hides. Actual: in Live it freezes at an old trail position and keeps being drawn. | Return `ghost = null` outside Trail Run. | Runtime, reproduced by lead | FIX-03 | Open |
| ISS-021 | Web interface | src/store/useSimConfigStore.ts:309-332 | Expected: meaningful sag readout. Actual: entering Dyno shows bench sag: Float X2 -1.0%, coil 9.7%, while the other KPI cards keep stale trail values. | Keep in-frame sag or show "n/a (bench)"; clamp at 0; blank trail KPIs in Live. | Runtime, reproduced by lead | FIX-10 | Open |
| ISS-022 | Web interface | src/ui/KpiTelemetryStrip.tsx:67-86 | Expected: deltas compare like with like. Actual: Fox 38 pinned vs Float X2 shows "+10.4% sag", "+7.40 g". Platform is stored but never checked; scenario and speed are not stored. | Store platform, scenario and speed with A; flag or hide mismatches. | Runtime, reproduced by lead | FIX-10 | Open |
| ISS-023 | Web interface | src/ui/KpiTelemetryStrip.tsx:67-86 | Expected: colour means better or worse. Actual: every KPI is "lower is better", so lower sag, less travel and more negative packing are always green. | Sag: distance to target band. Packing: absolute value. Travel: neutral. | Static only | FIX-10 | Open |
| ISS-024 | Web interface | src/worker/physics.worker.ts:138-150, src/App.tsx:119-127 | Expected: recover after an error. Actual: after the ISS-002 crash the live stepper is gone; "Drop Now" does nothing and the readout stays frozen at 108.6 mm. | On ERROR clear the live key and restart; recreate the worker after `onerror`. | Runtime, reproduced by lead | FIX-04 | Open |
| ISS-025 | Web interface | src/App.tsx:111-117 | Expected: dials act immediately. Actual: with the shaker paused the worker is stopped, so dial and model changes do not reach the live curves or pose; resuming restarts at t=0. | Pause inside the worker and keep accepting PATCH_PARAMS. | Static only | FIX-04 | Open |
| ISS-026 | Web interface | src/ui/TransportAndLiveBar.tsx:60-66,83-89 | Expected: the thumb stays where it is held. Actual: playback keeps running during a scrub. Holding still, time ran 9.63, 9.97, 10.27, 10.61 s. | Pause on pointer down, resume on pointer up. | Runtime, reproduced by lead | FIX-10 | Open |
| ISS-027 | 3D models | src/telemetry/playbackController.ts:581, src/scene/rigs/FullBikeEnduroRig.tsx:472-480 | Expected: the bike stays visible and grounded. Actual: terrain height moves the bike but not the ground, so it leaves the frame on Big Drop and on the default Mixed Enduro run (heave up to +1.32 m). It hovers while the HUD says "IN CONTACT". | Move the ground with terrain, or subtract `terrainZ_m` from heave. | Runtime, reproduced by lead | FIX-11 | Open |
| ISS-028 | 3D models | src/telemetry/playbackController.ts:582 | Expected: both tyres on z = 0. Actual: pitch is fixed at 0 and heave comes from the active end only. At sag, the Fox 38 view leaves the rear tyre 18.8 mm in the air; Float X2 puts the front tyre 28.9 mm underground. | Solve heave and pitch from both axle heights. | Runtime, audit probe | FIX-11 | Open |
| ISS-029 | 3D models | src/scene/SimViewportCanvas.tsx:39-43 | Expected: isolated Fox 38 fits the view. Actual: steerer, dials and dropouts are cropped at top and bottom. | Move the camera back to about 1.5 m or fit to bounds. | Runtime, reproduced by lead | FIX-12 | Open |
| ISS-030 | Code, runtime and tests | src/physics/solvers/quarterBikeSolver.ts:461-520, README.md:34, docs/implementation_plan.md:73, docs/DECISIONS_AND_RISKS.md:14 | Expected: trail solve in 1.2 to 2.5 ms. Actual: 67 to 132 ms here and 93 ms in the browser; the repo's own HANDOFF.md:8 says 38.7 ms. That is 15 to 50 times over. | Cache terrain per stage time, remove per-stage allocations, then publish the measured figure. | Runtime, reproduced by lead | FIX-04, FIX-13 | Open |
| ISS-031 | Repo and docs | README.md:5,13 | Expected: truthful status. Actual: "Gates 1-3 Passed" and "locked 60 fps", but Gate 1 fails at full strength and Gate 2 never ran the 3D view. HANDOFF.md:9 still lists the DevTools check as to do. | Reword until FIX-02, FIX-08 and FIX-09 land. | Runtime, reproduced by lead | FIX-13 | Open |
| ISS-032 | Repo and docs | src/physics/components/endStopsAndFriction.ts:9-14, src/physics/solvers/quarterBikeSolver.ts:302 | Expected: AGENTS.md rule 4, constants tagged `[CALIBRATED ESTIMATE]` and logged. Actual: five wall constants and the 16x substep tier are untagged and missing from the plan and the ledger; they appear only in PHYSICS-SYSTEM.md and CHANGELOG. | Tag, add to DECISIONS_AND_RISKS §3 and implementation_plan §2.5/§2.8. | Static only | FIX-13 | Open |

## P2: Minor

| ID | Domain | File:Line | Expected vs. actual | Concrete fix | Evidence | Fix | Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| ISS-033 | Physics | src/physics/tracks/scenarios.ts:33-54 | Expected: square edges give 2.0 to 4.2 m/s (fork), 0.8 to 1.6 m/s (shock). Actual: 8.7 to 8.9 and about 3.6 m/s, roughly twice the spec. | Widen the edge rise for wheel roll-over, or correct §2.3. | Runtime, audit probe | FIX-07 | Open |
| ISS-034 | Physics | src/physics/tracks/scenarios.ts:127-134 | Expected: a 1.2 m drop at 9.0 s. Actual: an undocumented ramp from 8.3 s overlaps the root garden and launches the bike at 8.88 s. | Document it or use a flat deck before the lip. | Runtime, audit probe | FIX-07 | Open |
| ISS-035 | Physics | src/physics/constants/oemSpecs.ts, tests/physics/goldenPhysicsFeel.test.ts:122-130 | Expected: closing LSC reduces berm dive. Actual: false for Float X2 (open 63.82%, closed 63.97%). The test covers GRIP X2 only. | Revisit the X2 LSC envelope; test all platforms. | Runtime, reproduced by lead | FIX-06, FIX-08 | Open |
| ISS-036 | Repo and docs | docs/implementation_plan.md §4 wireframe | Expected: wireframe shows about 3.18 g peak. Actual: the default run gives 12.25 g, confirmed at 16 kHz as a real flat landing, so 3.18 g is not reachable for this scenario. | Correct the wireframe, or soften the landing. | Runtime, audit probe | FIX-13 | Open |
| ISS-037 | Code, runtime and tests | tests/physics/goldenPhysicsFeel.test.ts:44-47,65 | Expected: +3 tokens adds more than 35% force. Actual: passes from stock only; Float X2 0 to 3 tokens gives +34.8%. The matched-sag check is circular because pressure was just solved to match sag. | State the token baseline; test 0 to 3 as well. | Runtime, audit probe | FIX-08 | Open |
| ISS-038 | Code, runtime and tests | tests/physics/goldenPhysicsFeel.test.ts:81,99 | Expected: golden checks on all dampers. Actual: LSR packing and HSC separation run on GRIP X2 only (they do pass on all four when run). | Loop over dampers and wheels. | Runtime, audit probe | FIX-08 | Open |
| ISS-039 | Code, runtime and tests | tests/physics/stabilityAndConvergence.test.ts:139,164 | Expected: strictly monotonic decay. Actual: allows +0.05 J per ms; measured noise is 7e-10 J. | Tighten to 1e-6 J. | Runtime, audit probe | FIX-08 | Open |
| ISS-040 | Code, runtime and tests | tests/physics/springs.test.ts:84, tests/kinematics/kinematicsClosure.test.ts:129-132, tests/physics/scenariosAndKpis.test.ts:50-82 | Expected: gate tolerances. Actual: the dimple test would pass for Fox 38 without smoothing; leverage allows 2.74 to 2.85 instead of ±0.02; scenario tests mostly check for finite values. | Tighten to spec and assert §2.3 numbers. | Runtime, audit probe | FIX-08 | Open |
| ISS-041 | Physics | src/physics/solvers/liveStepper.ts:224-233 | Expected: frequency changes smoothly. Actual: sin(ω·t) uses absolute time, so 3.5 to 3.6 Hz at t=10.1 s jumps the shaft 1.9 mm in 1 ms. | Accumulate phase. | Runtime, audit probe | FIX-06 | Open |
| ISS-042 | Physics | src/physics/solvers/quarterBikeSolver.ts:367 | Expected: assert on non-finite values. Actual: the telemetry writer silently substitutes the previous acceleration. | Throw, as the RK4 path does. | Static only | FIX-02 | Open |
| ISS-043 | Code, runtime and tests | src/worker/physics.worker.ts:96-121 | Expected: recycled buffers, zero garbage in Live. Actual: a new 140 KB copy plus curves every 16 ms, about 8 MB/s. | Pool 2 or 3 buffers; send curves only after a patch. | Static only | FIX-04 | Open |
| ISS-044 | Charts | src/charts/TravelTraceChart.tsx:176-229 | Expected: base chart redraws only on parameter change. Actual: in Live it rebuilds the full trace 60 times a second and allocates a new ghost array. | Throttle or draw the live trace on the overlay. | Static only | FIX-04 | Open |
| ISS-045 | Code, runtime and tests | src/physics/kinematics/kinematicsAdapter.ts:88-94,143-150,204-211, src/telemetry/playbackController.ts:575-598 | Expected: zero allocation in RK4 stages and per frame. Actual: 1 to 2 objects per derivative evaluation, plus new pivot objects per frame. | Write into scratch structs. | Runtime, audit probe | FIX-04 | Open |
| ISS-046 | Charts | src/charts/SpringCurveChart.tsx:241-248 | Expected: the sag line follows sag. Actual: in Live, rider weight or wheel changes alter sag but not the curve, so the line is not redrawn. | Include sag in change detection. | Static only | FIX-03 | Open |
| ISS-047 | Web interface | src/ui/TuningSidebar.tsx:73,145,227, src/ui/TransportAndLiveBar.tsx:103, src/ui/styles.css:195,583 | Expected: usable by keyboard and screen reader. Actual: tuning sliders have no accessible name, several toggles lack `aria-pressed`, and focus outlines are removed with no replacement. | Add labels, `aria-pressed` and `:focus-visible`. | Static only | FIX-10 | Open |
| ISS-048 | Web interface | src/ui/styles.css, src/ui/TopControlBar.tsx | Expected: no cut-off labels. Actual: no page overflow at 1280, 1440, 1920 or 2560, but "BOTTOM-O…", "PACKING OF…" and the Baseline A label are truncated, and pinning wraps the top bar to two rows at 1440 and below. | Shorten labels; reserve space for the baseline pill. | Runtime, reproduced by lead | FIX-12 | Open |
| ISS-049 | 3D models | src/scene/rigs/Fox38ProceduralRig.tsx:12-20,283-307, src/scene/rigs/FloatX2ProceduralRig.tsx:292-316 | Expected: dials and tokens visibly respond. Actual: Fox 38 has no rebound dials, and tokens sit inside opaque tubes with no cutaway control, so changing them shows nothing. | Add rebound dials and a simple token indicator. | Static only | FIX-12 | Open |
| ISS-050 | 3D models | src/scene/rigs/FloatX2ProceduralRig.tsx:273-275,287-289 | Expected: visible adjusters. Actual: LSC and LSR dials have no pointer, so rotation cannot be seen. | Add pointer marks. | Static only | FIX-12 | Open |
| ISS-051 | 3D models | src/scene/rigs/FullBikeEnduroRig.tsx:589-592,758-762 | Expected: the passive end shows the user's setup. Actual: hard-coded values; the fork always renders as GRIP2 with a rear shock selected. | Pass `perPlatformTuning` for the passive end. | Static only | FIX-11 | Open |
| ISS-052 | Code, runtime and tests | src/types/suspension.ts | Expected: branded SI units in the contracts. Actual: the brands are declared but unused outside `src/types`; contracts use plain numbers. | Apply them or remove them. Needs your sign-off (frozen types). | Static only | FIX-14 | Open |
| ISS-053 | Code, runtime and tests | src/scene/rigs/FullBikeEnduroRig.tsx:385-448, src/telemetry/playbackController.ts:575-598 | Expected: 4-DOF without rig rewrites. Actual: force models and kinematics are decoupled, but the rig, controller and telemetry assume one active end. | Carry velocity and bottom-out per end in `BikePoseSnapshot`. Needs your sign-off (frozen types). | Static only | FIX-14 | Open |
| ISS-054 | Code, runtime and tests | src/scene/SimViewportCanvas.tsx:181 | Expected: charts survive a 3D failure. Actual: playback time is driven only by the 3D canvas and there is no error boundary. | Add an error boundary and a fallback clock. | Static only | FIX-09 | Open |
| ISS-055 | Repo and docs | agent/AGENT-DEVELOPMENT.md:62-67 | Expected: valid evidence. Actual: cites commits `70aea20` and `838d922`, which do not exist, and still lists Gate 2 as Pending. | Use `43503a6` and `1ae70c1`; update status. | Runtime, reproduced by lead | FIX-13 | Open |
| ISS-056 | Repo and docs | docs/implementation_plan.md:3,352-353,387, docs/VERSIONING.md:26 | Expected: docs match the repo. Actual: status says "No Production Code Scaffolded Yet"; the file tree lists files that do not exist; VERSIONING calls `d6c9003` the PR #7 merge, which is `87cb54b`. | Sync all three. | Runtime, reproduced by lead | FIX-13 | Open |
| ISS-057 | Repo and docs | .github/ (missing) | Expected: mandatory gates enforced. Actual: no CI workflow. | Run typecheck, tests and build on every PR. | Runtime, reproduced by lead | FIX-09 | Open |
| ISS-058 | Repo and docs | package.json | Expected: clean dependencies. Actual: `npm audit` reports 2 critical and 1 moderate, all in the Vitest dev chain; the fix is a major upgrade. No `@types/uplot` conflict and versions are compatible. | Plan the Vitest 5 upgrade. | Runtime, reproduced by lead | FIX-09 | Open |
| ISS-059 | Repo and docs | package.json:11 | Expected: an empty suite fails. Actual: `--passWithNoTests` passes it. There is also no lint script, `engines` field or LICENSE. | Drop the flag; add the rest. | Static only | FIX-13 | Open |

## P3: Polish

| ID | Domain | File:Line | Expected vs. actual | Concrete fix | Evidence | Fix | Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| ISS-060 | Physics | src/physics/components/airSpring.ts:93-104 | Expected: smooth dimple. Actual: the blend creates a small negative-stiffness notch (0.5 N Fox 38, 1.6 N X2). | Blend one-sided from the port. | Runtime, audit probe | FIX-06 | Open |
| ISS-061 | Physics | src/physics/components/damper.ts:148-159 | Expected: C-infinity. Actual: the slope jumps at zero velocity (GRIP X2 1,072 to 471 N·s/m), inherent in the §2.6A formula. | Correct the wording, or blend across zero. | Runtime, audit probe | FIX-13 | Open |
| ISS-062 | Physics | src/physics/components/tyreContact.ts:23-25 | Expected: smooth contact onset. Actual: a 0.4 N step at the cutoff, 15 N at 5 m/s closing speed. No adhesion found. | Move the cutoff to about -12ε. | Runtime, audit probe | FIX-06 | Open |
| ISS-063 | Physics | src/data/models.ts:86-106 | Expected: Table C damping ratios (0.31/0.69 GRIP2). Actual: about 0.43/1.07 using tangent rate at sag; the table does not state its basis. | State the basis or recalibrate. | Runtime, audit probe | FIX-06 | Open |
| ISS-064 | 3D models | src/scene/rigs/SuperDeluxeCoilRig.tsx:23,27-28,163-167,424-428 | Expected: no self-intersection. Actual: coils overlap past about 53 mm and the bumper enters the body past about 34 mm. | Use fewer turns or thinner wire; move the bumper. | Static only | FIX-12 | Open |
| ISS-065 | 3D models | src/scene/rigs/Fox38ProceduralRig.tsx:332-338,375-381 | Expected: clear variants and clearances. Actual: the arch touches the crown near full travel, and GRIP2 vs GRIP X2 differ only slightly in colour and height. | Lower the arch; model distinct caps. | Static only | FIX-12 | Open |
| ISS-066 | Charts | src/charts/uPlotTheme.ts:157 | Expected: edge marker for out-of-range values. Actual: the ghost dot is clamped to the border with no marker. | Draw the marker for the ghost too. | Static only | FIX-12 | Open |
| ISS-067 | Charts | src/physics/solvers/quarterBikeSolver.ts:368 | Expected: the dot sits on its curve. Actual: it includes bumper damping that the curve omits, so it lifts off near bottom-out. | Plot the zero-velocity value or note it in the legend. | Static only | FIX-12 | Open |
| ISS-068 | Charts | src/charts/TravelTraceChart.tsx, src/charts/uPlotTheme.ts | Expected: readable labels. Actual: the "SAG" label sits under the trace, the last time label is clipped, and the ghost line is hard to see against close curves. | Give labels a backing, add right padding, use a warmer ghost colour. | Runtime, reproduced by lead | FIX-12 | Open |
| ISS-069 | 3D models | src/scene/SimViewportCanvas.tsx:33-37,103-108 | Expected: a readable bike. Actual: the black frame on near-black is hard to see, and both wheels are cropped in Full Bike. | Add rim light and environment, lift the background, widen the shot. | Runtime, reproduced by lead | FIX-12 | Open |
| ISS-070 | Web interface | src/ui/styles.css | Expected: space used well at 2560. Actual: the sidebar stretches and leaves half its height empty. | Cap its width; give the space to charts. | Runtime, reproduced by lead | FIX-12 | Open |
| ISS-071 | Repo and docs | src/data/models.ts:50 | Expected: "Fox 38 Performance Elite". Actual: "Fox 38 Factory". | Align with Plan.md. | Static only | FIX-13 | Open |
| ISS-072 | Repo and docs | agent/HANDOFF.md:38-51, dist bundle | Expected: tidy repo. Actual: trailing blank lines in HANDOFF, and one 1.31 MB JS bundle. | Trim; split Three.js into its own chunk. | Runtime, reproduced by lead | FIX-13 | Open |

## Change log

| Date | Change |
| :--- | :--- |
| 2026-12-30 | Tracker created from the read-only audit. |
