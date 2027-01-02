import {
  captureScene,
  expect,
  expectChartsDrawn,
  measureScriptCpuPerFrame,
  pixelDifference,
  readCommits,
  sampleDropStrokes,
  sampleText,
  settleCommits,
  test,
  waitForFrames,
  waitForSolve,
} from './probe';
import type { Page } from '@playwright/test';

const PLAYBACK_FRAMES = 300;
const DYNO_BUDGET_FRAMES = 90;
const REALISTIC_BUDGET_FRAMES = 90;
const FRAME_BUDGET_MS = 4;

const PLATFORMS = ['Fox 38 (170 mm)', 'Float X2 (230×65)', 'Super Deluxe Coil'] as const;

const hudStroke = (page: Page) =>
  page.getByLabel('Live Viewport Telemetry').locator('.viewport-hud__row').nth(0);
const hudTyre = (page: Page) =>
  page.getByLabel('Live Viewport Telemetry').locator('.viewport-hud__row').nth(2);
const clock = (page: Page) => page.locator('.transport-time');

/** First number in a readout: "Live Stroke:12.3 mm (7.2%)" -> 12.3, "4.10/9.2s" -> 4.1. */
function firstNumber(text: string): number {
  const match = text.match(/-?\d+(\.\d+)?/);
  expect(match, `number in "${text}"`).not.toBeNull();
  return Number(match![0]);
}

async function readNumber(locator: ReturnType<typeof clock>): Promise<number> {
  return firstNumber((await locator.textContent()) ?? '');
}

async function readDuration(page: Page): Promise<number> {
  return Number(((await clock(page).textContent()) ?? '').match(/\/([\d.]+)s/)![1]);
}

function range(values: readonly number[]): number {
  return Math.max(...values) - Math.min(...values);
}

/** Runs `action` and requires that neither React DOM nor the R3F reconciler commits during it. */
async function expectNoCommits(page: Page, action: () => Promise<void>): Promise<void> {
  const before = await settleCommits(page);
  await action();
  expect(await readCommits(page)).toEqual(before);
}

async function expectFrameInBudget(
  page: Page,
  label: string,
  frames = PLAYBACK_FRAMES,
): Promise<void> {
  const scriptCpu_ms = await measureScriptCpuPerFrame(page, frames, label);
  expect(scriptCpu_ms).toBeGreaterThan(0);
  expect(scriptCpu_ms).toBeLessThan(FRAME_BUDGET_MS);
}

test('loads with a real worker, three drawn charts and a rendered 3D scene', async ({ app }) => {
  expect(app.workers()).toHaveLength(1);
  expect(app.workers()[0]!.url()).toContain('physics.worker');
  await expectChartsDrawn(app, 'after load');

  // The probe is only meaningful if both React renderers report to it
  const commits = await settleCommits(app);
  expect(commits['react-dom']).toBeGreaterThan(0);
  expect(commits['@react-three/fiber']).toBeGreaterThan(0);

  await app.getByRole('button', { name: 'Pause' }).click();
  const fullBike = await captureScene(app);
  expect(await pixelDifference(app, fullBike)).toBeGreaterThan(0.03);

  await app.getByRole('button', { name: 'Isolated' }).click();
  await settleCommits(app);
  await waitForFrames(app, 5);
  const isolated = await captureScene(app);
  expect(await pixelDifference(app, isolated)).toBeGreaterThan(0.03);
  expect(await pixelDifference(app, fullBike, isolated)).toBeGreaterThan(0.03);
});

test('Trail Run playback: zero React commits and an in-budget frame', async ({ app }) => {
  const strokes: string[] = [];
  await expectNoCommits(app, async () => {
    // Sample stroke over the same 300 frames being budgeted (clears the ~2 s flat loop start)
    const [, sampled] = await Promise.all([
      expectFrameInBudget(app, 'Trail Run', PLAYBACK_FRAMES),
      sampleText(hudStroke(app), PLAYBACK_FRAMES),
    ]);
    strokes.push(...sampled);
  });

  // The frames above really were playback, not a frozen page
  expect(range(strokes.map(firstNumber))).toBeGreaterThan(1);

  // Control: a user action must be seen by the same counter
  const before = await readCommits(app);
  await app.getByRole('button', { name: 'Pause' }).click();
  expect((await settleCommits(app))['react-dom']).toBeGreaterThan(before['react-dom']!);
});

test('scrubbing moves the playhead, the readouts and the 3D pose without commits', async ({
  app,
}) => {
  await app.getByRole('button', { name: 'Pause' }).click();
  const duration = await readDuration(app);
  const plot = (await app
    .getByLabel('Travel and Terrain Trace Chart')
    .locator('.u-over')
    .boundingBox())!;
  const at = (fraction: number) => [plot.x + plot.width * fraction, plot.y + plot.height / 2] as const;

  const strokes: number[] = [];
  const scenes: string[] = [];
  await expectNoCommits(app, async () => {
    await app.mouse.move(...at(0.1));
    await app.mouse.down();
    for (const fraction of [0.2, 0.45, 0.7, 0.93]) {
      await app.mouse.move(...at(fraction), { steps: 4 });
      await waitForFrames(app, 3);
      expect(Math.abs((await readNumber(clock(app))) - fraction * duration)).toBeLessThan(
        duration * 0.01,
      );
      strokes.push(await readNumber(hudStroke(app)));
      scenes.push(await captureScene(app));
    }
    await app.mouse.up();
  });
  expect(range(strokes)).toBeGreaterThan(1);
  const changes = await Promise.all(scenes.slice(1).map((s) => pixelDifference(app, scenes[0]!, s)));
  expect(Math.max(...changes)).toBeGreaterThan(0.001);

  // Released and still paused: the playhead stays where it was dropped
  const dropped = await clock(app).textContent();
  await waitForFrames(app, 10);
  expect(await clock(app).textContent()).toBe(dropped);
});

test('dragging the timeline slider holds playback and resumes it on release', async ({ app }) => {
  const slider = app.getByLabel('Timeline Scrubber');
  const box = (await slider.boundingBox())!;
  const y = box.y + box.height / 2;
  const duration = await readDuration(app);

  await app.mouse.move(box.x + box.width * 0.2, y);
  await app.mouse.down();
  await app.mouse.move(box.x + box.width * 0.5, y, { steps: 5 });
  await waitForFrames(app, 5);
  await expect(app.getByRole('button', { name: 'Play', exact: true })).toBeVisible();
  const held = await readNumber(clock(app));
  expect(Math.abs(held - duration / 2)).toBeLessThan(duration * 0.03);
  await waitForFrames(app, 10);
  expect(await readNumber(clock(app))).toBe(held);

  await app.mouse.up();
  await expect(app.getByRole('button', { name: 'Pause' })).toBeVisible();
  await expect.poll(() => readNumber(clock(app))).toBeGreaterThan(held);
});

test('switching model, damper and wheels keeps all charts drawn and the 3D scene in step', async ({
  app,
}) => {
  await app.getByRole('button', { name: 'Isolated' }).click();
  const scenes: string[] = [];
  for (const name of [...PLATFORMS.slice(1), PLATFORMS[0]]) {
    await app.getByRole('tab', { name }).click();
    await expect(app.getByRole('tab', { name })).toHaveAttribute('aria-selected', 'true');
    await waitForSolve(app);
    await expectChartsDrawn(app, `on ${name}`);
    await settleCommits(app);
    await waitForFrames(app, 5);
    scenes.push(await captureScene(app));
    expect(await pixelDifference(app, scenes.at(-1)!), `${name} is visible`).toBeGreaterThan(0.03);
  }
  expect(await pixelDifference(app, scenes[0]!, scenes[1]!)).toBeGreaterThan(0.01);
  expect(await pixelDifference(app, scenes[1]!, scenes[2]!)).toBeGreaterThan(0.01);

  await app.getByRole('button', { name: 'GRIP2 (2021–2024)' }).click();
  await waitForSolve(app);
  await expectChartsDrawn(app, 'on GRIP2');
  await app.getByRole('button', { name: 'Mullet' }).click();
  await waitForSolve(app);
  await expectChartsDrawn(app, 'on the mullet');
});

test('a dial change re-solves the run in the worker', async ({ app }) => {
  const peak = app.locator('.kpi-card', { hasText: 'Peak Travel' }).locator('.kpi-card__value');
  const before = await peak.textContent();
  await app.locator('.control-row', { hasText: 'Air Pressure' }).getByRole('slider').fill('60');
  await expect(peak).not.toHaveText(before!);
  await waitForSolve(app);
  await expectChartsDrawn(app, 'after a dial change');
});

test('Live Drop: flies, lands, repeats on demand and streams without commits', async ({ app }) => {
  await app.getByRole('button', { name: 'Live Dyno / Drop' }).click();
  await expect(hudTyre(app)).toContainText('IN CONTACT');
  await expectChartsDrawn(app, 'in Live Drop');

  await expectNoCommits(app, async () => {
    const landed = await readNumber(hudStroke(app));
    await app.getByRole('button', { name: 'Drop Now' }).click();
    await expect(hudTyre(app)).toContainText('AIRBORNE');
    const strokes = (await sampleDropStrokes(app, landed + 20, 90)).map(firstNumber);
    expect(Math.max(...strokes)).toBeGreaterThan(landed + 20);
    await expect(hudTyre(app)).toContainText('IN CONTACT');
  });
});

test('Live Dyno: oscillates without commits and in budget, pauses, resumes and survives model switches', async ({
  app,
}) => {
  // Samples ~220 frames (down from ~750); CI's software WebGL draws the dyno at 90-120 ms each
  test.setTimeout(180_000);
  await app.getByRole('button', { name: 'Live Dyno / Drop' }).click();
  await app.getByRole('button', { name: 'Dyno Shaker (1:1)' }).click();
  await expect(hudTyre(app)).toContainText('DYNO 1:1 ACTUATOR');

  await expectNoCommits(app, async () => {
    // Default shaker amplitude is 15 mm, so a full cycle spans 30 mm
    const [, sampled] = await Promise.all([
      expectFrameInBudget(app, 'Live Dyno', DYNO_BUDGET_FRAMES),
      sampleText(hudStroke(app), DYNO_BUDGET_FRAMES),
    ]);
    const strokes = sampled.map(firstNumber);
    expect(range(strokes)).toBeGreaterThan(25);
    expect(range(strokes)).toBeLessThanOrEqual(30.1);
  });

  await app.getByRole('button', { name: 'Pause Shaker' }).click();
  await settleCommits(app);
  expect(new Set(await sampleText(hudStroke(app), 20)).size).toBe(1);

  await app.getByRole('button', { name: 'Run Shaker' }).click();
  for (const name of [...PLATFORMS.slice(1), PLATFORMS[0]]) {
    const tab = app.getByRole('tab', { name });
    await tab.click();
    await expect(tab).toHaveAttribute('aria-selected', 'true');
    await settleCommits(app);
    await waitForFrames(app, 2);
    await expectChartsDrawn(app, `on the dyno with ${name}`);
    expect(range((await sampleText(hudStroke(app), 25)).map(firstNumber))).toBeGreaterThan(5);
  }

  await app.getByRole('button', { name: 'Trail Run' }).click();
  await waitForSolve(app);
  await expectChartsDrawn(app, 'back in Trail Run');
});

const REALISTIC = 'Realistic models (experimental)';
const isCadRequest = (url: string) => /\/(models|draco)\//.test(new URL(url).pathname);

test('Realistic models: off downloads no CAD, on swaps the models and nothing else', async ({
  app,
}) => {
  const toggle = app.getByRole('button', { name: REALISTIC });
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');

  // Off: every platform, on the full bike and isolated, without a single CAD request
  await app.getByRole('button', { name: 'Isolated' }).click();
  for (const name of [...PLATFORMS.slice(1), PLATFORMS[0]]) {
    await app.getByRole('tab', { name }).click();
    await waitForSolve(app);
  }
  await app.getByRole('button', { name: 'Pause' }).click();
  await settleCommits(app);
  const loaded = await app.evaluate(() =>
    performance.getEntriesByType('resource').map((entry) => entry.name),
  );
  expect(loaded.length).toBeGreaterThan(0);
  expect(loaded.filter(isCadRequest)).toEqual([]);

  const kpis = app.getByLabel('Diagnostic KPI Telemetry');
  const readouts = async () => [
    await clock(app).textContent(),
    await hudStroke(app).textContent(),
    await kpis.textContent(),
  ];
  const before = await readouts();
  await waitForFrames(app, 5);
  const off = await captureScene(app);

  // On: all three models arrive and the paused run stays exactly where it was
  const models = ['fox-fork', 'float-x2', 'super-deluxe-coil'].map((name) =>
    app.waitForResponse((r) => r.url().endsWith(`/models/${name}.glb`) && r.ok()),
  );
  await toggle.click();
  await Promise.all(models);
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await settleCommits(app);
  await waitForFrames(app, 5);
  expect(await pixelDifference(app, off, await captureScene(app))).toBeGreaterThan(0.03);
  expect(await readouts()).toEqual(before);

  // Off again: the picture returns, except that the renderer rounds the canvas size differently
  // after its first off-screen pass, which moves edges by up to a pixel (about 0.5% of the area)
  await toggle.click();
  await settleCommits(app);
  await waitForFrames(app, 5);
  expect(await pixelDifference(app, off, await captureScene(app))).toBeLessThan(0.01);
  expect(await readouts()).toEqual(before);
});

test('Realistic models: playback has zero React commits and an in-budget frame', async ({ app }) => {
  const models = ['fox-fork', 'float-x2'].map((name) =>
    app.waitForResponse((r) => r.url().endsWith(`/models/${name}.glb`) && r.ok()),
  );
  await app.getByRole('button', { name: REALISTIC }).click();
  await Promise.all(models);
  await settleCommits(app);
  await expectNoCommits(app, () =>
    expectFrameInBudget(app, 'Trail Run, realistic models', REALISTIC_BUDGET_FRAMES),
  );
});

test('Realistic models: the standard models stay when the CAD files cannot load', async ({
  page,
}) => {
  await page.route('**/models/*.glb', (route) => route.abort());
  await page.goto('/');
  await waitForSolve(page);
  await page.getByRole('button', { name: 'Isolated' }).click();
  await page.getByRole('button', { name: REALISTIC }).click();
  await expect(page.getByRole('button', { name: REALISTIC })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('alert')).toHaveCount(0);
  await page.getByRole('button', { name: 'Pause' }).click();
  await page.waitForTimeout(1000);
  expect(await pixelDifference(page, await captureScene(page))).toBeGreaterThan(0.03);
});

test('Capra model: on replaces the bike in Full Bike view, off brings it back', async ({ app }) => {
  const toggle = app.getByRole('button', { name: 'Capra model (experimental)' });
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await app.getByRole('button', { name: 'Pause' }).click();
  await settleCommits(app);
  await waitForFrames(app, 5);
  const off = await captureScene(app);

  const model = app.waitForResponse((r) => r.url().endsWith('/models/capra-mx-m.glb') && r.ok());
  await toggle.click();
  await model;
  await settleCommits(app);
  await waitForFrames(app, 5);
  await expect
    .poll(async () => pixelDifference(app, off, await captureScene(app)), {
      intervals: [500, 1000],
      // A slow runner needs over 15 s to draw the newly loaded bike; the pass limit is unchanged
      timeout: 60_000,
    })
    .toBeGreaterThan(0.03);

  await toggle.click();
  await settleCommits(app);
  await waitForFrames(app, 5);
  expect(await pixelDifference(app, off, await captureScene(app))).toBeLessThan(0.01);
});

test('Horst bike: on replaces the bike in Full Bike view, off brings it back', async ({ app }) => {
  const toggle = app.getByRole('button', { name: 'Horst bike (experimental)' });
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await app.getByRole('button', { name: 'Pause' }).click();
  await settleCommits(app);
  await waitForFrames(app, 5);
  const off = await captureScene(app);

  const model = app.waitForResponse((r) => r.url().endsWith('/models/horst-bike.glb') && r.ok());
  await toggle.click();
  await model;
  await settleCommits(app);
  await waitForFrames(app, 5);
  await expect
    .poll(async () => pixelDifference(app, off, await captureScene(app)), {
      intervals: [500, 1000],
      // A slow runner needs over 15 s to draw the newly loaded bike; the pass limit is unchanged
      timeout: 60_000,
    })
    .toBeGreaterThan(0.03);

  await toggle.click();
  await settleCommits(app);
  await waitForFrames(app, 5);
  expect(await pixelDifference(app, off, await captureScene(app))).toBeLessThan(0.01);

  // A second switch-on must find every part again
  await toggle.click();
  await settleCommits(app);
  await waitForFrames(app, 5);
  await expect
    .poll(async () => pixelDifference(app, off, await captureScene(app)), {
      intervals: [500, 1000],
      // A slow runner needs over 15 s to draw the newly loaded bike; the pass limit is unchanged
      timeout: 60_000,
    })
    .toBeGreaterThan(0.03);
});

test('Realistic ground: off by default, on changes only the floor, in budget, off brings the grid back', async ({
  app,
}) => {
  const toggle = app.getByRole('button', { name: 'Realistic ground' });
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await app.getByRole('button', { name: 'Pause' }).click();
  await settleCommits(app);
  await waitForFrames(app, 5);
  const off = await captureScene(app);
  const readout = await hudStroke(app).textContent();

  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await settleCommits(app);
  await waitForFrames(app, 5);
  expect(await pixelDifference(app, off, await captureScene(app))).toBeGreaterThan(0.03);
  expect(await hudStroke(app).textContent()).toBe(readout);

  await app.getByRole('button', { name: 'Play', exact: true }).click();
  await settleCommits(app);
  await expectNoCommits(app, () => expectFrameInBudget(app, 'Trail Run, realistic ground'));
  await app.getByRole('button', { name: 'Pause' }).click();

  // Back on the same playhead, the grid floor returns
  const slider = app.getByLabel('Timeline Scrubber');
  await slider.fill('200');
  await settleCommits(app);
  await waitForFrames(app, 5);
  const textured = await captureScene(app);
  await toggle.click();
  await settleCommits(app);
  await waitForFrames(app, 5);
  expect(await pixelDifference(app, textured, await captureScene(app))).toBeGreaterThan(0.03);
  await toggle.click();
  await settleCommits(app);
  await waitForFrames(app, 5);
  expect(await pixelDifference(app, textured, await captureScene(app))).toBeLessThan(0.01);
});

test('New courses: Rock Garden, Sloped Drop and Jump Line re-solve, draw their ground and play without commits', async ({
  app,
}) => {
  const scenes: string[] = [];
  for (const [id, speed, time] of [
    ['rockGarden', '7.5', '250'],
    ['slopedDrop', '7.5', '130'],
    ['jumpLine', '7.5', '160'],
  ] as const) {
    await app.getByLabel('Trail Scenario').selectOption(id);
    await expect(app.getByLabel('Speed', { exact: true })).toHaveValue(speed);
    await waitForSolve(app);
    await expect.poll(() => readDuration(app)).toBe(8);
    await expectChartsDrawn(app, id);
    await expectNoCommits(app, () => waitForFrames(app, 60));

    await app.getByRole('button', { name: 'Pause' }).click();
    await app.getByLabel('Timeline Scrubber').fill(time);
    await settleCommits(app);
    await waitForFrames(app, 5);
    scenes.push(await captureScene(app));
    await app.getByRole('button', { name: 'Play', exact: true }).click();
  }
  // Each course puts different ground under the bike
  expect(await pixelDifference(app, scenes[0]!, scenes[1]!)).toBeGreaterThan(0.01);
  expect(await pixelDifference(app, scenes[1]!, scenes[2]!)).toBeGreaterThan(0.01);
});
