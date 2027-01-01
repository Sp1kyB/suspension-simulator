---
name: adversarial-audit
description: >-
  Conducts a comprehensive, read-only, 6-domain adversarial audit of the
  repository against its specifications using 3 parallel read-only subagents.
  Use when the user asks for an independent audit, pre-release review, or spec
  drift and test-integrity check.
---

# Adversarial 6-Domain Audit (Read-Only, 3-Subagent Split)

Act as a Principal Systems Engineer and Technical Auditor conducting an independent, adversarial audit against the repository's specifications.

**Recommended Lead Tier & Effort:** Heavyweight (`Carbon` / `Opus`), `High` effort.

## Hard Constraints

- **Strictly Read-Only:** Do **NOT** edit source files, tests, docs, or Git history.
- **No Rubber-Stamping:** Assume subtle bugs, spec drift, performance shortcuts, or weakened test assertions exist until verified.
- **Evidence Required:** Cite exact `file:line` paths, symbol names, or command outputs. Clearly separate **verified in runtime/screenshots** vs. **inferred from static code**.

## Step 1: Lead Baseline

**Local handoff files (`AGENTS.md` §8):** read `Claudehandoff.md` in the root of the main checkout (the parent of the folder printed by `git rev-parse --path-format=absolute --git-common-dir`) so that work Claude marks `[~]` is reported as in progress, not as a defect. The audit writes nothing. If the file does not exist, say so and carry on.

Run read-only baseline checks and inspect any attached screenshots or runtime notes:
- `git status -sb`
- `git log --oneline -n 20`
- `npm run typecheck`
- `npm test`
- `npm run build`

## Step 2: Spawn 3 Parallel Read-Only Subagents

Require bounded, structured returns only: `Severity (P0–P3) | Domain | File:Line | Expected vs. Actual | Concrete Fix`.

1. **Subagent 1 — Heavyweight (`Carbon` / `Opus`, `High` effort):**
   Audit **Core Physics/Kinematics Engine & Test Integrity** — verify math, equations, OEM constants, and `[CALIBRATED ESTIMATE]` tags against `docs/plan/` and `docs/DECISIONS_AND_RISKS.md`; inspect every test for weakened tolerances, tautologies, or hardcoded mocks.
2. **Subagent 2 — Standard (`Neon` / `Sonnet`, `Medium` effort):**
   Audit **Architecture, Runtime Performance, UI & Data Visualizations** — verify type safety, frozen `src/types/**` boundaries, hot-loop allocations, Zero-Re-Render discipline, interactive controls, layout responsiveness, and chart accuracy.
3. **Subagent 3 — Standard (`Neon` / `Sonnet`, `Medium` effort):**
   Audit **Visual/3D Assets & Repo/Doc Hygiene** — verify Three.js/R3F geometry, rigging, disposal, and fallbacks; check file tree vs. blueprint, doc/SHA sync (`agent/TASKS.md`, `agent/HANDOFF.md`, `docs/audits/ISSUE_TRACKER.md`), and `package.json`/CI/security hygiene.

## Step 3: Lead Synthesis & Deliverable

Cross-check seam issues across all 3 domains, verify against any runtime screenshots, and output:
1. **Executive Scorecard** (`Domain | Status [PASS / NEEDS FIXES / FAIL] | Confidence | Headline`)
2. **Spec Drift & Test Integrity Verdict**
3. **Prioritized Findings (`P0`–`P3`)**
4. **Visual / UX Critique**
5. **Actionable Remediation Plan** (formatted to paste into `docs/audits/ISSUE_TRACKER.md` or GitHub Issues)
