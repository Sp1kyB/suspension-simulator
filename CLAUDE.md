@AGENTS.md

## Claude Code–Specific Operating Notes

1. **Lead Model & Effort:** Run the main session on **Sonnet** (`claude --model sonnet` or `/model sonnet`) at **Medium** effort (default unless specified) so orchestration burns minimal quota.
2. **Dynamic Sequential Subagent Routing:** Delegate edits to **one sequential subagent at a time** using explicit Claude model aliases (**never** `"inherit"`, which the Agent tool rejects):
   - **`model: "opus"`** *(equivalent to Gemini `Carbon`)* — Default effort `Medium`; use `High` for complex physics/solvers, concurrency/perf, adversarial audits, or 3rd-attempt escalations.
   - **`model: "sonnet"`** *(equivalent to Gemini `Neon`)* — Default effort `Medium`; standard UI/React/store, charts/canvas, isolated 3D rigs, Worker/API/CI, and standard tests.
   - **`model: "haiku"`** *(equivalent to Gemini `Helium`)* — Default effort `Medium` (`Low` for trivial edits); pure docs, README, broken links, stale SHAs, and trivial metadata.
   - **Auto-Escalation:** Escalate any `sonnet` subagent cluster to `opus` (`High` effort) after 2 failed verification attempts.
3. **Pinned Subagents & Slash Commands:**
   - Pre-configured model-tier subagents live in `.claude/agents/` (`opus-fixer.md`, `sonnet-fixer.md`, `haiku-fixer.md`).
   - Reusable workflow slash commands live in `.claude/commands/` (`auto-queue.md`, `issue-solver.md`, `change-request.md`, `adversarial-audit.md`).
4. **GitHub Issues & PRs (`gh` CLI) Dual-Sync:**
   - **Features and other non-bug work:** check both task lists first, mark the row `[~]` in yours, and delete it when done (`AGENTS.md` §5).
   - **New bugs:** Always log newly discovered bugs in **both** GitHub Issues (`gh issue create`) and `docs/audits/ISSUE_TRACKER.md`.
   - **Bug fixes:** Ensure the `in-progress` label exists (`gh label create "in-progress" --color "fbca04" --force` if needed), add it when starting (`gh issue edit <num> --add-label "in-progress"`), and remove it + close it without a comment (`gh issue close <num>`; report in the chat only) **and** mark `[x]` in `docs/audits/ISSUE_TRACKER.md` upon passing verification.
   - **PRs & Changelog:** Every change must update `CHANGELOG.md` under `## [Unreleased]` (for a finished app change, under its new version section instead, with the version bumped: `AGENTS.md` rule 10) and repeat the exact same notes under **Changelog** in the PR description (`gh pr create` / `gh pr edit`).
   - **Mandatory Handoff:** Prepend an entry under `## Handoff` in `Claudehandoff.md` on **every** action before stopping or looping, and keep every entry. In a cloud session, follow `AGENTS.md` §8 rule 6.
   - **Two-agent files (`AGENTS.md` §8):** before each task and again before merging, read `Geminihandoff.md` and do not take what it marks `[~]`. Write only `Claudehandoff.md`. Work in `.worktrees/claude-<topic>`, not the main checkout. The lead does this, not the subagents.
5. **Local Permissions:** Unattended terminal permissions (`npm`, `npx`, `git`, `gh`) are configured in gitignored `.claude/settings.local.json`.
