---
name: change-request
description: >-
  Propagates a mid-build scope, spec, or design change top-down through
  docs/plan/Plan.md, docs/plan/implementation_plan.md,
  docs/DECISIONS_AND_RISKS.md, agent/TASKS.md, and agent/HANDOFF.md before any
  implementation code is written. Use when the user submits a change request or
  wants to modify requirements/specs mid-build.
---

# Universal Change Request (CR) Protocol

Propagate scope or specification changes top-down **before** writing implementation code so specs, frozen contracts, and backlogs never drift.

**Default Effort Level:** `Medium`.

## Steps

1. **Read Context First:** Read `AGENTS.md`, `agent/TASKS.md`, and the **top entry only** of `agent/HANDOFF.md`. Do **NOT** start implementation coding.
2. **Research & Spec Honesty (If Needed):** Verify any external/OEM specs. Never guess constants — tag empirical values with `[CALIBRATED ESTIMATE]` and log rationale in `docs/DECISIONS_AND_RISKS.md`.
3. **Update Spec & Design Docs:**
   - Update relevant sections of `docs/plan/Plan.md` and `docs/plan/implementation_plan.md` (or the relevant milestone spec in `docs/plan/`).
   - Record architectural decisions, trade-offs, and calibrated estimates in `docs/DECISIONS_AND_RISKS.md`.
4. **Authorized Contract Updates (Only If Explicitly Approved):**
   - If the CR does **not** authorize `src/types/**` changes, leave frozen contracts untouched (or mark the downstream task `[!]` blocked on owner sign-off).
   - If explicitly authorized, apply additive updates to `src/types/**` and confirm `npm run typecheck` passes.
5. **Sync Backlog, Changelog & Mandatory Handoff:**
   - Update affected `[ ]` task scopes in `agent/TASKS.md` (or add new atomic rows with explicit `Verify Gate` commands and recommended cross-tool model tiers).
   - Add a concise entry under `## [Unreleased]` in `CHANGELOG.md` (for a finished app change, under its new version section instead, with the version bumped: `AGENTS.md` rule 10) (and repeat it in the PR's **Changelog** section if opened as a PR).
   - **Mandatory Handoff:** Prepend a concise CR summary to `agent/HANDOFF.md` (retain only the latest 5 entries).
6. **Commit, Push & Stop:**
   - Commit cleanly (`docs(cr): <short summary>`), push to `origin`, and **STOP** with a concise summary of updated files and any items awaiting sign-off.
