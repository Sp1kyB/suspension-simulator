---
description: Propagate a mid-build Change Request (CR) top-down through specs, DECISIONS_AND_RISKS, TASKS, and HANDOFF before writing code.
argument-hint: <short title and details of the change request>
---

Read `AGENTS.md`, `agent/TASKS.md`, and the top entry of `agent/HANDOFF.md` first. Do **NOT** start implementation coding yet.
**Local handoff files (`AGENTS.md` §8):** in the root of the main checkout (the parent of the folder printed by `git rev-parse --path-format=absolute --git-common-dir`), read `Geminihandoff.md` (`## Tasks` and the newest handoff entries) before each task and again before merging. Do not take a task or issue it marks `[~]`, and tell the user if its work touches your files. Write only `Claudehandoff.md`: update it when you mark work `[~]` and at every checkpoint. If the files do not exist (cloud session, CI, fresh clone), say so, carry on and do not create them.
Work in your own worktree, never in the main checkout (`AGENTS.md` §8). Run `git worktree list` and reuse yours if it holds unfinished work. Otherwise run `git fetch origin`, `git worktree add -b docs/<topic> .worktrees/claude-<topic> origin/main` and `npm ci`. A cloud session already has its own copy: if it is on `main`, create a `docs/<topic>` branch. If the branch tracks a remote branch, run `git pull --no-rebase`.
**Default Effort Level:** `Medium`.

### Apply Change Request
Details from user: `$ARGUMENTS`

Propagate this scope update top-down so specs, contracts, and backlogs stay in sync:
1. **Spec & Design Docs (`docs/plan/Plan.md`, `docs/plan/implementation_plan.md`, `docs/DECISIONS_AND_RISKS.md`):**
   - Update relevant sections to specify exact behavior, parameters, UI/UX, and edge cases.
   - Tag any empirical estimates with `[CALIBRATED ESTIMATE]` and log rationale in `docs/DECISIONS_AND_RISKS.md`.
2. **Authorized Contract Updates (Only If Explicitly Approved):**
   - If the request does not explicitly authorize editing `src/types/**`, leave frozen contracts untouched (mark downstream tasks `[!]` blocked on sign-off).
   - If explicitly authorized, apply additive updates to `src/types/**` and verify `npm run typecheck` passes.
3. **Backlog, Changelog & Mandatory Handoff Sync (`agent/TASKS.md`, `CHANGELOG.md`, `agent/HANDOFF.md`):**
   - Update affected `[ ]` task scopes in `agent/TASKS.md` (or add atomic task rows with `Verify Gate` commands and cross-tool model tiers).
   - Add a concise entry under `## [Unreleased]` in `CHANGELOG.md` (for a finished app change, under its new version section instead, with the version bumped: `AGENTS.md` rule 10) (and repeat it in the PR's **Changelog** section if opened as a PR).
   - **Mandatory Handoff:** Prepend a concise CR summary to `agent/HANDOFF.md` (retain only the latest 5 entries). Add the same entry to `Claudehandoff.md`, keeping every entry there, and refresh its `## Tasks`.
4. **Commit, Push & Stop:**
   - Commit cleanly (`docs(cr): <short summary>`), push to `origin`, and **STOP** with a summary of updated files.
