/**
 * Delivers at most one value per animation frame: the first at once, then only the newest of those
 * that arrive before the next frame. `cancel` drops whatever is still waiting, for good.
 */
export function createFrameCoalescer<T>(deliver: (value: T) => void): {
  readonly push: (value: T) => void;
  readonly cancel: () => void;
} {
  let waiting: { value: T } | null = null;
  let frameOpen = false;
  let cancelled = false;

  const send = (value: T) => {
    // Opened first, so a delivery that throws cannot leave the next one unscheduled
    frameOpen = true;
    requestAnimationFrame(() => {
      frameOpen = false;
      const next = waiting;
      waiting = null;
      if (next && !cancelled) {
        send(next.value);
      }
    });
    deliver(value);
  };

  return {
    push(value) {
      if (cancelled) {
        return;
      }
      if (frameOpen) {
        waiting = { value };
      } else {
        send(value);
      }
    },
    cancel() {
      cancelled = true;
      waiting = null;
    },
  };
}
