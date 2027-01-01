/** M6-04: Live Drop Test on the full bike. */
import { describe, expect, it } from 'vitest';
import { getDefaultTuningForPlatform } from '../../src/data/models';
import { FullBikeLiveStepper } from '../../src/physics/solvers/liveStepper';
import { solveStaticSag } from '../../src/physics/solvers/staticSagSolver';
import type { BikeSetupTuning } from '../../src/types/contracts';

const stock: BikeSetupTuning = {
  front: getDefaultTuningForPlatform('fox38'),
  rear: getDefaultTuningForPlatform('floatX2'),
};

function run(stepper: FullBikeLiveStepper, seconds: number, onTick?: () => void): void {
  for (let i = 0; i < Math.round(seconds / 0.02); i++) {
    stepper.advance(0.02);
    onTick?.();
  }
}

describe('FullBikeLiveStepper', () => {
  it('releases both wheels together from the drop height and lands them together', () => {
    const stepper = new FullBikeLiveStepper(stock, { dropHeight_m: 1.2 });
    for (const end of ['front', 'rear'] as const) {
      const s = stepper.getLatestSample(end);
      expect(s.unsprungZ_m).toBeCloseTo(1.2, 9);
      expect(s.airborne).toBe(true);
    }
    const landed: Record<string, number> = {};
    for (let i = 0; i < 1000 && (!landed.front || !landed.rear); i++) {
      stepper.advance(0.001);
      for (const end of ['front', 'rear'] as const) {
        const s = stepper.getLatestSample(end);
        if (!s.airborne) landed[end] ??= s.time_s;
      }
    }
    expect(Math.abs(landed.front! - landed.rear!)).toBeLessThanOrEqual(0.005);
    expect(landed.front).toBeGreaterThan(0.45);
  });

  it('settles both ends on static sag and moves the rider', () => {
    const stepper = new FullBikeLiveStepper(stock, { dropHeight_m: 1.2 });
    let peakRider = 0;
    run(stepper, 6, () => {
      peakRider = Math.max(peakRider, Math.abs(stepper.getChassisSample().riderAccG));
    });
    for (const [end, tuning] of [['front', stock.front], ['rear', stock.rear]] as const) {
      const sag = solveStaticSag(tuning);
      expect(Math.abs(stepper.getLatestSample(end).stroke_m - sag.staticSag_m)).toBeLessThan(5e-4);
    }
    expect(peakRider).toBeGreaterThan(0.3);
  });

  it('keeps both traces on the 500 Hz grid', () => {
    const stepper = new FullBikeLiveStepper(stock, { dropHeight_m: 1 });
    run(stepper, 0.1);
    for (const end of ['front', 'rear'] as const) {
      expect(stepper.getPacket(end).traceSampleCount).toBe(51);
      expect(stepper.takeTraceBatch(end).reset).toBe(true);
    }
  });

  it('patches dials mid-air without resetting time or state', () => {
    const stepper = new FullBikeLiveStepper(stock, { dropHeight_m: 2 });
    run(stepper, 0.2);
    const before = { ...stepper.getLatestSample('front') };
    stepper.patchSetup({ front: { ...stock.front, lscClicksOut: 0 }, rear: stock.rear });
    expect(stepper.getSimTime_s()).toBeCloseTo(0.2, 6);
    stepper.advance(0.001);
    expect(stepper.getLatestSample('front').sprungZ_m).toBeCloseTo(before.sprungZ_m, 2);
  });

  it('finds the new static sag after a rider mass patch, without a jump', () => {
    const stepper = new FullBikeLiveStepper(stock, { dropHeight_m: 0.5 });
    run(stepper, 6);
    const before = stepper.getLatestSample('rear').sprungZ_m;
    const heavy: BikeSetupTuning = {
      front: { ...stock.front, riderMass_kg: 110 },
      rear: { ...stock.rear, riderMass_kg: 110 },
    };
    stepper.patchSetup(heavy);
    stepper.advance(0.001);
    expect(Math.abs(stepper.getLatestSample('rear').sprungZ_m - before)).toBeLessThan(0.002);
    run(stepper, 8);
    for (const [end, tuning] of [['front', heavy.front], ['rear', heavy.rear]] as const) {
      const sag = solveStaticSag(tuning);
      expect(Math.abs(stepper.getLatestSample(end).stroke_m - sag.staticSag_m)).toBeLessThan(5e-4);
    }
  });

  it('clamps the drop height and survives a 2 m drop with opposite dial extremes', () => {
    const extreme: BikeSetupTuning = {
      front: { ...stock.front, lscClicksOut: 0, hscClicksOut: 0, lsrClicksOut: 0 },
      rear: { ...stock.rear, lscClicksOut: 18, hscClicksOut: 8, lsrClicksOut: 18 },
    };
    const stepper = new FullBikeLiveStepper(extreme, { dropHeight_m: 9 });
    expect(stepper.getDropHeight_m()).toBe(2);
    run(stepper, 4);
    expect(Number.isFinite(stepper.getLatestSample('front').stroke_m)).toBe(true);
    stepper.triggerDrop(1);
    expect(stepper.getSimTime_s()).toBe(0);
    expect(stepper.getPacket('rear').traceSampleCount).toBe(1);
  });
});
