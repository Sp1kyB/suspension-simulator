# Real-World Telemetry Datasets & Provenance (`T-07`, Stage 1)

> **Purpose:** Authoritative provenance and licence record for the empirical ride-data benchmarks used by `scripts/telemetry-compare.mjs` (`T-28`) and [physics-overhaul.md](../plan/physics-overhaul.md).

## Datasets

| ID | Source | Licence / Permission | Channels & Hardware | Benchmark Figures Used | Known Limitations |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **S1** | [`sghctoma/sst`](https://github.com/sghctoma/sst) | MIT License | Fork + `65 mm` rear shock (enduro bike, real trail descents) | Fork travel `p95 = 57%`, `max = 86%`; Fork comp `p99.9 = 2,556–3,190 mm/s`; Fork reb `p95 = 651–730 mm/s`; Shock reb `p95 = 240–248 mm/s`; Shock comp `p99.9 = 1,053–1,170 mm/s` | Single rider/bike; rider weight, speed, spring rate, and click settings unrecorded. Only like-for-like rear shock dataset currently available. |
| **S2** | [`colinpate/magnetic-suspension-telemetry`](https://github.com/colinpate/magnetic-suspension-telemetry) | **Author permission granted** (confirmed by repo owner, 2027-01-01; raw CSVs not redistributed in-repo) | **Fork only** (magnetic travel sensor, trail/enduro descents) | Fork reb `p95 = 724–1,237 mm/s` | **Fork only** — cannot validate rear shock compression (`#114`) or rear rebound (`#113`). Rider setup and speed unrecorded. |

## Second Rear-Shock Dataset Search Status (`T-07`)

- Searched GitHub and Zenodo (`2026-12-31`, logged in [telemetry-review-v2.1.1.md](./telemetry-review-v2.1.1.md)): no second public enduro/DH `60–65 mm` rear-shock CSV dataset was found beyond S1 (`nathancrz/MTB-telemetry` is a `130 mm` trail bike).
- **Stage 1 & Stage 5 Resolution (`DEC-04`):** Live per-course probing (`scripts/telemetry-compare.mjs`) proved `POOLED TRAIL-3` Float X2 `p99.9` compression is `1,277 mm/s` (`+9%` above S1's `1,170 mm/s` upper bound / `+21%` above its `1,053 mm/s` lower bound), whereas `ALL-5` (`2,034 mm/s`) is driven purely by flat-landing drops (`bigDrop 2,207`, `mixedEnduro 1,951`). Accordingly, `#114` is reframed around per-course/sloped-landing metrics rather than waiting indefinitely for a second rear-shock CSV.
- **Measurement Caveats:** `scripts/telemetry-compare.mjs` reads unfiltered `500 Hz` slab shaft speeds, whereas S1 velocities are Savitzky-Golay differentiated (`51 ms` / `11 ms` windows). Reported bottom-out counts also reflect the known `500 Hz` slab-aliasing bug (`#166`) until Stage 2.5 computes full-rate bottom-out KPIs.

## How to Re-Run Baseline Comparison

```bash
node scripts/telemetry-compare.mjs
node scripts/telemetry-compare.mjs --json
```
