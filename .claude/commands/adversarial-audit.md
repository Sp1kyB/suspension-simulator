---
description: Conduct a read-only 6-domain adversarial audit of the repo using 3 parallel read-only subagents.
---

Act as a Principal Systems Engineer and Technical Auditor. Conduct a **comprehensive, adversarial, read-only audit** of this repository against its specifications.
**Recommended Lead:** `opus` *(Gemini `Carbon`)* at `High` effort. Extra focus/notes: `$ARGUMENTS`

**Local handoff files (`AGENTS.md` §8):** read `Geminihandoff.md` in the root of the main checkout (the parent of the folder printed by `git rev-parse --path-format=absolute --git-common-dir`) so that work Gemini marks `[~]` is reported as in progress, not as a defect. The audit writes nothing. If the file does not exist, say so and carry on.

**Hard Constraints:**
- **Read-Only:** Do **NOT** edit source files, tests, docs, or Git history.
- **No Rubber-Stamping:** Assume subtle bugs, spec drift, performance shortcuts, or weakened test assertions exist until verified.
- **Evidence Required:** Cite exact `file:line` paths, symbol names, or command outputs. Distinguish **verified in runtime/screenshots** vs. **inferred from static code**.

### Execution Strategy: 3 Parallel Read-Only Subagents
1. **Lead (`opus`, `High` effort):** Run baseline commands (`git status -sb`, `git log --oneline -n 20`, `npm run typecheck`, `npm test`, `npm run build`), inspect any attached screenshots/runtime notes, then spawn 3 read-only subagents in parallel (using explicit aliases — **never** `"inherit"`):
   - **Subagent 1 (`model: "opus"`, `High` effort):** Audit **Core Physics/Kinematics Engine & Test Integrity** (verify math/algorithms against specs; check every test for weakened tolerances, mocks, or tautologies).
   - **Subagent 2 (`model: "sonnet"`, `Medium` effort):** Audit **Architecture, Runtime Performance, UI & Data Visualizations** (type safety, frozen contracts, hot-loop allocations, Zero-Re-Render discipline, interactive controls, layout responsiveness, chart accuracy).
   - **Subagent 3 (`model: "sonnet"`, `Medium` effort):** Audit **Visual/3D Assets & Repo/Doc Hygiene** (Three.js/R3F geometry/rigging/disposal, file tree vs. blueprint, doc/SHA sync, `package.json`/CI/security hygiene).
2. **Bounded Returns:** Require subagents to return only structured findings (`Severity | Domain | File:Line | Expected vs. Actual | Concrete Fix`).
3. **Lead Synthesis:** Cross-check seam issues across domains, verify against screenshots, and compile:
   1. **Executive Scorecard** (`Domain | Status [PASS / NEEDS FIXES / FAIL] | Confidence | Headline`)
   2. **Spec Drift & Test Integrity Verdict**
   3. **Prioritized Findings (`P0`–`P3`)**
   4. **Visual / UX Critique**
   5. **Actionable Remediation Plan** (ready to paste into `docs/audits/ISSUE_TRACKER.md` or GitHub Issues)
