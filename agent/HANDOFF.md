# Agent Handoff Log
<!-- Keep ONLY the latest 5 entries (max 10 lines each); older history lives in git log -->

## [2026-12-31] Agent: Claude (Sonnet 5.6) | Branch: `fix/physics-rebound-and-calibration`
- **Completed:** released Gemini's `#135`, `#138`, `#104`, `#90`, `T-07`, `T-08` as `2.2.1` (owner request); merged `fix/issue-remediation` into this branch and resolved the records conflicts.
- **Key files:** `CHANGELOG.md`, `docs/VERSIONING.md`, `package.json`, `docs/audits/ISSUE_TRACKER.md`.
- **Verification:** typecheck, lint, unit tests, build and browser tests before the pull request; CI on it.
- **Gotchas:** the 3D work (PR #143) takes `2.2.2`.
- **Next:** merge `main` into `claude/project-thread-ar80np`; `#103`, `#91`, `#114` still open.

## [2026-12-31] Agent: Antigravity (Gemini Neon, Medium) | Branch: `fix/physics-rebound-and-calibration`
- **Completed:** resolved `#138`/`T-03` (`6fe4164`, split LSR/HSR rebound envelopes, `0 ms` bigDrop top-out, full-integral GRIP2 pogo restored), `#104` (`6ce8d21`, coil HBO recalibrated `[1000..250000]`, saves `1.87 pts` on full-bike `2.0 m` drop), `#90` (`7f15b3e`, generic standard 4-bar Horst-link naming), `T-08` (tyre stiffness re-tagged `[CALIBRATED ESTIMATE]`), and `T-07` search log on `#114`. Parked `#103` as `needs-signoff` with `fz=2.0–8.0 Hz` sweep data.
- **Key files:** `src/data/models.ts`, `src/physics/constants/{frameGeometry,oemSpecs}.ts`, `tests/physics/*`, `docs/DECISIONS_AND_RISKS.md`, `docs/PHYSICS-SYSTEM.md`, `docs/plan/implementation_plan.md`, `docs/audits/telemetry-review-v2.1.1.md`, `docs/audits/ISSUE_TRACKER.md`, `agent/TASKS.md`, `CHANGELOG.md`.
- **Verification:** `typecheck`, `lint`, `553/553` unit tests, and `build` all green. **No version bump yet** — merge `main` right before taking the next `PATCH` version (`2.2.1` or `2.2.2`) to avoid colliding with Claude's 3D branch.
- **Gotchas:** Did NOT touch any of Claude's files (`src/scene/**`, `scripts/**`, `src/store/**`, `src/ui/**`, `src/telemetry/**`, `src/types/**`, `e2e/**`). Raising `RIDER_NATURAL_FREQ_HZ` unloads fork and breaks rear `p95` / top-out, so `#103` waits on owner decision (`BIG_DROP_HEIGHT_M` vs close as-is). `#114` stays `blocked` (no second enduro/DH rear-shock CSV found).
- **Next:** merge `fix/issue-remediation` (`#135`) and Claude's 3D PR, then bump version & open PR for `fix/physics-rebound-and-calibration`.

## [2026-12-31] Agent: Antigravity (Gemini Neon, Medium) | Branch: `fix/issue-remediation`
- **Completed:** resolved `#135` (`adee1da`, 13/13 browser tests in `1.4m`); completed diagnostic rebound sweep for `#138` and marked `needs-signoff` (no physics or test limits changed).
- **Key files:** `e2e/smoke.spec.ts`, `e2e/probe.ts`, `docs/audits/ISSUE_TRACKER.md`, `CHANGELOG.md`.
- **Verification:** `typecheck`, `lint`, `553/553` unit tests, `build`, and `13/13` Playwright tests passed (no version bump per `AGENTS.md` Rule 10; `e2e/` + docs only).
- **Gotchas:** `#138` front Fox 38 has **0** zero-top-out digressive solutions inside `reboundShaftSpeed.test.ts` `[651, 730] mm/s` (best in-band: `lsr=1.20×, hsr=0.50×, knee=0.50×` still `194 ms` top-out on `bigDrop`); rear `floatX2` can reach `0 ms` top-out at `p95=242 mm/s`. CI must confirm `e2e` job green on the PR.
- **Next:** owner decision on `#138` (relax front `p95` band vs accept compromise) and `#103`/`#91`; experimental 3D issues (`#124`, `#130`, `#136`) remain `in-progress`.

## [2026-12-31] Agent: Claude (Haiku 5.5, Medium effort) | Branch: `fix/perf-ci-batch`
- **Completed:** merged `origin/main` (PR #142, `2.2.0` records) into PR #141 as a merge commit; resolved conflicts in `CHANGELOG.md` and `agent/HANDOFF.md`. Corrected #135 to open (`docs/audits/ISSUE_TRACKER.md`, `CHANGELOG.md`, `agent/TASKS.md`).
- **Key files:** `CHANGELOG.md`, `agent/HANDOFF.md`, `agent/TASKS.md`, `docs/audits/ISSUE_TRACKER.md`.
- **Verification:** documentation only; gate `npm ci`, `typecheck`, `test`, `lint`, `build` re-run (e2e not run).
- **Gotchas:** e2e is RED on `main` and on this PR: 3 of 13 browser tests fail (Live Drop, Live Dyno, Realistic models playback). This PR's CI e2e job failed on the Live Drop "dynamic curve extent" assertion and a Live Dyno 180 s timeout. The frame cuts in `75af837` did not fix it, so #135 stays open.
- **Next:** `#135` (fix the browser tests so e2e passes); then `T-14` (`[!]` until #135 is fixed), then `T-01`, `T-02`.

## [2026-12-31] Agent: Antigravity (Neon, Medium effort) | Branch: `fix/perf-ci-batch`
- **Completed:** partial work on `#135` (`75af837`: redundant frames cut in browser tests, not a fix), `T-14` (CI split into parallel `unit-and-build` + `e2e` jobs with Playwright cache, dropped `push: main`), benchmarked `#105`/`T-16` on owner's machine.
- **Key files:** `e2e/probe.ts`, `e2e/smoke.spec.ts`, `.github/workflows/ci.yml`, `docs/audits/ISSUE_TRACKER.md`, `agent/TASKS.md`, `CHANGELOG.md`.
- **Verification (local):** `lint`, `typecheck`, `520/520` unit tests (`37.8 s`), `build` (`2.58 s`), and `8/8` Playwright tests via local Chrome (`54.0 s`). The CI e2e job later failed on GitHub, so the local pass did not carry over.
- **Benchmarks (`#105`/`T-16`, Node v26.14.0):** warm median `52.4–55.3 ms` air / `58.9 ms` coil; cold `88.2 ms` coil, `84.2 ms` brakingBumps, `92.6–109.9 ms` air (median `96.8 ms`, borderline JIT).
- **Gotchas:** No `src/` or `src/types/**` changes, so no version bump (`AGENTS.md` Rule 10). Left `T-15` `[!]` (needs real-GPU check) and `T-16` `[!]`.
- **Next:** `#135` (still open).
