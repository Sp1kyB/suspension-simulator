# Agent Handoff Log
<!-- Keep ONLY the latest 5 entries (max 10 lines each); older history lives in git log -->

## [2026-12-31] Agent: Claude (Sonnet 5.6) | Branch: `claude/project-thread-pttqwz`
- **Completed:** PR #140 merged as `1307fb8` (`2.2.0`). Changelog tidy-up: `Planned` back under Unreleased, commit log rows added.
- **Key files:** `CHANGELOG.md`.
- **Verification:** documentation only.
- **Gotchas:** this session cannot create GitHub Releases, so the owner publishes `v2.2.0` on `1307fb8`. CI is on; browser tests can time out on slow runners (#135).
- **Next:** `T-01`, `T-02`.

## [2026-12-31] Agent: Claude (Sonnet 5.6) | Branch: `claude/project-thread-pttqwz`
- **Completed:** merged `feat/m7-realistic-models` into `main` as `2.2.0` (owner request). Models stay behind switches, off by default.
- **Key files:** code, tests and assets are identical to the experimental branch; only records and version differ from it.
- **Verification:** typecheck, lint, 553 unit tests, build and 13 browser tests, all passing locally.
- **Gotchas:** merge with a merge commit, not a squash. Third-party CAD licences are still unchecked (`T-22`). Publish `v2.2.0` on the merge commit.
- **Next:** owner reviews and merges; then `T-01`, `T-02`.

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
