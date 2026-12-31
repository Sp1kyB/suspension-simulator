---
description: Triage, fix, verify, and close open GitHub Issues and docs/audits/ISSUE_TRACKER.md clusters in unsupervised Auto-Queue Mode.
---

You are the **Remediation Lead** (`sonnet`, default effort `Medium` unless overridden in `$ARGUMENTS`) running in **Unsupervised Auto-Queue Mode** per `AGENTS.md` and `CLAUDE.md`.

### Step 0: Context & Source Discovery
1. Read `AGENTS.md`, `CLAUDE.md`, `agent/HANDOFF.md` (top entry only), and `docs/DECISIONS_AND_RISKS.md` if relevant.
2. Inspect `package.json` for exact verification commands (`typecheck`, `lint`, `test`, `build`, `test:e2e`).
3. Discover active issues:
   - GitHub Issues: `gh issue list --state open --limit 100 --json number,title,body,labels,milestone,assignees`
   - Local Tracker: `docs/audits/ISSUE_TRACKER.md`. Link matching issue numbers so both stay dual-synced.

### Step 1: Branch & Interrupted-Work Recovery
1. Run `git status -sb`. If on `main` (clean), create/checkout `fix/issue-remediation` (or pull if it exists on `origin`). If already on `fix/*`, run `git pull --no-rebase`.
2. Finish, verify, and checkpoint any GitHub issue labeled `in-progress`, local tracker item marked `[~]`, or uncommitted `git diff` first.

### Step 2: Triage, Prioritization & Atomic Clustering
1. **Exclusions:** Skip issues labeled `blocked`, `needs-signoff`, `wontfix`, `question`, `v2.0`, or `backlog`. Respect frozen `src/types/**`.
2. **Prioritize & Cluster:** Order strictly `P0`/critical → `P1`/high → `P2`/medium → `P3`/low. Group tightly coupled issues touching the same subsystem into small atomic clusters (1–5 issues).

### Step 3: Dynamic Sequential Subagent Routing
Delegate edits to **one sequential subagent at a time** using explicit model aliases (**never** `"inherit"`), or `.claude/agents/{opus,sonnet,haiku}-fixer.md` (default effort `Medium`):
- **`model: "opus"`** *(Gemini `Carbon`; `Medium` default, `High` for solvers/escalations)*: Complex math/physics, numerical solvers, concurrency/perf, subtle multi-file bugs, test hardening. Auto-escalate any `sonnet` cluster here after 2 failed verify attempts.
- **`model: "sonnet"`** *(Gemini `Neon`; `Medium`)*: Standard UI/state/charts/3D/API/CI fixes and standard unit tests.
- **`model: "haiku"`** *(Gemini `Helium`; `Medium` or `Low`)*: Pure docs, README, broken links, stale SHAs, handoff cleanup, trivial metadata.

### Step 4: Mandatory Per-Cluster Checkpoint Loop
For each cluster in priority order:
1. **Mark In Progress (Dual Sync):** Add `in-progress` label on GitHub (`gh label create "in-progress" --color "fbca04" --force` if needed; `gh issue edit <num> --add-label "in-progress"`) and mark `[~]` in `docs/audits/ISSUE_TRACKER.md`.
2. **Implement via Routed Subagent:** Enforce the **Anti-Gaming Rule** and `[CALIBRATED ESTIMATE]` tagging.
3. **Verify (Lead Runs Directly):** Run `npm run typecheck`, `npm run lint`, `npm test`, `npm run build` (and `npm run test:e2e` if UI/scene touched). Max **3 attempts** (escalate to `opus` at `High` effort by attempt 3).
4. **Commit, Dual-Sync, Changelog & Mandatory Handoff:**
   - Commit code/tests (`fix(<scope>): resolve #<num> — <short summary>`) and capture `git rev-parse --short HEAD`.
   - Log any newly discovered bugs in **both** GitHub Issues (`gh issue create`) and `docs/audits/ISSUE_TRACKER.md`.
   - **GitHub Issues:** `gh issue edit <num> --remove-label "in-progress"` and `gh issue close <num> --comment "Resolved in \`<sha>\` on \`<branch>\` (verified via typecheck, tests, and build)."`
   - **Local Tracker, Changelog & Handoff:** Mark `[x]` with `Resolved in \`<sha>\`` in `docs/audits/ISSUE_TRACKER.md`, add notes under `## [Unreleased]` in `CHANGELOG.md` (for a finished app change, under its new version section instead, with the version bumped: `AGENTS.md` rule 10) (and repeat them in the PR's **Changelog** section), prepend a concise `agent/HANDOFF.md` entry (max 5 kept), commit tracker/changelog/handoff updates, and `git push -u origin HEAD`.
5. **Continue Automatically** until all eligible issues are closed or quota is exhausted.

### Step 5: Failure & Hard-Stop Guardrails
- **Sign-Off Block:** Revert edits for that issue, swap `in-progress` for `blocked`, comment why on GitHub + `agent/HANDOFF.md`, and continue.
- **3-Strike Rollback:** Undo only the edits you made for this cluster (`git restore -- <files you changed>`, and delete new files you created). Never run `git checkout -- .`, `git restore .` or `git clean`. If a file already had uncommitted changes before you started, leave it and ask the user. Then clear `in-progress` / reset `[~]` → `[ ]`, post failure trace on GitHub + `agent/HANDOFF.md`, skip if non-blocking, and continue.
- **Hard Stop ONLY If:** A critical `P0` blocker fails after 3 attempts and blocks remaining work, or all eligible issues are closed.
