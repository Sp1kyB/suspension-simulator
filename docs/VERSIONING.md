# Versioning & Release Policy

This document defines the versioning scheme, milestone mapping, and release workflow for the **MTB Suspension Simulator**.

See [CHANGELOG.md](../CHANGELOG.md) for the detailed per-version summary of features, fixes, and verification milestones.

## Versioning Scheme

Since `1.0.0` the project follows standard [Semantic Versioning](https://semver.org/spec/v2.0.0.html), `MAJOR.MINOR.PATCH`:

- **Major** — Incompatible changes, such as a new contract in `src/types/**` or the full-bike solver (Milestone 6).
- **Minor** — New features or changes to simulated behaviour.
- **Patch** — Bug fixes, documentation and build changes.

Before `1.0.0`, the minor number followed the milestone (`0.<milestone>.0`), and `1.0.0` marked the end of Milestone 5.

## Version History & Milestone Mapping

| Version | Status | Milestone | Tasks | Boundary Commit | Date |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `v0.1.0` | Released (pre-1.0) | Milestone 1 — Foundation & Contracts | `M1-01`–`M1-02` | `98dee6f` (PR #3) | 2026-12-30 |
| `v0.2.0` | Released (pre-1.0) | Milestone 2 — Physics Core & Gate 1 | `M2-01`–`M2-07` + Verification Gate 1 | `ad9f66d` | 2026-12-30 |
| `v0.3.0` | Released (pre-1.0) | Milestone 3 — Worker, State, Telemetry & UI | `M3-01`–`M3-04` | `8b38ef7` | 2026-12-30 |
| `v0.4.0` | Released (pre-1.0) | Milestone 4 — Procedural 3D Rigs | `M4-01`–`M4-02` | `9a82da0` (`0e45e6f`, PR #6) | 2026-12-30 |
| `v1.0.0` | Released (Full MVP Release) | Milestone 5 — Integration, Gate 2 & Release Sign-Off | `M5-01`–`M5-03` + Gates 2 & 3 | `87cb54b` (PR #7 merge on `main`) | 2026-12-30 |
| `v1.0.1` | Released | Audit wave 1, critical fixes | 32 findings ([issue index](./audits/ISSUE_TRACKER.md)) | `81d0e90` (PR #9 branch) | 2026-12-30 |
| `v1.0.2` | Released | Audit wave 2, quality and CI | 22 findings, ISS-038 in part | `3875bd7` (PR #9 branch) | 2026-12-30 |
| `v1.1.0` | Released | Audit wave 3, performance and polish | 15 findings, ISS-072 in part | `afd7225` (PR #9 merge on `main`) | 2026-12-30 |
| `v1.1.1` | Released | Audit paperwork, physics review, licence | #47, #80, #81 | `bebdd08` (PR #99 branch) | 2026-12-30 |
| `v1.2.0` | Released | Spring physics fixes | #93, #94, #97 | `8243d9d` (PR #99 branch) | 2026-12-30 |
| `v1.3.0` | Released | GRIP2 rebound clicks, Float X2 labels | #87, #95 | `201d3f9` (PR #99 branch) | 2026-12-30 |
| `v2.0.0-alpha.1` | Pre-release | Milestone 6 solver | `M6-01`–`M6-03` | `6abfeda` (PR #100 merge on `main`) | 2026-12-30 |
| `v2.0.0-beta.1` | Pre-release | Milestone 6 in the app | `M6-04`–`M6-06` | `de1f9ef` (PR #101 branch) | 2026-12-30 |
| `v2.0.0` | Released | Milestone 6 — Full Bike, Rider & Terrain Floor | `M6-07`–`M6-09` + Gate 4 | `e419cdc` (PR #101 merge on `main`) | 2026-12-31 |
| `v2.1.0` | Released | Truer terrain, braking and fork friction | #91 (braking), #92, #96, #105 | `fcfbc1a` (PR #108 merge on `main`) | 2026-12-31 |
| `v2.1.1` | Released | Multi-agent governance & native Antigravity/Claude integration | Governance rules, `.agents/skills/`, `.claude/commands/` & `.claude/agents/` | `c93f03c` (PR #115 merge on `main`) | 2026-12-31 |
| `v2.2.0-alpha.1` | Pre-release, experimental | Milestone 7, CAD fork and shocks | `M7-01`, `M7-04` | `b73c1ef` (PR #119, later taken off `main`) | 2026-12-31 |
| `v2.2.1-alpha.1` | Not published, on `feat/m7-realistic-models` only | Milestone 7, Capra model | `M7-05` | `c0d053c` (PR #120, later taken off `main`) | 2026-12-31 |
| `v2.2.0` | Not published yet | Lighter rebound damping to match real ride data | #112, #113, #117 | the release pull request's merge commit | 2026-12-31 |

Every version is published as a [GitHub Release](https://github.com/Sp1kyB/suspension-simulator/releases). `v0.1.0`–`v0.4.0` are marked as pre-releases.

> **Note:** `package.json` does not match the tag at `v0.2.0` (reads `0.1.0`), `v0.4.0` (`0.3.0`), `v1.0.1` and `v1.0.2` (`1.0.0`), `v1.1.0` (`1.0.0`), `v1.1.1` to `v1.3.0` (`1.1.0`) or the `2.0.0` pre-releases (`1.2.0`). `v1.0.1`, `v1.0.2`, `v1.1.1` to `v1.3.0` and the pre-releases were tagged afterwards. The steps below avoid this by bumping first.

Publish each wave of bug fixes as its own version when it is finished.

## Changelog Rules

- Every pull request adds its own notes to [CHANGELOG.md](../CHANGELOG.md) under **Unreleased**, and repeats them under **Changelog** in its description ([template](../.github/pull_request_template.md)).
- Each version in the changelog links the pull requests it contains.
- Every commit on `main` has a row in the commit log of its version in [CHANGELOG.md](../CHANGELOG.md), with its size and what it did.
- A commit cannot list its own SHA, so the last commits of a pull request, and its merge commit, are added by the next pull request, under **Unreleased** or the version being released.
- Issue references link to [GitHub Issues](https://github.com/Sp1kyB/suspension-simulator/issues).

## How to Release

1. In a pull request, bump the version without creating a tag:
   ```bash
   npm version 1.1.1 --no-git-tag-version
   ```
2. In the same pull request, move the **Unreleased** notes in [CHANGELOG.md](../CHANGELOG.md) under the new version, add its link at the bottom of the file, and add a row to the table above.
3. Check that `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` and `npm run test:e2e` pass, then merge.
4. On GitHub, open **Releases → Draft a new release**. Enter the new version (e.g. `v1.1.1`) as the tag and choose the merge commit as the target. GitHub creates the tag when you publish, so do not push a tag on its own.
5. Title it with the version number only (`v1.1.1`), paste the version's changelog section as the notes, and publish it as the latest release.
