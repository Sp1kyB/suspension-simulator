/**
 * Stage 1 Repeatable Telemetry Comparison Harness (T-28, physics-overhaul.md)
 *
 * Runs the live FullBikeSolver across all 4 damper pairs (75 kg, 7.5 m/s, 29er)
 * and reports per-course, TRAIL-3 (brakingBumps + squareEdgeHits + bermsGOuts),
 * ALL-5 and ALL-8 (ALL-5 plus the T-09 courses) pooled distributions against S1 (sghctoma/sst) and permitted S2
 * (colinpate/magnetic-suspension-telemetry, fork-only) ride-data benchmarks.
 *
 * Usage:
 *   node scripts/telemetry-compare.mjs
 *   node scripts/telemetry-compare.mjs --json
 */
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { buildSync } from 'esbuild';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');

const JSON_MODE = process.argv.includes('--json');

// Reference bands from docs/audits/telemetry-review-v2.1.1.md & telemetry-datasets.md
const REFERENCE_BENCHMARKS = {
  S1_fork: { travelP95_pct: 57, travelMax_pct: 86, rebP95_mmps: [651, 730], compP999_mmps: [2556, 3190] },
  S2_fork: { rebP95_mmps: [724, 1237] },
  S1_shock: { rebP95_mmps: [240, 248], compP999_mmps: [1053, 1170] },
};

const ENTRY_TS = `
import { SUSPENSION_MODELS, getDefaultTuningForPlatform } from ${JSON.stringify(path.join(REPO_ROOT, 'src/data/models.ts'))};
import { runFullBikeTrailSimulation } from ${JSON.stringify(path.join(REPO_ROOT, 'src/physics/solvers/index.ts'))};

export function runAll() {
  const scenarios = ['brakingBumps', 'squareEdgeHits', 'bigDrop', 'bermsGOuts', 'mixedEnduro'];
  // T-09 courses: ridden and listed, but kept out of ALL-5 so it stays comparable with older rows
  const terrainExpansion = ['rockGarden', 'slopedDrop', 'jumpLine'];
  const trail3 = new Set(['brakingBumps', 'squareEdgeHits', 'bermsGOuts']);
  const pairs = [
    { label: 'fox38/gripX2 + floatX2', frontVariant: 'gripX2', rearId: 'floatX2' },
    { label: 'fox38/gripX2 + superDeluxeCoil', frontVariant: 'gripX2', rearId: 'superDeluxeCoil' },
    { label: 'fox38/grip2 + floatX2', frontVariant: 'grip2', rearId: 'floatX2' },
    { label: 'fox38/grip2 + superDeluxeCoil', frontVariant: 'grip2', rearId: 'superDeluxeCoil' },
  ];

  const pct = (arr, p) => {
    if (arr.length === 0) return 0;
    const s = [...arr].sort((a, b) => a - b);
    const idx = Math.min(s.length - 1, Math.max(0, Math.floor((p / 100) * (s.length - 1))));
    return s[idx];
  };

  const summarize = (fTrav, fComp, fReb, rTrav, rComp, rReb, fBo, rBo) => ({
    forkTravelP95: Number(pct(fTrav, 95).toFixed(1)),
    forkTravelMax: Number(Math.max(0, ...fTrav).toFixed(1)),
    forkCompP95: Math.round(pct(fComp, 95)),
    forkCompP999: Math.round(pct(fComp, 99.9)),
    forkRebP95: Math.round(pct(fReb, 95)),
    forkRebP999: Math.round(pct(fReb, 99.9)),
    shockTravelP95: Number(pct(rTrav, 95).toFixed(1)),
    shockTravelMax: Number(Math.max(0, ...rTrav).toFixed(1)),
    shockCompP95: Math.round(pct(rComp, 95)),
    shockCompP999: Math.round(pct(rComp, 99.9)),
    shockRebP95: Math.round(pct(rReb, 95)),
    shockRebP999: Math.round(pct(rReb, 99.9)),
    frontBottomOuts: fBo,
    rearBottomOuts: rBo,
  });

  const results = [];
  for (const pair of pairs) {
    const fDamper = SUSPENSION_MODELS.fox38.dampers[pair.frontVariant];
    const front = {
      ...getDefaultTuningForPlatform('fox38'),
      damperVariantId: pair.frontVariant,
      lscClicksOut: fDamper.lsc.defaultClicksOut,
      hscClicksOut: fDamper.hsc.defaultClicksOut,
      lsrClicksOut: fDamper.lsr.defaultClicksOut,
      hsrClicksOut: fDamper.hsr.defaultClicksOut,
      wheelSetup: '29er',
    };
    const rear = {
      ...getDefaultTuningForPlatform(pair.rearId),
      wheelSetup: '29er',
    };

    const all = { fT: [], fC: [], fR: [], rT: [], rC: [], rR: [], fBo: 0, rBo: 0 };
    const t3 = { fT: [], fC: [], fR: [], rT: [], rC: [], rR: [], fBo: 0, rBo: 0 };
    const perCourse = {};
    let all5;

    for (const sc of [...scenarios, ...terrainExpansion]) {
      if (sc === terrainExpansion[0]) {
        all5 = summarize(all.fT, all.fC, all.fR, all.rT, all.rC, all.rR, all.fBo, all.rBo);
      }
      const res = runFullBikeTrailSimulation({ front, rear }, { scenarioId: sc, riderSpeed_mps: 7.5 });
      const fs = res.ends.front.slab;
      const rs = res.ends.rear.slab;
      const cur = { fT: [], fC: [], fR: [], rT: [], rC: [], rR: [] };

      for (let i = 0; i < fs.sampleCount; i++) {
        const ft = (fs.stroke_m[i] / 0.17) * 100;
        const fv = fs.shaftVel_mps[i] * 1000;
        cur.fT.push(ft);
        all.fT.push(ft);
        if (fv > 20) { cur.fC.push(fv); all.fC.push(fv); }
        else if (fv < -20) { cur.fR.push(-fv); all.fR.push(-fv); }

        const rt = (rs.stroke_m[i] / 0.065) * 100;
        const rv = rs.shaftVel_mps[i] * 1000;
        cur.rT.push(rt);
        all.rT.push(rt);
        if (rv > 20) { cur.rC.push(rv); all.rC.push(rv); }
        else if (rv < -20) { cur.rR.push(-rv); all.rR.push(-rv); }

        if (trail3.has(sc)) {
          t3.fT.push(ft);
          if (fv > 20) t3.fC.push(fv);
          else if (fv < -20) t3.fR.push(-fv);
          t3.rT.push(rt);
          if (rv > 20) t3.rC.push(rv);
          else if (rv < -20) t3.rR.push(-rv);
        }
      }

      const fBo = res.ends.front.kpis.bottomOutCount;
      const rBo = res.ends.rear.kpis.bottomOutCount;
      all.fBo += fBo;
      all.rBo += rBo;
      if (trail3.has(sc)) {
        t3.fBo += fBo;
        t3.rBo += rBo;
      }
      perCourse[sc] = summarize(cur.fT, cur.fC, cur.fR, cur.rT, cur.rC, cur.rR, fBo, rBo);
    }

    results.push({
      label: pair.label,
      perCourse,
      trail3: summarize(t3.fT, t3.fC, t3.fR, t3.rT, t3.rC, t3.rR, t3.fBo, t3.rBo),
      all5,
      all8: summarize(all.fT, all.fC, all.fR, all.rT, all.rC, all.rR, all.fBo, all.rBo),
    });
  }
  return results;
}
`;

const workDir = mkdtempSync(path.join(tmpdir(), 'mtb-telemetry-compare-'));
try {
  const entryPath = path.join(workDir, 'entry.ts');
  const outPath = path.join(workDir, 'bundle.mjs');
  writeFileSync(entryPath, ENTRY_TS, 'utf8');

  buildSync({
    entryPoints: [entryPath],
    bundle: true,
    platform: 'node',
    format: 'esm',
    outfile: outPath,
    logLevel: 'silent',
  });

  const mod = await import(pathToFileURL(outPath).href);
  const results = mod.runAll();

  if (JSON_MODE) {
    console.log(JSON.stringify({ benchmarks: REFERENCE_BENCHMARKS, results }, null, 2));
  } else {
    console.log('=== Stage 1 Telemetry Comparison (75 kg, 7.5 m/s, 29er, stock dials) ===');
    console.log('Note: Simulator speeds are unfiltered 500 Hz slab samples (S1 uses Savitzky-Golay 51/11 ms); BO counts come from every integration step (#166).\n');
    console.log('Reference bands: S1 Fork trav p95=57%/max=86%, comp p99.9=2556–3190, reb p95=651–730 mm/s | S2 Fork reb p95=724–1237 mm/s | S1 Shock reb p95=240–248, comp p99.9=1053–1170 mm/s\n');

    console.log('--- Per-Course Breakdown: fox38/gripX2 + floatX2 ---');
    console.log('| Course | Fork p95/max (%) | Fork comp p95/p99.9 | Fork reb p95/p99.9 | Shock p95/max (%) | Shock comp p95/p99.9 | Shock reb p95/p99.9 | BO F/R |');
    console.log('| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |');
    const primary = results[0];
    for (const [sc, m] of Object.entries(primary.perCourse)) {
      console.log(
        `| ${sc} | ${m.forkTravelP95}% / ${m.forkTravelMax}% | ${m.forkCompP95} / ${m.forkCompP999} | ${m.forkRebP95} / ${m.forkRebP999} | ${m.shockTravelP95}% / ${m.shockTravelMax}% | ${m.shockCompP95} / ${m.shockCompP999} | ${m.shockRebP95} / ${m.shockRebP999} | ${m.frontBottomOuts}/${m.rearBottomOuts} |`,
      );
    }

    console.log('\n--- Pooled TRAIL-3 (brakingBumps + squareEdgeHits + bermsGOuts) vs ALL-5 and ALL-8 ---');
    console.log('| Setup | Window | Fork p95/max (%) | Fork reb p95 | Shock p95/max (%) | Shock comp p99.9 | Shock reb p95 |');
    console.log('| :--- | :---: | :---: | :---: | :---: | :---: | :---: |');
    for (const r of results) {
      for (const [tag, m] of [
        ['TRAIL-3', r.trail3],
        ['ALL-5', r.all5],
        ['ALL-8', r.all8],
      ]) {
        console.log(
          `| ${r.label} | ${tag} | ${m.forkTravelP95}% / ${m.forkTravelMax}% | ${m.forkRebP95} | ${m.shockTravelP95}% / ${m.shockTravelMax}% | ${m.shockCompP999} | ${m.shockRebP95} |`,
        );
      }
    }
  }
} finally {
  rmSync(workDir, { recursive: true, force: true });
}
