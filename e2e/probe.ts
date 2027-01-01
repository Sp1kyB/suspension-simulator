import { type Locator, type Page, test as base, expect } from '@playwright/test';

interface ProbeState {
  /** React commits per renderer (`react-dom`, `@react-three/fiber`). */
  readonly commits: Record<string, number>;
  /** Animation frames in which at least one callback ran. */
  frames: number;
  /** Wall time spent inside requestAnimationFrame callbacks [ms]. */
  rafWall_ms: number;
}

declare global {
  interface Window {
    __probe: ProbeState;
  }
}

/**
 * Runs before the app. React reports every commit to the DevTools hook in production builds too,
 * unlike <Profiler>, so the shipped bundle is measured as is.
 */
function installProbe(): void {
  const probe: ProbeState = { commits: {}, frames: 0, rafWall_ms: 0 };
  window.__probe = probe;

  const names = new Map<number, string>();
  Object.defineProperty(window, '__REACT_DEVTOOLS_GLOBAL_HOOK__', {
    value: {
      supportsFiber: true,
      renderers: new Map(),
      inject(renderer: { rendererPackageName?: string }) {
        const id = names.size + 1;
        const name = renderer.rendererPackageName ?? `renderer-${id}`;
        names.set(id, name);
        probe.commits[name] = 0;
        return id;
      },
      onCommitFiberRoot(id: number) {
        const name = names.get(id) ?? `renderer-${id}`;
        probe.commits[name] = (probe.commits[name] ?? 0) + 1;
      },
      onCommitFiberUnmount() {},
      onPostCommitFiberRoot() {},
    },
  });

  const nativeRaf = window.requestAnimationFrame.bind(window);
  let lastFrameTime = -1;
  window.requestAnimationFrame = (callback) =>
    nativeRaf((time) => {
      if (time !== lastFrameTime) {
        lastFrameTime = time;
        probe.frames += 1;
      }
      const start = performance.now();
      try {
        callback(time);
      } finally {
        probe.rafWall_ms += performance.now() - start;
      }
    });
}

/** `page` fixture that opens the built app and fails the test on any error it reports. */
export const test = base.extend<{ app: Page }>({
  app: async ({ page }, use) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        errors.push(`console: ${msg.text()} (${msg.location().url})`);
      }
    });
    await page.addInitScript(installProbe);
    await page.goto('/');
    await waitForSolve(page);

    await use(page);

    await expect(page.getByRole('alert')).toHaveCount(0);
    expect(errors).toEqual([]);
  },
});

export { expect };

/** Waits until the worker has answered the latest edit and its KPIs are on screen. */
export async function waitForSolve(page: Page): Promise<void> {
  await expect(page.getByText('Solving…')).toHaveCount(0);
  await expect(page.getByLabel('Diagnostic KPI Telemetry')).toContainText(/RK4 \d/);
}

export function readCommits(page: Page): Promise<Record<string, number>> {
  return page.evaluate(() => ({ ...window.__probe.commits }));
}

/** Waits for commits caused by the last user action to finish (none for 500 ms). */
export async function settleCommits(page: Page): Promise<Record<string, number>> {
  let previous = '';
  await expect
    .poll(
      async () => {
        const now = JSON.stringify(await readCommits(page));
        const same = now === previous;
        previous = now;
        return same;
      },
      { intervals: [500] },
    )
    .toBe(true);
  return readCommits(page);
}

export async function waitForFrames(page: Page, count: number): Promise<void> {
  const target = (await page.evaluate(() => window.__probe.frames)) + count;
  await page.waitForFunction((n) => window.__probe.frames >= n, target, { timeout: 90_000 });
}

/** Text of an element once per animation frame. */
export function sampleText(locator: Locator, frames: number): Promise<string[]> {
  return locator.evaluate(
    (el, n) =>
      new Promise<string[]>((resolve) => {
        const out: string[] = [];
        const step = () => {
          out.push(el.textContent ?? '');
          if (out.length < n) requestAnimationFrame(step);
          else resolve(out);
        };
        requestAnimationFrame(step);
      }),
    frames,
  );
}

/**
 * Samples Live Drop HUD stroke text once per animation frame, stopping early once the tyre reads
 * `IN CONTACT` and peak stroke has exceeded `minPeak` (or after `maxFrames`).
 */
export function sampleDropStrokes(
  page: Page,
  minPeak: number,
  maxFrames: number,
): Promise<string[]> {
  return page.evaluate(
    ({ minPeak, maxFrames }) =>
      new Promise<string[]>((resolve) => {
        const hud = document.querySelector('[aria-label="Live Viewport Telemetry"]');
        const rows = hud?.querySelectorAll('.viewport-hud__row');
        const strokeEl = rows?.[0];
        const tyreEl = rows?.[2];
        const out: string[] = [];
        let peak = -Infinity;
        const step = () => {
          const text = strokeEl?.textContent ?? '';
          out.push(text);
          const match = text.match(/-?\d+(\.\d+)?/);
          if (match) peak = Math.max(peak, Number(match[0]));
          const landed = (tyreEl?.textContent ?? '').includes('IN CONTACT');
          if (out.length >= maxFrames || (peak > minPeak && landed)) {
            resolve(out);
          } else {
            requestAnimationFrame(step);
          }
        };
        requestAnimationFrame(step);
      }),
    { minPeak, maxFrames },
  );
}

/**
 * Plays `count` frames and returns the average main-thread CPU time spent in JavaScript per frame
 * [ms]. CPU time leaves out waiting for the software rasterizer, which runs in another process and
 * does not exist on a machine with a GPU. Wall times are logged for reference only.
 */
export async function measureScriptCpuPerFrame(
  page: Page,
  count: number,
  label: string,
): Promise<number> {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Performance.enable', { timeDomain: 'threadTicks' });
  const read = async () => {
    const { metrics } = await cdp.send('Performance.getMetrics');
    const probe = await page.evaluate(() => ({
      frames: window.__probe.frames,
      rafWall_ms: window.__probe.rafWall_ms,
      now_ms: performance.now(),
    }));
    return { script_ms: metrics.find((m) => m.name === 'ScriptDuration')!.value * 1000, ...probe };
  };
  const start = await read();
  await waitForFrames(page, count);
  const end = await read();
  await cdp.detach();

  const frames = end.frames - start.frames;
  const scriptCpu_ms = (end.script_ms - start.script_ms) / frames;
  const rafWall_ms = (end.rafWall_ms - start.rafWall_ms) / frames;
  const interval_ms = (end.now_ms - start.now_ms) / frames;
  console.log(
    `${label}, ${frames} frames: JS CPU ${scriptCpu_ms.toFixed(2)} ms/frame, ` +
      `rAF callbacks ${rafWall_ms.toFixed(2)} ms/frame wall, frame interval ${interval_ms.toFixed(1)} ms`,
  );
  return scriptCpu_ms;
}

const CHARTS: readonly {
  readonly label: string;
  readonly curves: Readonly<Record<string, readonly [number, number, number]>>;
}[] = [
  {
    label: 'Spring Force vs Stroke Chart',
    curves: { dynamic: [0x34, 0xd3, 0x99], static: [0x60, 0xa5, 0xfa] },
  },
  { label: 'Damper Force vs Velocity Chart', curves: { damper: [0x38, 0xbd, 0xf8] } },
  { label: 'Travel and Terrain Trace Chart', curves: { travel: [0x38, 0xbd, 0xf8] } },
];

/**
 * Reads the pixels uPlot drew (not the overlay) and requires every curve to reach across at least
 * half of the canvas, first to last column (some curves are dashed or partly hidden). A blank chart, or one with only axes, has no pixel in a curve's colour.
 */
export async function expectChartsDrawn(page: Page, when: string): Promise<void> {
  const coil = page.getByRole('tab', { name: 'Super Deluxe Coil' });
  const isCoil = (await coil.getAttribute('aria-selected')) === 'true';
  for (const { label, curves } of CHARTS) {
    const canvas = page.getByLabel(label).locator('.uplot canvas');
    await expect(canvas, `${label} ${when}`).toHaveCount(1);
    for (const [name, rgb] of Object.entries(curves)) {
      // A coil shock's gas force is constant, so its static curve lies exactly under the dynamic one
      if (isCoil && name === 'static') continue;
      try {
        await expect
          .poll(
          () =>
            canvas.evaluate((el, [r, g, b]) => {
              const { width, height } = el as HTMLCanvasElement;
              const copy = new OffscreenCanvas(width, height).getContext('2d')!;
              copy.drawImage(el as HTMLCanvasElement, 0, 0);
              const { data } = copy.getImageData(0, 0, width, height);
              let first = width;
              let last = 0;
              for (let x = 0; x < width; x++) {
                for (let y = 0; y < height; y++) {
                  const i = (y * width + x) * 4;
                  if (
                    data[i + 3]! > 100 &&
                    Math.abs(data[i]! - r) < 12 &&
                    Math.abs(data[i + 1]! - g) < 12 &&
                    Math.abs(data[i + 2]! - b) < 12
                  ) {
                    first = Math.min(first, x);
                    last = x;
                    break;
                  }
                }
              }
              return (last - first) / width;
            }, rgb).then((v) => { console.log(`E ${Date.now() / 1000} ${label} ${name} ${v}`); return v; }),
          {
            message: `${label}: ${name} curve extent, ${when}`,
            intervals: [250, 500, 1000],
            timeout: 30_000,
          },
        )
        .toBeGreaterThan(0.5);
      } catch (err) {
        const state = await canvas.evaluate((el) => {
          const c = el as HTMLCanvasElement;
          const copy = new OffscreenCanvas(c.width, c.height).getContext('2d')!;
          copy.drawImage(c, 0, 0);
          const { data } = copy.getImageData(0, 0, c.width, c.height);
          const colours: Record<string, number> = {};
          for (let i = 0; i < data.length; i += 4) {
            if (data[i + 3]! <= 100) continue;
            const key = `${data[i]},${data[i + 1]},${data[i + 2]}`;
            colours[key] = (colours[key] ?? 0) + 1;
          }
          const top = Object.entries(colours).sort((a, b) => b[1] - a[1]).slice(0, 10);
          return { size: `${c.width}x${c.height}`, top, png: c.toDataURL() };
        });
        console.log(`DIAG ${label}: ${state.size} ${JSON.stringify(state.top)}\nDIAG ${state.png}`);
        throw err;
      }
    }
  }
}

/** Pixels of the 3D canvas area that no DOM overlay covers, as shown on screen. */
export async function captureScene(page: Page): Promise<string> {
  const box = (await page.locator('.viewport-frame canvas').boundingBox())!;
  const shot = await page.screenshot({
    clip: {
      x: box.x + box.width * 0.3,
      y: box.y + box.height * 0.15,
      width: box.width * 0.65,
      height: box.height * 0.8,
    },
  });
  return shot.toString('base64');
}

/** Share of pixels that differ between two captures, or from the scene background if one is given. */
export function pixelDifference(page: Page, a: string, b?: string): Promise<number> {
  return page.evaluate(
    async ([first, second]) => {
      const decode = async (base64: string) => {
        const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
        const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
        const ctx = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d')!;
        ctx.drawImage(bitmap, 0, 0);
        return ctx.getImageData(0, 0, bitmap.width, bitmap.height).data;
      };
      const pa = await decode(first!);
      const pb = second ? await decode(second) : null;
      const background = [0x0c, 0x12, 0x19];
      let changed = 0;
      for (let i = 0; i < pa.length; i += 4) {
        let delta = 0;
        for (let c = 0; c < 3; c++) {
          delta = Math.max(delta, Math.abs(pa[i + c]! - (pb ? pb[i + c]! : background[c]!)));
        }
        if (delta > 16) changed++;
      }
      return changed / (pa.length / 4);
    },
    [a, b] as const,
  );
}
