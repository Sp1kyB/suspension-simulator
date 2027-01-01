# Audits

Every audit of the simulator, newest first. Findings are tracked in [GitHub Issues](https://github.com/Sp1kyB/suspension-simulator/issues?q=label%3Aaudit); these pages are records and their statuses are not updated.

| Audit | Version | Contents |
| :--- | :--- | :--- |
| Physics, maths & data provenance review | `v2.2.6` | [Report](./physics-review-v2.2.6.md) · [#158](https://github.com/Sp1kyB/suspension-simulator/issues/158)–[#169](https://github.com/Sp1kyB/suspension-simulator/issues/169) · [#91](https://github.com/Sp1kyB/suspension-simulator/issues/91) · [#103](https://github.com/Sp1kyB/suspension-simulator/issues/103) · [#114](https://github.com/Sp1kyB/suspension-simulator/issues/114) |
| Real ride data review | `v2.1.3` | [Report, sources and fix plan](./telemetry-review-v2.1.1.md) · [#112](https://github.com/Sp1kyB/suspension-simulator/issues/112) · [#113](https://github.com/Sp1kyB/suspension-simulator/issues/113) · [#114](https://github.com/Sp1kyB/suspension-simulator/issues/114) |
| Physics and maths review *(superseded)* | `v1.0.13` | [Archived report](../archive/physics-review-v1.1.0.md) · [check scripts](./physics-review-scripts/README.md) · [open `physics` issues](https://github.com/Sp1kyB/suspension-simulator/issues?q=is%3Aopen+label%3Aphysics) |
| Code, UI and physics audit | `v1.0.0` | [Raw Claude report](../archive/Claude-issue-tracker.md) · [raw Antigravity report](../archive/antigravity-v1.0.0-audit.md) · [unified triage & strategy](../archive/v1.0.0-triage-and-strategy.md) · [GitHub issue index (75 findings)](./ISSUE_TRACKER.md) · [screenshots](../archive/v1.0.0-evidence/) |

The raw `v1.0.0` reports, the triage and the screenshots are finished records and are archived in [docs/archive/](../archive/README.md). The findings themselves are tracked in [ISSUE_TRACKER.md](./ISSUE_TRACKER.md) and GitHub Issues.

The `ISS` numbers in the raw `v1.0.0` reports and screenshots are each report's own. They do not match the audit IDs in the index or in GitHub Issues.

Version numbers were split on 2026-12-31. The table above uses the new numbers; the reports and their file names keep the numbers in use when they were written (see the [versioning table](../VERSIONING.md#version-history)).

Put new audits in this folder, add a row above, and open one GitHub issue per finding with the `audit` label.
