# Agent Handoff Log
<!-- Keep ONLY the latest 5 entries (max 10 lines each); older history lives in git log -->

## [2026-12-31] Agent: Claude (Sonnet 5.6) | Branch: `claude/project-thread-ar80np`
- **Completed:** `#124`, `#130`, `#136` (`2b54da5`), `T-01` (`b951786`), `T-02` and `T-05` (`45675ef`), `T-04`. Version `2.2.1`.
- **Key files:** `src/scene/**`, `scripts/capra-cad/**`, `public/models/capra-mx-m.glb`, `e2e/smoke.spec.ts`.
- **Verification:** typecheck, lint, build, 574/574 unit tests, 14/14 browser tests, all local.
- **Gotchas:** not on `main` until the pull request merges. If another branch takes `2.2.1` first, re-number. `e2e/smoke.spec.ts` gained one test.
- **Next:** `T-15` (`#106`, real graphics card), `T-20` (`#126`, needs the owner's list). Physics and browser tests are Gemini's.

## [2026-12-31] Agent: Claude (Sonnet 5.6) | Branch: `claude/project-thread-ar80np`
- **Split (owner, 2026-12-31):** Claude has the 3D scene work; **Gemini has physics and browser tests** (`#135`, `#138`, `#114`, `#103`, `#104`, and the other open physics issues and tasks). Claude changed nothing for them.
- **Claude in progress:** `#124`, `#130`, `#136` (label `in-progress`), `T-01`, `T-02`, `T-04`, `T-05`. Do not take these or edit `src/scene/**` and `scripts/capra-cad/**`.
- **Done, not merged:** `T-02`, `T-05` (`45675ef`). `T-01` under verification.
- **Also touched:** `src/store/useSimConfigStore.ts`, `src/ui/DashboardLayout.tsx`, `src/telemetry/playbackController.ts`, `e2e/smoke.spec.ts`.
- **Verification:** all 13 browser tests passed locally on `aac2ac0` before any change; 14/14 after `45675ef`.
- **Gotchas:** merge `main` before taking a version number.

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

## [2026-12-31] Agent: Claude (Sonnet 5.6) | Branch: `claude/project-thread-pttqwz`
- **Completed:** PR #140 merged as `1307fb8` (`2.2.0`). Changelog tidy-up: `Planned` back under Unreleased, commit log rows added.
- **Key files:** `CHANGELOG.md`.
- **Verification:** documentation only.
- **Gotchas:** this session cannot create GitHub Releases, so the owner publishes `v2.2.0` on `1307fb8`. CI is on; browser tests can time out on slow runners (#135).
- **Next:** `T-01`, `T-02`.
