# Antigravity Audit & Issue Tracker (`v1.0.0`)

> **Historical.** Preserved raw report from the Antigravity `v1.0.0` audit (`3a9bfdd`, replaced by the `v1.1.0` index in [ISSUE_TRACKER.md](../audits/ISSUE_TRACKER.md)). Its statuses are out of date, and its `ISS-001`–`ISS-018` numbers are its own — they do **not** match the audit IDs in [Claude-issue-tracker.md](./Claude-issue-tracker.md), [ISSUE_TRACKER.md](../audits/ISSUE_TRACKER.md), or [GitHub Issues](https://github.com/Sp1kyB/suspension-simulator/issues?q=label%3Aaudit).
>
> **Status at `v1.1.0`:** `16/18` findings solved; `2` remain open (`ISS-017` → [#80](https://github.com/Sp1kyB/suspension-simulator/issues/80), `ISS-018` → [#84](https://github.com/Sp1kyB/suspension-simulator/issues/84)).

| This Report | `v1.1.0` Index ID | GitHub Issue | Status |
| :--- | :---: | :---: | :---: |
| `ISS-001` | `ISS-001` | [#10](https://github.com/Sp1kyB/suspension-simulator/issues/10) | Solved (`090f288`) |
| `ISS-002` | `ISS-005` | [#14](https://github.com/Sp1kyB/suspension-simulator/issues/14) | Solved (`090f288`) |
| `ISS-003` | `ISS-016` | [#25](https://github.com/Sp1kyB/suspension-simulator/issues/25) | Solved (`5451e08`) |
| `ISS-004` | `ISS-017` | [#26](https://github.com/Sp1kyB/suspension-simulator/issues/26) | Solved (`5451e08`) |
| `ISS-005` | `ISS-029` | [#38](https://github.com/Sp1kyB/suspension-simulator/issues/38) | Solved (`5a59d69`) |
| `ISS-006` | `ISS-011` | [#20](https://github.com/Sp1kyB/suspension-simulator/issues/20) | Solved (`c1e4049`) |
| `ISS-007` | `ISS-030` | [#39](https://github.com/Sp1kyB/suspension-simulator/issues/39) | Solved (`e3de4b4`) |
| `ISS-008` | `ISS-020` | [#29](https://github.com/Sp1kyB/suspension-simulator/issues/29) | Solved (`54375c5`) |
| `ISS-009` | `ISS-032` | [#41](https://github.com/Sp1kyB/suspension-simulator/issues/41) | Solved (`bbcecf7`) |
| `ISS-010` | `ISS-022` | [#31](https://github.com/Sp1kyB/suspension-simulator/issues/31) | Solved (`54375c5`) |
| `ISS-011` | `ISS-034` | [#43](https://github.com/Sp1kyB/suspension-simulator/issues/43) | Solved (`5a59d69`) |
| `ISS-012` | `ISS-058` | [#67](https://github.com/Sp1kyB/suspension-simulator/issues/67) | Solved (`bbcecf7`) |
| `ISS-013` | `ISS-040` | [#49](https://github.com/Sp1kyB/suspension-simulator/issues/49) | Solved (`8adf8da`) |
| `ISS-014` | `ISS-069` | [#78](https://github.com/Sp1kyB/suspension-simulator/issues/78) | Solved (`8adf8da`) |
| `ISS-015` | `ISS-028` | [#37](https://github.com/Sp1kyB/suspension-simulator/issues/37) | Solved (`326b577`) |
| `ISS-016` | `ISS-070` | [#79](https://github.com/Sp1kyB/suspension-simulator/issues/79) | Solved (`6da913f`) |
| `ISS-017` | `ISS-071` | [#80](https://github.com/Sp1kyB/suspension-simulator/issues/80) | Open |
| `ISS-018` | `ISS-075` | [#84](https://github.com/Sp1kyB/suspension-simulator/issues/84) | Open |

---

> **Audit Date:** 2026-12-30 · **Baseline:** `v1.0.0` (`87cb54b`, `main`)
> **Verification Baseline:** `npm run typecheck` (0 errors) · `npx vitest run` (`7/7` files, `41/41` tests) · `npm run build` (`635` modules, `3.22 s`) · Live browser audit on `http://127.0.0.1:4173/` (`1440×900` & `1280×800`, 0 console/WebGL errors).
> **Companion Docs:** [README.md](../../README.md) · [Plan.md](../plan/Plan.md) · [implementation_plan.md](../plan/implementation_plan.md) · [DECISIONS_AND_RISKS.md](../DECISIONS_AND_RISKS.md) · [TASKS.md](../../agent/TASKS.md)

**Priority Legend:** `P0` Critical (broken core feature) · `P1` High (major visual/layout defect) · `P2` Medium (UX/physics/test gap) · `P3` Low (minor edge case, perf, docs, or repo hygiene)
**Status Legend:** `[ ]` Open · `[~]` In Progress · `[x]` Resolved · `[-]` Won't Fix

---

## Summary Table (`18` Open Issues)

| ID | Priority | Category | Title | Target | Status |
| :--- | :---: | :--- | :--- | :---: | :---: |
| [`ISS-001`](#iss-001) | `P0` | Bug · Code · Charts · UI | `SpringCurveChart` & `DamperDynoChart` go permanently blank on platform switch | `v1.0.1` | `[ ]` |
| [`ISS-002`](#iss-002) | `P0` | Bug · 3D · Kinematics · UI | Rear shock lower eyelet detaches in Full Bike + Live Dyno (`1:1 Direct Bench`) | `v1.0.1` | `[ ]` |
| [`ISS-003`](#iss-003) | `P1` | Bug · Web UI · Layout | `1280×800` viewport overflows vertically & horizontally; Live mode overflows at `1440×900` | `v1.0.1` | `[ ]` |
| [`ISS-004`](#iss-004) | `P1` | Bug · 3D Geometry | Fox 38 crown bridge rotated 90° perpendicular to stanchions | `v1.0.1` | `[ ]` |
| [`ISS-005`](#iss-005) | `P2` | Bug · Code · Concurrency | In-flight `RUN_COMPLETE` overwrites `staticSag` after switching to Live mode | `v1.0.1` | `[ ]` |
| [`ISS-006`](#iss-006) | `P2` | Bug · Physics · Scenario | `mixedEnduro` trail scenario ignores the Rider Speed slider (`2.0–15.0 m/s`) | `v1.0.1` | `[ ]` |
| [`ISS-007`](#iss-007) | `P2` | UX · 3D Camera | Drop Test spawns bike clipped above camera frame; resting wheels slightly clip edges | `v1.0.1` | `[ ]` |
| [`ISS-008`](#iss-008) | `P2` | UX · Web UI · Input | Rider weight input clamps on every keystroke (breaks multi-digit typing) | `v1.0.1` | `[ ]` |
| [`ISS-009`](#iss-009) | `P2` | Bug · Physics · Live Mode | Live Dyno shaker frequency changes cause a phase discontinuity jump | `v1.0.1` | `[ ]` |
| [`ISS-010`](#iss-010) | `P2` | UX · Telemetry · Physics | Live Dyno `1:1` shows `-1.0% (-0.7 mm)` static sag on Float X2 without context | `v1.0.1` | `[ ]` |
| [`ISS-011`](#iss-011) | `P2` | UX · KPI | `KpiTelemetryStrip` colors lower Static Sag green even when moving away from target | `v1.0.1` | `[ ]` |
| [`ISS-012`](#iss-012) | `P3` | Edge Case · Physics | `solveStaticSag` / `staticSagSolver` omit `model.maxStroke_m` on `evaluateEndStopForce` | `v1.0.1` | `[ ]` |
| [`ISS-013`](#iss-013) | `P3` | Perf · Code · Worker | Live trace `copyWithin(0, 1)` shifts 14 channels at `500 Hz` & clones `140 KB` at `60 Hz` | `v1.1.0` | `[ ]` |
| [`ISS-014`](#iss-014) | `P3` | Perf · Build | Production bundle `index-*.js` is `1,310.40 kB` (Vite `>500 kB` chunk warning) | `v1.1.0` | `[ ]` |
| [`ISS-015`](#iss-015) | `P2` | Testing · Gate 2 | Missing tests for real `uPlot`, `workerClient`, `useSimConfigStore` & `src/scene` invariants | `v1.0.1` | `[ ]` |
| [`ISS-016`](#iss-016) | `P3` | Docs | Stale Gate 2/M3 notes, SHAs, `VERSIONING.md` tag ref, `implementation_plan.md` & placeholder copy | `v1.0.1` | `[ ]` |
| [`ISS-017`](#iss-017) | `P3` | Consistency · Branding | Naming & finish mismatch: `Performance Elite` (docs) vs. `Factory` / Kashima (code) | `v1.0.1` | `[ ]` |
| [`ISS-018`](#iss-018) | `P3` | Repo · Git History | Duplicate M2–M3 commits in `git log` from merge `332bddf` & 2 stale `file:///` archive links | Backlog | `[ ]` |

---

## Detailed Issues

### ISS-001
- **Title:** `SpringCurveChart` & `DamperDynoChart` go permanently blank after switching platforms
- **Priority / Status:** `P0` Critical · `[ ]` Open
- **Area:** Code · Charts (`uPlot`) · Web Interface · Plan Fidelity (`ADR-P6`)
- **Affected Files:**
  - `src/charts/SpringCurveChart.tsx` (line 186 — `plot.redraw(true, false)`)
  - `src/charts/DamperDynoChart.tsx` (line 189 — `plot.redraw(true, false)`)
  - Contrast working pattern: `src/charts/TravelTraceChart.tsx` (line 227 — `plot.setScale('x', { min: xMin, max: xMax })`)
- **Reproduction:**
  1. Load app on `Fox 38 (170 mm)` — all 3 charts render properly.
  2. Switch to `Float X2 (230×65)` or `Super Deluxe Coil`.
  3. Observe `Spring Force vs. Stroke` and `Damping Force vs. Velocity (Dyno)` render blank (Y-axis ticks/gridlines remain, but X-axis ticks, curves, `SAG` line, HBO shading, and operating dots vanish).
  4. Switch back to `Fox 38` or adjust dials — charts stay blank until full page reload.
- **Root Cause:** On `platformId` change, `useEffect` destroys and recreates `new uPlot(opts, buildEmptyData(), host)`, which queues initial `pendScales.x` while `scaleX.min/max === null` until uPlot's queued `commit()` runs. Because `playbackController.getActiveCurves()` is already non-null from the previous platform, `syncStaticCurves()` runs synchronously and calls `plot.setData(..., false)` followed by `plot.redraw(true, false)`. Inside `uPlot.esm.js`, `redraw(true, false)` calls `_setScale('x', scaleX.min, scaleX.max)`, overwriting `pendScales.x` with `{ min: null, max: null }` permanently.
- **Proposed Fix:** Inside `syncStaticCurves()` in both `SpringCurveChart.tsx` and `DamperDynoChart.tsx`, wrap `setScale` and `setData` in `plot.batch(...)` explicitly setting fixed `x` and `y` scale bounds (`plot.setScale('x', ...)` and `plot.setScale('y', ...)`) instead of calling `redraw(true, false)`.
- **Acceptance Criteria:** Rapidly switching `Fox 38 ↔ Float X2 ↔ Super Deluxe Coil` keeps curves, X/Y ticks, `SAG` line, RC2T HBO shading, Ghost A overlay, and live operating dots visible across all switches without reload.

---

### ISS-002
- **Title:** Rear shock lower eyelet detaches from frame linkage in Full Bike + Live Dyno (`1:1 Direct Bench`)
- **Priority / Status:** `P0` Critical · `[ ]` Open
- **Area:** 3D · Kinematics · Web Interface · Gate 3b Visual Closure
- **Affected Files:**
  - `src/physics/solvers/liveStepper.ts` (line 251 — `out.rockerAngle_rad = 0;`)
  - `src/telemetry/playbackController.ts` (line 576 — `updateBikePose()`)
  - `src/scene/rigs/FullBikeEnduroRig.tsx` (`applyPose()`)
- **Reproduction:**
  1. Select `Super Deluxe Coil` or `Float X2` in `Full Bike` view.
  2. Switch to `Live Dyno / Drop` → `Dyno Shaker (1:1)` and set amplitude to `20 mm`.
  3. Observe the lower shock eyelet oscillating upward away from the cyan frame mount/clevis, leaving a visible gap.
- **Root Cause:** `LiveSimulationStepper.evaluateDynoAtTime()` hardcodes `out.rockerAngle_rad = 0`, and `PlaybackController.updateBikePose()` passes `this.currentSample.rockerAngle_rad` directly to `lut.evaluatePivotsAtRockerAngle(...)` while still applying oscillating `rearStroke_m` to the shock mesh.
- **Proposed Fix:** In `PlaybackController.updateBikePose()`, when a rear shock is active and `rigMode === 'directBench'` or `mode === 'liveDyno'`, compute `rearRockerAngle_rad` from `lut.evaluateFromStrokeMm(rearStroke_m * 1000).rockerAngle_rad` so the 4-bar linkage tracks the shock stroke with zero eyelet detachment.
- **Acceptance Criteria:** Rear shock eyelets remain pinned to `P_su` and `P_sl` across full `20 mm` shaker travel on both `Float X2` and `Super Deluxe Coil` in `Full Bike` view.

---

### ISS-003
- **Title:** `1280×800` minimum desktop viewport overflows vertically & horizontally; Live mode overflows at `1440×900`
- **Priority / Status:** `P1` High · `[ ]` Open
- **Area:** Web Interface · Responsive CSS (`ADR-P6`)
- **Affected Files:**
  - `src/ui/styles.css` (lines 40–86 grid sizing; line 77 `.dashboard-col-right` missing `min-width: 0`)
- **Reproduction:**
  1. Open app at `1280×800` and let Trail Run telemetry settle.
  2. Observe vertical scrollbar (`main` expands to `893 px`, `body` to `923 px > 800 px`; KPI row `y = 830.94..930 px` and bottom chart pushed below fold) and horizontal clipping on header controls (`lb`, `Auto`, `SAG`, `Pin A`) and right half of all 3 uPlot charts.
  3. At `1440×900`, switch to `Live Dyno / Drop` and observe horizontal overflow clipping the right half of the chart column.
- **Root Cause:** `.dashboard-col-right` lacks `min-width: 0`; `minmax(...)` column minimums sum to `460 + 290 + 420 + 32 = 1202 px`, but header wrapping + chart canvas minimum widths push total height/width beyond `1280×800`.
- **Proposed Fix:** Add `min-width: 0` on all 3 grid columns and `.chart-card`, tighten `minmax` tracks / `.topbar` spacing for `1280×800`, cap `.dashboard-shell` cleanly at `height: 100vh; overflow: hidden` (scrolling only inside `.dashboard-col-mid` if needed), and allow `uPlot` `ResizeObserver` containers to shrink cleanly on mode switches.
- **Acceptance Criteria:** Zero horizontal or vertical outer scrollbars at both `1280×800` and `1440×900` across `Trail Run`, `Live Drop`, and `Live Dyno` (including with `Pin A` active).

---

### ISS-004
- **Title:** Fox 38 crown bridge rotated 90° perpendicular to stanchions
- **Priority / Status:** `P1` High · `[ ]` Open
- **Area:** 3D Geometry (`Fox38ProceduralRig`)
- **Affected Files:**
  - `src/scene/rigs/Fox38ProceduralRig.tsx` (lines 59–63 — `crownBridge = new THREE.BoxGeometry(...)`)
- **Reproduction:** Switch to `Isolated` viewport mode on `Fox 38 (170 mm)` and orbit the fork crown. The black crown bridge sticks out front-to-back perpendicular to the two gold stanchions.
- **Root Cause:** Stanchions are positioned along the lateral Z-axis (`z = ±0.065 m`), whereas `crownBridge` passes `stanchionHalfSpacing_m * 2 + 0.044` as the X dimension (`0.174 m`) and `0.048` as the Z dimension.
- **Proposed Fix:** Swap the X and Z arguments to `new THREE.BoxGeometry(0.048, 0.036, FOX38_DIM.stanchionHalfSpacing_m * 2 + 0.044)`.
- **Acceptance Criteria:** Crown bridge cleanly spans laterally across both stanchion bosses in both `Isolated` and `Full Bike` views.

---

### ISS-005
- **Title:** In-flight `RUN_COMPLETE` overwrites `staticSag` after switching to Live mode
- **Priority / Status:** `P2` Medium · `[ ]` Open
- **Area:** Code · Worker RPC Race Condition
- **Affected Files:**
  - `src/App.tsx` (lines 46–59 — `state.setRunResult(...)` called outside `if (state.simulationMode === 'trailRun')`)
- **Root Cause:** When a user edits a Trail Run parameter and immediately switches to `Live Dyno` / `Live Drop` before the Web Worker responds, the late `RUN_COMPLETE` message skips `playbackController.ingestTrailRun(...)` but still invokes `state.setRunResult(...)`, overwriting `staticSag` with stale `inFrame` sag.
- **Proposed Fix:** Move `state.setRunResult(...)` inside `if (state.simulationMode === 'trailRun')` (and optionally cancel/advance `latestPrecomputeRequestId` on `startLive()` inside `PhysicsWorkerClient`).
- **Acceptance Criteria:** Switching to Live mode while a Trail Run compute is in flight never mutates `staticSag`, `kpis`, or `isComputing` from the stale run.

---

### ISS-006
- **Title:** `mixedEnduro` trail scenario ignores the Rider Speed slider (`2.0–15.0 m/s`)
- **Priority / Status:** `P2` Medium · `[ ]` Open
- **Area:** Physics · Trail Scenarios
- **Affected Files:**
  - `src/physics/tracks/scenarios.ts` (lines 101–132 — `const t = d_m / riderSpeed_mps; const dChatter = (t - 1.0) * 7.5;`)
- **Root Cause:** `mixedEnduro` converts distance `d_m` back into time `t = d_m / riderSpeed_mps` and multiplies by a hardcoded `7.5 m/s` reference speed. Changing `riderSpeed_mps` cancels out completely instead of scaling hit frequency and impact velocity like the other 4 scenarios.
- **Proposed Fix:** Define `mixedEnduro` obstacles directly in spatial distance `d_m` (matching the other 4 scenarios) so varying `riderSpeed_mps` realistically alters bump frequency, square-edge vertical velocity, and drop airtime.
- **Acceptance Criteria:** Increasing Rider Speed from `5.0` to `12.0 m/s` on `mixedEnduro` measurably changes bump timing, peak shaft velocity, and KPI harshness.

---

### ISS-007
- **Title:** Drop Test spawns Full Bike clipped above camera frame; resting wheels slightly clip edges at `1440×900`
- **Priority / Status:** `P2` Medium · `[ ]` Open
- **Area:** UX · 3D Camera Framing
- **Affected Files:**
  - `src/scene/SimViewportCanvas.tsx` (lines 29–37 — `getCameraPreset`)
- **Reproduction:**
  1. Load `Full Bike` at `1440×900` — outer front and rear tire edges slightly extend past the left/right edges of the viewport canvas.
  2. Switch to `Live Dyno / Drop` → `Drop Test` (`1.2–2.0 m`) and click `Drop Now` — bike spawns above the top edge (`Y = 1.54–2.34 m`) outside the static camera frustum (`target.y = 0.48 m`) and only enters view right before landing (`t ≈ 0.46–0.52 s`).
- **Proposed Fix:** Pull the resting Full Bike camera back slightly (`position: [0.22, 0.72, 2.95]`, accounting for viewport aspect ratio) so both wheels fit comfortably with margin; in `liveDrop` mode, zoom/elevate the camera preset (or smoothly track `dropHeight_m`) so the full free-fall arc from `h_drop` to `Y = 0` remains visible.
- **Acceptance Criteria:** Resting Full Bike fits both wheels with margin at `1280×800` and `1440×900`; `2.0 m` Drop Test keeps the bike inside the viewport from release through touchdown.

---

### ISS-008
- **Title:** Rider weight input clamps on every keystroke, breaking multi-digit typing
- **Priority / Status:** `P2` Medium · `[ ]` Open
- **Area:** UX · Web Interface Input
- **Affected Files:**
  - `src/ui/TopControlBar.tsx` (lines 61–72 & 143 — `handleWeightChange` / `onChange`)
- **Root Cause:** Typing `"80"` fires `onChange` with `"8"`, which immediately clamps to `45.0 kg` (`99 lb`) before the user can type the second digit.
- **Proposed Fix:** Hold a local draft string while focused and commit/clamp on `onBlur` or `Enter` (while still supporting spinner arrows cleanly).
- **Acceptance Criteria:** Users can freely type `68.5`, `80`, or `185` (in `lb` mode) without premature clamping mid-keystroke.

---

### ISS-009
- **Title:** Live Dyno shaker frequency changes cause a phase discontinuity jump
- **Priority / Status:** `P2` Medium · `[ ]` Open
- **Area:** Physics · Live Dyno Stepper
- **Affected Files:**
  - `src/physics/solvers/liveStepper.ts` (line 231 — `const rawStroke = s0 + amp * Math.sin(omega * t_s);`)
- **Root Cause:** Multiplying absolute `t_s` by the new angular frequency `omega` causes a sudden step jump in target stroke and velocity whenever the user drags the Frequency slider live.
- **Proposed Fix:** Maintain a continuous scalar phase register `this.dynoPhase_rad` advanced by `omega * BASE_PHYSICS_DT_S` on each tick (`Math.sin(this.dynoPhase_rad)` and `Math.cos(this.dynoPhase_rad)`).
- **Acceptance Criteria:** Sweeping Dyno Shaker frequency from `1 Hz` to `12 Hz` while running produces smooth continuous stroke oscillation with no instantaneous teleport or velocity spike.

---

### ISS-010
- **Title:** Live Dyno (`1:1 Direct Bench`) displays `-1.0% (-0.7 mm)` static sag on Float X2 without context
- **Priority / Status:** `P2` Medium · `[ ]` Open
- **Area:** UX · Telemetry · Physics
- **Affected Files:**
  - `src/ui/TopControlBar.tsx` (lines 168–176 — `sag-badge`)
  - `src/store/useSimConfigStore.ts`
- **Root Cause:** Under `1:1` direct bench leverage, `185 PSI` breakaway force exceeds rear sprung weight (~510 N), solving equilibrium slightly into the top-out bumper (`-0.7 mm`). That is physically expected for `1:1`, but showing `-1.0% (-0.7 mm)` in the header looks like a bug.
- **Proposed Fix:** Display `1:1 BENCH` / `N/A` in the `SAG` badge (or compute and label `In-Frame Ref Sag`) when `rigMode === 'directBench'`.
- **Acceptance Criteria:** Switching to `Live Dyno` never displays a confusing negative sag percentage as an active setup warning.

---

### ISS-011
- **Title:** `KpiTelemetryStrip` colors lower Static Sag green regardless of target sag window
- **Priority / Status:** `P2` Medium · `[ ]` Open
- **Area:** UX · Diagnostic KPIs
- **Affected Files:**
  - `src/ui/KpiTelemetryStrip.tsx` (line 67 — `formatDelta(..., lowerIsBetter: true)`)
- **Root Cause:** Using `lowerIsBetter = true` marks moving from `29.7%` → `18.0%` rear sag as green ("good"), even though `18%` is far outside the `25–33%` rear target window.
- **Proposed Fix:** Color sag delta `neutral` (or `good`/`bad` based on distance to the target sag band center: `18.5%` front / `29.0%` rear).
- **Acceptance Criteria:** Moving away from target sag never displays a green "improvement" delta.

---

### ISS-012
- **Title:** `staticSagSolver.ts` omits `model.maxStroke_m` when calling `evaluateEndStopForce`
- **Priority / Status:** `P3` Low · `[ ]` Open
- **Area:** Physics · Edge Case Consistency
- **Affected Files:**
  - `src/physics/solvers/staticSagSolver.ts` (lines 52, 118, 162)
  - Contrast: `src/physics/components/shaftPort.ts` (passes `model.maxStroke_m`)
- **Proposed Fix:** Pass `model.maxStroke_m` to all three `evaluateEndStopForce(...)` calls in `staticSagSolver.ts` so extreme rider/spring combinations include the `C^1` solid-stop wall consistently across static curves and sag solving.
- **Acceptance Criteria:** Static curve and dynamic solver agree identically at `s > model.maxStroke_m`.

---

### ISS-013
- **Title:** Live trace ring buffer shifts 14 channels via `copyWithin(0, 1)` at `500 Hz` & clones `140 KB` at `60 Hz`
- **Priority / Status:** `P3` Low · `[ ]` Open
- **Area:** Performance · Code · Worker
- **Affected Files:**
  - `src/physics/solvers/liveStepper.ts` (lines 264–278)
  - `src/worker/physics.worker.ts` (line 96 — `emitLiveTick`)
- **Impact:** After 5 s in Live mode, `copyWithin(0, 1)` moves ~`140 KB` × `500 Hz` ≈ `70 MB/s` and `cloneTelemetrySlabForTransfer` clones `140 KB` × `60 Hz` ≈ `8.4 MB/s`. Still inside the `< 4 ms` frame budget, but unnecessary memory bandwidth.
- **Proposed Fix:** Convert live trace storage to a true ring-buffer write index or send incremental delta samples instead of full-window cloning every 16 ms.
- **Acceptance Criteria:** Eliminates `O(N)` per-sample `copyWithin` shifting during long Live Dyno sessions.

---

### ISS-014
- **Title:** Production bundle `index-*.js` is `1,310.40 kB` (Vite `>500 kB` chunk warning)
- **Priority / Status:** `P3` Low · `[ ]` Open
- **Area:** Performance · Build
- **Affected Files:**
  - `vite.config.ts`
- **Proposed Fix:** Configure `build.rollupOptions.output.manualChunks` to split `three` and `@react-three/*` vendor chunks from the application bundle so UI shell loads faster and Vite builds without chunk-size warnings.
- **Acceptance Criteria:** `npm run build` produces split vendor chunks with improved cacheability and reduced main chunk warning.

---

### ISS-015
- **Title:** Test coverage gaps (`uPlot` mocked in Gate 2; no unit tests for Worker, Store, or 3D rigs)
- **Priority / Status:** `P2` Medium · `[ ]` Open
- **Area:** Testing · Verification Gate 2
- **Affected Files:**
  - `tests/zeroCommitPlayback.test.tsx` (mocks `uplot`, masking `ISS-001`)
  - Untested modules: `src/worker/workerClient.ts`, `src/store/useSimConfigStore.ts`, `src/scene/rigs/**`
- **Proposed Fix:**
  - Add unit tests for `workerClient.ts` (rAF coalescing, stale `requestId` discard), `useSimConfigStore.ts` (ADR-02 rig decoupling, damper clamping, A/B pin), and `Fox38ProceduralRig` / `FullBikeEnduroRig` geometry invariants (crown width axis check, wheel Y=0 flush grounding, zero eyelet detachment in `liveDyno`).
  - Add a real-browser smoke check (or non-mocked `uPlot` scale assertion) verifying chart curves stay visible after platform switching.
- **Acceptance Criteria:** All regressions from `ISS-001`, `ISS-002`, `ISS-004`, `ISS-005`, `ISS-006`, and `ISS-009` are locked down by automated tests.

---

### ISS-016
- **Title:** Stale status, commit SHAs & placeholder copy across documentation and UI fallback
- **Priority / Status:** `P3` Low · `[ ]` Open
- **Area:** Documentation · Consistency
- **Affected Files:**
  - `agent/AGENT-DEVELOPMENT.md` (line 63 still lists Gate 2 as `**Pending** (M5-02)`; references pre-rebase SHAs `70aea20`, `838d922` instead of `43503a6`, `1ae70c1`; M3 coverage note says `"will be closed by M5-02"`).
  - `docs/implementation_plan.md` (line 3 still says `Ready for Sign-Off (No Production Code Scaffolded Yet)`; §3.1 file tree lists `rk4Integrator.ts` / `quarterBike2Dof.ts` instead of `quarterBikeSolver.ts` and flat `tests/*.test.ts` instead of `tests/physics/` & `tests/kinematics/`).
  - `docs/VERSIONING.md` (line 26 lists `v1.0.0` boundary commit as `d6c9003`, whereas annotated tag `v1.0.0` points to `87cb54b`).
  - `src/ui/DashboardLayout.tsx` (line 132 placeholder copy still says `"Procedural Three.js rigs mount here in Milestone 4."`).
- **Proposed Fix:** Sync all status lines, commit SHAs, file trees, and placeholder text to match `v1.0.0` (`87cb54b`).
- **Acceptance Criteria:** No active doc or UI string references pending Milestone 4/5 work or outdated SHAs.

---

### ISS-017
- **Title:** Naming & stanchion finish mismatch (`Performance Elite` in docs vs. `Factory` / Kashima in code)
- **Priority / Status:** `P3` Low · `[ ]` Open
- **Area:** Consistency · Branding
- **Affected Files:**
  - Docs: `docs/Plan.md`, `README.md` (specify **Fox 38 Performance Elite**, anodized black stanchions)
  - Code: `src/data/models.ts` (line 50 — `displayName: 'Fox 38 Factory (170 mm)'`, also `Fox Float X2 Factory`), `src/scene/rigs/Fox38ProceduralRig.tsx` (renders gold Kashima stanchions)
- **Proposed Fix:** Decide on one canonical trim level (`Performance Elite` anodized black **or** `Factory` Kashima gold) and align docs, `src/data/models.ts` display names, and 3D stanchion/body materials.
- **Acceptance Criteria:** Docs, UI labels, and 3D finish match consistently for both Fox 38 and Float X2.

---

### ISS-018
- **Title:** Duplicate M2–M3 commits in `git log` & 2 stale `file:///` links inside archived context doc
- **Priority / Status:** `P3` Low · `[ ]` Open
- **Area:** Repository · Git History
- **Details:**
  - Merge commit `332bddf` merged `origin/main` into a rebased `feat/sim-implementation` branch, creating duplicate commit pairs across M2–M3 (e.g., `8419a75`/`8b38ef7`, `43503a6`/`70aea20`, `22e4282`/`d660a2a`). Functional code is unaffected; do **not** force-push `main` — adopt squash/fast-forward merges going forward.
  - `docs/archive/Carbon_Plan_Context.md` contains 2 pre-reorg `file:///` links pointing to root `Plan.md` and `implementation_plan.md` (archived file; harmless).
- **Acceptance Criteria:** Documented for awareness; future PRs use squash or linear merges.

---

## Recommended Fix Batches

1. **Batch 1 — `v1.0.1` Critical Fixes (`P0`–`P1`):** `ISS-001`, `ISS-002`, `ISS-003`, `ISS-004`
2. **Batch 2 — `v1.0.1` Physics, UX & Concurrency Polish (`P2`):** `ISS-005`, `ISS-006`, `ISS-007`, `ISS-008`, `ISS-009`, `ISS-010`, `ISS-011`, `ISS-012`
3. **Batch 3 — `v1.0.1` Tests, Docs & Branding Consistency:** `ISS-015`, `ISS-016`, `ISS-017`
4. **Batch 4 — `v1.1.0` Performance & Build Optimization (`P3`):** `ISS-013`, `ISS-014` *(plus `ISS-018` process note)*
