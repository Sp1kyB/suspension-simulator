/**
 * ISS-005 (1:1 bench rear linkage closure) and ISS-006 (ADR-02 rig invariants) regressions.
 */

import { beforeEach, describe, expect, it } from 'vitest';
import { getDefaultTuningForPlatform } from '../src/data/models';
import { getHorstLinkLut } from '../src/physics/kinematics/horstLinkSolver';
import { LiveSimulationStepper } from '../src/physics/solvers/liveStepper';
import { solveStaticSag } from '../src/physics/solvers/staticSagSolver';
import { useSimConfigStore } from '../src/store/useSimConfigStore';
import { PlaybackController } from '../src/telemetry/playbackController';

describe('ISS-005 — rear shock stays attached on the 1:1 bench', () => {
  for (const platformId of ['floatX2', 'superDeluxeCoil'] as const) {
    for (const wheelSetup of ['29er', 'mullet'] as const) {
      for (const mode of ['liveDyno', 'liveDrop'] as const) {
        it(`${platformId} ${wheelSetup} ${mode}: linkage eye-to-eye follows shock stroke`, () => {
          const tuning = {
            ...getDefaultTuningForPlatform(platformId),
            wheelSetup,
            rigMode: 'directBench' as const,
          };
          const stepper = new LiveSimulationStepper(mode, tuning, { dropHeight_m: 1.2 }, {
            frequency_Hz: 3.5,
            amplitude_m: 0.02,
            midStrokeBiasFraction: 0.4,
          });
          const controller = new PlaybackController();
          controller.setMode(mode);
          const { geometry } = getHorstLinkLut(wheelSetup);

          for (let i = 0; i < 40; i++) {
            stepper.advance(0.02);
            controller.ingestLiveTick({
              packet: stepper.getPacket(),
              curves: stepper.getCurves(),
              staticSag: stepper.getStaticSag(),
              tuning,
            });
            const { current, bikePose } = controller.getFrameView();
            const { shockUpper, shockLower } = bikePose.rearPivots_mm!;
            const eyeToEye = Math.hypot(shockUpper.x - shockLower.x, shockUpper.y - shockLower.y);
            expect(eyeToEye).toBeCloseTo(
              geometry.derived.lShock0_mm - current.stroke_m * 1000,
              2,
            );
          }
        });
      }
    }
  }
});

describe('ISS-006 — Full Bike / Trail Run always run In-Frame (ADR-02)', () => {
  const store = () => useSimConfigStore.getState();
  const initial = useSimConfigStore.getState();

  beforeEach(() => {
    useSimConfigStore.setState(initial, true);
  });

  const expectInFrame = () => {
    expect(store().tuning.rigMode).toBe('inFrame');
    expect(store().savedNonDynoRigMode).toBe('inFrame');
    expect(store().staticSag).toEqual(solveStaticSag({ ...store().tuning, rigMode: 'inFrame' }));
  };

  const enterDynoFromIsolatedBench = () => {
    store().setPlatform('floatX2');
    store().setViewportMode('isolated');
    store().setRigMode('directBench');
    store().setSimulationMode('liveDyno');
  };

  it('Isolated 1:1 -> Live Dyno -> Full Bike -> Trail Run returns to In-Frame', () => {
    enterDynoFromIsolatedBench();
    store().setViewportMode('fullBike');
    store().setSimulationMode('trailRun');
    expectInFrame();
  });

  it('Live Dyno -> Full Bike -> Drop Test returns to In-Frame', () => {
    enterDynoFromIsolatedBench();
    store().setViewportMode('fullBike');
    store().setSimulationMode('liveDrop');
    expectInFrame();
  });

  it('entering Trail Run while still Isolated returns to In-Frame', () => {
    enterDynoFromIsolatedBench();
    store().setSimulationMode('trailRun');
    expectInFrame();
  });

  it('rejects a 1:1 Bench request while in Full Bike', () => {
    store().setRigMode('directBench');
    expectInFrame();
  });

  it('keeps the optional Isolated 1:1 Bench override', () => {
    store().setViewportMode('isolated');
    store().setRigMode('directBench');
    expect(store().tuning.rigMode).toBe('directBench');
  });
});
