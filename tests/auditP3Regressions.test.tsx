/** Regressions for ISS-045, ISS-046, ISS-059, ISS-061 and ISS-063 to ISS-068. */

// @ts-expect-error -- the project ships no Node typings; vitest itself runs on Node
import { readFileSync } from 'node:fs';
import { act, createElement, type ComponentType } from 'react';
import { createRoot as createDomRoot } from 'react-dom/client';
import { createRoot, extend } from '@react-three/fiber';
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { TravelTraceChart } from '../src/charts/TravelTraceChart';
import { CHART_COLORS, CHART_DOMAINS, drawOperatingDot } from '../src/charts/uPlotTheme';
import * as theme from '../src/charts/uPlotTheme';
import { SUSPENSION_MODELS, TRAIL_SCENARIOS, getDefaultTuningForPlatform } from '../src/data/models';
import { createAirSpringModel } from '../src/physics/components/airSpring';
import { evaluateEndStopForce } from '../src/physics/components/endStopsAndFriction';
import { createSuspensionShaftPort } from '../src/physics/components/shaftPort';
import { solveStaticTyreDeflection, evaluateTyreForce } from '../src/physics/components/tyreContact';
import { LiveSimulationStepper, runTrailSimulation } from '../src/physics/solvers';
import { FloatX2ProceduralRig } from '../src/scene/rigs/FloatX2ProceduralRig';
import { Fox38ProceduralRig } from '../src/scene/rigs/Fox38ProceduralRig';
import { SuperDeluxeCoilRig } from '../src/scene/rigs/SuperDeluxeCoilRig';
import { FOX38_DIM, type ProceduralRigHandle } from '../src/scene/rigs/rigTypes';
import type { AirSpringSpec } from '../src/types/contracts';
import { playbackController } from '../src/telemetry/playbackController';
import { installMinimalDomShim } from './helpers/minimalDomShim';

/** uPlot options of every chart mounted, plus the calls its draw hooks made. */
const plots = vi.hoisted(() => ({ options: [] as any[], calls: [] as string[] }));

vi.mock('uplot', () => {
  class MockUPlot {
    public static pxRatio = 1;
    public bbox = { left: 0, top: 0, width: 360, height: 140 };
    public data = [[0, 1], [0, 0]];
    public ctx = new Proxy<Record<string, unknown>>(
      {},
      {
        get: (target, key: string) =>
          key in target
            ? target[key]
            : (...args: unknown[]) => plots.calls.push(`${key}:${String(args[0])}`),
      },
    );
    public scales = { x: { min: 0, max: 1 }, y: { min: 0, max: 1 } };
    constructor(private readonly opts: any) {
      plots.options.push(opts);
    }
    public batch(fn: () => void): void {
      fn();
      this.opts.hooks?.draw?.forEach((hook: (u: unknown) => void) => hook(this));
    }
    public setData(): void {
      this.opts.hooks?.draw?.forEach((hook: (u: unknown) => void) => hook(this));
    }
    public setScale(): void {}
    public setSize(): void {}
    public valToPos(value: number): number {
      return value;
    }
    public destroy(): void {}
  }
  return { default: MockUPlot };
});

extend(THREE as never);

/** Mount a rig in a headless R3F root. */
async function mountRig(Rig: ComponentType<any>, props: Record<string, unknown>) {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  const listeners = { addEventListener() {}, removeEventListener() {} };
  const canvas: any = { width: 400, height: 400, style: {}, ownerDocument: listeners, ...listeners };
  canvas.getRootNode = () => listeners;
  const gl: any = {
    render() {},
    setSize() {},
    setPixelRatio() {},
    dispose() {},
    forceContextLoss() {},
    renderLists: { dispose() {} },
    shadowMap: {},
    xr: { addEventListener() {}, removeEventListener() {} },
    domElement: canvas,
  };
  const root = createRoot(canvas as HTMLCanvasElement);
  await root.configure({ gl, frameloop: 'never', size: { width: 400, height: 400, top: 0, left: 0 } });
  const ref: { current: ProceduralRigHandle | null } = { current: null };
  let store!: ReturnType<typeof root.render>;
  const render = (next: Record<string, unknown>) =>
    act(async () => {
      store = root.render(createElement(Rig, { ...next, ref }));
    });
  await render(props);
  const { scene } = store.getState();
  const find = (name: string) => scene.getObjectByName(name)!;
  return {
    render,
    find,
    scene,
    apply(stroke_m: number) {
      ref.current!.applyState(stroke_m, 0, false);
      scene.updateMatrixWorld(true);
    },
    box(name: string) {
      scene.updateMatrixWorld(true);
      return new THREE.Box3().setFromObject(find(name), true);
    },
  };
}

const forkProps = {
  damperVariantId: 'gripX2',
  volumeTokens: 2,
  lscClicksOut: 10,
  hscClicksOut: 5,
  lsrClicksOut: 8,
  hsrClicksOut: 4,
};
const x2Props = {
  volumeTokens: 1,
  lscClicksOut: 12,
  hscClicksOut: 5,
  lsrClicksOut: 9,
  hsrClicksOut: 4,
};

describe('ISS-045 — rebound dials and token count are visible', () => {
  it('turns the Fox 38 HSR and LSR dials with their click settings', async () => {
    const rig = await mountRig(Fox38ProceduralRig, forkProps);
    const hsr = rig.find('fox38-hsr-dial').rotation.y;
    const lsr = rig.find('fox38-lsr-dial').rotation.y;
    await rig.render({ ...forkProps, hsrClicksOut: 1, lsrClicksOut: 2 });
    expect(rig.find('fox38-hsr-dial').rotation.y).not.toBeCloseTo(hsr, 3);
    expect(rig.find('fox38-lsr-dial').rotation.y).not.toBeCloseTo(lsr, 3);
  });

  it('shows one opaque external marker per volume spacer on both air rigs', async () => {
    for (const [Rig, props, name] of [
      [Fox38ProceduralRig, forkProps, 'fox38-token-indicator'],
      [FloatX2ProceduralRig, x2Props, 'float-x2-token-indicator'],
    ] as const) {
      const rig = await mountRig(Rig as ComponentType<any>, props);
      for (const volumeTokens of [0, 3, 1]) {
        await rig.render({ ...props, volumeTokens });
        expect(rig.find(name).children, name).toHaveLength(volumeTokens);
      }
    }
  });
});

describe('ISS-046 — Float X2 low-speed dials carry a pointer', () => {
  it('moves the pointer when the dial is turned', async () => {
    const rig = await mountRig(FloatX2ProceduralRig as ComponentType<any>, x2Props);
    const where = (name: string) => {
      rig.scene.updateMatrixWorld(true);
      return rig.find(name).getWorldPosition(new THREE.Vector3());
    };
    const lsc = where('float-x2-lsc-pointer');
    const lsr = where('float-x2-lsr-pointer');
    await rig.render({ ...x2Props, lscClicksOut: 4, lsrClicksOut: 2 });
    expect(where('float-x2-lsc-pointer').distanceTo(lsc)).toBeGreaterThan(0.001);
    expect(where('float-x2-lsr-pointer').distanceTo(lsr)).toBeGreaterThan(0.001);
  });
});

describe('ISS-059 — air spring stiffness stays positive across the transfer port', () => {
  for (const platformId of ['fox38', 'floatX2'] as const) {
    it(`${platformId}: force rises strictly for every pressure, spacer count and sag anchor`, () => {
      const { spring, maxStroke_m } = SUSPENSION_MODELS[platformId];
      const spec = spring as AirSpringSpec;
      for (const psi of [spec.minPsi, spec.defaultPsi75kg, spec.maxPsi]) {
        for (const tokens of [spec.minTokens, spec.maxTokens]) {
          // Anchors: top-out, inside the port blend, typical sag, deep sag
          const anchors = [0, spec.dimpleEqStroke_mm / 1000 + 0.0004, 0.19 * maxStroke_m, 0.6 * maxStroke_m];
          for (const anchor_m of anchors) {
            const model = createAirSpringModel(spec, maxStroke_m, psi, tokens, anchor_m);
            expect(model.evaluate(anchor_m, 'dynamic')).toBeCloseTo(model.evaluate(anchor_m, 'static'), 6);
            for (const mode of ['static', 'dynamic'] as const) {
              let previous = model.evaluate(0, mode);
              for (let s = 5e-6; s <= 0.7 * maxStroke_m; s += 5e-6) {
                const force = model.evaluate(s, mode);
                if (!(force > previous)) {
                  expect.fail(`${psi} psi, ${tokens} tokens, anchor ${anchor_m}, ${mode}, s=${s}`);
                }
                previous = force;
              }
            }
          }
        }
      }
    });
  }
});

describe('ISS-059 — the port fix leaves top-out and static sag alone', () => {
  for (const platformId of ['fox38', 'floatX2'] as const) {
    it(`${platformId}: dynamic top-out force stays positive and energy matches the force`, () => {
      const model = createSuspensionShaftPort(getDefaultTuningForPlatform(platformId)).airSpringModel!;
      expect(model.evaluate(0, 'dynamic')).toBeGreaterThan(0.6 * model.evaluate(0, 'static'));
      const h = 1e-6;
      for (const s of [0.002, 0.004, 0.01, 0.015, model.anchorStroke_m + 0.01]) {
        const slope =
          (model.evaluatePotentialEnergy(s + h, 'dynamic') -
            model.evaluatePotentialEnergy(s - h, 'dynamic')) /
          (2 * h);
        expect(slope / model.evaluate(s, 'dynamic')).toBeCloseTo(1, 4);
      }
    });
  }
});

describe('ISS-061 — tyre force has no step at the contact cutoff', () => {
  it('is continuous at rest and at 5 m/s closing speed', () => {
    for (const velocity of [0, 5]) {
      let previous = evaluateTyreForce(-0.006, velocity, 95_000, 195);
      let largestStep = 0;
      for (let d = -0.006; d <= 0; d += 1e-8) {
        const force = evaluateTyreForce(d, velocity, 95_000, 195);
        largestStep = Math.max(largestStep, Math.abs(force - previous));
        previous = force;
      }
      expect(largestStep).toBeLessThan(0.05);
    }
  });

  it('still inverts static loads, including ones inside the fade', () => {
    for (const load_N of [0.5, 5, 40, 600]) {
      const d = solveStaticTyreDeflection(load_N, 85_000);
      expect(evaluateTyreForce(d, 0, 85_000, 165)).toBeCloseTo(load_N, 6);
    }
  });
});

describe('ISS-063 — coil shock parts do not interpenetrate', () => {
  const props = {
    coilRate_lbIn: 650,
    coilPreloadTurns: 5,
    hboPosition: 3,
    lscClicksOut: 2,
    hscClicksOut: 2,
    lsrClicksOut: 10,
  };

  it('never culls the moving coil, whose bounds go stale as it is reshaped (#117)', async () => {
    const rig = await mountRig(SuperDeluxeCoilRig as ComponentType<any>, props);
    expect(rig.find('helical-coil-spring')!.frustumCulled).toBe(false);
  });

  it('keeps adjacent coil turns apart at full stroke and maximum preload', async () => {
    const rig = await mountRig(SuperDeluxeCoilRig as ComponentType<any>, props);
    for (const coilRate_lbIn of [300, 650]) {
      await rig.render({ ...props, coilRate_lbIn });
      rig.apply(0.069);
      const mesh = rig.find('helical-coil-spring') as THREE.Mesh;
      const position = mesh.geometry.getAttribute('position');
      const stride = 11; // RADIAL_SEGS + 1, first vertex repeated
      const centres: THREE.Vector3[] = [];
      let wire = 0;
      for (let ring = 0; ring * stride < position.count; ring++) {
        const points = Array.from({ length: stride - 1 }, (_, j) =>
          new THREE.Vector3().fromBufferAttribute(position, ring * stride + j),
        );
        const centre = points.reduce((sum, p) => sum.add(p), new THREE.Vector3()).divideScalar(points.length);
        wire = centre.distanceTo(points[0]!);
        centres.push(centre);
      }
      const angle = centres.map((c) => Math.atan2(c.z, c.x));
      const turned = [0];
      for (let i = 1; i < angle.length; i++) {
        const step = (angle[i]! - angle[i - 1]! + 2 * Math.PI) % (2 * Math.PI);
        turned.push(turned[i - 1]! + step);
      }
      let closest = Infinity;
      for (let i = 0; i < centres.length; i++) {
        for (let j = i + 1; j < centres.length; j++) {
          if (turned[j]! - turned[i]! > 1.5 * Math.PI) {
            closest = Math.min(closest, centres[i]!.distanceTo(centres[j]!));
          }
        }
      }
      expect(closest).toBeGreaterThanOrEqual(2 * wire - 1e-4);
    }
  });

  it('meets the damper body with the bumper near 54 mm and never enters it', async () => {
    const rig = await mountRig(SuperDeluxeCoilRig as ComponentType<any>, props);
    for (let stroke_mm = 0; stroke_mm <= 65; stroke_mm += 1) {
      rig.apply(stroke_mm / 1000);
      const gap_m = rig.box('rc2t-damper-body').min.y - rig.box('rc2t-bumper').max.y;
      expect(gap_m, `${stroke_mm} mm`).toBeGreaterThan(-1e-5);
      if (stroke_mm >= 54) expect(gap_m).toBeLessThan(1e-5);
      if (stroke_mm <= 50) expect(gap_m).toBeGreaterThan(0.003);
    }
  });
});

describe('ISS-064 — fork arch clearance and damper caps', () => {
  it('clears the crown at full travel and the tyre below it', async () => {
    const rig = await mountRig(Fox38ProceduralRig as ComponentType<any>, forkProps);
    rig.apply(FOX38_DIM.maxStroke_m);
    const arch = rig.box('fox38-brake-arch');
    expect(arch.max.y).toBeLessThan(-0.022); // crown boss underside
    const tyreTop_m = -FOX38_DIM.axleToCrown0_m + 0.372 + FOX38_DIM.maxStroke_m;
    const apexUnderside_m = arch.max.y - 2 * 0.008 * 0.8;
    expect(apexUnderside_m).toBeGreaterThan(tyreTop_m);
  });

  it('gives GRIP2 and GRIP X2 top caps of clearly different size', async () => {
    const rig = await mountRig(Fox38ProceduralRig as ComponentType<any>, forkProps);
    const width = () => rig.box('fox38-damper-cap').getSize(new THREE.Vector3()).x;
    const x2 = width();
    await rig.render({ ...forkProps, damperVariantId: 'grip2' });
    expect(x2 - width()).toBeGreaterThan(0.005);
  });
});

/** Canvas 2D context that records text and filled rectangles. */
function recordingContext() {
  const texts: string[] = [];
  const rects: number[][] = [];
  const ctx: any = new Proxy<Record<string, unknown>>(
    {
      fillText: (text: string) => texts.push(text),
      fillRect: (...r: number[]) => rects.push(r),
    },
    { get: (target, key: string) => (key in target ? target[key] : () => {}) },
  );
  return { ctx, texts, rects };
}

describe('ISS-065 — out-of-range values are marked on the locked axes', () => {
  const u: any = { bbox: { left: 0, top: 0, width: 300, height: 200 }, valToPos: (v: number) => v };
  const range = { xMin: 0, xMax: 65, yMin: 0, yMax: 14_000 };

  it('draws the edge indicator for the Baseline A dot', () => {
    const { ctx, texts } = recordingContext();
    drawOperatingDot(ctx, u, 64, 16_000, CHART_COLORS.ghost, { ...range, isGhost: true });
    expect(texts).toEqual(['A OOR']);
  });

  it('marks a curve that leaves the Y domain, top and bottom, and stays quiet otherwise', () => {
    const draw = (ys: number[]) => {
      const out = recordingContext();
      theme.drawCurveOutOfRange(
        { ...u, ctx: out.ctx, data: [[0, 32, 64], ys], valToPos: (v: number) => v },
        [1],
        -6500,
        14_000,
      );
      return out;
    };
    expect(draw([0, 100, 13_999]).texts).toEqual([]);
    const top = draw([0, 100, 15_000]);
    expect(top.texts).toEqual(['OOR >14 kN']);
    expect(top.rects[0]![2]).toBeGreaterThanOrEqual(8);
    expect(draw([-7000, 0, 0]).texts).toEqual(['OOR <-6.5 kN']);
  });

  it('is needed: stock rear curves really do exceed their axes', () => {
    const tuning = { ...getDefaultTuningForPlatform('superDeluxeCoil'), hboPosition: 5 as const };
    const port = createSuspensionShaftPort(tuning);
    const spring = createSuspensionShaftPort({ ...tuning, coilRate_lbIn: 650 });
    const s = 0.065;
    const end = evaluateEndStopForce(s, 0, SUSPENSION_MODELS.superDeluxeCoil.endStops, 0.065);
    expect(spring.evaluateSpringOnly(s) + end).toBeGreaterThan(CHART_DOMAINS.superDeluxeCoil.springY[1]);
    const v = 1.6;
    const dyno = port.damperModel.evaluate(v) + port.hboModel!.evaluate(0.9 * s, v);
    expect(dyno).toBeGreaterThan(CHART_DOMAINS.superDeluxeCoil.damperY[1]);
  });
});

describe('ISS-066 — spring-force telemetry lies on the zero-velocity spring curve', () => {
  it('excludes bumper damping deep in the stroke', () => {
    const tuning = { ...getDefaultTuningForPlatform('floatX2'), airPsi: 140, riderMass_kg: 100 };
    const trail = { scenarioId: 'bigDrop' as const, riderSpeed_mps: TRAIL_SCENARIOS.bigDrop.defaultSpeed_mps };
    const { slab } = runTrailSimulation(tuning, trail);
    const port = createSuspensionShaftPort(tuning);
    const { endStops, maxStroke_m } = SUSPENSION_MODELS.floatX2;
    let inBumper = 0;
    for (let i = 0; i < slab.sampleCount; i++) {
      const s = slab.stroke_m[i]!;
      if (s <= endStops.bottomOutStart_m + 0.001 || slab.shaftVel_mps[i]! < 0.05) continue;
      inBumper++;
      const curve = port.evaluateSpringOnly(s) + evaluateEndStopForce(s, 0, endStops, maxStroke_m);
      expect(Math.abs(slab.springForce_N[i]! - curve) / curve).toBeLessThan(1e-3);
    }
    expect(inBumper).toBeGreaterThan(0);
  });

  it('does the same in the live stepper', () => {
    const tuning = { ...getDefaultTuningForPlatform('floatX2'), airPsi: 140, riderMass_kg: 100 };
    const stepper = new LiveSimulationStepper('liveDrop', tuning, { dropHeight_m: 2 }, {
      frequency_Hz: 3,
      amplitude_m: 0.02,
      midStrokeBiasFraction: 0.4,
    });
    const port = createSuspensionShaftPort(tuning);
    const { endStops, maxStroke_m } = SUSPENSION_MODELS.floatX2;
    let inBumper = 0;
    for (let i = 0; i < 1500; i++) {
      stepper.advance(0.002);
      const { stroke_m: s, shaftVel_mps, springForce_N } = stepper.getPacket().latest;
      if (s <= endStops.bottomOutStart_m + 0.001 || shaftVel_mps < 0.05) continue;
      inBumper++;
      const curve = port.evaluateSpringOnly(s) + evaluateEndStopForce(s, 0, endStops, maxStroke_m);
      expect(Math.abs(springForce_N - curve) / curve).toBeLessThan(1e-3);
    }
    expect(inBumper).toBeGreaterThan(0);
  });
});

describe('ISS-067 — travel trace legibility', () => {
  it('backs the SAG label with a pill and leaves room for the last time tick', () => {
    const restoreDom = installMinimalDomShim();
    plots.options.length = 0;
    const container: any = document.createElement('div');
    const root = createDomRoot(container);
    act(() => root.render(<TravelTraceChart />));
    const options = plots.options[0];
    expect(options.padding[1]).toBeGreaterThanOrEqual(20);
    plots.calls.length = 0;
    const sag = vi.spyOn(playbackController, 'getActiveStaticSag');
    sag.mockReturnValue({ staticSagPct: 30 } as never);
    options.hooks.draw[0]({
      bbox: { left: 0, top: 0, width: 360, height: 140 },
      valToPos: (v: number) => v,
      ctx: new Proxy<Record<string, unknown>>(
        {},
        { get: (t, k: string) => (k in t ? t[k] : (a: unknown) => plots.calls.push(`${k}:${String(a)}`)) },
      ),
    });
    sag.mockRestore();
    act(() => root.unmount());
    restoreDom();
    const label = plots.calls.findIndex((c) => c.startsWith('fillText:SAG'));
    expect(label).toBeGreaterThanOrEqual(0);
    expect(plots.calls.slice(0, label).some((c) => c.startsWith('roundRect:'))).toBe(true);
  });

  it('draws the ghost in a warm, near-opaque stroke', () => {
    const [r, g, b, a] = CHART_COLORS.ghost.match(/[\d.]+/g)!.map(Number);
    expect(r!).toBeGreaterThan(b! + 40);
    expect(g!).toBeGreaterThan(b!);
    expect(a!).toBeGreaterThanOrEqual(0.8);
  });
});

describe('ISS-068 — sidebar width is capped on ultra-wide screens', () => {
  it('limits the middle grid track', () => {
    const css = readFileSync(new URL('../src/ui/styles.css', import.meta.url), 'utf8');
    const start = css.indexOf('\n.dashboard-body {');
    const rule = css.slice(start, css.indexOf('}', start));
    expect(rule).toContain('minmax(290px, min(24.6%, 440px))');
  });
});
