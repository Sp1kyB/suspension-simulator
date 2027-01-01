/**
 * Which model runs and what it is given (M6-06). Pure functions over the stored setups.
 * Source of Truth: docs/plan/full-bike-rider-terrain.md §5
 */

import type {
  BikeSetupTuning,
  SimulationMode,
  SuspensionPlatformId,
  SuspensionTuningParams,
} from '../types/contracts';

export type RearShockId = Exclude<SuspensionPlatformId, 'fox38'>;

/** Trail Run and Drop Test run both ends unless the component is on the 1:1 bench. */
export function usesFullBikeModel(mode: SimulationMode, tuning: SuspensionTuningParams): boolean {
  return mode !== 'liveDyno' && tuning.rigMode === 'inFrame';
}

/** Fork plus fitted shock, both carrying the selected component's rider, wheels and rig mode. */
export function buildBikeSetup(
  tuning: SuspensionTuningParams,
  perPlatformTuning: Readonly<Record<SuspensionPlatformId, SuspensionTuningParams>>,
  fittedShockId: RearShockId,
): BikeSetupTuning {
  const endSetup = (platformId: SuspensionPlatformId): SuspensionTuningParams =>
    tuning.platformId === platformId
      ? tuning
      : {
          ...perPlatformTuning[platformId],
          riderMass_kg: tuning.riderMass_kg,
          wheelSetup: tuning.wheelSetup,
          rigMode: tuning.rigMode,
        };
  return { front: endSetup('fox38'), rear: endSetup(fittedShockId) };
}

function sameTuning(a: SuspensionTuningParams, b: SuspensionTuningParams): boolean {
  if (a === b) return true;
  // Keys of both: an optional field such as climbSwitch may be set on one side only
  const keys = Object.keys({ ...a, ...b }) as (keyof SuspensionTuningParams)[];
  return keys.every((k) => a[k] === b[k]);
}

/** Compared by value: selecting the other end rebuilds the setup without changing the bike. */
export function isSameBikeSetup(a: BikeSetupTuning, b: BikeSetupTuning): boolean {
  return sameTuning(a.front, b.front) && sameTuning(a.rear, b.rear);
}
