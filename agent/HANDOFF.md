# Agent Handoff Log
<!-- Keep ONLY the latest 5 entries (max 10 lines each); older history lives in git log -->

## [2026-12-31] Agent: Antigravity (Neon, Medium effort) | Branch: `fix/perf-ci-batch`
- **Completed:** `#135` (`75af837`), `T-14` (CI split into parallel `unit-and-build` + `e2e` jobs with Playwright cache, dropped `push: main`), benchmarked `#105`/`T-16` on owner's machine.
- **Key files:** `e2e/probe.ts`, `e2e/smoke.spec.ts`, `.github/workflows/ci.yml`, `docs/audits/ISSUE_TRACKER.md`, `agent/TASKS.md`, `CHANGELOG.md`.
- **Verification:** `lint`, `typecheck`, `520/520` unit tests (`37.8 s`), `build` (`2.58 s`), and `8/8` Playwright tests via local Chrome (`54.0 s`; Trail `1.15 ms/frame`, Dyno `1.38 ms/frame`, Drop `5.1 s`).
- **Benchmarks (`#105`/`T-16`, Node v26.14.0):** warm median `52.4–55.3 ms` air / `58.9 ms` coil; cold `88.2 ms` coil, `84.2 ms` brakingBumps, `92.6–109.9 ms` air (median `96.8 ms`, borderline JIT).
- **Gotchas:** No `src/` or `src/types/**` changes, so no version bump (`AGENTS.md` Rule 10). `gh workflow list` shows `CI` active. Left `T-15` `[!]` (needs real-GPU check) and `T-16` `[!]`.
- **Next:** Owner review & merge PR; watch parallel CI run times on GitHub.

## [2026-12-31] Agent: Claude (Sonnet 5.6) | Branch: `claude/project-thread-tqg8m5`
- **Completed:** rebuilt `agent/TASKS.md` as the actions list of non-bug work; moved #82, #105, #106, #125-#128, #131-#134 into it; added the task list rule to `AGENTS.md` §5.
- **Key files:** `agent/TASKS.md`, `AGENTS.md`, `docs/audits/ISSUE_TRACKER.md`, commands and skills.
- **Verification:** documentation only; no code or tests changed, so gates not re-run.
- **Gotchas:** close the 11 moved issues only after this PR merges. It sits on PR #137, which merges first. #90 left alone.
- **Next:** `T-01`, `T-02` (ready now).

## [2026-12-31] Agent: Claude (Sonnet 5.6) | Branch: `claude/project-thread-kpcbno`
- **Completed:** renumbered the version history (owner approved, part of #137): 42 versions on `main` up to `v2.1.5` plus `2.2.0-alpha.1` to `alpha.4`.
- **Key files:** `CHANGELOG.md`, `docs/VERSIONING.md`, `AGENTS.md`; release script and notes in the project files, `release-notes/renumbered/`.
- **Verification:** see PR #137. The script was only dry-run; no tag or release was touched.
- **Gotchas:** old numbers remain in commit messages, audit file names and code comments.
- **Next:** owner merges #137, then runs the release script with the merge commit, then PR titles and comments are updated.

## [2026-12-31] Agent: Claude (Sonnet 5.6) | Branch: `claude/project-thread-kpcbno`
- **Completed:** logged #138 (rebound too bouncy, `P1`, log only); re-prioritised and batched all open issues (`batch:*`, `area:*`, `needs-signoff`, `blocked` labels).
- **Key files:** `docs/audits/ISSUE_TRACKER.md` (Batches table), `CHANGELOG.md`.
- **Verification:** documentation only; gates re-run, see PR #137.
- **Gotchas:** The rebound change that #138 questions is `v2.1.4`. #90 is parked; do not touch.
- **Next:** #138 (`batch:rebound-damping`), then `batch:bike-visuals` needs no sign-off.

## [2026-12-31] Agent: Claude (Sonnet 5.6) | Branch: `claude/project-thread-kpcbno`
- **Completed:** records catch-up over all project threads; prepared `2.2.0` (since renumbered to `2.1.5`). Covers #118 (rebound retune, #112/#113, `b6ffd9d`), which had no entry. Logged #135, #136.
- **Key files:** `CHANGELOG.md`, `docs/VERSIONING.md`, `agent/TASKS.md`, `docs/audits/ISSUE_TRACKER.md`, `README.md`, `package.json`.
- **Verification:** typecheck, lint, 520 unit tests, build and 8 browser tests pass. CI workflow is disabled, so pull requests get no automatic checks.
- **Gotchas:** `v2.1.5` does not contain the CAD models of `2.2.0-alpha.1`. Records on `feat/m7-realistic-models` are behind `main`; never merge `main` there without keeping its models.
- **Next:** see the newest entry.
