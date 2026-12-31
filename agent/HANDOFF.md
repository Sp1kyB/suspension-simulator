# Agent Handoff Log
<!-- Keep ONLY the latest 5 entries (max 10 lines each); older history lives in git log -->

## [2026-12-31] Agent: Claude (Haiku 5.5, led by Sonnet 5.6) | Branch: `claude/project-thread-sd56ee`
- **Completed:** `T-26` archive. Moved the `v1.0.0` audit reports, triage, screenshots and `DEVELOPMENT-PLAN.md` to `docs/archive/` (with README). Kept live docs: `Plan.md`, `implementation_plan.md`, `full-bike-rider-terrain.md`, `hybrid-cad-rigs-and-linkage.md`, physics review + scripts, telemetry review.
- **Key files:** `docs/archive/`, `docs/audits/README.md`, `docs/audits/ISSUE_TRACKER.md`, `README.md`, `docs/PHYSICS-SYSTEM.md`, `CHANGELOG.md`, `agent/TASKS.md`.
- **Verification:** documentation only; relative links checked with a script outside the repo.
- **Gotchas:** merged `main` (PRs #143 and #144) into this branch and resolved the records conflicts. `T-26` number used.
- **Next:** owner merges PR #145; `#103`, `#91`, `#114` still open.

## [2026-12-31] Agent: Claude (Sonnet 5.6) | Branch: `claude/project-thread-ar80np`
- **Completed:** `#124`, `#130`, `#136` (`2b54da5`), `T-01` (`b951786`), `T-02` and `T-05` (`45675ef`), `T-04`, released as `2.2.2` after merging `main` (`2.2.1`, PR #144).
- **Key files:** `src/scene/**`, `scripts/capra-cad/**`, `public/models/capra-mx-m.glb`, `e2e/smoke.spec.ts`.
- **Verification:** full suite locally after the merge; CI on PR #143.
- **Gotchas:** this session cannot create GitHub Releases; `v2.2.1` belongs on `dac8707`, `v2.2.2` on the merge of PR #143. Slow CI runners can still be slow to draw new models.
- **Next:** `T-15` (`#106`, real graphics card), `T-20` (`#126`, needs the owner's list), `#91`, `#103`, `#114`.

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
