# Versioning & Release Policy

This document defines the versioning scheme, milestone mapping, and release workflow for the **MTB Suspension Simulator**.

See [CHANGELOG.md](../CHANGELOG.md) for the detailed per-version summary of features, fixes, and verification milestones.

## Versioning Scheme

The project follows **pre-1.0 Semantic Versioning (`0.x.y`)** while the MVP is under active development:

- **Major (`0`)** — Pre-1.0 MVP phase; internal APIs, physics models, and UI layout may evolve between milestones.
- **Minor (`x`)** — Incremented once per completed milestone (`0.<milestone>.0`).
- **Patch (`y`)** — Reserved for hotfixes, verification fixes, or documentation/build patches between milestone releases (`0.<milestone>.<patch>`).
- **`1.0.0`** — Reserved for the full MVP release upon completion of Milestone 5, **Verification Gate 2**, and final release sign-off.

After `1.0.0`, the project transitions to standard SemVer (`MAJOR.MINOR.PATCH`).

## Version History & Milestone Mapping

| Version | Status | Milestone | Tasks | Boundary Commit | Date |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `v0.1.0` | Released (pre-1.0) | Milestone 1 — Foundation & Contracts | `M1-01`–`M1-02` | `98dee6f` (PR #3) | 2026-12-30 |
| `v0.2.0` | Released (pre-1.0) | Milestone 2 — Physics Core & Gate 1 | `M2-01`–`M2-07` + Verification Gate 1 | `ad9f66d` | 2026-12-30 |
| `v0.3.0` | Released (pre-1.0) | Milestone 3 — Worker, State, Telemetry & UI | `M3-01`–`M3-04` | `8b38ef7` | 2026-12-30 |
| `v0.4.0` | Released (pre-1.0) | Milestone 4 — Procedural 3D Rigs | `M4-01`–`M4-02` | `9a82da0` (`0e45e6f`, PR #6) | 2026-12-30 |
| `v1.0.0` | Released (Full MVP Release) | Milestone 5 — Integration, Gate 2 & Release Sign-Off | `M5-01`–`M5-03` + Gates 2 & 3 | `87cb54b` (PR #7 merge on `main`) | 2026-12-30 |
| `v1.0.1` | Released | Audit Wave 1: critical stabilisation | See changelog | `81d0e90` | 2026-12-30 |
| `v1.0.2` | Released | Audit Wave 2: quality, testing and CI | See changelog | `3875bd7` | 2026-12-30 |
| `v1.1.0` | Current | Audit Wave 3: performance and polish | See changelog | Release PR merge commit | 2026-12-30 |

> **Note:** All milestone releases (`v0.1.0`–`v0.4.0` pre-releases, and `v1.0.0` upon merge) are published as annotated Git tags **and** GitHub Releases.

## How to Bump Versions

1. Ensure the working tree is clean and all verification checks (`npm run typecheck`, `npm test`, `npm run build`) pass.
2. Bump `package.json` and `package-lock.json` without creating a tag prematurely (or use npm's built-in command when ready to tag directly):
   ```bash
   # Update package.json + package-lock.json only (no commit/tag)
   npm version 0.4.0 --no-git-tag-version

   # Or bump, commit, and create an annotated tag in one step
   npm version 0.4.0 -m "chore(release): v%s"
   ```
   For patch releases between milestones, use `npm version patch` (with `--no-git-tag-version` if committing separately).
3. Update [CHANGELOG.md](../CHANGELOG.md) with the new release section and verify the version table above.

## Tagging Releases on GitHub

Create annotated Git tags at the finalized milestone boundary commit:

```bash
# Tag the finalized milestone boundary commit
git tag -a v0.4.0 9a82da0 -m "v0.4.0 — Milestone 4: Procedural 3D Components & Articulated Full-Bike Rig"

# Historical milestone tags (already pushed)
# v0.3.0 -> 8b38ef7 | v0.2.0 -> ad9f66d | v0.1.0 -> 98dee6f

# Push tags to GitHub
git push origin --tags
```

To push a single tag instead of all local tags:

```bash
git push origin v0.3.0
```

## Creating GitHub Releases

1. Open the repository on GitHub and navigate to **Releases → Draft a new release**.
2. Select the pushed tag (e.g., `v0.3.0`).
3. Set the release title to match the milestone (e.g., `v0.3.0 — Milestone 3: Worker, State, Telemetry & UI`).
4. Copy the matching section from [CHANGELOG.md](../CHANGELOG.md) into the release notes.
5. Mark pre-1.0 versions (`v0.x.y`) as **Set as a pre-release**, and publish.
6. Upon `v1.0.0` (Gate 2 + M5 release sign-off), uncheck pre-release and mark it as the latest release.
