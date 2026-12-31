# Agent Handoff Log
<!-- Keep ONLY the latest 5 entries (max 10 lines each); older history lives in git log -->

## [2026-12-31] Agent: Claude (Sonnet 5.6) | Branch: `claude/project-thread-kpcbno`
- **Completed:** records catch-up over all project threads; prepared `2.2.0`. Covers #118 (rebound retune, #112/#113, `b6ffd9d`), which had no entry. Logged #135, #136.
- **Key files:** `CHANGELOG.md`, `docs/VERSIONING.md`, `agent/TASKS.md`, `docs/audits/ISSUE_TRACKER.md`, `README.md`, `package.json`.
- **Verification:** typecheck, lint, 520 unit tests, build and 8 browser tests pass. CI workflow is disabled, so pull requests get no automatic checks.
- **Gotchas:** `v2.2.0` does not contain the CAD models of `2.2.0-alpha.1`. Records on `feat/m7-realistic-models` are behind `main`; never merge `main` there without keeping its models.
- **Next:** owner merges, then publishes `v2.2.0` on the merge commit.

## [2026-12-31] Agent: Claude (Sonnet 5.6) | Branch: `claude/project-thread-zbrny3`
- **Completed:** logged #124 to #128, #130, #131 and #132 to #134 (documentation only). New label `experimental` marks issues that only apply to `feat/m7-realistic-models`.
- **Key files:** `docs/audits/ISSUE_TRACKER.md`, `CHANGELOG.md`.
- **Verification:** no code changed, so tests were not run.
- **Gotchas:** #125 likely needs new `src/types/**` fields (owner sign-off). The scope of #126 is still to be confirmed.
- **Next:** owner prioritises #124 to #128.

## [2026-12-31] Agent: Claude (Opus 5.6) | Branch: `claude/project-thread-su6ffh`
- **Completed:** the owner asked for the experimental models to live on `feat/m7-realistic-models`, not `main`. Restored that branch at `62b0b0d` and reverted #119 and #120 here. Kept #118 and the #117 coil fix (`87673db`).
- **Verification:** full unit suite, types, lint and build pass; browser tests run in CI on the pull request.
- **Gotchas:** merging `main` into the experimental branch after this lands would delete the CAD models; keep the branch's side. To bring the models back to `main`, revert the reverts first.
- **Next:** Milestone 7 pull requests target `feat/m7-realistic-models`.

## [2026-12-31] Agent: Claude (Sonnet 5.6) | Branch: `claude/project-thread-9k8vf9`
- **Completed:** real ride data review, documentation only. Logged #112, #113, #114 (PHY-11 to PHY-13).
- **Key files:** `docs/audits/telemetry-review-v2.1.1.md`, `docs/audits/ISSUE_TRACKER.md`.
- **Verification:** no code changed, so tests were not run.
- **Gotchas:** S2 data has no licence, do not commit it. Scaled rebound values are untested against the suite.
- **Next:** owner decides whether to start the rebound retune (plan phase 2).

## [2026-12-31] Agent: Claude (Sonnet 5.6) | Branch: `claude/project-thread-ywjqsw`
- **Completed:** merged `main` (#109) into PR #110; resolved `CHANGELOG.md`, `docs/VERSIONING.md` and this log. #109's Unreleased notes are now under `2.1.1`.
- **Fixed:** rules for branch safety, rollback, pull without rebase and slash command names.
- **Next:** owner review of #110, then publish `v2.1.1` on its merge commit.
