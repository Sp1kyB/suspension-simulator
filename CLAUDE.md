@AGENTS.md

## Claude Code–Specific Operating Notes

1. **Lead Model & Effort:** Run the main session on **Sonnet** (`claude --model sonnet` or `/model sonnet`) at **Medium** effort (default unless specified) so orchestration burns minimal quota.
2. **Dynamic Sequential Subagent Routing:** Delegate edits to **one sequential subagent at a time** using explicit Claude model aliases (**never** `"inherit"`, which the Agent tool rejects):
   - **`model: "opus"`** *(equivalent to Gemini `Carbon`)* — Default effort `Medium`; use `High` for complex physics/solvers, concurrency/perf, adversarial audits, or 3rd-attempt escalations.
   - **`model: "sonnet"`** *(equivalent to Gemini `Neon`)* — Default effort `Medium`; standard UI/React/store, charts/canvas, isolated 3D rigs, Worker/API/CI, and standard tests.
   - **`model: "haiku"`** *(equivalent to Gemini `Helium`)* — Default effort `Medium` (`Low` for trivial edits); pure docs, README, broken links, stale SHAs, `HANDOFF.md` cleanup, and trivial metadata.
   - **Auto-Escalation:** Escalate any `sonnet` subagent cluster to `opus` (`High` effort) after 2 failed verification attempts.
3. **Pinned Subagents & Slash Commands:**
   - Pre-configured model-tier subagents live in `.claude/agents/` (`opus-fixer.md`, `sonnet-fixer.md`, `haiku-fixer.md`).
   - Reusable workflow slash commands live in `.claude/commands/` (`auto-queue.md`, `issue-solver.md`, `change-request.md`, `adversarial-audit.md`).
4. **GitHub Issues (`gh` CLI) Dual-Sync:**
   - Ensure the `in-progress` label exists (`gh label create "in-progress" --color "fbca04" --force` if needed), add it when starting an issue (`gh issue edit <num> --add-label "in-progress"`), and remove it + close with the short commit SHA (`gh issue close <num> --comment "Resolved in \`<sha>\` on \`<branch>\`."`) upon passing verification.
5. **Local Permissions:** Unattended terminal permissions (`npm`, `npx`, `git`, `gh`) are configured in gitignored `.claude/settings.local.json`.
