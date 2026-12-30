# Multi-Agent Execution Workflow — Claude + Antigravity

> **Audience:** Human operator playbook (kept out of `agent/AGENTS.md` to avoid burning context tokens on every agent turn).
> **Shared Control Files:** [AGENTS.md](./AGENTS.md) · [CLAUDE.md](../CLAUDE.md) · [TASKS.md](./TASKS.md) · [HANDOFF.md](./HANDOFF.md)

---

## 1. Context-Lean Session Protocol
Never paste chat history between Claude and Antigravity. Every fresh session reads only:
1. `agent/AGENTS.md` (referenced by root `AGENTS.md`; imported via `@agent/AGENTS.md` in `CLAUDE.md` for Claude)
2. `agent/TASKS.md` (assigned Task IDs and their verify gates)
3. Top entry of `agent/HANDOFF.md` (rolling 5-entry baton; older history lives in `git log`)
4. Only the source files inside its assigned directory fence (plus read-only `src/types/**`)

---

## 2. Execution Modes

### Mode A — Relay Mode (Default for Stretching Quota)
Use when alternating between Claude and Antigravity sequentially:
1. Dispatch **1–3 atomic tasks** (`30–60 min` total) to Tool A using the Universal Dispatch Prompt below.
2. Tool A executes the tasks, runs the verify gates, updates `agent/TASKS.md` + `agent/HANDOFF.md`, commits, and **stops**.
3. Tool B pulls/reads the repo and picks up the next unblocked batch cleanly.

### Mode B — Parallel Mode (Simultaneous Execution via `git worktree`)
Use **only after `M1-01` and `M1-02` freeze `src/types/**`** (and ideally after Gate 1 passes for physics-dependent tracks):

```bash
# Create isolated worktrees on separate branches (never edit the same directory concurrently)
git worktree add ../mtb-sim-physics feat/physics-core
git worktree add ../mtb-sim-scene   feat/procedural-3d
git worktree add ../mtb-sim-ui      feat/ui-and-charts
```

Clean up worktrees after merging their PRs:
```bash
git worktree remove ../mtb-sim-physics
git worktree remove ../mtb-sim-scene
git worktree remove ../mtb-sim-ui
```

---

## 3. Track Directory Fences & Model Routing

Never let two concurrent agents edit overlapping paths in the same batch:

| Track | Scope / Directory Fence | Recommended Models |
| :--- | :--- | :--- |
| **Track A — Physics & Math** | `src/physics/**`, `src/data/**`, `tests/physics/**` | Claude Opus / Sonnet or Antigravity Carbon |
| **Track B — Procedural 3D & Kinematics** | `src/scene/**`, `tests/kinematics/**` | Antigravity Carbon or Claude Opus / Sonnet |
| **Track C — Canvas Charts, Tuning UI & Wiring** | `src/charts/**`, `src/ui/**`, `src/components/**`, `src/store/**`, `src/worker/**`, `src/telemetry/**` | Antigravity Neon / Helium or Claude Sonnet |

*Note:* `src/types/**` is **frozen after `M1-02`**. If any track discovers a missing type or contract change, the agent must **STOP and ask the user** before editing `src/types/**`.

---

## 4. Universal Dispatch Batch Prompt

Copy-paste into either **Claude** or **Antigravity** and fill in the bracketed fields:

```text
Read `agent/AGENTS.md`, `agent/TASKS.md`, and the top entry of `agent/HANDOFF.md` first (do not re-read full spec sections outside your assigned scope).

**Your Assigned Batch:** `<Task IDs, e.g., M2-01, M2-02>`
**Branch:** `<branch name>` (create from `main` if it doesn't exist)
**Allowed File Scope:** `<directory fence>, agent/TASKS.md, agent/HANDOFF.md`

Execute ONLY the assigned Task IDs in order:
1. Mark them `[~]` in `agent/TASKS.md` while working.
2. Implement cleanly against `docs/implementation_plan.md` and `src/types/**`.
3. Run each task's verification command until green.
4. Complete the full Handoff Contract in `agent/AGENTS.md` (update `agent/TASKS.md`, prepend `agent/HANDOFF.md`, commit cleanly).
5. **STOP immediately after completing the last assigned Task ID and wait for my further instructions.**
```

---

## 5. Universal Change Request Prompt

Copy-paste when introducing a mid-build scope or spec change (never patch code ad-hoc before updating the source-of-truth docs):

```text
Read `agent/AGENTS.md`, `agent/TASKS.md`, and the top entry of `agent/HANDOFF.md` first. Do NOT start the next coding task yet.

### Apply Change Request: <Short CR Title>
Propagate this change top-down before touching implementation code:
1. **Research / OEM Verification (if needed):** Verify any external specs and flag empirical values as `[CALIBRATED ESTIMATE]`.
2. **Docs:** Update `docs/Plan.md`, `docs/implementation_plan.md`, and `docs/DECISIONS_AND_RISKS.md`.
3. **Contracts (only if authorized):** Apply additive changes to `src/types/**` and run `npx tsc --noEmit`.
4. **Task Board & Baton:** Update affected `[ ]` tasks in `agent/TASKS.md` and prepend a concise CR entry to `agent/HANDOFF.md`.
5. Commit cleanly on `main` (`docs(cr): <summary>`), push to `origin`, and **STOP** with a summary of changes.
```
