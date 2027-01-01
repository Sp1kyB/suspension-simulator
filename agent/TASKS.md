# Actions List — MTB Suspension Simulator

All remaining work that is **not a bug**: features, improvements, checks, research and decisions. Bugs live in [GitHub Issues](https://github.com/Sp1kyB/suspension-simulator/issues) and the [issue tracker](../docs/audits/ISSUE_TRACKER.md).

**How to use it** (full rule: [AGENTS.md](../AGENTS.md) §5):
1. Before building a feature, find its row here. If there is none, add one first.
2. Check the other agent's local file ([AGENTS.md](../AGENTS.md) §8), then mark it `[~]` with your branch name here and in your own local file.
3. When it is finished and verified, **delete the row** in the same pull request and record it in [CHANGELOG.md](../CHANGELOG.md).

Status: `[ ]` to do · `[~]` in progress · `[!]` waiting (see "Needs"). Priority `P1` highest. `T-` numbers are never reused. "Full suite" means `npm run typecheck && npm run lint && npm test && npm run build && npm run test:e2e`.

## Ready now

| ID | P | Task | Source | Verify gate | Model | Status |
| :--- | :---: | :--- | :--- | :--- | :--- | :---: |
| `T-06` | P3 | Add an X-ray / cutaway view toggle. The rigs already take a `cutaway` prop that nothing sets. | [product requirements](../docs/plan/Plan.md) | Full suite | Sonnet | `[ ]` |
| `T-07` | P3 | Commit the telemetry author's permitted data source for the comparison (the owner states they have permission, 2027-01-01; S2 is fork only), and find a second enduro or downhill rear shock dataset. Part of the [physics overhaul](../docs/plan/physics-overhaul.md). Helps [#114](https://github.com/Sp1kyB/suspension-simulator/issues/114). | [telemetry review](../docs/audits/telemetry-review-v2.1.1.md) fix plan, phase 1 | Second dataset found / S2 permission | Opus | `[ ]` |
| `T-21` | P3 | Add a range check on square-edge shaft speeds alongside the pinned values (owner: keep one, 2027-01-01). | [#92](https://github.com/Sp1kyB/suspension-simulator/issues/92) follow-up | Full suite | Sonnet | `[ ]` |

## Contract changes (`src/types/**`, signed off 2027-01-01)

Make the type changes in one pull request with no behaviour change. Details: [physics overhaul](../docs/plan/physics-overhaul.md#approved-contract-changes).

| ID | P | Task | Source | Needs | Verify gate | Model | Status |
| :--- | :---: | :--- | :--- | :--- | :--- | :--- | :---: |
| `T-09` | P2 | More terrain: 3D bumps, rocks, more preset trail runs and jump lines. | [#134](https://github.com/Sp1kyB/suspension-simulator/issues/134) | Signed off 2027-01-01 | Full suite | Opus | `[ ]` |
| `T-10` | P3 | Model wheel rotation so the simulator can show wheelspin. | [#125](https://github.com/Sp1kyB/suspension-simulator/issues/125) | Signed off 2027-01-01. Follows the [physics overhaul](../docs/plan/physics-overhaul.md), after the owner has read it | Full suite | Opus | `[!]` |
| `T-11` | P3 | Physics for other wheel sizes (for example 27.5 front and rear). Shares wheel inertia with `T-10`. | [#131](https://github.com/Sp1kyB/suspension-simulator/issues/131) | Signed off 2027-01-01. Follows the [physics overhaul](../docs/plan/physics-overhaul.md), after the owner has read it | Full suite | Opus | `[!]` |
| `T-12` | P3 | RockShox climb lever (open / threshold) on the coil shock. | [product requirements](../docs/plan/Plan.md) | Signed off 2027-01-01. Follows the [physics overhaul](../docs/plan/physics-overhaul.md), after the owner has read it | Full suite | Opus | `[!]` |
| `T-13` | P3 | Use the branded SI unit types declared in `suspension.ts`, or remove them. | [#82](https://github.com/Sp1kyB/suspension-simulator/issues/82) (ISS-073) | Signed off 2027-01-01. Proposed: remove the unused types | Full suite | Sonnet | `[ ]` |
| `M7-03` | P3 | `[4-Bar Horst \| 6-Bar Enduro]` linkage toggle with a 6-bar solver, ending in Gate 5. | [hybrid CAD plan](../docs/plan/hybrid-cad-rigs-and-linkage.md) | Signed off 2027-01-01 | Full suite, Gate 5 | Opus | `[ ]` |

## Waiting on the owner, their computer or outside data

| ID | P | Task | Source | Needs | Status |
| :--- | :---: | :--- | :--- | :--- | :---: |
| `T-14` | P2 | Keep the GitHub Actions checks on and fast. Parallel jobs and the Playwright cache are done (`75af837`); the e2e job is still red. | ISS-056 | [#135](https://github.com/Sp1kyB/suspension-simulator/issues/135) fixed (e2e green on CI and `main`), then the owner's go-ahead | `[!]` |
| `T-17` | P3 | Get a dyno sheet for each damper and one logged descent with fork and shock sensors, to replace estimated damping, HBO, air volume, friction and rider values. Would unblock [#103](https://github.com/Sp1kyB/suspension-simulator/issues/103), [#104](https://github.com/Sp1kyB/suspension-simulator/issues/104) and [#114](https://github.com/Sp1kyB/suspension-simulator/issues/114). | [physics review](../docs/audits/physics-review-v1.1.0.md), [physics overhaul](../docs/plan/physics-overhaul.md) | Real measurements | `[!]` |

## Experimental bike models (behind switches, off by default)

The experimental models are on `main` since `2.2.0`, each behind a switch that is off by default. Their bugs are [#124](https://github.com/Sp1kyB/suspension-simulator/issues/124), [#130](https://github.com/Sp1kyB/suspension-simulator/issues/130) and [#136](https://github.com/Sp1kyB/suspension-simulator/issues/136).

| ID | P | Task | Source | Needs | Status |
| :--- | :---: | :--- | :--- | :--- | :---: |
| `T-20` | P3 | Fine-tune the 3D bike model. | [#126](https://github.com/Sp1kyB/suspension-simulator/issues/126) | Owner's list of changes | `[!]` |
| `T-24` | P3 | Check the Capra model's dials and preload by eye. | Project threads (CAD work) | Nothing | `[ ]` |
| `T-25` | P3 | Horst bike model: add pedals and run the skipped licence check. | Project threads (CAD work) | Nothing | `[ ]` |

## Finished work

Milestones 1 to 6, `M7-01` and `M7-04` to `M7-06` are done. See [CHANGELOG.md](../CHANGELOG.md) for what shipped. The old task tables, with commit SHAs and verify commands, are in this file's git history (`git log -p -- agent/TASKS.md`).
