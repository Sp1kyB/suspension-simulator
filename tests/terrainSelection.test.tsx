/** PR-5 (T-09, #134): picking and playing the new courses. */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { TRAIL_SCENARIOS } from '../src/data/models';
import { useSimConfigStore } from '../src/store/useSimConfigStore';
import type { TrailScenarioId } from '../src/types/contracts';
import { TransportAndLiveBar } from '../src/ui/TransportAndLiveBar';
import { installMinimalDomShim } from './helpers/minimalDomShim';

const store = () => useSimConfigStore.getState();

function findAll(node: any, match: (el: any) => boolean, out: any[] = []): any[] {
  if (node.nodeType === 1 && match(node)) out.push(node);
  for (const child of node.childNodes) findAll(child, match, out);
  return out;
}

describe('Trail scenario selector (T-09)', () => {
  let restoreDom: () => void;
  let container: any;
  let root: Root;
  beforeAll(() => {
    restoreDom = installMinimalDomShim();
  });
  afterAll(() => restoreDom());
  beforeEach(() => {
    store().setSimulationMode('trailRun');
    store().setTrailScenario('mixedEnduro');
    store().setRiderSpeed(7.5);
    container = document.createElement('div');
    root = createRoot(container);
    act(() => root.render(<TransportAndLiveBar />));
  });
  afterEach(() => {
    act(() => root.unmount());
    store().setTrailScenario('mixedEnduro');
    store().setRiderSpeed(7.5);
  });
  const byLabel = (label: string) => findAll(container, (el) => el.getAttribute('aria-label') === label)[0];

  it('offers every course once, by name', () => {
    const options = findAll(byLabel('Trail Scenario'), (el) => el.tagName === 'OPTION');
    expect(options.map((o) => o.getAttribute('value')).sort()).toEqual(Object.keys(TRAIL_SCENARIOS).sort());
    for (const id of ['rockGarden', 'slopedDrop', 'jumpLine'] as const) {
      expect(options.some((o) => o.textContent === TRAIL_SCENARIOS[id].name)).toBe(true);
    }
  });

  it.each(['rockGarden', 'slopedDrop', 'jumpLine'] as const)('selects %s', (id: TrailScenarioId) => {
    const select = byLabel('Trail Scenario');
    const props = select[Object.keys(select).find((k) => k.startsWith('__reactProps'))!];
    act(() => props.onChange({ target: { value: id } }));
    expect(store().trail).toEqual({ scenarioId: id, riderSpeed_mps: 7.5 });
  });

  it('brings the speed inside the range of the new course', () => {
    act(() => store().setRiderSpeed(15));
    act(() => store().setTrailScenario('rockGarden'));
    expect(store().trail.riderSpeed_mps).toBe(15);
    act(() => store().setTrailScenario('jumpLine'));
    expect(store().trail.riderSpeed_mps).toBe(TRAIL_SCENARIOS.jumpLine.maxSpeed_mps);
    expect(byLabel('Speed').getAttribute('max')).toBe(String(TRAIL_SCENARIOS.jumpLine.maxSpeed_mps));
  });
});
