import {
  SUSPENSION_MODELS,
  getDefaultTuningForPlatform,
} from '../../src/physics/constants/oemSpecs';
import type {
  DamperVariantId,
  HboPosition,
  SuspensionPlatformId,
  SuspensionTuningParams,
  WheelSetupId,
} from '../../src/types/contracts';

export const ALL_VARIANTS: readonly (readonly [SuspensionPlatformId, DamperVariantId])[] = [
  ['fox38', 'grip2'],
  ['fox38', 'gripX2'],
  ['floatX2', 'floatX2TwinTube'],
  ['superDeluxeCoil', 'rc2t'],
];

export const CORNER_RIDER_MASSES_KG = [54, 75, 115] as const;
export const CORNER_WHEEL_SETUPS: readonly WheelSetupId[] = ['29er', 'mullet'];

/**
 * Every independent 0% / 100% combination of the six dials a model exposes (2^6 = 64),
 * for each rider mass and wheel setup. The sixth dial is HSR, or HBO on the coil shock.
 */
export function buildDialCorners(
  platformId: SuspensionPlatformId,
  damperVariantId: DamperVariantId,
): SuspensionTuningParams[] {
  const model = SUSPENSION_MODELS[platformId];
  const damper = model.dampers[damperVariantId]!;
  const spring = model.spring;
  const springs: Partial<SuspensionTuningParams>[] =
    spring.type === 'air'
      ? [spring.minPsi, spring.maxPsi].flatMap((airPsi) =>
          [spring.minTokens, spring.maxTokens].map((volumeTokens) => ({ airPsi, volumeTokens })),
        )
      : [spring.availableRates_lbIn[0]!, spring.availableRates_lbIn.at(-1)!].flatMap(
          (coilRate_lbIn) =>
            [spring.minPreloadTurns, spring.maxPreloadTurns].map((coilPreloadTurns) => ({
              coilRate_lbIn,
              coilPreloadTurns,
            })),
        );
  const lastDial: Partial<SuspensionTuningParams>[] = damper.hsr
    ? [0, damper.hsr.maxClicksOut].map((hsrClicksOut) => ({ hsrClicksOut }))
    : ([1, 5] as HboPosition[]).map((hboPosition) => ({ hboPosition }));

  const corners: SuspensionTuningParams[] = [];
  for (const wheelSetup of CORNER_WHEEL_SETUPS)
    for (const riderMass_kg of CORNER_RIDER_MASSES_KG) {
      const base = {
        ...getDefaultTuningForPlatform(platformId, riderMass_kg, damperVariantId),
        wheelSetup,
      };
      for (const s of springs)
        for (const lscClicksOut of [0, damper.lsc.maxClicksOut])
          for (const hscClicksOut of [0, damper.hsc.maxClicksOut])
            for (const lsrClicksOut of [0, damper.lsr.maxClicksOut])
              for (const d of lastDial)
                corners.push({ ...base, ...s, lscClicksOut, hscClicksOut, lsrClicksOut, ...d });
    }
  return corners;
}
