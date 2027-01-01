import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFrameCoalescer } from '../src/telemetry/frameCoalescer';

describe('frame coalescer (#135: live ticks must not outrun the display)', () => {
  let frames: (() => void)[] = [];
  const nextFrame = () => frames.splice(0).forEach((cb) => cb());

  beforeEach(() => {
    frames = [];
    vi.stubGlobal('requestAnimationFrame', (cb: () => void) => frames.push(cb));
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('delivers once per frame however many values arrive, ending on the newest', () => {
    const seen: number[] = [];
    const coalescer = createFrameCoalescer<number>((v) => seen.push(v));
    for (let v = 1; v <= 50; v++) coalescer.push(v);
    expect(seen).toEqual([1]);
    nextFrame();
    expect(seen).toEqual([1, 50]);
    coalescer.push(51);
    expect(seen).toEqual([1, 50]);
    nextFrame();
    expect(seen).toEqual([1, 50, 51]);
    // Idle again: the next value goes straight through
    nextFrame();
    coalescer.push(52);
    expect(seen).toEqual([1, 50, 51, 52]);
  });

  it('delivers nothing after cancel', () => {
    const seen: number[] = [];
    const coalescer = createFrameCoalescer<number>((v) => seen.push(v));
    coalescer.push(1);
    coalescer.push(2);
    coalescer.cancel();
    nextFrame();
    coalescer.push(3);
    expect(seen).toEqual([1]);
  });
});
