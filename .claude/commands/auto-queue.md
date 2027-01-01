---
description: Run milestone tasks from agent/TASKS.md sequentially in Auto-Queue Mode with per-task verification and git push checkpoints.
---

Run in **Auto-Queue Mode** per `AGENTS.md` and `CLAUDE.md`.
**Lead:** `sonnet` at `Medium` effort (default unless overridden in `$ARGUMENTS`).

### 1. Startup & Recovery Check
1. Read `AGENTS.md`, `agent/TASKS.md`, and the top entry of `agent/HANDOFF.md`. Read only the sections of `docs/plan/` relevant to the active task.
   - **Local handoff files (`AGENTS.md` §8):** in the root of the main checkout (the parent of the folder printed by `git rev-parse --path-format=absolute --git-common-dir`), read `Geminihandoff.md` (`## Tasks` and the newest handoff entries) before each task and again before merging. Do not take a task or issue it marks `[~]`, and tell the user if its work touches your files. Write only `Claudehandoff.md`: update it when you mark work `[~]` and at every checkpoint. If the files do not exist (cloud session, CI, fresh clone), say so, carry on and do not create them.
2. Work in your own worktree, never in the main checkout (`AGENTS.md` §8). Run `git worktree list` and reuse yours if it holds unfinished work. Otherwise run `git fetch origin`, `git worktree add -b feat/<topic> .worktrees/claude-<topic> origin/main` and `npm ci`. A cloud session already has its own copy: if it is on `main`, create a `feat/<topic>` branch. If the branch tracks a remote branch, run `git pull --no-rebase`.
3. Resume only your own interrupted work: what your local file marks `[~]` (where there is no file, what is on your own branch). Leave the other agent's work alone unless the user says it has stopped and asks you to take over. Finish, verify, and checkpoint it before picking a new task.

### 2. Continuous Checkpoint Loop
1. Read `Geminihandoff.md` again, then pick the next unblocked `[ ]` task in `agent/TASKS.md` in priority order (respect blocking Verification Gates and frozen `src/types/**`).
2. Mark it `[~]` in `agent/TASKS.md` and in `Claudehandoff.md`.
3. Delegate implementation to one sequential subagent using explicit model aliases (`"opus"` / `Carbon`, `"sonnet"` / `Neon`, `"haiku"` / `Helium` — **never** `"inherit"`) or `.claude/agents/{opus,sonnet,haiku}-fixer.md`. Default effort is `Medium`.
4. Lead runs the task's exact `Verify Gate` command until green (max **3 attempts**; escalate to `opus` at `High` effort on attempt 3).
5. **Checkpoint immediately before touching the next task:**
   - Commit code/tests (`feat(<TASK-ID>): <short summary>`) and capture `git rev-parse --short HEAD`.
   - Update `CHANGELOG.md` under `## [Unreleased]` (for a finished app change, under its new version section instead, with the version bumped: `AGENTS.md` rule 10) (and repeat the same notes in the PR's **Changelog** section when opening/updating a PR).
   - Delete the finished row from `agent/TASKS.md` (log any newly discovered bugs in both GitHub Issues and `docs/audits/ISSUE_TRACKER.md`).
   - **Mandatory Handoff:** Prepend a concise entry to `agent/HANDOFF.md` (max 10 lines; include model + effort; **retain only the latest 5 entries**). Add the same entry to `Claudehandoff.md`, keeping every entry there, and refresh its `## Tasks`.
   - Commit tracker/changelog/handoff updates (or include cleanly) and run `git push -u origin HEAD`.
6. Loop immediately to step 1 without pausing.

### Hard Stop Conditions
Stop and report clearly **ONLY** if:
- A task requires modifying frozen contracts (`src/types/**`) or an unresolved product decision,
- A `Verify Gate` fails after **3 fix attempts** (including `opus` escalation), or
- No eligible rows are left in `agent/TASKS.md`.
