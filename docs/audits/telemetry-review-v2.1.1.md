# Real ride data review (`v2.1.1`)

Dated 2026-12-31, checked against `main` at `3957cd2`. Compares the simulator with measured mountain bike suspension data, lists every source found and gives a plan to close the gaps. No code, test or constant was changed.

## Findings

| ID | Issue | Priority | Finding | Confidence |
| :--- | :---: | :---: | :--- | :--- |
| PHY-11 | [#112](https://github.com/Sp1kyB/suspension-simulator/issues/112) | `P2` | Fork rebound speed is well below real | Fairly high (shows in both main datasets) |
| PHY-12 | [#113](https://github.com/Sp1kyB/suspension-simulator/issues/113) | `P3` | Rear shock rebound speed is below real | Moderate to low (one dataset) |
| PHY-13 | [#114](https://github.com/Sp1kyB/suspension-simulator/issues/114) | `P3` | Rear shock fastest compression is about twice real | Low to moderate (one dataset) |

The simulator also uses less travel than real rides (fork p95 38% against 57%). This is evidence for the open issue [#103](https://github.com/Sp1kyB/suspension-simulator/issues/103), not a new bug. [#104](https://github.com/Sp1kyB/suspension-simulator/issues/104) (coil bottom-out dial) cannot be tested with this data.

This is not a pass or fail test. The five courses are short and synthetic, and the real riders' speed, weight, springs and click settings are unknown.

## Sources

Statistics marked *computed* were calculated from the raw files. *Published* means quoted from a page read through an automated page reader, not checked against raw data.

| # | Source | What it holds | Licence | Use |
| :--- | :--- | :--- | :--- | :--- |
| S1 | [sghctoma/sst](https://github.com/sghctoma/sst), `test_utils/sample_sst/`, commit `985cd31` | Enduro rides, fork (180 mm) and shock (65 mm), 1000 Hz, six recordings, 911 s (558 s riding) | MIT | Best like-for-like set |
| S2 | [colinpate/magnetic-suspension-telemetry](https://github.com/colinpate/magnetic-suspension-telemetry), commit `e3101d6` | Trail to downhill, fork only (170 and 200 mm), encoder travel and two IMUs, 200 Hz, 42 recordings, about 5.1 h | None stated | Largest set. Ask the author before committing or redistributing any file |
| S3 | [Nathancrz/MTB-telemetry](https://github.com/Nathancrz/MTB-telemetry), commit `c9321d5` | 130 mm trail bike, both ends and accelerometer, about 125 Hz | None stated | Low weight: wrong bike class, rear travel computes to 120% of stroke |
| S4 | [BYB Tech article](https://bybtech.it/learn/compression-and-rebound-high-and-low-speed) | Published speed percentiles from two descents, partly as **wheel** speed | Vendor article, terms not checked | Rough cross-check only |
| S5 | [Vital MTB forum thread](https://www.vitalmtb.com/forums/hub/suspension-data-acquisition) | A tuner's figures: peak compression 2000 to 8000 mm/s (usually 3000 to 5000), peak rebound 1500 to 2500 front, 1000 to 1800 rear | Forum post, no data | Rough cross-check only |
| S6 | [Enduro MTB test of BYB Telemetry](https://enduro-mtb.com/en/byb-tech-telemetry-v3-pro-test/) | Dynamic sag 33.6% and 36.1% at two progression settings, no speeds | Magazine article | Not used |
| S7 | [Lesauvage thesis, 2020](https://www.doria.fi/bitstream/handle/10024/180630/lesauvage_jeremy.pdf?sequence=2&isAllowed=y) and [its repository](https://github.com/JeremyLesauvage/Thesis-A-Multi-Sensor-Approach-to-Optimise-Mountain-Bike-Suspension) | Fox 36 video tracking in small tests, two 394-row CSVs | None stated | Not useful for validation |

No data file or analysis script is committed here.

### S1 results (computed)

Sensor angles converted with the geometry in the repository's `notes.txt`. Speed is a Savitzky-Golay derivative over 51 ms (the repository's own window), with an 11 ms window in brackets to show filter sensitivity. Samples slower than 20 mm/s are excluded.

| | Fork (180 mm) | Shock (65 mm) |
| :--- | :--- | :--- |
| Travel p50 / p95 / max | 29% / 57% / 86% | 25% / 43% / 82% |
| Compression p50 / p95 / p99, mm/s | 115 / 776 (924) / 1528 | 55 / 317 (352) / 571 |
| Compression p99.9 / max, mm/s | 2556 (3190) / 3905 (5401) | 1053 (1170) / 1507 (1725) |
| Rebound p50 / p95 / p99, mm/s | 117 / 651 (730) / 979 | 65 / 240 (248) / 320 |
| Rebound p99.9, mm/s | 1318 (1414) | 393 (398) |

### S2 results (computed)

Encoder angle converted with the repository's geometry, 40 Hz low-pass, riding time only. Travel is good to about ±6% (some recordings read over 100%).

| Bike in the log | Riding | Travel p50 / p95 / max | Compression p95 / p99.9, mm/s | Rebound p95 / p99.9, mm/s |
| :--- | :--- | :--- | :--- | :--- |
| Stumpjumper, Fox 36 170 mm | 64 min | 28 / 50 / 97% | 1147 / 3325 | 771 / 1494 |
| Transition TR11, Boxxer 200 mm | 40 min | 25 / 47 / 101% | 1242 / 3770 | 865 / 1759 |
| Transition TR11 (2025 build) | 42 min | 31 / 59 / 106% | 1591 / 4814 | 1237 / 2382 |
| Rocky Mountain Slayer | 21 min | 17 / 36 / 84% | 1105 / 3303 | 872 / 1805 |
| Propain Tyee 6 (stroke unclear) | 27 min | not quoted | 1057 / 3326 | 724 / 1420 |

A 20 Hz low-pass lowers p95 speeds by about 10% or less and p99.9 by up to about 25%. Acceleration magnitude at 20 Hz, including gravity: upper pod p99 5 to 7 g and max 13 to 15 g; axle pod max 26 to 31 g.

## Comparison with the simulator

Simulator: `runFullBikeTrailSimulation`, stock Fox 38 GRIP X2 and Float X2, 75 kg, 7.5 m/s, all five courses pooled, 500 Hz, speeds above 20 mm/s.

| Quantity | Simulator | S1 enduro | S2 trail to downhill |
| :--- | :--- | :--- | :--- |
| Fork travel p95 / max | 38% / 67% | 57% / 86% | 36 to 59% / 84% to full |
| Shock travel p95 / max | 54% / 77% | 43% / 82% | no data |
| Fork compression p95, mm/s | 695 | 776 to 924 | 1057 to 1591 |
| Fork compression p99.9, mm/s | 2055 | 2556 to 3190 | 3303 to 4814 |
| Fork rebound p95 / p99.9, mm/s | **450** / 843 | 651 to 730 / 1318 to 1414 | 724 to 1237 / 1420 to 2382 |
| Shock compression p95, mm/s | 384 | 317 to 352 | no data |
| Shock compression p99.9, mm/s | **2042** | 1053 to 1170 | no data |
| Shock rebound p95 / p99.9, mm/s | **178** / 323 | 240 to 248 / 393 to 398 | no data |

With the coil shock: travel p95 59% and max 87%, compression p95 391 and p99.9 2088 mm/s, rebound p95 195 mm/s.

Against S4 on Mixed Enduro, simulated shaft p95 compression is 351%/s for the fork and 633%/s for the shock, below BYB's 568 and 741%/s (wheel figures, different course).

Acceleration is not comparable: the simulator's unfiltered frame figure excludes gravity (Big Drop up to 28 g, Braking Bumps up to 7 g) and is taken at a different point from the S2 sensors.

Earlier figures from this research were taken on `v2.0.0` (fork rebound 363 mm/s). `v2.1.0` changed terrain and fork friction, so the table above replaces them.

## Rebound experiments

Run in memory on a throwaway bundle of `3957cd2`. Nothing was committed.

Fork click settings (stock is LSR 7 of 16 and HSR 6 of 8 clicks out):

| Fork rebound setting | p95 rebound, mm/s |
| :--- | :--- |
| Stock | 450 |
| HSR fully open | 561 |
| LSR fully open | 633 |
| Both fully open | 754 |

Scaling every rebound damping coefficient (`lsrEnvelope` and `hsrEnvelope`, GRIP X2 and Float X2) at stock clicks:

| Scale | Fork rebound p95 | Fork compression p95 | Shock rebound p95 | Shock compression p95 |
| :--- | :--- | :--- | :--- | :--- |
| 1.0 | 450 | 695 | 178 | 384 |
| 0.8 | 549 | 740 | 218 | 417 |
| 0.7 | 605 | 768 | **244** | 437 |
| 0.6 | **671** | 779 | 273 | 457 |
| 0.5 | 747 | 807 | 309 | 481 |
| 0.4 | 837 | 805 | 350 | 512 |

So about **0.6 for the fork** and **0.7 for the Float X2** reach the S1 range. The fork change also lifts compression p95 into that range. The shock change moves compression p95 further above it (437 against 317 to 352). The GRIP2 damper, the coil shock and the test suite were not run with scaled values.

The likely cause is that the rebound coefficients, all `[CALIBRATED ESTIMATE]`, are too high: [implementation_plan.md](../plan/implementation_plan.md) gives the GRIP X2 a rebound damping ratio of 1.11, above critical. A 0.6 scale puts it near 0.67. Gentle courses may also explain part of the gap.

## Fix plan

Each phase is one pull request. Behaviour changes are a `MINOR` release under [VERSIONING.md](../VERSIONING.md).

1. **Firm up the target (no code).**
   - Ask the S2 author for permission to reuse the data.
   - Read [Zenodo 15882317](https://zenodo.org/records/15882317), an MTB bumpy-surface test not yet opened.
   - Look for downhill or enduro rear shock data, so PHY-12 and PHY-13 rest on more than S1.
2. **Retune rebound (PHY-11, PHY-12).**
   - Start at 0.6 for both Fox 38 dampers and 0.7 for the Float X2 in `src/data/models.ts`. Check the coil against the same target before choosing its value.
   - Keep the `[CALIBRATED ESTIMATE]` tags, record the evidence in `DECISIONS_AND_RISKS.md` and update Table C in `implementation_plan.md`.
   - Add a test that holds stock rebound p95 inside an agreed band.
   - Run the full suite. The LSR packing and overshoot golden tests, and the values pinned in `tests/physics/goldenFullBike.test.ts`, are the ones likely to move. Any changed limit needs the owner's approval, listed one by one.
3. **Investigate the shock compression tail (PHY-13).** Find which course events produce it, then check high-speed compression damping, the leverage curve ([#90](https://github.com/Sp1kyB/suspension-simulator/issues/90)) and the rear terrain input. Change nothing until a second dataset agrees.
4. **Travel use (#103).** After rebound is settled, repeat the travel comparison, then decide between calibrating the rider constants and making the courses harsher.
5. **Re-run this comparison** after each phase and record the new figures here.

## Re-check after `#138` split rebound retune (`T-03`, 2026-12-31)

Retuned with owner-approved Option A (`#138`) to eliminate post-landing top-out on `bigDrop` (`0 ms` on all 4 damper pairs, restoring full-integral GRIP2 pogo separation) while keeping rear `p95` rebound inside the S1 band `[240, 248] mm/s` and front `p95` in `[550, 620] mm/s`:

| Setup (75 kg, 7.5 m/s, 5 courses pooled) | Fork travel p95 / max | Fork comp p95 / p99.9 | Fork reb p95 / p99.9 | Shock travel p95 / max | Shock comp p95 / p99.9 | Shock reb p95 / p99.9 |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| `fox38/gripX2 + floatX2` | `38% / 67%` | `747 / 2056` | `560 / 933` | `54% / 76%` | `415 / 2035` | `242 / 479` |
| `fox38/gripX2 + superDeluxeCoil` | `38% / 66%` | `735 / 2084` | `554 / 868` | `58% / 87%` | `423 / 2081` | `246 / 461` |
| `fox38/grip2 + floatX2` | `38% / 68%` | `836 / 2226` | `589 / 941` | `54% / 77%` | `415 / 2042` | `243 / 480` |
| `fox38/grip2 + superDeluxeCoil` | `38% / 68%` | `830 / 2272` | `581 / 876` | `58% / 87%` | `423 / 2073` | `247 / 462` |

## Follow-up dataset search (`T-07`, `#114`, 2026-12-31)

- Searched GitHub and Zenodo for a second public enduro/downhill rear-shock CSV telemetry dataset beyond `sghctoma/sst` (`S1`).
- No second like-for-like dataset was found (`nathancrz/MTB-telemetry` remains the only other indexed repo with rear-shock CSVs, and is a 130 mm trail bike).
- Zenodo `15882317` returned no matching MTB suspension record via web search.
- `#114` stays `blocked` until a second rear-shock dataset is sourced or the S2 author grants permission to reuse/extend their data.

## Not found or not read

- No open dyno curves for GRIP2, GRIP X2, Float X2 or Super Deluxe Coil.
- No downhill data with a rear shock channel.
- Zenodo and Figshare APIs were blocked by the research environment. Kaggle, Mendeley Data and OSF were not searched directly.
- Could not be opened: a [California State University data acquisition project](https://scholarworks.calstate.edu/concern/projects/6m311w13h), a University of Central Lancashire downhill accelerometry manuscript and a CushCore data acquisition report.
- [Zenodo 20206846](https://zenodo.org/records/20206846) does not say it concerns bicycles, so it was ignored.
- Excluded as demo or synthetic: `porast1/suspension-telemetry` `Demo_Data.CSV`, `kczerwienka/MTB_telemetry` `test_telemetry.csv`. `giggiox/fork-telemetry` `exampleData.TXT` was not analysed.
