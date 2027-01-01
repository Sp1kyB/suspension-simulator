# Agent Handoff Log
<!-- Keep ONLY the latest 5 entries (max 10 lines each); older history lives in git log. Also add each entry to your local Claudehandoff.md or Geminihandoff.md, which keeps them all (AGENTS.md section 8). -->

## [2027-01-01] Agent: Claude (Sonnet 5.6) | Branch: `claude/project-thread-lm1w2h`
- **Completed:** carried `AGENTS.md` §8 into every prompt, command and skill; refreshed the agent folder. Documents only, no tests run.
- **Gotchas:** recovery steps now resume only your own `[~]` work; takeover needs the user's word. No local handoff files in this cloud session.
- **Next:** owner merges the PR.

## [2027-01-01] Agent: Claude (Sonnet 5.6) | Branch: `claude/project-thread-96ivnx`
- **Completed:** recorded the owner's decisions; added `docs/plan/physics-overhaul.md`. Documents only, no tests run.
- **Gotchas:** contract changes are signed off, physics code waits until the owner reads the plan. `#135` belongs to another thread. PR #147 takes `T-27` and ADR-P13.
- **Next:** `T-09`, `T-13`, `M7-03` (after one contracts PR), `T-06`, `T-21`, `T-24`, `T-25`.

## [2027-01-01] Agent: Claude (Sonnet 5.6) | Branch: `claude/project-thread-72154q`
- **Completed:** set up the two-agent local handoff files at the owner's request (`AGENTS.md` §8); created `Claudehandoff.md` and `Geminihandoff.md` in the main checkout with all 65 past entries from Git history.
- **Key files:** `AGENTS.md`, `.gitignore`, `eslint.config.js`, `CHANGELOG.md`.
- **Verification:** `npm run lint` passed; documents and one ignore entry only.
- **Gotchas:** the two files are ignored on this machine through `.git/info/exclude` until this branch is merged, but Gemini only sees the new rules after the merge.
- **Next:** owner merges the branch.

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
