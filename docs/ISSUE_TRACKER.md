# Issue Tracker — Unified Audit, Triage & Strategy (`v1.0.0`)

> **Audit Date:** 2026-12-30 · **Baseline:** `v1.0.0` (`87cb54b`, `main`)
> **Sources Merged:** Original `ISSUE_TRACKER.md` (`18` issues, cited as `IT-001`–`IT-018`) + [`Claude-issue-tracker.md`](./Claude-issue-tracker.md) (`72` issues, cited as `CL-001`–`CL-072`, with `FIX-01`–`FIX-14` groupings)
> **Deduplication Result:** `90` raw findings → **`75` unified open issues** (`14` merged duplicates absorbing `15` `CL` entries, `4` unique to `IT`, `57` unique to `CL`)
> **Totals by Priority:** `6` `P0` Critical/Blocker · `22` `P1` High/Major · `29` `P2` Medium · `18` `P3` Low/Polish/Backlog
> **Companion Docs:** [README.md](../README.md) · [Plan.md](./Plan.md) · [implementation_plan.md](./implementation_plan.md) · [DECISIONS_AND_RISKS.md](./DECISIONS_AND_RISKS.md) · [TASKS.md](../agent/TASKS.md)

**Priority Legend:**
- `P0` **Critical / Blocker** — Hard runtime crash/NaN, broken core visualization, energy/physics failure corrupting default runs, or major state/kinematic break in primary flows.
- `P1` **High / Major** — Severe physics/telemetry inaccuracy, broken core UI interaction or viewport overflow, major 3D geometry/grounding defect, unresponsive solver drag, or test blind spots that let `P0`s ship.
- `P2` **Medium** — Secondary UX/chart edge cases, scenario/damper calibration gaps, worker/chart/RK4 allocation churn, accessibility, 3D detail gaps, test hardening, CI/security tooling, and misleading public status docs.
- `P3` **Low / Polish / Backlog** — Minor physics discontinuities, visual/layout polish, bundle splitting, internal doc sync, repo hygiene, git history notes, and future `v2.0` / frozen-contract refactors.

**Status Legend:** `[ ]` Open · `[~]` In Progress · `[x]` Resolved · `[-]` Won't Fix

---

## Triage Review Notes

1. **Deduplication & Detail Preservation:** `14` overlapping findings between `IT` and `CL` were merged so each entry combines exact reproduction steps, quantitative probe measurements, line references, and root-cause analyses from both audits. `CL-072` covered two unrelated items (1.31 MB bundle + `HANDOFF.md` trailing blank lines), which were merged into `ISS-069` and `ISS-070` respectively.
2. **Priority Re-Triaging (Key Adjustments):**
   - **Promoted to `P1`:** `mixedEnduro` ignoring the Rider Speed slider (`IT-006` / `CL-011`, promoted from `IT` `P2` because a primary control does nothing on the default scenario); Gate 2 test coverage gap (`IT-015` / `CL-016`, promoted from `IT` `P2` because mocking `uPlot` and skipping the 3D/worker/App stack directly hid `ISS-001`); Rider weight keystroke clamping (`IT-008` / `CL-018`) and Live Dyno `-1.0%` sag + stale KPIs (`IT-010` / `CL-021`) aligned at `P1`.
   - **Demoted from `CL` `P1` → `P2`:** Frozen ghost dot in Live mode (`CL-020`), KPI delta color polarity (`IT-011` / `CL-023`), Isolated Fox 38 camera crop (`CL-029`), vacuous LSR pogo test (`CL-015`), premature `README.md` gate claims (`CL-031`), and untagged `[CALIBRATED ESTIMATE]` constants (`CL-032`). All remain important for `v1.0.1`–`v1.0.2`, but do not block core usability or runtime stability.
   - **Promoted from `IT` `P3` → `P2`:** Live mode `500 Hz` `copyWithin` + `60 Hz` `140 KB` cloning (`IT-013` / `CL-043`) aligned at `P2` due to sustained ~78 MB/s memory bandwidth churn during Live sessions.
   - **Demoted from `CL` `P2` → `P3`:** Unused branded SI unit types (`CL-052`) and single-active-end 4-DOF coupling (`CL-053`) require user sign-off on frozen `src/types/**` contracts (`AGENTS.md` Rule 3) and belong in `v2.0` architecture prep; `package.json` `--passWithNoTests` / missing lint/engines/LICENSE (`CL-059`) moved to repo hygiene `P3`.
3. **High-Level Strategy Scope:** All strategies below are intentionally high-level directional plans derived solely from the two audit trackers—no source investigation, code changes, or testing were performed during triage.

---

## Deduplication Map (`14` Merged Issues)

| Unified ID | Priority | Merged Sources | Combined Scope |
| :--- | :---: | :--- | :--- |
| [`ISS-001`](#iss-001) | `P0` | `IT-001` + `CL-001` | Blank `SpringCurveChart` & `DamperDynoChart` after platform switch |
| [`ISS-005`](#iss-005) | `P0` | `IT-002` + `CL-005` | Rear shock lower eyelet detachment in Full Bike + Live Dyno |
| [`ISS-011`](#iss-011) | `P1` | `IT-006` + `CL-011` | `mixedEnduro` scenario cancels out Rider Speed slider |
| [`ISS-016`](#iss-016) | `P1` | `IT-003` + `CL-048` | `1280×800` / `1440×900` Live viewport overflow, label truncation & topbar wrap |
| [`ISS-020`](#iss-020) | `P1` | `IT-008` + `CL-018` | Rider weight input clamps mid-keystroke |
| [`ISS-022`](#iss-022) | `P1` | `IT-010` + `CL-021` | Live Dyno `1:1` shows `-1.0%` sag & leaves stale Trail KPIs |
| [`ISS-028`](#iss-028) | `P1` | `IT-015` + `CL-016` | Gate 2 test mocks `uPlot` & omits real App/3D/worker/store/rig coverage |
| [`ISS-030`](#iss-030) | `P2` | `IT-007` + `CL-069` | Full Bike camera framing (wheel clip, Drop Test clip) & dark-frame readability |
| [`ISS-032`](#iss-032) | `P2` | `IT-009` + `CL-041` | Live Dyno shaker frequency change causes phase discontinuity jump |
| [`ISS-034`](#iss-034) | `P2` | `IT-011` + `CL-023` | KPI delta coloring assumes "lower is better" for sag, travel & packing |
| [`ISS-040`](#iss-040) | `P2` | `IT-013` + `CL-043` | Live mode `500 Hz` `copyWithin` shifting & `60 Hz` `140 KB` + curves cloning |
| [`ISS-069`](#iss-069) | `P3` | `IT-014` + `CL-072` *(bundle)* | 1.31 MB monolith production JS bundle |
| [`ISS-070`](#iss-070) | `P3` | `IT-016` + `CL-055` + `CL-056` + `CL-072` *(HANDOFF)* | Stale docs, SHAs, file trees, M4 placeholder & `HANDOFF.md` trailing lines |
| [`ISS-071`](#iss-071) | `P3` | `IT-017` + `CL-071` | `Performance Elite` (docs) vs. `Factory` / Kashima (code & 3D) mismatch |

---

## Master Summary Table (`75` Open Issues)

| ID | Priority | Domain | Title | Sources | Target | Status |
| :--- | :---: | :--- | :--- | :--- | :---: | :---: |
| [`ISS-001`](#iss-001) | `P0` | Charts · UI | `SpringCurveChart` & `DamperDynoChart` go permanently blank on platform switch | `IT-001`, `CL-001` | `v1.0.1` | `[x]` |
| [`ISS-002`](#iss-002) | `P0` | Physics | Non-finite acceleration crash on Fox 38 GRIP X2 `115 kg / 50 PSI / 2.0 m` drop | `CL-002` | `v1.0.1` | `[x]` |
| [`ISS-003`](#iss-003) | `P0` | Physics | End-stop wall injects `> 1 J` energy in `40/768` corners (up to `+543.5 J`) | `CL-003` | `v1.0.1` | `[x]` |
| [`ISS-004`](#iss-004) | `P0` | Physics | Hidden ultra-stiff solid wall carries default `75 kg` hits (`134 g` spike on Super Deluxe) | `CL-004` | `v1.0.1` | `[x]` |
| [`ISS-005`](#iss-005) | `P0` | 3D · Kinematics | Rear shock lower eyelet detaches in Full Bike + Live Dyno (`1:1 Direct Bench`) | `IT-002`, `CL-005` | `v1.0.1` | `[x]` |
| [`ISS-006`](#iss-006) | `P0` | Web UI · Store | Full Bike Trail Run stays stuck on `1:1 Bench` after Live Dyno round-trip (ADR-02 break) | `CL-006` | `v1.0.1` | `[x]` |
| [`ISS-007`](#iss-007) | `P1` | Worker · Runtime | Rapid slider drags drop all overtaken worker replies (`3.6 s` KPI stall) | `CL-007` | `v1.0.1` | `[x]` |
| [`ISS-008`](#iss-008) | `P1` | Physics | Air springs start at isothermal sag (`γ=1.0`) but run polytropic (`γ=1.2`) from top-out | `CL-008` | `v1.0.1` | `[x]` |
| [`ISS-009`](#iss-009) | `P1` | Physics · KPI | Packing KPI biased by up to `-3.8%` on air models due to static vs. dynamic rest sag | `CL-009` | `v1.0.1` | `[x]` |
| [`ISS-010`](#iss-010) | `P1` | Physics · KPI | Peak `g` and RMS computed from `500 Hz` output, missing ~30% of true impact peaks | `CL-010` | `v1.0.1` | `[x]` |
| [`ISS-011`](#iss-011) | `P1` | Physics · Scenarios | `mixedEnduro` trail scenario cancels out Rider Speed slider (`2.0–15.0 m/s`) | `IT-006`, `CL-011` | `v1.0.1` | `[x]` |
| [`ISS-012`](#iss-012) | `P1` | Physics · OEM | Table C `base_Ns_m` never read; GRIP X2 / GRIP2 damping off by up to `17%` | `CL-012` | `v1.0.1` | `[x]` |
| [`ISS-013`](#iss-013) | `P1` | Physics · Coil | Super Deluxe Coil HBO `1–5` cuts bumper force only `6%` and still bottoms out twice | `CL-013` | `v1.0.1` | `[x]` |
| [`ISS-014`](#iss-014) | `P1` | Physics · Convergence | Convergence fails on `8/176` mass/speed runs (up to `23.1%` RMS `g` error vs. `32 kHz`) | `CL-017` | `v1.0.1` | `[x]` |
| [`ISS-015`](#iss-015) | `P1` | Perf · Physics | Trail solve takes `67–132 ms` (`93 ms` browser) vs. `1.2–2.5 ms` documented target | `CL-030` | `v1.0.1` | `[x]` |
| [`ISS-016`](#iss-016) | `P1` | Web UI · Layout | `1280×800` & `1440×900` Live viewport overflow, truncated KPI/Pin labels & topbar wrap | `IT-003`, `CL-048` | `v1.0.1` | `[x]` |
| [`ISS-017`](#iss-017) | `P1` | 3D Geometry | Fox 38 crown bridge rotated `90°` perpendicular to stanchions | `IT-004` | `v1.0.1` | `[x]` |
| [`ISS-018`](#iss-018) | `P1` | 3D · Playback | Terrain height lifts Full Bike off static ground plane & out of frame (`IN CONTACT` hover) | `CL-027` | `v1.0.1` | `[x]` |
| [`ISS-019`](#iss-019) | `P1` | 3D · Playback | Full Bike pitch fixed at `0`; passive tyre hovers `18.8 mm` or sinks `28.9 mm` at sag | `CL-028` | `v1.0.1` | `[x]` |
| [`ISS-020`](#iss-020) | `P1` | Web UI · Input | Rider weight input clamps on every keystroke, breaking multi-digit typing | `IT-008`, `CL-018` | `v1.0.1` | `[x]` |
| [`ISS-021`](#iss-021) | `P1` | Web UI · Store | Pinning Baseline A in Live mode pairs live buffer with stale Trail KPIs | `CL-019` | `v1.0.1` | `[x]` |
| [`ISS-022`](#iss-022) | `P1` | Web UI · Telemetry | Live Dyno `1:1` shows `-1.0%` sag on Float X2 & keeps stale Trail KPI cards visible | `IT-010`, `CL-021` | `v1.0.1` | `[x]` |
| [`ISS-023`](#iss-023) | `P1` | Web UI · KPI | Baseline A deltas compare mismatched platform, scenario, and speed without flagging | `CL-022` | `v1.0.1` | `[x]` |
| [`ISS-024`](#iss-024) | `P1` | Worker · Resilience | Unrecoverable Live mode freeze after worker error ("Drop Now" stops responding) | `CL-024` | `v1.0.1` | `[x]` |
| [`ISS-025`](#iss-025) | `P1` | Web UI · Worker | Paused Live shaker stops worker; dial/model edits ignored & resume resets to `t=0` | `CL-025` | `v1.0.1` | `[x]` |
| [`ISS-026`](#iss-026) | `P1` | Web UI · Transport | Timeline scrubber does not pause playback while dragging thumb | `CL-026` | `v1.0.1` | `[x]` |
| [`ISS-027`](#iss-027) | `P1` | Testing · Gate 1 | Stability test checks only `8` correlated cases on `29er` (missed `ISS-002` crash) | `CL-014` | `v1.0.1` | `[x]` |
| [`ISS-028`](#iss-028) | `P1` | Testing · Gate 2 | Gate 2 test mocks `uPlot` & omits real App, 3D canvas, worker, store & rig invariants | `IT-015`, `CL-016` | `v1.0.1` | `[x]` |
| [`ISS-029`](#iss-029) | `P2` | Worker · Concurrency | In-flight `RUN_COMPLETE` overwrites `staticSag` after switching to Live mode | `IT-005` | `v1.0.2` | `[x]` |
| [`ISS-030`](#iss-030) | `P2` | 3D · Camera & Lighting | Full Bike wheels clip edges, Drop Test spawns above frame & dark frame low contrast | `IT-007`, `CL-069` | `v1.0.2` | `[x]` |
| [`ISS-031`](#iss-031) | `P2` | 3D · Camera | Isolated Fox 38 steerer, dials, and dropouts cropped at top and bottom | `CL-029` | `v1.0.2` | `[x]` |
| [`ISS-032`](#iss-032) | `P2` | Physics · Live Mode | Live Dyno shaker frequency changes cause a phase discontinuity jump | `IT-009`, `CL-041` | `v1.0.2` | `[x]` |
| [`ISS-033`](#iss-033) | `P2` | Charts · Playback | Ghost dot freezes at stale Trail Run position and keeps drawing in Live mode | `CL-020` | `v1.0.2` | `[x]` |
| [`ISS-034`](#iss-034) | `P2` | Web UI · KPI | `KpiTelemetryStrip` colors all metrics as "lower is better" (sag, travel, packing) | `IT-011`, `CL-023` | `v1.0.2` | `[x]` |
| [`ISS-035`](#iss-035) | `P2` | Charts | `SpringCurveChart` sag line misses redraw in Live when weight/wheel changes sag | `CL-046` | `v1.0.2` | `[x]` |
| [`ISS-036`](#iss-036) | `P2` | Physics · Scenarios | Square-edge hits produce ~2× spec shaft velocities (`8.7–8.9` fork / `3.6 m/s` shock) | `CL-033` | `v1.0.2` | `[x]` |
| [`ISS-037`](#iss-037) | `P2` | Physics · Scenarios | `mixedEnduro` has undocumented ramp at `8.3 s` overlapping root garden before drop | `CL-034` | `v1.0.2` | `[x]` |
| [`ISS-038`](#iss-038) | `P2` | Physics · OEM | Closing LSC does not reduce berm dive on Float X2 (`63.82%` open vs. `63.97%` closed) | `CL-035` | `v1.0.2` | `[ ]` |
| [`ISS-039`](#iss-039) | `P2` | Physics · Solver | Telemetry writer silently substitutes prior acceleration on non-finite value | `CL-042` | `v1.0.2` | `[x]` |
| [`ISS-040`](#iss-040) | `P2` | Perf · Worker | Live trace `copyWithin` shifts at `500 Hz` & clones `140 KB` + curves at `60 Hz` | `IT-013`, `CL-043` | `v1.1.0` | `[x]` |
| [`ISS-041`](#iss-041) | `P2` | Perf · Charts | `TravelTraceChart` rebuilds full trace `60×/s` in Live & allocates ghost array per frame | `CL-044` | `v1.1.0` | `[x]` |
| [`ISS-042`](#iss-042) | `P2` | Perf · Physics | Per-stage object allocations in `kinematicsAdapter` RK4 loop & per-frame pivot objects | `CL-045` | `v1.0.2` | `[x]` |
| [`ISS-043`](#iss-043) | `P2` | Code · Resilience | Playback clock coupled solely to 3D canvas with no ErrorBoundary fallback | `CL-054` | `v1.0.2` | `[x]` |
| [`ISS-044`](#iss-044) | `P2` | Web UI · A11y | Unlabeled tuning sliders, missing `aria-pressed`, and removed focus outlines | `CL-047` | `v1.0.2` | `[x]` |
| [`ISS-045`](#iss-045) | `P2` | 3D Models | Fox 38 lacks rebound dials; internal air tokens invisible with no cutaway/indicator | `CL-049` | `v1.1.0` | `[x]` |
| [`ISS-046`](#iss-046) | `P2` | 3D Models | Float X2 LSC and LSR dials lack pointer marks, hiding rotation | `CL-050` | `v1.1.0` | `[x]` |
| [`ISS-047`](#iss-047) | `P2` | 3D Models | Full Bike passive end uses hard-coded setup instead of user's `perPlatformTuning` | `CL-051` | `v1.0.2` | `[x]` |
| [`ISS-048`](#iss-048) | `P2` | Testing · Physics | Golden feel LSR pogo test passes even with rebound fully closed (and opens HSR) | `CL-015` | `v1.0.2` | `[x]` |
| [`ISS-049`](#iss-049) | `P2` | Testing · Physics | Token progression test circular on matched sag & misses `0→3` token baseline | `CL-037` | `v1.0.2` | `[x]` |
| [`ISS-050`](#iss-050) | `P2` | Testing · Physics | Golden LSR packing & HSC separation tests run on GRIP X2 only | `CL-038` | `v1.0.2` | `[x]` |
| [`ISS-051`](#iss-051) | `P2` | Testing · Physics | Energy decay test allows `+0.05 J/ms` vs. `7e-10 J` measured numerical noise | `CL-039` | `v1.0.2` | `[x]` |
| [`ISS-052`](#iss-052) | `P2` | Testing · Physics | Loose tolerances in `springs`, `kinematicsClosure`, and `scenariosAndKpis` tests | `CL-040` | `v1.0.2` | `[x]` |
| [`ISS-053`](#iss-053) | `P2` | Docs · Accuracy | `README.md` prematurely claims "Gates 1–3 Passed" and "locked 60 fps" | `CL-031` | `v1.0.1` | `[x]` |
| [`ISS-054`](#iss-054) | `P2` | Docs · Governance | Five wall constants & `16×` substep tier untagged (`[CALIBRATED ESTIMATE]`, Rule 4) | `CL-032` | `v1.0.1` | `[x]` |
| [`ISS-055`](#iss-055) | `P2` | Docs · Accuracy | `implementation_plan.md` wireframe `~3.18 g` peak contradicts `12.25 g` default run | `CL-036` | `v1.0.2` | `[x]` |
| [`ISS-056`](#iss-056) | `P2` | Repo · CI | Missing `.github/` CI workflow enforcing typecheck, tests, and build on PRs | `CL-057` | `v1.0.2` | `[x]` |
| [`ISS-057`](#iss-057) | `P2` | Repo · Security | `npm audit` reports `2` critical & `1` moderate vulnerabilities in Vitest dev chain | `CL-058` | `v1.0.2` | `[x]` |
| [`ISS-058`](#iss-058) | `P3` | Physics · Edge Case | `staticSagSolver` omits `model.maxStroke_m` on `evaluateEndStopForce` | `IT-012` | `v1.0.2` | `[x]` |
| [`ISS-059`](#iss-059) | `P3` | Physics · Polish | Air spring dimple blend creates small negative-stiffness notch (`0.5–1.6 N`) | `CL-060` | `v1.1.0` | `[x]` |
| [`ISS-060`](#iss-060) | `P3` | Physics · Docs | Damper zero-velocity slope jump contradicts `C-infinity` wording in docs/comments | `CL-061` | `v1.1.0` | `[x]` |
| [`ISS-061`](#iss-061) | `P3` | Physics · Polish | Tyre contact cutoff introduces small `0.4 N` step (`15 N` at `5 m/s` closing speed) | `CL-062` | `v1.1.0` | `[x]` |
| [`ISS-062`](#iss-062) | `P3` | Physics · Docs | Table C damping ratios do not state their stiffness basis | `CL-063` | `v1.1.0` | `[x]` |
| [`ISS-063`](#iss-063) | `P3` | 3D Models | Super Deluxe Coil self-intersects past `~53 mm` & bumper enters body past `~34 mm` | `CL-064` | `v1.1.0` | `[x]` |
| [`ISS-064`](#iss-064) | `P3` | 3D Models | Fox 38 arch touches crown near full travel; GRIP2 vs. GRIP X2 visual diff too subtle | `CL-065` | `v1.1.0` | `[x]` |
| [`ISS-065`](#iss-065) | `P3` | Charts · Polish | Out-of-range ghost dot clamped to chart border with no edge marker | `CL-066` | `v1.1.0` | `[x]` |
| [`ISS-066`](#iss-066) | `P3` | Charts · Polish | Spring chart dot includes bumper damping omitted by curve, lifting off near bottom-out | `CL-067` | `v1.1.0` | `[x]` |
| [`ISS-067`](#iss-067) | `P3` | Charts · Polish | `TravelTraceChart` `SAG` label under trace, last time tick clipped, low-contrast ghost | `CL-068` | `v1.1.0` | `[x]` |
| [`ISS-068`](#iss-068) | `P3` | Web UI · Layout | At `2560 px`, sidebar stretches wide and leaves half its vertical height empty | `CL-070` | `v1.1.0` | `[x]` |
| [`ISS-069`](#iss-069) | `P3` | Perf · Build | Production bundle `index-*.js` is `1,310.40 kB` (Vite `>500 kB` warning) | `IT-014`, `CL-072` | `v1.1.0` | `[x]` |
| [`ISS-070`](#iss-070) | `P3` | Docs · Hygiene | Stale Gate 2/M3 notes, commit SHAs, file tree, M4 UI placeholder & `HANDOFF` whitespace | `IT-016`, `CL-055`, `CL-056`, `CL-072` | `v1.0.2` | `[x]` |
| [`ISS-071`](#iss-071) | `P3` | Consistency · Branding | Naming & finish mismatch: `Performance Elite` (docs) vs. `Factory` / Kashima (code/3D) | `IT-017`, `CL-071` | `v1.0.2` | `[ ]` |
| [`ISS-072`](#iss-072) | `P3` | Repo · Tooling | `--passWithNoTests` allows empty suite; missing lint script, `engines`, and `LICENSE` | `CL-059` | `v1.1.0` | `[ ]` |
| [`ISS-073`](#iss-073) | `P3` | Code · Types | Branded SI unit types declared in `src/types/suspension.ts` but unused *(frozen contract)* | `CL-052` | `v2.0` | `[ ]` |
| [`ISS-074`](#iss-074) | `P3` | Code · Architecture | Rig, controller & telemetry assume single active end *(4-DOF prep; frozen contract)* | `CL-053` | `v2.0` | `[ ]` |
| [`ISS-075`](#iss-075) | `P3` | Repo · Git History | Duplicate M2–M3 commits in `git log` from merge `332bddf` & `2` stale archive links | `IT-018` | Backlog | `[ ]` |

---

## P0: Critical / Blocker

### ISS-001
- **Title:** `SpringCurveChart` & `DamperDynoChart` go permanently blank on platform switch
- **Priority / Status / Target:** `P0` Critical · `[x]` Resolved · `v1.0.1` · Resolved in `090f288`
- **Sources / Evidence:** `IT-001` + `CL-001` (`FIX-01`) · Runtime, reproduced in both audits
- **Affected Files:** `src/charts/SpringCurveChart.tsx:182-186`, `src/charts/DamperDynoChart.tsx:188-189` (working reference: `src/charts/TravelTraceChart.tsx:227`)
- **Problem & Details:** Switching from `Fox 38` to `Float X2` or `Super Deluxe Coil` leaves both charts blank (curves, x-axis ticks, `SAG` line, HBO shading, Ghost A, and live operating dot vanish) and they remain blank even after switching back to `Fox 38`, until full page reload. On `platformId` change, `uPlot` is recreated with queued pending scales (`scaleX.min/max === null` until first `commit()`), while `syncStaticCurves()` synchronously calls `plot.redraw(true, false)`, which overwrites `pendScales.x` with `{ min: null, max: null }` permanently.
- **High-Level Approach:** Align both charts with `TravelTraceChart`'s explicit-scale pattern: replace `redraw(true, false)` with batched explicit `setScale('x', ...)` / `setScale('y', ...)` and `setData` calls using the locked domain bounds, then lock down the regression with a non-mocked platform-switch test (`ISS-028`).

### ISS-002
- **Title:** Non-finite acceleration crash on Fox 38 GRIP X2 `115 kg / 50 PSI / 2.0 m` drop
- **Priority / Status / Target:** `P0` Critical · `[x]` Resolved · `v1.0.1` · Resolved in `2ad1d66`
- **Sources / Evidence:** `CL-002` (`FIX-02`) · Runtime, reproduced by lead
- **Affected Files:** `src/physics/solvers/quarterBikeSolver.ts:292-331`, `src/physics/components/endStopsAndFriction.ts:10-14`
- **Problem & Details:** Violates Gate 1 (zero `NaN`/`Infinity` across all dial corners). Configuration `Fox 38 GRIP X2, 29er, 115 kg, 50 PSI, 0 tokens, LSC 18, HSC 8, LSR 0, HSR 8, 2.0 m drop` throws `Non-finite acceleration at t=0.712031s`. Substep count is chosen once per `1 ms` step based on current state, so high-velocity strokes enter the `6e11 N/m²` solid wall at only `4×` substeps and blow up numerically.
- **High-Level Approach:** Tackle jointly with `ISS-003` and `ISS-004` in a single solver/end-stop stabilization pass: adopt predictive substep selection (estimating next-step stroke from velocity and re-checking per substep) alongside softening/recalibrating the physical end-stop stiffness so extreme impacts remain unconditionally stable without absurd numerical stiffness.

### ISS-003
- **Title:** End-stop wall injects `> 1 J` energy in `40/768` corners (up to `+543.5 J`)
- **Priority / Status / Target:** `P0` Critical · `[x]` Resolved · `v1.0.1` · Resolved in `2ad1d66`
- **Sources / Evidence:** `CL-003` (`FIX-02`) · Runtime, audit probe
- **Affected Files:** `src/physics/solvers/quarterBikeSolver.ts:292-331`
- **Problem & Details:** Passive impacts must only dissipate energy, but the under-substepped solid wall injects `> 1 J` in a single millisecond across `40` of `768` tested corners (`17` GRIP2, `23` GRIP X2, including `ISS-002`), with the worst finite case injecting `+543.5 J`. Probe testing showed `0` occurrences at `64` substeps.
- **High-Level Approach:** Resolve via the same predictive-substepping and end-stop stiffness redesign as `ISS-002`/`ISS-004`, then add a post-impact mechanical energy non-increase invariant to the Gate 1 test suite (`ISS-027`, `ISS-051`).

### ISS-004
- **Title:** Hidden ultra-stiff solid wall carries default `75 kg` hits (`134 g` spike on Super Deluxe)
- **Priority / Status / Target:** `P0` Critical · `[x]` Resolved · `v1.0.1` · Resolved in `2ad1d66`
- **Sources / Evidence:** `CL-004` (`FIX-02`) · Runtime, reproduced by lead
- **Affected Files:** `src/physics/components/endStopsAndFriction.ts:10-14,32-36`
- **Problem & Details:** Spec §2.5C specifies progressive MCU bumpers, yet an undocumented solid wall carries default `75 kg` hits: Super Deluxe on Square-Edge reports `134 g` (wall generating `143 kN` vs. bumper `4.3 kN`). Simply deleting the wall causes `769` of `1,152` corners to overshoot the `Smax + 2 mm` hard travel envelope.
- **High-Level Approach:** Recalibrate progressive MCU bumper stiffness and damping (`k_bo` / `c_bo`) so realistic hits are arrested cleanly by the bumper itself, and retain only a physically bounded, properly documented (`ISS-054`) backstop for extreme overloads. Coordinate with `ISS-013` (coil HBO) and `ISS-058` (`staticSagSolver` parity).

### ISS-005
- **Title:** Rear shock lower eyelet detaches in Full Bike + Live Dyno (`1:1 Direct Bench`)
- **Priority / Status / Target:** `P0` Critical · `[x]` Resolved · `v1.0.1` · Resolved in `090f288`
- **Sources / Evidence:** `IT-002` + `CL-005` (`FIX-03`) · Runtime, reproduced in both audits
- **Affected Files:** `src/physics/solvers/liveStepper.ts:251`, `src/telemetry/playbackController.ts:576,591-596`, `src/scene/rigs/FullBikeEnduroRig.tsx`
- **Problem & Details:** Violates Gate 3b visual closure. On `Super Deluxe Coil` or `Float X2` in `Full Bike` + `Live Dyno (1:1)` (e.g., `20 mm` amplitude), `LiveSimulationStepper.evaluateDynoAtTime()` hardcodes `rockerAngle_rad = 0` while still oscillating shock stroke. The lower eyelet hangs visibly in mid-air away from its frame clevis/mount by the full stroke (`~26 mm` at mid-stroke).
- **High-Level Approach:** Derive the rocker linkage angle directly from active shock stroke via the kinematics lookup table (`evaluateFromStrokeMm`) inside `PlaybackController`'s pose assembly whenever the rear shock is driven in `directBench`/`liveDyno` mode, guaranteeing closed 4-bar linkage geometry regardless of telemetry source.

### ISS-006
- **Title:** Full Bike Trail Run stays stuck on `1:1 Bench` after Live Dyno round-trip (ADR-02 break)
- **Priority / Status / Target:** `P0` Critical · `[x]` Resolved · `v1.0.1` · Resolved in `090f288`
- **Sources / Evidence:** `CL-006` (`FIX-03`) · Runtime, reproduced by lead
- **Affected Files:** `src/store/useSimConfigStore.ts:309-332`, `src/ui/DashboardLayout.tsx:116-120`
- **Problem & Details:** Violates ADR-02 (Full Bike Trail Run must always run `In-Frame`). Navigating `Isolated → 1:1 Bench → Live Dyno → Full Bike → Trail Run` leaves the physics engine executing in `1:1 Bench` mode: Float X2 sag reads `-1.0%` while the header pill misleadingly displays `"Rig: In-Frame"`.
- **High-Level Approach:** Enforce mode/rig invariants centrally inside the Zustand store transition handlers (automatically resetting `rigMode` to `inFrame` whenever entering Full Bike or Trail Run), and make the UI status pill read strictly from the authoritative store field rather than inferring it from view mode.

---

## P1: High / Major

### ISS-007
- **Title:** Rapid slider drags drop all overtaken worker replies (`3.6 s` KPI stall)
- **Priority / Status / Target:** `P1` High · `[x]` Resolved · `v1.0.1` · Resolved in `249684d`
- **Sources / Evidence:** `CL-007` (`FIX-04`) · Runtime, reproduced by lead
- **Affected Files:** `src/worker/workerClient.ts:227-250,277`
- **Problem & Details:** A new solve job is posted every animation frame during a drag, solves take longer than one frame, and every superseded response is discarded. A `4 s`, `126`-input drag produced zero KPI updates until `3.6 s` after release.
- **High-Level Approach:** Replace cancel-all queuing with a single-flight + single-latest-pending slot pattern (keep one job in flight, accept its completed result for progressive visual feedback, and immediately dispatch only the latest coalesced pending request). Pair with solver speedup (`ISS-015`).

### ISS-008
- **Title:** Air springs start at isothermal sag (`γ=1.0`) but run polytropic (`γ=1.2`) from top-out
- **Priority / Status / Target:** `P1` High · `[x]` Resolved · `v1.0.1` · Resolved in `c1e4049`
- **Sources / Evidence:** `CL-008` (`FIX-05`) · Runtime, reproduced by lead
- **Affected Files:** `src/physics/solvers/quarterBikeSolver.ts:496-508`, `src/physics/components/airSpring.ts:132-140`
- **Problem & Details:** Spec §0.5 states isothermal sag establishes chamber pressures for the dynamic phase. Instead, the run initializes at the `γ=1.0` sag root while evaluating dynamic forces with `γ=1.2` anchored at top-out pressure. Air platforms start `0.15 g` / `0.12 g` out of equilibrium and drift to rest at `16.2%` (Fox 38) and `25.9%` (Float X2) instead of displayed `19.3%` and `29.7%`.
- **High-Level Approach:** Anchor each air chamber's polytropic pressure-volume constant `(P_sag · V_sag^γ)` at the solved isothermal static sag state before starting dynamic integration so static equilibrium carries smoothly into dynamic motion with zero initial force step.

### ISS-009
- **Title:** Packing KPI biased by up to `-3.8%` on air models due to static vs. dynamic rest sag
- **Priority / Status / Target:** `P1` High · `[x]` Resolved · `v1.0.1` · Resolved in `c1e4049`
- **Sources / Evidence:** `CL-009` (`FIX-05`) · Runtime, audit probe
- **Affected Files:** `src/physics/kpi/computeKpis.ts:98-103`
- **Problem & Details:** Packing is measured relative to static sag, which air models never return to because of `ISS-008`, biasing packing by up to `-3.1%` (Fox 38) and `-3.8%` (Float X2) and distorting air-vs-coil comparisons.
- **High-Level Approach:** Primarily resolved automatically once `ISS-008` anchors dynamic air equilibrium at static sag; additionally verify the KPI reference stroke definition remains consistent across air and coil platforms.

### ISS-010
- **Title:** Peak `g` and RMS computed from `500 Hz` output, missing ~30% of true impact peaks
- **Priority / Status / Target:** `P1` High · `[x]` Resolved · `v1.0.1` · Resolved in `c1e4049`
- **Sources / Evidence:** `CL-010` (`FIX-06`) · Runtime, reproduced by lead
- **Affected Files:** `src/physics/kpi/computeKpis.ts:105-108`, `src/physics/solvers/quarterBikeSolver.ts:42`
- **Problem & Details:** Peak acceleration and RMS are calculated from the decimated `500 Hz` telemetry slab instead of full-rate integration steps, clipping sharp spikes (Float X2 Mixed Enduro reads `19.64 g` vs. `27.87 g` at `16 kHz`; Coil Big Drop reads `22.27 g` vs. `31.54 g`).
- **High-Level Approach:** Accumulate running peak and sum-of-squares acceleration statistics inside the solver's high-rate integration loop and pass those exact accumulators into KPI assembly rather than post-sampling the `500 Hz` output buffer.

### ISS-011
- **Title:** `mixedEnduro` trail scenario cancels out Rider Speed slider (`2.0–15.0 m/s`)
- **Priority / Status / Target:** `P1` High · `[x]` Resolved · `v1.0.1` · Resolved in `c1e4049`
- **Sources / Evidence:** `IT-006` + `CL-011` (`FIX-07`) · Runtime, reproduced in both audits
- **Affected Files:** `src/physics/tracks/scenarios.ts:101-134`
- **Problem & Details:** Spec §2.3 defines terrain spatially by distance so rider speed scales bump frequency and vertical impact velocity. `mixedEnduro` divides distance `d_m` by `riderSpeed_mps` to recover time `t` and multiplies by a hardcoded `7.5 m/s`, cancelling speed completely (`2`, `7.5`, and `15 m/s` produce identical `97.20%`, `97.21%`, `97.21%` peak travel).
- **High-Level Approach:** Redefine `mixedEnduro` terrain features directly in spatial distance (`d_m`) to match the other four scenarios so Rider Speed genuinely alters hit spacing, vertical impact velocity, and airtime (coordinate with `ISS-037` on the `8.3 s` pre-drop ramp).

### ISS-012
- **Title:** Table C `base_Ns_m` never read; GRIP X2 / GRIP2 damping off by up to `17%`
- **Priority / Status / Target:** `P1` High · `[x]` Resolved · `v1.0.1` · Resolved in `c1e4049`
- **Sources / Evidence:** `CL-012` (`FIX-06`) · Runtime, audit probe
- **Affected Files:** `src/physics/constants/oemSpecs.ts:233-246`
- **Problem & Details:** Damper interpolation ignores Table C's `base_Ns_m` midpoint anchors, causing base-click coefficients to deviate from spec (GRIP X2: LSC `+7%`, HSC `-9%`, LSR `+17%`, HSR `-13%`; GRIP2: LSR `+12%`, HSR `-17%`).
- **High-Level Approach:** Switch click-to-damping mapping to a piecewise/anchored curve passing through open, base (`base_Ns_m`), and closed endpoints (or reconcile Table C spec anchors explicitly in `implementation_plan.md`), then verify base-click values in unit tests.

### ISS-013
- **Title:** Super Deluxe Coil HBO `1–5` cuts bumper force only `6%` and still bottoms out twice
- **Priority / Status / Target:** `P1` High · `[x]` Resolved · `v1.0.1` · Resolved in `2ad1d66`
- **Sources / Evidence:** `CL-013` (`FIX-02`) · Runtime, audit probe
- **Affected Files:** `src/physics/components/coilSpring.ts`, `tests/physics/goldenPhysicsFeel.test.ts:150-152`
- **Problem & Details:** Spec §5.2 requires Hydraulic Bottom-Out (`HBO 1–5`) to meaningfully reduce bottom-out force or count. Currently Big Drop bottoms out twice at every setting, bumper force drops only `6%` (`4,157 → 3,898 N`), and the golden test only checks peak travel (`0.1 mm` delta).
- **High-Level Approach:** Recalibrate the coil HBO damping/engagement profile alongside `ISS-004`'s bumper calibration so HBO position `5` measurably prevents or sharply attenuates bottom-out, and strengthen the golden test to assert bottom-out force and count reduction.

### ISS-014
- **Title:** Convergence fails on `8/176` mass/speed runs (up to `23.1%` RMS `g` error vs. `32 kHz`)
- **Priority / Status / Target:** `P1` High · `[x]` Resolved · `v1.0.1` · Resolved in `2ad1d66`
- **Sources / Evidence:** `CL-017` (`FIX-02`, `FIX-08`) · Runtime, audit probe
- **Affected Files:** `src/physics/solvers/quarterBikeSolver.ts:292-319`, `tests/physics/stabilityAndConvergence.test.ts:192-196`
- **Problem & Details:** Gate 1 requires `< 1.0%` solver convergence. Default runs pass, but `8` of `176` mass/speed combinations fail—worst case GRIP2 `54 kg` at `10 m/s` on Square-Edge is `23.1%` off on RMS `g` relative to a `32 kHz` reference. The existing test only checks `3` hand-picked pairs.
- **High-Level Approach:** Resolve the root numerical stiffness/substep trigger via `ISS-002`/`ISS-004`, then expand the convergence test matrix across rider masses and speeds against a `16–32 kHz` reference.

### ISS-015
- **Title:** Trail solve takes `67–132 ms` (`93 ms` browser) vs. `1.2–2.5 ms` documented target
- **Priority / Status / Target:** `P1` High · `[x]` Resolved · `v1.0.1` · Resolved in `249684d`
- **Sources / Evidence:** `CL-030` (`FIX-04`, `FIX-13`) · Runtime, reproduced by lead
- **Affected Files:** `src/physics/solvers/quarterBikeSolver.ts:461-520`, `README.md:34`, `docs/implementation_plan.md:73`, `docs/DECISIONS_AND_RISKS.md:14`
- **Problem & Details:** Actual trail solves run `15–50×` slower than documented (`67–132 ms` locally, `93 ms` in browser, `38.7 ms` noted in `HANDOFF.md:8` vs. `1.2–2.5 ms` claimed), directly aggravating drag-latency stalls (`ISS-007`).
- **High-Level Approach:** Eliminate hot-loop overhead in the solver (cache terrain samples per RK4 stage timestamp, eliminate per-stage object allocations alongside `ISS-042`, minimize redundant substepping once `ISS-002`/`ISS-004` land), then benchmark and update all docs to publish the true measured latency.

### ISS-016
- **Title:** `1280×800` & `1440×900` Live viewport overflow, truncated KPI/Pin labels & topbar wrap
- **Priority / Status / Target:** `P1` High · `[x]` Resolved · `v1.0.1` · Resolved in `5451e08`
- **Sources / Evidence:** `IT-003` + `CL-048` (`FIX-12`) · Runtime, reproduced in both audits
- **Affected Files:** `src/ui/styles.css:40-86`, `src/ui/TopControlBar.tsx`
- **Problem & Details:** At minimum desktop viewport (`1280×800`), the shell overflows vertically (`923 px > 800 px`, pushing KPI row & bottom chart below the fold) and horizontally (clipping header controls and right half of all 3 uPlot charts). At `1440×900`, switching to Live mode causes horizontal overflow, and pinning Baseline A wraps the top bar to two rows. Additionally, KPI and baseline labels truncate (`"BOTTOM-O…"`, `"PACKING OF…"`). Root causes include `.dashboard-col-right` lacking `min-width: 0`, overly wide grid `minmax(...)` floors, and rigid header/chart widths. *(Note: `CL-048` observed label truncation and topbar wrap without full-page scroll overflow in its viewport pass; `IT-003` observed outer overflow in Trail `1280×800` and Live `1440×900`.)*
- **High-Level Approach:** Enforce strict `min-width: 0` across all grid tracks and chart cards, tighten responsive `minmax` widths and header spacing for `1280–1440 px`, keep outer shell height bounded to `100vh` (isolating scroll inside the tuning sidebar only if needed), shorten verbose KPI labels, and reserve fixed slot space for the Baseline A pill so pinning never wraps the top bar.

### ISS-017
- **Title:** Fox 38 crown bridge rotated `90°` perpendicular to stanchions
- **Priority / Status / Target:** `P1` High · `[x]` Resolved · `v1.0.1` · Resolved in `5451e08`
- **Sources / Evidence:** `IT-004` · Runtime, reproduced in browser audit
- **Affected Files:** `src/scene/rigs/Fox38ProceduralRig.tsx:59-63`
- **Problem & Details:** In `Isolated` (and `Full Bike`) view on `Fox 38`, the black crown bridge protrudes front-to-back perpendicular to the two stanchions because stanchions sit along lateral `Z` while `BoxGeometry` assigns the wide span to `X` instead of `Z`.
- **High-Level Approach:** Swap the `X` and `Z` dimensions of the crown bridge geometry so it spans laterally across the stanchion bosses, and add a basic geometric bounding-axis assertion in the rig unit tests (`ISS-028`).

### ISS-018
- **Title:** Terrain height lifts Full Bike off static ground plane & out of frame (`IN CONTACT` hover)
- **Priority / Status / Target:** `P1` High · `[x]` Resolved · `v1.0.1` · Resolved in `5451e08`
- **Sources / Evidence:** `CL-027` (`FIX-11`) · Runtime, reproduced by lead
- **Affected Files:** `src/telemetry/playbackController.ts:581`, `src/scene/rigs/FullBikeEnduroRig.tsx:472-480`
- **Problem & Details:** World terrain elevation (`terrainZ_m`) moves the bike vertically while the rendered ground plane stays fixed at `0`. On `Big Drop` and default `Mixed Enduro` (heave up to `+1.32 m`), the bike floats in mid-air or exits the top of the frame while the HUD reports `"IN CONTACT"`.
- **High-Level Approach:** Establish a consistent ground-relative camera/scene reference frame—either express bike heave relative to local terrain elevation (`heave - terrainZ_m`) when grounded or translate/render the ground surface in sync with `terrainZ_m` so tyre-to-ground contact visually matches the telemetry contact flag.

### ISS-019
- **Title:** Full Bike pitch fixed at `0`; passive tyre hovers `18.8 mm` or sinks `28.9 mm` at sag
- **Priority / Status / Target:** `P1` High · `[x]` Resolved · `v1.0.1` · Resolved in `5451e08`
- **Sources / Evidence:** `CL-028` (`FIX-11`) · Runtime, audit probe
- **Affected Files:** `src/telemetry/playbackController.ts:582`
- **Problem & Details:** Because chassis pitch is hardcoded to `0` and heave is computed from the active end alone, the passive end fails to sit flush on `z = 0`: at static sag, Fox 38 view leaves the rear tyre `18.8 mm` airborne and Float X2 view pushes the front tyre `28.9 mm` underground.
- **High-Level Approach:** Solve rigid-body chassis heave and pitch analytically from both front and rear axle heights (given wheelbase and active/passive sag/stroke) so both tyres remain flush with the ground reference when in contact.

### ISS-020
- **Title:** Rider weight input clamps on every keystroke, breaking multi-digit typing
- **Priority / Status / Target:** `P1` High · `[x]` Resolved · `v1.0.1` · Resolved in `54375c5`
- **Sources / Evidence:** `IT-008` + `CL-018` (`FIX-10`) · Runtime, reproduced in both audits
- **Affected Files:** `src/ui/TopControlBar.tsx:57-72,139-143`, `src/store/useSimConfigStore.ts:240`
- **Problem & Details:** Every `onChange` immediately clamps to `[45, 120] kg` (`[99, 265] lb`), so typing `"80"` or `"90"` clamps the first digit (`"8"` or `"9"`) straight to `45.0 kg` before the second digit can be entered.
- **High-Level Approach:** Decouple controlled display input from committed store state using a local draft string while focused, parsing and clamping only on blur, `Enter`, or discrete stepper actions.

### ISS-021
- **Title:** Pinning Baseline A in Live mode pairs live buffer with stale Trail KPIs
- **Priority / Status / Target:** `P1` High · `[x]` Resolved · `v1.0.1` · Resolved in `54375c5`
- **Sources / Evidence:** `CL-019` (`FIX-10`) · Runtime, reproduced by lead
- **Affected Files:** `src/store/useSimConfigStore.ts:450`, `src/telemetry/playbackController.ts:465-485`
- **Problem & Details:** Clicking `Pin A` while in Live mode snapshots the `5 s` live ring buffer alongside the last Trail Run's KPIs. Returning to Trail Run displays a mismatched live-drop ghost trace while KPI deltas falsely read `0`.
- **High-Level Approach:** Make Baseline A snapshots atomic and mode-consistent—either disable `Pin A` outside Trail Run (with clear tooltip) or pin the last completed Trail Run's trace and KPIs together as a single immutable snapshot.

### ISS-022
- **Title:** Live Dyno `1:1` shows `-1.0%` sag on Float X2 & keeps stale Trail KPI cards visible
- **Priority / Status / Target:** `P1` High · `[x]` Resolved · `v1.0.1` · Resolved in `54375c5`
- **Sources / Evidence:** `IT-010` + `CL-021` (`FIX-10`) · Runtime, reproduced in both audits
- **Affected Files:** `src/store/useSimConfigStore.ts:309-332`, `src/ui/TopControlBar.tsx:168-176`
- **Problem & Details:** Under `1:1` direct bench leverage, `185 PSI` breakaway force exceeds rear sprung weight, solving slightly into the top-out bumper (`-1.0% / -0.7 mm` on Float X2; `9.7%` on coil). Displaying raw bench sag without context looks broken, and the remaining KPI cards continue showing stale Trail Run metrics in Live mode.
- **High-Level Approach:** Separate bench-mode display semantics from trail-run telemetry: in `directBench` / Live mode, display `"N/A (1:1 Bench)"` (or explicitly labeled `In-Frame Ref Sag` clamped `>= 0`) in the sag badge and blank/mark trail-only KPI cards as N/A until a Trail Run is active.

### ISS-023
- **Title:** Baseline A deltas compare mismatched platform, scenario, and speed without flagging
- **Priority / Status / Target:** `P1` High · `[x]` Resolved · `v1.0.1` · Resolved in `54375c5`
- **Sources / Evidence:** `CL-022` (`FIX-10`) · Runtime, reproduced by lead
- **Affected Files:** `src/ui/KpiTelemetryStrip.tsx:67-86`
- **Problem & Details:** Pinning `Fox 38` and switching to `Float X2` renders meaningless cross-platform deltas (`+10.4% sag`, `+7.40 g`). Platform ID is saved on Baseline A but never validated, and scenario/speed metadata are not captured at all.
- **High-Level Approach:** Persist full comparison context (`platformId`, `scenarioId`, `riderSpeed_mps`, `rigMode`) inside Baseline A; when current context diverges, either suppress deltas or show an explicit mismatch badge explaining that A and B are not apples-to-apples.

### ISS-024
- **Title:** Unrecoverable Live mode freeze after worker error ("Drop Now" stops responding)
- **Priority / Status / Target:** `P1` High · `[x]` Resolved · `v1.0.1` · Resolved in `249684d`
- **Sources / Evidence:** `CL-024` (`FIX-04`) · Runtime, reproduced by lead
- **Affected Files:** `src/worker/physics.worker.ts:138-150`, `src/App.tsx:119-127`
- **Problem & Details:** After a solver throw (such as `ISS-002`), the worker tears down or loses its live stepper state; clicking `"Drop Now"` does nothing and telemetry stays permanently frozen (e.g., stuck at `108.6 mm`).
- **High-Level Approach:** Add structured error recovery in both the worker and `workerClient`: on `ERROR`, clear cached live-session keys so subsequent actions cleanly re-initialize the stepper, and automatically respawn the Web Worker if an uncaught `onerror` terminates it.

### ISS-025
- **Title:** Paused Live shaker stops worker; dial/model edits ignored & resume resets to `t=0`
- **Priority / Status / Target:** `P1` High · `[x]` Resolved · `v1.0.1` · Resolved in `249684d`
- **Sources / Evidence:** `CL-025` (`FIX-04`) · Static audit
- **Affected Files:** `src/App.tsx:111-117`
- **Problem & Details:** Pausing the Live shaker currently tears down/stops the worker loop rather than pausing integration. As a result, dial or model edits while paused fail to update static curves or 3D pose, and resuming restarts time from `t = 0`.
- **High-Level Approach:** Introduce an explicit `PAUSE_LIVE` / `RESUME_LIVE` state inside the worker so the live session stays alive while paused, continues processing `PATCH_PARAMS` for immediate curve/pose updates, and resumes seamlessly from the paused timestamp.

### ISS-026
- **Title:** Timeline scrubber does not pause playback while dragging thumb
- **Priority / Status / Target:** `P1` High · `[x]` Resolved · `v1.0.1` · Resolved in `54375c5`
- **Sources / Evidence:** `CL-026` (`FIX-10`) · Runtime, reproduced by lead
- **Affected Files:** `src/ui/TransportAndLiveBar.tsx:60-66,83-89`
- **Problem & Details:** Playback continues advancing while the user holds/drags the scrubber thumb (`9.63 → 9.97 → 10.27 → 10.61 s` while holding still), fighting manual inspection.
- **High-Level Approach:** Capture prior playing state on pointer/scrub start, pause playback immediately on pointer down, and restore playing state on pointer up / cancel.

### ISS-027
- **Title:** Stability test checks only `8` correlated cases on `29er` (missed `ISS-002` crash)
- **Priority / Status / Target:** `P1` High · `[x]` Resolved · `v1.0.1` · Resolved in `326b577`
- **Sources / Evidence:** `CL-014` (`FIX-08`) · Runtime, audit probe
- **Affected Files:** `tests/physics/stabilityAndConvergence.test.ts:47-51`
- **Problem & Details:** Gate 1 is supposed to prove zero `NaN`/`Infinity` across every corner combination and wheel size, but currently only tests `8` correlated cases per damper on `29er`, missing the `ISS-002` crash completely.
- **High-Level Approach:** Expand the stability matrix to cover the full `2^6` dial corners across low/mid/high rider weights (`54 / 75 / 115 kg`) and both wheel sizes, using fast deterministic worker/solver execution (keeping runtime practical once `ISS-015` speeds up solves).

### ISS-028
- **Title:** Gate 2 test mocks `uPlot` & omits real App, 3D canvas, worker, store & rig invariants
- **Priority / Status / Target:** `P1` High · `[x]` Resolved · `v1.0.1` · Resolved in `326b577`
- **Sources / Evidence:** `IT-015` + `CL-016` (`FIX-09`) · Static audit (both trackers)
- **Affected Files:** `tests/zeroCommitPlayback.test.tsx:82,812,908,940-942`; untested `src/worker/workerClient.ts`, `src/store/useSimConfigStore.ts`, `src/scene/rigs/**`
- **Problem & Details:** Gate 2 only mounts `DashboardLayout` with a mocked `uPlot`, excluding `App`, the Web Worker, the 3D canvas, real frame-time budgets (`< 4 ms`), and scrub assertions. Consequently, `ISS-001` (blank charts) and 3D regressions were invisible to automated tests. Core state/worker/rig modules also lack unit tests.
- **High-Level Approach:** Add a two-tier verification layer: (1) focused unit tests for `workerClient` (coalescing/stale discard), `useSimConfigStore` (ADR-02 transitions, clamping, Pin A), and 3D rig geometry/closure invariants (`ISS-005`, `ISS-017`, `ISS-019`); (2) a lightweight Playwright end-to-end smoke suite against the built app verifying non-blank charts across platform switches, zero React commits during playback, scrub behavior, and `< 4 ms` frame budget.

---

## P2: Medium

### ISS-029
- **Title:** In-flight `RUN_COMPLETE` overwrites `staticSag` after switching to Live mode
- **Priority / Status / Target:** `P2` Medium · `[x]` Resolved · `v1.0.2` · Resolved in `5a59d69`
- **Sources / Evidence:** `IT-005` · Static/code audit
- **Affected Files:** `src/App.tsx:46-59`
- **Problem & Details:** Switching from Trail Run to Live mode while a trail solve is still in flight allows the late `RUN_COMPLETE` handler to invoke `state.setRunResult(...)` outside the `simulationMode === 'trailRun'` guard, overwriting `staticSag` with stale values.
- **High-Level Approach:** Gate `setRunResult(...)` strictly inside the `trailRun` mode check and invalidate/bump the Trail Run `requestId` counter whenever `startLive()` is triggered.

### ISS-030
- **Title:** Full Bike wheels clip edges, Drop Test spawns above frame & dark frame low contrast
- **Priority / Status / Target:** `P2` Medium · `[x]` Resolved · `v1.0.2` · Resolved in `e3de4b4`
- **Sources / Evidence:** `IT-007` + `CL-069` (`FIX-12`) · Runtime, reproduced in both audits
- **Affected Files:** `src/scene/SimViewportCanvas.tsx:29-37,103-108`
- **Problem & Details:** Resting Full Bike tires clip the left/right canvas edges at `1440×900`, `1.2–2.0 m` Drop Tests spawn the bike above the static camera frustum (`Y = 1.54–2.34 m` vs. `target.y = 0.48 m`) so it only appears right before touchdown, and the dark frame blends into the near-black background.
- **High-Level Approach:** Widen/pull back the resting Full Bike camera preset (accounting for viewport aspect ratio), add an elevated or drop-height-aware preset for `liveDrop` so the entire free-fall arc stays framed, and lift background/rim-light contrast (`P3` visual polish bundled in the same viewport pass).

### ISS-031
- **Title:** Isolated Fox 38 steerer, dials, and dropouts cropped at top and bottom
- **Priority / Status / Target:** `P2` Medium · `[x]` Resolved · `v1.0.2` · Resolved in `e3de4b4`
- **Sources / Evidence:** `CL-029` (`FIX-12`) · Runtime, reproduced by lead
- **Affected Files:** `src/scene/SimViewportCanvas.tsx:39-43`
- **Problem & Details:** Default camera framing for Isolated Fox 38 crops the steerer tube, top-cap dials, and lower dropouts vertically.
- **High-Level Approach:** Pull the Isolated Fox 38 camera preset back (or compute camera distance from rig bounding-box height and vertical FOV) so the entire fork fits cleanly with margin.

### ISS-032
- **Title:** Live Dyno shaker frequency changes cause a phase discontinuity jump
- **Priority / Status / Target:** `P2` Medium · `[x]` Resolved · `v1.0.2` · Resolved in `bbcecf7`
- **Sources / Evidence:** `IT-009` + `CL-041` (`FIX-06`) · Runtime, audit probe
- **Affected Files:** `src/physics/solvers/liveStepper.ts:224-233`
- **Problem & Details:** Evaluating `sin(ω · t)` against absolute elapsed time causes a sudden jump in stroke and velocity when dragging the frequency slider (`3.5 → 3.6 Hz` at `t = 10.1 s` jumps shaft position `1.9 mm` in `1 ms`).
- **High-Level Approach:** Replace `ω · t` with an incrementally accumulated scalar phase register (`phase += ω · dt`, wrapped mod `2π`) so live frequency sweeps remain `C^1`-continuous.

### ISS-033
- **Title:** Ghost dot freezes at stale Trail Run position and keeps drawing in Live mode
- **Priority / Status / Target:** `P2` Medium · `[x]` Resolved · `v1.0.2` · Resolved in `5a59d69`
- **Sources / Evidence:** `CL-020` (`FIX-03`) · Runtime, reproduced by lead
- **Affected Files:** `src/telemetry/playbackController.ts:436,602-610`
- **Problem & Details:** When switching to Live mode with Baseline A active, the ghost operating dot freezes at the old trail timestamp and continues rendering on live charts.
- **High-Level Approach:** Return `ghost = null` from the playback snapshot getter whenever the simulation mode is not `trailRun`.

### ISS-034
- **Title:** `KpiTelemetryStrip` colors all metrics as "lower is better" (sag, travel, packing)
- **Priority / Status / Target:** `P2` Medium · `[x]` Resolved · `v1.0.2` · Resolved in `5a59d69`
- **Sources / Evidence:** `IT-011` + `CL-023` (`FIX-10`) · Static audit (both trackers)
- **Affected Files:** `src/ui/KpiTelemetryStrip.tsx:67-86`
- **Problem & Details:** Every KPI delta uses `lowerIsBetter = true`, so dropping rear sag from `29.7%` to `18.0%` (far outside `25–33%`), using less travel, or increasing negative packing all display green ("better").
- **High-Level Approach:** Define per-metric polarity rules: score Static Sag by distance to platform target-band center, score Packing by absolute magnitude `|packing|`, render Peak Travel as neutral, and keep harshness/bottom-out as lower-is-better.

### ISS-035
- **Title:** `SpringCurveChart` sag line misses redraw in Live when weight/wheel changes sag
- **Priority / Status / Target:** `P2` Medium · `[x]` Resolved · `v1.0.2` · Resolved in `5a59d69`
- **Sources / Evidence:** `CL-046` (`FIX-03`) · Static audit
- **Affected Files:** `src/charts/SpringCurveChart.tsx:241-248`
- **Problem & Details:** In Live mode, changing rider weight or wheel size alters static sag without changing the spring force-vs-stroke curve, so the chart's change-detection skips redrawing the `SAG` vertical line.
- **High-Level Approach:** Include the current `staticSag` value in `SpringCurveChart`'s redraw change-detection key/dependencies.

### ISS-036
- **Title:** Square-edge hits produce ~2× spec shaft velocities (`8.7–8.9` fork / `3.6 m/s` shock)
- **Priority / Status / Target:** `P2` Medium · `[x]` Resolved · `v1.0.2` · Resolved in `bbcecf7`
- **Sources / Evidence:** `CL-033` (`FIX-07`) · Runtime, audit probe
- **Affected Files:** `src/physics/tracks/scenarios.ts:33-54`
- **Problem & Details:** Spec §2.3 targets `2.0–4.2 m/s` (fork) and `0.8–1.6 m/s` (shock) on square-edge hits, whereas current terrain geometry generates `8.7–8.9 m/s` and `~3.6 m/s` (~2× too steep).
- **High-Level Approach:** Widen the square-edge rise distance to model realistic wheel-radius roll-over filtering (or formally update §2.3 target velocities if sharper edges are desired), keeping spec and scenario tests aligned.

### ISS-037
- **Title:** `mixedEnduro` has undocumented ramp at `8.3 s` overlapping root garden before drop
- **Priority / Status / Target:** `P2` Medium · `[x]` Resolved · `v1.0.2` · Resolved in `c1e4049`
- **Sources / Evidence:** `CL-034` (`FIX-07`) · Runtime, audit probe
- **Affected Files:** `src/physics/tracks/scenarios.ts:127-134`
- **Problem & Details:** Spec describes a `1.2 m` drop at `9.0 s`, but an undocumented upward ramp starting at `8.3 s` overlaps the root garden and launches the bike early at `8.88 s`.
- **High-Level Approach:** Clean up the `mixedEnduro` elevation profile during the `ISS-011` spatial rewrite—either replace the ramp with a clean flat approach deck before the drop lip or explicitly document the kicker geometry in `implementation_plan.md`.

### ISS-038
- **Title:** Closing LSC does not reduce berm dive on Float X2 (`63.82%` open vs. `63.97%` closed)
- **Priority / Status / Target:** `P2` Medium · `[ ]` Open · `v1.0.2`
- **Partial fix (WS-H):** closing LSC now reduces Float X2 berm dive at 75 kg (about 0.4 pp). It still adds about 0.2 pp (X2, 95 kg), 0.37 pp (X2, 115 kg) and 0.38–0.47 pp (Fox 38, 115 kg).
- **Sources / Evidence:** `CL-035` (`FIX-06`, `FIX-08`) · Runtime, reproduced by lead
- **Affected Files:** `src/physics/constants/oemSpecs.ts`, `tests/physics/goldenPhysicsFeel.test.ts:122-130`
- **Problem & Details:** Closing Low-Speed Compression should reduce berm dive, yet Float X2 dives slightly *more* closed (`63.97%`) than open (`63.82%`). The golden test only checks GRIP X2.
- **High-Level Approach:** Review Float X2's LSC coefficient range and low-speed knee behavior (coordinated with `ISS-012`), recalibrate if under-damped, and extend the berm-dive golden test across all platforms.

### ISS-039
- **Title:** Telemetry writer silently substitutes prior acceleration on non-finite value
- **Priority / Status / Target:** `P2` Medium · `[x]` Resolved · `v1.0.2` · Resolved in `bbcecf7`
- **Sources / Evidence:** `CL-042` (`FIX-02`) · Static audit
- **Affected Files:** `src/physics/solvers/quarterBikeSolver.ts:367`
- **Problem & Details:** While the RK4 path throws on non-finite values, the telemetry writer silently falls back to the previous acceleration value, masking numerical instability instead of failing loudly.
- **High-Level Approach:** Remove the silent fallback and throw an explicit non-finite error consistent with the RK4 integrator so instabilities are never hidden in telemetry.

### ISS-040
- **Title:** Live trace `copyWithin` shifts at `500 Hz` & clones `140 KB` + curves at `60 Hz`
- **Priority / Status / Target:** `P2` Medium · `[x]` Resolved · `v1.1.0` · Resolved in `8adf8da`
- **Sources / Evidence:** `IT-013` + `CL-043` (`FIX-04`) · Static/perf audit (both trackers)
- **Affected Files:** `src/physics/solvers/liveStepper.ts:264-278`, `src/worker/physics.worker.ts:96-121`
- **Problem & Details:** After `5 s` in Live mode, `liveStepper` shifts `14` channels via `copyWithin(0, 1)` at `500 Hz` (`~70 MB/s`) and `physics.worker` allocates a fresh `140 KB` full-window clone plus static curves every `16 ms` (`~8.4 MB/s`), causing unnecessary GC and memory-bandwidth churn.
- **High-Level Approach:** Replace `copyWithin` shifting with a true circular ring-buffer write pointer (or incremental sample batching), reuse a small transfer buffer pool (`2–3` slabs), and emit static spring/damper curves only after a parameter patch rather than on every `60 Hz` tick.

### ISS-041
- **Title:** `TravelTraceChart` rebuilds full trace `60×/s` in Live & allocates ghost array per frame
- **Priority / Status / Target:** `P2` Medium · `[x]` Resolved · `v1.1.0` · Resolved in `8adf8da`
- **Sources / Evidence:** `CL-044` (`FIX-04`) · Static audit
- **Affected Files:** `src/charts/TravelTraceChart.tsx:176-229`
- **Problem & Details:** Violates the intent of redrawing base chart data only on parameter changes: in Live mode `TravelTraceChart` rebuilds the full uPlot dataset `60` times per second and allocates a new ghost array every frame.
- **High-Level Approach:** Throttle base uPlot trace redraws in Live mode (or render the streaming trace on the lightweight canvas overlay) and reuse a pre-allocated scratch array for ghost data.

### ISS-042
- **Title:** Per-stage object allocations in `kinematicsAdapter` RK4 loop & per-frame pivot objects
- **Priority / Status / Target:** `P2` Medium · `[x]` Resolved · `v1.0.2` · Resolved in `249684d`
- **Sources / Evidence:** `CL-045` (`FIX-04`) · Runtime, audit probe
- **Affected Files:** `src/physics/kinematics/kinematicsAdapter.ts:88-94,143-150,204-211`, `src/telemetry/playbackController.ts:575-598`
- **Problem & Details:** Derivative evaluations inside the RK4 loop allocate `1–2` heap objects per stage, and `playbackController` allocates fresh pivot objects every animation frame, adding GC pressure and directly inflating solve latency (`ISS-015`).
- **High-Level Approach:** Convert hot-path kinematics and pose evaluators to write into caller-owned reusable scratch structs (zero-allocation out-parameter pattern), executing alongside `ISS-015`.

### ISS-043
- **Title:** Playback clock coupled solely to 3D canvas with no ErrorBoundary fallback
- **Priority / Status / Target:** `P2` Medium · `[x]` Resolved · `v1.0.2` · Resolved in `5a59d69`
- **Sources / Evidence:** `CL-054` (`FIX-09`) · Static audit
- **Affected Files:** `src/scene/SimViewportCanvas.tsx:181`
- **Problem & Details:** Playback time advancement runs strictly inside the R3F `useFrame` loop with no React `ErrorBoundary`. If WebGL context loss or a 3D exception occurs, the entire viewport crashes and all charts stop animating.
- **High-Level Approach:** Wrap the 3D canvas in a dedicated React `ErrorBoundary` with graceful fallback UI and decouple playback stepping onto a fallback `requestAnimationFrame` driver whenever the 3D canvas is unmounted or errored.

### ISS-044
- **Title:** Unlabeled tuning sliders, missing `aria-pressed`, and removed focus outlines
- **Priority / Status / Target:** `P2` Medium · `[x]` Resolved · `v1.0.2` · Resolved in `5a59d69`
- **Sources / Evidence:** `CL-047` (`FIX-10`) · Static audit
- **Affected Files:** `src/ui/TuningSidebar.tsx:73,145,227`, `src/ui/TransportAndLiveBar.tsx:103`, `src/ui/styles.css:195,583`
- **Problem & Details:** Tuning sliders lack accessible labels (`aria-label`/`htmlFor`), toggle buttons lack `aria-pressed`, and CSS removes native focus outlines without a `:focus-visible` replacement, impairing keyboard and screen-reader usability.
- **High-Level Approach:** Do a single accessibility pass across the UI controls: wire proper `<label>`/`aria-label` associations, add `aria-pressed` to stateful toggles, and restore clear `:focus-visible` focus rings in `styles.css`.

### ISS-045
- **Title:** Fox 38 lacks rebound dials; internal air tokens invisible with no cutaway/indicator
- **Priority / Status / Target:** `P2` Medium · `[x]` Resolved · `v1.1.0` · Resolved in `d2a2511`
- **Sources / Evidence:** `CL-049` (`FIX-12`) · Static audit
- **Affected Files:** `src/scene/rigs/Fox38ProceduralRig.tsx:12-20,283-307`, `src/scene/rigs/FloatX2ProceduralRig.tsx:292-316`
- **Problem & Details:** Adjusting Fox 38 rebound dials produces no visual feedback because rebound adjusters are not modeled, and volume spacers/tokens sit inside opaque tubes with no cutaway toggle or visual indicator.
- **High-Level Approach:** Add bottom-leg rebound dial geometry to `Fox38ProceduralRig` and introduce either a clean semi-transparent cutaway mode or an external token stack indicator on air rigs so tuning edits are visually legible in 3D.

### ISS-046
- **Title:** Float X2 LSC and LSR dials lack pointer marks, hiding rotation
- **Priority / Status / Target:** `P2` Medium · `[x]` Resolved · `v1.1.0` · Resolved in `d2a2511`
- **Sources / Evidence:** `CL-050` (`FIX-12`) · Static audit
- **Affected Files:** `src/scene/rigs/FloatX2ProceduralRig.tsx:273-275,287-289`
- **Problem & Details:** Rotating Float X2 LSC/LSR adjusters cannot be perceived because the cylindrical dial meshes lack contrasting pointer notches or indicator marks.
- **High-Level Approach:** Add small contrasting pointer ticks/slots to the LSC and LSR dial meshes so click rotations are clearly visible.

### ISS-047
- **Title:** Full Bike passive end uses hard-coded setup instead of user's `perPlatformTuning`
- **Priority / Status / Target:** `P2` Medium · `[x]` Resolved · `v1.0.2` · Resolved in `e3de4b4`
- **Sources / Evidence:** `CL-051` (`FIX-11`) · Static audit
- **Affected Files:** `src/scene/rigs/FullBikeEnduroRig.tsx:589-592,758-762`
- **Problem & Details:** When viewing a rear shock in Full Bike mode, the passive front fork renders with hard-coded defaults (always GRIP2) rather than reflecting the user's stored setup for that platform.
- **High-Level Approach:** Pass the passive platform's configuration from `perPlatformTuning` into `FullBikeEnduroRig` so both ends reflect the user's current dial/damper selections.

### ISS-048
- **Title:** Golden feel LSR pogo test passes even with rebound fully closed (and opens HSR)
- **Priority / Status / Target:** `P2` Medium · `[x]` Resolved · `v1.0.2` · Resolved in `bbcecf7`
- **Sources / Evidence:** `CL-015` (`FIX-08`) · Runtime, reproduced by lead
- **Affected Files:** `tests/physics/goldenPhysicsFeel.test.ts:92-95`
- **Problem & Details:** The LSR pogo assertion passes even when rebound is fully closed (`min stroke 6.3 mm vs. 32.8 mm sag`), making it vacuous; it also opens HSR even though the gate specifies LSR isolation.
- **High-Level Approach:** Rewrite the test as a strict comparative assertion (open LSR vs. closed LSR rebound overshoot while holding HSR constant) so it genuinely fails if LSR damping loses authority.

### ISS-049
- **Title:** Token progression test circular on matched sag & misses `0→3` token baseline
- **Priority / Status / Target:** `P2` Medium · `[x]` Resolved · `v1.0.2` · Resolved in `bbcecf7`
- **Sources / Evidence:** `CL-037` (`FIX-08`) · Runtime, audit probe
- **Affected Files:** `tests/physics/goldenPhysicsFeel.test.ts:44-47,65`
- **Problem & Details:** The `+3 tokens adds >35% force` check only passes from stock token count (`Float X2` `0 → 3` yields `+34.8%`), and the matched-sag assertion is circular because pressure was solved specifically to match sag.
- **High-Level Approach:** Document the intended baseline explicitly in the spec/test, assert both stock-to-`+3` and `0`-to-`3` progression curves independently, and verify the mid-to-end-stroke ramp ratio non-circularly.

### ISS-050
- **Title:** Golden LSR packing & HSC separation tests run on GRIP X2 only
- **Priority / Status / Target:** `P2` Medium · `[x]` Resolved · `v1.0.2` · Resolved in `bbcecf7`
- **Sources / Evidence:** `CL-038` (`FIX-08`) · Runtime, audit probe
- **Affected Files:** `tests/physics/goldenPhysicsFeel.test.ts:81,99`
- **Problem & Details:** Golden physics checks for LSR packing and HSC velocity separation only exercise GRIP X2 rather than all four damper models and both wheel sizes.
- **High-Level Approach:** Parameterize the golden physics test suite to loop across all damper models and wheel sizes.

### ISS-051
- **Title:** Energy decay test allows `+0.05 J/ms` vs. `7e-10 J` measured numerical noise
- **Priority / Status / Target:** `P2` Medium · `[x]` Resolved · `v1.0.2` · Resolved in `bbcecf7`
- **Sources / Evidence:** `CL-039` (`FIX-08`) · Runtime, audit probe
- **Affected Files:** `tests/physics/stabilityAndConvergence.test.ts:139,164`
- **Problem & Details:** The monotonic decay assertion tolerates `+0.05 J/ms` of spurious energy gain even though clean numerical noise is `~7e-10 J`, hiding real energy-injection bugs.
- **High-Level Approach:** Tighten the energy-gain tolerance to `~1e-6 J` once `ISS-002`/`ISS-003` eliminate wall energy injection.

### ISS-052
- **Title:** Loose tolerances in `springs`, `kinematicsClosure`, and `scenariosAndKpis` tests
- **Priority / Status / Target:** `P2` Medium · `[x]` Resolved · `v1.0.2` · Resolved in `bbcecf7`
- **Sources / Evidence:** `CL-040` (`FIX-08`) · Runtime, audit probe
- **Affected Files:** `tests/physics/springs.test.ts:84`, `tests/kinematics/kinematicsClosure.test.ts:129-132`, `tests/physics/scenariosAndKpis.test.ts:50-82`
- **Problem & Details:** The air-dimple smoothness check passes for Fox 38 even without smoothing; leverage-ratio assertions allow `2.74–2.85` instead of `±0.02`; scenario tests mainly assert finiteness rather than §2.3 quantitative characteristics.
- **High-Level Approach:** Tighten tolerances in all three suites to match spec gates (e.g., leverage `±0.02`, explicit derivative continuity for the dimple, and quantitative §2.3 scenario metrics).

### ISS-053
- **Title:** `README.md` prematurely claims "Gates 1–3 Passed" and "locked 60 fps"
- **Priority / Status / Target:** `P2` Medium · `[x]` Resolved · `v1.0.1` · Resolved in `326b577`
- **Sources / Evidence:** `CL-031` (`FIX-13`) · Runtime, reproduced by lead
- **Affected Files:** `README.md:5,13`
- **Problem & Details:** Public README asserts all verification gates passed and locked `60 fps`, while full Gate 1 fails (`ISS-002`, `ISS-014`) and Gate 2 never tested the 3D view (`ISS-028`; `HANDOFF.md:9` still lists DevTools verification as open).
- **High-Level Approach:** Immediately soften or qualify the README status badges/claims to reflect current verified scope, and restore full "Passed" claims only after `ISS-002`, `ISS-027`, and `ISS-028` pass.

### ISS-054
- **Title:** Five wall constants & `16×` substep tier untagged (`[CALIBRATED ESTIMATE]`, Rule 4)
- **Priority / Status / Target:** `P2` Medium · `[x]` Resolved · `v1.0.1` · Resolved in `2ad1d66`
- **Sources / Evidence:** `CL-032` (`FIX-13`) · Static audit
- **Affected Files:** `src/physics/components/endStopsAndFriction.ts:9-14`, `src/physics/solvers/quarterBikeSolver.ts:302`, `docs/DECISIONS_AND_RISKS.md`, `docs/implementation_plan.md`
- **Problem & Details:** Violates `AGENTS.md` Rule 4: five empirical solid-wall constants and the `16×` substep tier lack `[CALIBRATED ESTIMATE]` annotations and ledger entries in `DECISIONS_AND_RISKS.md` and `implementation_plan.md`.
- **High-Level Approach:** Once `ISS-002`/`ISS-004` finalize the recalibrated end-stop and substep parameters, tag every empirical constant with `[CALIBRATED ESTIMATE]` and log them in `DECISIONS_AND_RISKS.md` §3 and `implementation_plan.md` §2.5/§2.8.

### ISS-055
- **Title:** `implementation_plan.md` wireframe `~3.18 g` peak contradicts `12.25 g` default run
- **Priority / Status / Target:** `P2` Medium · `[x]` Resolved · `v1.0.2` · Resolved in `6da913f`
- **Sources / Evidence:** `CL-036` (`FIX-13`) · Runtime, audit probe
- **Affected Files:** `docs/implementation_plan.md` (§4 wireframe)
- **Problem & Details:** Wireframe mockup shows `~3.18 g` peak acceleration, whereas the actual default scenario produces a verified `12.25 g` flat-landing impact at `16 kHz`.
- **High-Level Approach:** After `ISS-004` and `ISS-010` finalize peak-g physics and accumulation, update the §4 wireframe example readout to a realistic representative value (or adjust the scenario landing slope if gentler impacts are desired).

### ISS-056
- **Title:** Missing `.github/` CI workflow enforcing typecheck, tests, and build on PRs
- **Priority / Status / Target:** `P2` Medium · `[x]` Resolved · `v1.0.2` · Resolved in `6da913f`
- **Sources / Evidence:** `CL-057` (`FIX-09`) · Runtime, reproduced by lead
- **Affected Files:** `.github/workflows/` *(missing)*
- **Problem & Details:** No automated CI pipeline runs `typecheck`, unit/Playwright tests, or production `build` on pull requests, allowing regressions to merge unchecked.
- **High-Level Approach:** Add a minimal GitHub Actions workflow running `npm ci`, `npm run typecheck`, `npx vitest run`, `npm run build`, and (once added via `ISS-028`) the Playwright smoke check on every PR and push to `main`.

### ISS-057
- **Title:** `npm audit` reports `2` critical & `1` moderate vulnerabilities in Vitest dev chain
- **Priority / Status / Target:** `P2` Medium · `[x]` Resolved · `v1.0.2` · Resolved in `6da913f`
- **Sources / Evidence:** `CL-058` (`FIX-09`) · Runtime, reproduced by lead
- **Affected Files:** `package.json`, `package-lock.json`
- **Problem & Details:** `npm audit` flags `2` critical and `1` moderate vulnerabilities confined to the Vitest dev-dependency tree; remediation requires a major Vitest upgrade (`v5`).
- **High-Level Approach:** Schedule a dedicated dev-tooling PR to upgrade Vitest (and matching Vite/plugin peers if needed), verify all test suites pass cleanly, and confirm `npm audit` returns zero critical/high findings.

---

## P3: Low / Polish / Backlog

### ISS-058
- **Title:** `staticSagSolver` omits `model.maxStroke_m` on `evaluateEndStopForce`
- **Priority / Status / Target:** `P3` Low · `[x]` Resolved · `v1.0.2` · Resolved in `bbcecf7`
- **Sources / Evidence:** `IT-012` · Static audit
- **Affected Files:** `src/physics/solvers/staticSagSolver.ts:52,118,162` (contrast `src/physics/components/shaftPort.ts`)
- **Problem & Details:** Three calls to `evaluateEndStopForce` omit `model.maxStroke_m`, causing static sag solving to diverge from dynamic solver/curves under extreme over-stroke conditions (`s > maxStroke_m`).
- **High-Level Approach:** Pass `model.maxStroke_m` consistently across all `evaluateEndStopForce` calls in `staticSagSolver.ts` once `ISS-004` finalizes the end-stop signature.

### ISS-059
- **Title:** Air spring dimple blend creates small negative-stiffness notch (`0.5–1.6 N`)
- **Priority / Status / Target:** `P3` Low · `[x]` Resolved · `v1.1.0` · Resolved in `d2a2511`
- **Sources / Evidence:** `CL-060` (`FIX-06`) · Runtime, audit probe
- **Affected Files:** `src/physics/components/airSpring.ts:93-104`
- **Problem & Details:** Transfer-port dimple smoothing introduces a tiny local negative-stiffness notch (`0.5 N` on Fox 38, `1.6 N` on Float X2).
- **High-Level Approach:** Adjust the dimple transition to a one-sided monotonic blend from the transfer port so `dF/ds` remains strictly positive across the port region.

### ISS-060
- **Title:** Damper zero-velocity slope jump contradicts `C-infinity` wording in docs/comments
- **Priority / Status / Target:** `P3` Low · `[x]` Resolved · `v1.1.0` · Resolved in `d2a2511`
- **Sources / Evidence:** `CL-061` (`FIX-13`) · Runtime, audit probe
- **Affected Files:** `src/physics/components/damper.ts:148-159`
- **Problem & Details:** Because compression and rebound slopes differ asymmetrically at `v = 0` (`1,072 → 471 N·s/m` on GRIP X2), the piecewise §2.6A formula is `C^0` (not `C^∞`) at zero velocity.
- **High-Level Approach:** Either update docs/comments to state `C^0` piecewise-smooth behavior accurately (preferred if crisp compression/rebound transition is desired) or apply a narrow smooth blend across `v = 0`.

### ISS-061
- **Title:** Tyre contact cutoff introduces small `0.4 N` step (`15 N` at `5 m/s` closing speed)
- **Priority / Status / Target:** `P3` Low · `[x]` Resolved · `v1.1.0` · Resolved in `d2a2511`
- **Sources / Evidence:** `CL-062` (`FIX-06`) · Runtime, audit probe
- **Affected Files:** `src/physics/components/tyreContact.ts:23-25`
- **Problem & Details:** The smooth-contact cutoff truncates slightly early, leaving a `0.4 N` static step (`15 N` at `5 m/s` closing speed); no adhesion artifact was observed.
- **High-Level Approach:** Push the smooth contact cutoff further into the decay tail (around `-12ε`) so truncation error falls well below floating-point significance.

### ISS-062
- **Title:** Table C damping ratios do not state their stiffness basis
- **Priority / Status / Target:** `P3` Low · `[x]` Resolved · `v1.1.0` · Resolved in `d2a2511`
- **Sources / Evidence:** `CL-063` (`FIX-06`) · Runtime, audit probe
- **Affected Files:** `src/data/models.ts:86-106`, `docs/implementation_plan.md`
- **Problem & Details:** Using tangent air-spring rate at sag produces damping ratios of `~0.43 / 1.07` vs. Table C's `0.31 / 0.69` for GRIP2 because the table does not specify which effective spring rate (`k_eq`) was used.
- **High-Level Approach:** Document the exact effective stiffness basis used to derive Table C's reference ratios (or recalibrate the table's nominal ratio figures to match tangent rate at sag).

### ISS-063
- **Title:** Super Deluxe Coil self-intersects past `~53 mm` & bumper enters body past `~34 mm`
- **Priority / Status / Target:** `P3` Low · `[x]` Resolved · `v1.1.0` · Resolved in `d2a2511`
- **Sources / Evidence:** `CL-064` (`FIX-12`) · Static audit
- **Affected Files:** `src/scene/rigs/SuperDeluxeCoilRig.tsx:23,27-28,163-167,424-428`
- **Problem & Details:** Under deep compression, procedural coil turns interpenetrate past `~53 mm` stroke and the MCU bumper clips into the shock body past `~34 mm`.
- **High-Level Approach:** Adjust coil turn count/wire diameter so solid height stays below max compressed length, and reposition/scale the bumper travel clearance along the shaft.

### ISS-064
- **Title:** Fox 38 arch touches crown near full travel; GRIP2 vs. GRIP X2 visual diff too subtle
- **Priority / Status / Target:** `P3` Low · `[x]` Resolved · `v1.1.0` · Resolved in `d2a2511`
- **Sources / Evidence:** `CL-065` (`FIX-12`) · Static audit
- **Affected Files:** `src/scene/rigs/Fox38ProceduralRig.tsx:332-338,375-381`
- **Problem & Details:** Near full `170 mm` bottom-out, the lower-leg arch clips the crown, and visual cues distinguishing GRIP2 from GRIP X2 top caps are barely noticeable.
- **High-Level Approach:** Lower the fork arch vertical offset slightly for full-stroke clearance and give GRIP2 vs. GRIP X2 distinct top-cap geometry/accent styling.

### ISS-065
- **Title:** Out-of-range ghost dot clamped to chart border with no edge marker
- **Priority / Status / Target:** `P3` Low · `[x]` Resolved · `v1.1.0` · Resolved in `d2a2511`
- **Sources / Evidence:** `CL-066` (`FIX-12`) · Static audit
- **Affected Files:** `src/charts/uPlotTheme.ts:157`
- **Problem & Details:** When Baseline A's operating dot exceeds chart bounds, it clamps silently to the plot edge without an out-of-range arrow/indicator marker (unlike the active dot).
- **High-Level Approach:** Reuse the active dot's clamped-edge indicator rendering for the ghost operating dot as well.

### ISS-066
- **Title:** Spring chart dot includes bumper damping omitted by curve, lifting off near bottom-out
- **Priority / Status / Target:** `P3` Low · `[x]` Resolved · `v1.1.0` · Resolved in `d2a2511`
- **Sources / Evidence:** `CL-067` (`FIX-12`) · Static audit
- **Affected Files:** `src/physics/solvers/quarterBikeSolver.ts:368`
- **Problem & Details:** Because the telemetry spring-force channel includes velocity-dependent bumper damping while the static spring curve is zero-velocity, the live operating dot lifts visibly above the curve near bottom-out.
- **High-Level Approach:** Either record pure elastic spring + bumper force separately for the spring-chart dot or annotate the legend clearly that the live dot includes dynamic end-stop damping.

### ISS-067
- **Title:** `TravelTraceChart` `SAG` label under trace, last time tick clipped, low-contrast ghost
- **Priority / Status / Target:** `P3` Low · `[x]` Resolved · `v1.1.0` · Resolved in `d2a2511`
- **Sources / Evidence:** `CL-068` (`FIX-12`) · Runtime, reproduced by lead
- **Affected Files:** `src/charts/TravelTraceChart.tsx`, `src/charts/uPlotTheme.ts`
- **Problem & Details:** The `"SAG"` text label gets obscured beneath the travel curve, the rightmost x-axis time tick is clipped, and the ghost line blends into nearby traces.
- **High-Level Approach:** Add a subtle dark pill backing behind the `"SAG"` label, expand right-side plot padding slightly for the final tick, and warm/brighten the ghost trace stroke contrast.

### ISS-068
- **Title:** At `2560 px`, sidebar stretches wide and leaves half its vertical height empty
- **Priority / Status / Target:** `P3` Low · `[x]` Resolved · `v1.1.0` · Resolved in `d2a2511`
- **Sources / Evidence:** `CL-070` (`FIX-12`) · Runtime, reproduced by lead
- **Affected Files:** `src/ui/styles.css`
- **Problem & Details:** On ultra-wide (`2560 px`) monitors, the center tuning sidebar grows unnecessarily wide while leaving dead vertical whitespace below controls.
- **High-Level Approach:** Cap the sidebar track `max-width` in the CSS grid template so extra horizontal real estate flows to the 3D viewport and charts.

### ISS-069
- **Title:** Production bundle `index-*.js` is `1,310.40 kB` (Vite `>500 kB` warning)
- **Priority / Status / Target:** `P3` Low · `[x]` Resolved · `v1.1.0` · Resolved in `8adf8da`
- **Sources / Evidence:** `IT-014` + `CL-072` *(bundle part)* (`FIX-13`) · Runtime, reproduced in both audits
- **Affected Files:** `vite.config.ts`
- **Problem & Details:** All application code, `three`, and `@react-three/*` ship inside a single `1.31 MB` JS bundle, triggering Vite's chunk-size warning and hurting cacheability.
- **High-Level Approach:** Configure `build.rollupOptions.output.manualChunks` in `vite.config.ts` to isolate `three` / `@react-three/*` and `uplot` vendor chunks from app code.

### ISS-070
- **Title:** Stale Gate 2/M3 notes, commit SHAs, file tree, M4 UI placeholder & `HANDOFF` whitespace
- **Priority / Status / Target:** `P3` Low · `[x]` Resolved · `v1.0.2` · Resolved in `6da913f`
- **Sources / Evidence:** `IT-016` + `CL-055` + `CL-056` + `CL-072` *(HANDOFF part)* (`FIX-13`) · Runtime/static audit
- **Affected Files:** `agent/AGENT-DEVELOPMENT.md:62-67`, `docs/implementation_plan.md:3,352-353,387`, `docs/VERSIONING.md:26`, `src/ui/DashboardLayout.tsx:132`, `agent/HANDOFF.md:38-51`
- **Problem & Details:** Multiple docs lag `v1.0.0` (`87cb54b`): `AGENT-DEVELOPMENT.md` cites nonexistent pre-rebase SHAs (`70aea20`, `838d922`) and lists Gate 2 as Pending; `implementation_plan.md` says `"No Production Code Scaffolded Yet"` with obsolete file names (`rk4Integrator.ts`, `quarterBike2Dof.ts`); `VERSIONING.md` points `v1.0.0` at `d6c9003` instead of `87cb54b`; `DashboardLayout.tsx` still displays `"Procedural Three.js rigs mount here in Milestone 4."`; `HANDOFF.md` has trailing blank lines.
- **High-Level Approach:** Perform a single documentation/copy sync sweep across all five files after the `v1.0.1` stabilization release so SHAs, file trees, gate status, and fallback copy match reality.

### ISS-071
- **Title:** Naming & finish mismatch: `Performance Elite` (docs) vs. `Factory` / Kashima (code/3D)
- **Priority / Status / Target:** `P3` Low · `[ ]` Open · `v1.0.2`
- **Sources / Evidence:** `IT-017` + `CL-071` (`FIX-13`) · Static audit (both trackers)
- **Affected Files:** `docs/Plan.md`, `README.md`, `src/data/models.ts:50`, `src/scene/rigs/Fox38ProceduralRig.tsx`
- **Problem & Details:** Docs specify **Fox 38 Performance Elite** (anodized black stanchions), whereas `models.ts` labels platforms **Fox 38 Factory** / **Float X2 Factory** and the 3D rig renders gold Kashima stanchions.
- **High-Level Approach:** Confirm one canonical trim with the product owner (`Performance Elite` black vs. `Factory` Kashima) and align docs, `models.ts` display names, and 3D materials in one pass.

### ISS-072
- **Title:** `--passWithNoTests` allows empty suite; missing lint script, `engines`, and `LICENSE`
- **Priority / Status / Target:** `P3` Low · `[ ]` Open · `v1.1.0`
- **Partial fix (`9ad3a71`):** lint script, `engines` and removal of `--passWithNoTests` are done. Only `LICENSE` remains, which is the owner's choice.
- **Sources / Evidence:** `CL-059` (`FIX-13`) · Static audit
- **Affected Files:** `package.json:11`, `LICENSE` *(missing)*
- **Problem & Details:** `package.json` passes `--passWithNoTests` (allowing a misconfigured/empty test run to succeed silently) and omits a `lint` script, Node `engines` constraint, and repository `LICENSE`.
- **High-Level Approach:** Remove `--passWithNoTests`, declare supported Node `engines`, add a lightweight linter script (wired into CI `ISS-056`), and add an appropriate `LICENSE` file.

### ISS-073
- **Title:** Branded SI unit types declared in `src/types/suspension.ts` but unused *(frozen contract)*
- **Priority / Status / Target:** `P3` Low · `[ ]` Open · `v2.0`
- **Sources / Evidence:** `CL-052` (`FIX-14`) · Static audit
- **Affected Files:** `src/types/suspension.ts`
- **Problem & Details:** Branded SI unit types are declared in `src/types/suspension.ts` but never applied outside `src/types`; public contracts pass plain `number`s.
- **High-Level Approach:** Obtain explicit user sign-off before modifying frozen `src/types/**` (`AGENTS.md` Rule 3), then either adopt branded SI types incrementally across physics boundaries or remove the dead brand declarations to avoid false safety impressions.

### ISS-074
- **Title:** Rig, controller & telemetry assume single active end *(4-DOF prep; frozen contract)*
- **Priority / Status / Target:** `P3` Low · `[ ]` Open · `v2.0`
- **Sources / Evidence:** `CL-053` (`FIX-14`) · Static audit
- **Affected Files:** `src/scene/rigs/FullBikeEnduroRig.tsx:385-448`, `src/telemetry/playbackController.ts:575-598`, `src/types/**`
- **Problem & Details:** While physics force models and kinematics are decoupled, `BikePoseSnapshot`, `PlaybackController`, and `FullBikeEnduroRig` assume a single active suspension end, which would require contract changes before introducing a coupled 4-DOF full-bike solver.
- **High-Level Approach:** Defer to `v2.0` 4-DOF planning and obtain frozen-contract sign-off (`AGENTS.md` Rule 3) to extend `BikePoseSnapshot` and telemetry channels with symmetric per-end stroke, velocity, and bottom-out fields.

### ISS-075
- **Title:** Duplicate M2–M3 commits in `git log` from merge `332bddf` & `2` stale archive links
- **Priority / Status / Target:** `P3` Backlog · `[ ]` Open · Backlog
- **Sources / Evidence:** `IT-018` · Repo/git audit
- **Affected Files:** Git history (`332bddf`), `docs/archive/Carbon_Plan_Context.md`
- **Problem & Details:** Merging `origin/main` into a rebased feature branch created duplicate commit pairs across M2–M3 (functional code is unaffected), and an archived context doc holds `2` pre-reorg `file:///` links.
- **High-Level Approach:** Do **not** rewrite or force-push `main`; simply enforce squash or fast-forward merges on future PRs and leave archived docs as historical record (or optionally update the 2 archive paths if ever touched).

---

## High-Level Execution Roadmap (Workstreams)

1. **Wave 1 — `v1.0.1` Critical Stabilization (`P0` + Core `P1`):**
   - **WS-A (Charts & State Correctness):** `ISS-001`, `ISS-005`, `ISS-006`, `ISS-020`, `ISS-021`, `ISS-022`, `ISS-023`, `ISS-026`
   - **WS-B (Solver Stability, End-Stops & Physics Accuracy):** `ISS-002`, `ISS-003`, `ISS-004`, `ISS-008`, `ISS-009`, `ISS-010`, `ISS-011`, `ISS-012`, `ISS-013`, `ISS-014`, `ISS-054`
   - **WS-C (Worker Flow, Resilience & Solve Speed):** `ISS-007`, `ISS-015`, `ISS-024`, `ISS-025`, `ISS-042`
   - **WS-D (3D Geometry, Grounding & Viewport Layout):** `ISS-016`, `ISS-017`, `ISS-018`, `ISS-019`
   - **WS-E (Gate 1 & Gate 2 Verification + Honest Status):** `ISS-027`, `ISS-028`, `ISS-053`
2. **Wave 2 — `v1.0.2` Quality, Calibration, Testing & Tooling (`P2` + Quick `P3`):**
   - **WS-F (Concurrency, UI/Chart Fixes & A11y):** `ISS-029`, `ISS-033`, `ISS-034`, `ISS-035`, `ISS-043`, `ISS-044`
   - **WS-G (3D Camera & Passive Setup):** `ISS-030`, `ISS-031`, `ISS-047`
   - **WS-H (Scenario/Damper Refinements & Hardened Tests):** `ISS-032`, `ISS-036`, `ISS-037`, `ISS-038`, `ISS-039`, `ISS-048`, `ISS-049`, `ISS-050`, `ISS-051`, `ISS-052`, `ISS-058`
   - **WS-I (CI, Security & Doc/Branding Sync):** `ISS-055`, `ISS-056`, `ISS-057`, `ISS-070`, `ISS-071`
3. **Wave 3 — `v1.1.0` Performance & Polish (`P2` Perf + `P3`):**
   - **WS-J (Live Streaming Perf & Bundle Split):** `ISS-040`, `ISS-041`, `ISS-069`
   - **WS-K (Physics/Chart/3D/Ultra-Wide Polish & Repo Hygiene):** `ISS-045`, `ISS-046`, `ISS-059`–`ISS-068`, `ISS-072`
4. **Wave 4 — `v2.0` / Backlog (Sign-Off Required):**
   - **WS-L (Frozen `src/types/**` & Process Notes):** `ISS-073`, `ISS-074`, `ISS-075`

---

## Change Log

| Date | Change |
| :--- | :--- |
| 2026-12-30 | Created initial `ISSUE_TRACKER.md` (`18` issues) from `v1.0.0` audit. |
| 2026-12-30 | Merged `Claude-issue-tracker.md` (`72` issues) into `ISSUE_TRACKER.md`, deduplicating `14` overlapping pairs into `75` unified issues, completed full priority triage, and added high-level resolution strategies and workstream roadmap. |
| 2026-12-30 | Cluster 1A: resolved ISS-001, ISS-005, ISS-006 (model: sonnet, commit `090f288`). Charts survive platform switches; rocker angle follows shock stroke on the bench; Trail Run/Full Bike force In-Frame. |
| 2026-12-30 | Cluster 1B: resolved ISS-002, ISS-003, ISS-004, ISS-013, ISS-014, ISS-054 (model: opus, commit `2ad1d66`). Predictive substepping, softer documented backstop, stiffer rear bumpers, recalibrated coil HBO; 768-corner energy/NaN tests. |
| 2026-12-30 | Cluster 1C: resolved ISS-008, ISS-009, ISS-010, ISS-011, ISS-012, ISS-037 (model: opus, commit `c1e4049`). Air charge anchored at static sag, full-rate peak/RMS g, spatial mixedEnduro, Table C base damping honoured. |
| 2026-12-30 | Cluster 1D: resolved ISS-007, ISS-015, ISS-024, ISS-025, ISS-042 (model: opus, commit `249684d`). One-in-flight worker queue with latest-wins, live pause keeps the session, crash recovery, hot loop 20-40% faster. |
| 2026-12-30 | Cluster 1E: resolved ISS-020, ISS-021, ISS-022, ISS-023, ISS-026 (model: sonnet, commit `54375c5`). Weight field commits on blur, Baseline A is one trail snapshot with context, N/A for bench/live KPIs, scrub pauses playback. |
| 2026-12-30 | Cluster 1F: resolved ISS-016, ISS-017, ISS-018, ISS-019 (model: sonnet+opus, commit `5451e08`). One-row top bar with no overflow at 1280/1440, Fox 38 crown fixed, terrain-relative heave, analytic pitch from both axles. |
| 2026-12-30 | Cluster 1G: resolved ISS-027, ISS-028, ISS-053 (model: opus+haiku, commit `326b577`). Full 1,536-drop Gate 1 matrix, 8 Playwright smoke tests on the real app (npm run test:e2e), README claims made accurate. |
| 2026-12-30 | Cluster WS-F: resolved ISS-029, ISS-033, ISS-034, ISS-035, ISS-043, ISS-044 (model: sonnet, commit `5a59d69`). Late replies can't overwrite Live state, ghost dot hidden in Live, KPI colours by target, sag line redraws, 3D error boundary, a11y labels and focus. |
| 2026-12-30 | Cluster WS-G: resolved ISS-030, ISS-031, ISS-047 (model: sonnet, commit `e3de4b4`). Camera fitted to model bounds and aspect, lighter frame, passive end uses stored tuning. |
| 2026-12-30 | Cluster WS-H: resolved ISS-032, ISS-036, ISS-039, ISS-048, ISS-049, ISS-050, ISS-051, ISS-052, ISS-058 (model: opus, commit `bbcecf7`). Continuous shaker phase, rounded square edges, Float X2 closed LSC 10000, strict non-finite check, hardened golden/energy/tolerance tests. ISS-038 partial (75 kg only). |
| 2026-12-30 | Cluster WS-I: resolved ISS-055, ISS-056, ISS-057, ISS-070 (model: sonnet+haiku, commit `6da913f`). CI workflow, vitest 5 (npm audit 3 to 0), stale docs synced. |
| 2026-12-30 | Cluster WS-J: resolved ISS-040, ISS-041, ISS-069 (model: opus+sonnet, commit `8adf8da`). Ring-buffer live trace with delta messages (8.9 MB/s to 28 kB/s), throttled trace chart redraws, bundle split under 500 kB per chunk. |
| 2026-12-30 | Cluster WS-K: resolved ISS-045, ISS-046, ISS-059, ISS-060, ISS-061, ISS-062, ISS-063, ISS-064, ISS-065, ISS-066, ISS-067, ISS-068 (model: sonnet, commit `d2a2511`). 3D, chart, physics-continuity and sidebar polish, with out-of-range markers on fixed axes. |
| 2026-12-30 | `ISS-072` partly resolved (model: haiku, commit `9ad3a71`); stays open for the `LICENSE` choice. |
