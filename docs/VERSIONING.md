# Versioning & Release Policy

This document defines the versioning scheme, milestone mapping, and release workflow for the **MTB Suspension Simulator**.

See [CHANGELOG.md](../CHANGELOG.md) for the detailed per-version summary of features, fixes, and verification milestones.

## Versioning Scheme

Version numbers have the form `MAJOR.MINOR.PATCH`, with these rules (approved by the owner on 2026-12-31, replacing strict [Semantic Versioning](https://semver.org/spec/v2.0.0.html) `MINOR` and `MAJOR` rules):

- **First and second number** (`MAJOR.MINOR`): change only for a big step, such as the finished MVP (`1.0`), the full-bike model (`2.0`) or the terrain and braking work (`2.1`). The owner decides when.
- **Last number** (`PATCH`): every finished change to the app adds one, whether it is a fix, a small feature or a change in simulated behaviour. Its pull request bumps the version, and it gets a GitHub Release when the pull request merges.
- **No version** for changes to documents or tests alone. Their notes wait under **Unreleased** and move into the next version.
- **Experimental work** kept off `main` is released as pre-releases such as `2.3.0-alpha.N`, adding one to `N` for each finished change. The experimental models have been on `main`, switched off, since `2.2.0`.
  - Exception (owner, 2027-01-02): the physics overhaul on `feat/physics-overhaul-2.3` gets no alpha tags and stays unversioned until `v2.3.0`.

## Version History

On 2026-12-31 the history was split into finer versions. No commit was rewritten, so commit messages, old pull request branches and the `package.json` inside old commits still show the numbers in use at the time. The **Old number** column translates them. Audit reports and their file names also keep the old numbers.

Versions before `1.0.0`, and `-alpha` and `-beta` versions, are published as pre-releases. Releases are listed on [GitHub](https://github.com/Sp1kyB/suspension-simulator/releases).

| Version | What it adds | Commit | Old number |
| :--- | :--- | :--- | :--- |
| `v0.1.0` | Foundation and shared types | `98dee6f` | Number and commit unchanged. |
| `v0.1.1` | 29er and mullet setups, manufacturer tables | `f239c48` | New number. It was part of the old `0.2.0`. |
| `v0.1.2` | Rear linkage solver | `670a0b1` | New number. It was part of the old `0.2.0`. |
| `v0.1.3` | Air and coil springs, bottom-out control | `d362552` | New number. It was part of the old `0.2.0`. |
| `v0.1.4` | Damper, friction, bumpers, tyre | `9d6cf4b` | New number. It was part of the old `0.2.0`. |
| `v0.1.5` | Trail scenarios and summary figures | `369167c` | New number. It was part of the old `0.2.0`. |
| `v0.1.6` | Sag and the main solver | `6319562` | New number. It was part of the old `0.2.0`. |
| `v0.2.0` | Physics checks pass | `ad9f66d` | Same number and commit as before. It used to cover `0.1.1` to `0.1.6` as well. |
| `v0.2.1` | Physics runs in the background | `5ee3337` | New number. It was part of the old `0.3.0`. |
| `v0.2.2` | Playback and saved settings | `2e18352` | New number. It was part of the old `0.3.0`. |
| `v0.2.3` | Charts | `4beefc7` | New number. It was part of the old `0.3.0`. |
| `v0.3.0` | Dashboard and controls | `8b38ef7` | Same number and commit as before. It used to cover `0.2.1` to `0.2.3` as well. |
| `v0.3.1` | 3D fork and shocks | `0bef3a9` | New number. It was part of the old `0.4.0`. |
| `v0.4.0` | 3D full-bike view | `9a82da0` | Same number and commit as before. It used to cover `0.3.1` as well. |
| `v0.4.1` | Everything connected end to end | `8ddb070` | New number. It was part of the old `1.0.0`. |
| `v0.4.2` | Performance and tab-switching checks | `9a8090d` | New number. It was part of the old `1.0.0`. |
| `v1.0.0` | MVP release | `87cb54b` | Number and commit unchanged. It used to cover `0.4.1` and `0.4.2` as well. |
| `v1.0.1` | Audit fixes: charts and rig | `10f9e91` | New number. It was part of the old `1.0.1`. The name `1.0.1` now means this smaller step. |
| `v1.0.2` | Audit fixes: end stops and coil | `ae4f2ec` | New number. It was part of the old `1.0.1`. The name `1.0.2` used to mean the second audit wave. |
| `v1.0.3` | Audit fixes: springs, damping and trail | `cdb3e9f` | New number. It was part of the old `1.0.1`. |
| `v1.0.4` | Audit fixes: speed and live mode | `e2e2005` | New number. It was part of the old `1.0.1`. |
| `v1.0.5` | Audit fixes: inputs and baselines | `8d20a73` | New number. It was part of the old `1.0.1`. |
| `v1.0.6` | Audit fixes: layout and 3D | `ab77dd2` | New number. It was part of the old `1.0.1`. |
| `v1.0.7` | Audit fixes: stability and browser tests | `81d0e90` | This commit was released as the old `1.0.1`, which covered `1.0.1` to `1.0.7`. |
| `v1.0.8` | Audit fixes: live state and accessibility | `ede63e1` | New number. It was part of the old `1.0.2`. |
| `v1.0.9` | Audit fixes: camera and passive end | `8ca0fdd` | New number. It was part of the old `1.0.2`. |
| `v1.0.10` | Audit fixes: shaker, edges and tests | `d9d3235` | New number. It was part of the old `1.0.2`. |
| `v1.0.11` | Audit fixes: CI and documents | `3875bd7` | This commit was released as the old `1.0.2`, which covered `1.0.8` to `1.0.11`. |
| `v1.0.12` | Audit fixes: live performance and bundle | `e0ff963` | New number. It was part of the old `1.1.0`. |
| `v1.0.13` | Audit fixes: 3D detail, forces and lint | `afd7225` | This commit was released as the old `1.1.0`, which covered `1.0.12` and `1.0.13`. |
| `v1.0.14` | Test fix, Fox 38 name and licence | `566fe67` | Was the old `1.1.1`, which was released two commits later at `bebdd08`. |
| `v1.0.15` | Spring physics | `8243d9d` | Was the old `1.2.0`. |
| `v1.0.16` | GRIP2 clicks and Float X2 labels | `201d3f9` | Was the old `1.3.0`. |
| `v2.0.0-alpha.1` | Full-bike solver | `6abfeda` | Number and commit unchanged. A pre-release. |
| `v2.0.0-beta.1` | Full-bike solver in the app | `de1f9ef` | Number and commit unchanged. A pre-release. |
| `v2.0.0` | Full bike, rider and terrain floor | `e419cdc` | Number and commit unchanged. |
| `v2.1.0` | Wheels follow real step edges | `2b1f4f4` | New number. It was part of the old `2.1.0`. The name `2.1.0` now means this smaller step. |
| `v2.1.1` | Braking forces at the tyres | `16c6d01` | New number. It was part of the old `2.1.0`. The name `2.1.1` used to mean a documents-only release (agent rules), which now has no number of its own. |
| `v2.1.2` | Fork bushing friction | `223241d` | New number. It was part of the old `2.1.0`. |
| `v2.1.3` | Faster trail solving | `e51a183` | New number. It was part of the old `2.1.0`. |
| `v2.1.4` | Lighter rebound damping | `b6ffd9d` | New number. It was part of the planned `2.2.0`, which was never released. It also holds the documents-only changes of the old `2.1.1`. This commit still contains the experimental CAD models, switched off. |
| `v2.1.5` | Coil spring stays visible, experimental models off main | `2d806ca` (PR #137) | New number. It is the rest of the planned `2.2.0`, which was never released. |
| `v2.2.0-alpha.1` | CAD fork and shocks (experimental) | `b73c1ef` | Number and commit unchanged. A pre-release, later moved off `main`. |
| `v2.2.0-alpha.2` | Capra model (experimental) | `c0d053c` | Was `2.2.1-alpha.1`, which was never released. |
| `v2.2.0-alpha.3` | CAD fork and shocks fitted to the Capra (experimental) | `0c54d7a` | New number. This step had no version before. |
| `v2.2.0-alpha.4` | Horst-link bike model (experimental) | `9ba6355` | New number. This step had no version before. |
| `v2.2.0` | Experimental models on `main`, switched off | `1307fb8` (PR #140) | The owner chose this number. |
| `v2.2.1` | Rebound and coil bottom-out retune, generic linkage name, reliable browser tests | `dac8707` (PR #144) | New number. |
| `v2.2.2` | Grid floor, realistic ground, sag O-rings, lower saddle and Capra fixes | `96421b8` (PR #143) | New number. |
| `v2.2.3` | Square ground mesh in the Full Bike view | `1de6c8b` (PR #147) | New number. |
| `v2.2.4` | Grid cells grow with speed so the floor no longer shimmers | `a774431` (PR #153) *(note: git tag `v2.2.4` was placed on `76863d6`, PR #154 `test(T-21)`, and left immutable by owner decision 2027-01-01)* | New number. |
| `v2.2.5` | Pedals on the Horst bike | `89be43d` (PR #156) | New number. |
| `v2.2.6` | Live modes stay responsive on slow machines | `54f85e5` (PR #149) | New number. |

Two versions, `0.4.2` and `1.0.7`, contain only tests and documents. They keep a number because they close a milestone step and an audit wave in the history that was split. New changes of that kind get no number.

`package.json` matches the tag only from `v2.1.5` on, apart from a few earlier commits.

## Changelog Rules

- Every pull request adds its own notes to [CHANGELOG.md](../CHANGELOG.md), and repeats them under **Changelog** in its description ([template](../.github/pull_request_template.md)). App changes go under the new version's heading; documents and tests alone go under **Unreleased**.
- Each version in the changelog links the pull requests it contains.
- Every commit on `main` has a row in the commit log of its version in [CHANGELOG.md](../CHANGELOG.md), with its size and what it did.
- A commit cannot list its own SHA, so the last commits of a pull request, and its merge commit, are added by the next pull request.
- Issue references link to [GitHub Issues](https://github.com/Sp1kyB/suspension-simulator/issues).

## How to Release

1. In the pull request that changes the app, bump the last number without creating a tag:
   ```bash
   npm version 2.2.1 --no-git-tag-version
   ```
2. In the same pull request, move the **Unreleased** notes in [CHANGELOG.md](../CHANGELOG.md) under the new version, add its link at the bottom of the file, and add a row to the table above.
3. Check that `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` and `npm run test:e2e` pass, then merge.
4. On GitHub, open **Releases → Draft a new release**. Enter the new version (e.g. `v2.2.1`) as the tag and choose the merge commit as the target. GitHub creates the tag when you publish, so do not push a tag on its own.
5. Title it with the version number only (`v2.2.1`), paste the version's changelog section as the notes, and publish it as the latest release (or as a pre-release for `-alpha`).
