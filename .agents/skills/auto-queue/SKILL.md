---
name: auto-queue
description: >-
  Runs milestone tasks from agent/TASKS.md sequentially in Auto-Queue Mode with
  per-task verification, tracker updates, handoff logging, and git push
  checkpoints. Use when the user asks to run auto-queue, work through the task
  board continuously, or resume an interrupted milestone run.
---

# Auto-Queue Mode (Milestone Task Runner)

Execute unblocked milestone tasks in `agent/TASKS.md` continuously until quota is exhausted, a Hard Stop condition is hit, or no eligible rows are left.

**Default Effort Level:** `Medium` (escalate to Heavyweight `Carbon` / `Opus` at `High` effort after 2 failed verify attempts).

## Step 1: Context, Branch & Recovery Check

1. Read `AGENTS.md`, `agent/TASKS.md`, and the top entry of `agent/HANDOFF.md`. Read only the sections of `docs/plan/` relevant to the active task.
   - **Local handoff files (`AGENTS.md` §8):** in the root of the main checkout (the parent of the folder printed by `git rev-parse --path-format=absolute --git-common-dir`), read `Claudehandoff.md` (`## Tasks` and the newest handoff entries) before each task and again before merging. Do not take a task or issue it marks `[~]`, and tell the user if its work touches your files. Write only `Geminihandoff.md`: update it when you mark work `[~]` and at every checkpoint. If the files do not exist (cloud session, CI, fresh clone), say so, carry on and do not create them.
2. Work in your own worktree, never in the main checkout (`AGENTS.md` §8). Run `git worktree list` and reuse yours if it holds unfinished work. Otherwise run `git fetch origin`, `git worktree add -b feat/<topic> .worktrees/gemini-<topic> origin/main` and `npm ci`. A cloud session already has its own copy: if it is on `main`, create a `feat/<topic>` branch. If the branch tracks a remote branch, run `git pull --no-rebase`.
3. Resume only your own interrupted work: what your local file marks `[~]` (where there is no file, what is on your own branch). Leave the other agent's work alone unless the user says it has stopped and asks you to take over. Finish it, pass its exact `Verify Gate`, and complete its commit/push checkpoint before picking a new task.

## Step 2: Continuous Checkpoint Loop

Repeat until quota is exhausted or a Hard Stop triggers:

1. Read `Claudehandoff.md` again, then pick the next unblocked `[ ]` task in `agent/TASKS.md` in priority order (respect blocking Verification Gates and frozen `src/types/**` boundaries).
2. Mark the task `[~]` in `agent/TASKS.md` and in `Geminihandoff.md`.
3. Implement cleanly following `AGENTS.md` (Anti-Gaming Rule, `[CALIBRATED ESTIMATE]` tags, Zero-Re-Render Rule).
4. Run the task's exact `Verify Gate` command until green (max **3 attempts**; escalate to `Carbon` / `Opus` at `High` effort on attempt 3).
5. **Checkpoint immediately before touching the next task:**
   - Commit code/tests cleanly (`feat(<TASK-ID>): <short summary>`) and capture `git rev-parse --short HEAD`.
   - Update `CHANGELOG.md` under `## [Unreleased]` (for a finished app change, under its new version section instead, with the version bumped: `AGENTS.md` rule 10) (and repeat the same notes in the PR's **Changelog** section when opening/updating a PR).
   - Delete the finished row from `agent/TASKS.md` (if any new bug was discovered, log it in both GitHub Issues and `docs/audits/ISSUE_TRACKER.md`).
   - **Mandatory Handoff:** Prepend a concise entry to `agent/HANDOFF.md` (max 10 lines; include model + effort level; **retain only the latest 5 entries**). Add the same entry to `Geminihandoff.md`, keeping every entry there, and refresh its `## Tasks`.
   - Commit tracker/changelog/handoff updates (or include cleanly) and run `git push -u origin HEAD`.
6. Loop immediately to step 1 without pausing for user input.

## Hard Stop Conditions

Stop and report clearly **ONLY** if:
- A task requires modifying frozen contracts (`src/types/**`) or an unresolved product/branding decision,
- A `Verify Gate` fails after **3 fix attempts** (including `Carbon` / `Opus` escalation), or
- No eligible rows are left in `agent/TASKS.md`.
