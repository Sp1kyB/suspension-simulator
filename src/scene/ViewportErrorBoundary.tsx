/**
 * Keeps the dashboard alive when the 3D viewport fails (ISS-043). The R3F frame loop normally
 * drives the playback clock, so the fallback takes the clock over with its own rAF loop.
 */

import { Component, type ReactNode, useEffect } from 'react';
import { playbackController } from '../telemetry/playbackController';

/** Zero-commit playback driver for when no R3F canvas is mounted. */
function FallbackClock() {
  useEffect(() => {
    let last_ms: number | null = null;
    let handle = requestAnimationFrame(function step(now_ms) {
      handle = requestAnimationFrame(step);
      if (last_ms !== null) {
        playbackController.tick((now_ms - last_ms) / 1000);
      }
      last_ms = now_ms;
    });
    return () => cancelAnimationFrame(handle);
  }, []);
  return null;
}

export class ViewportErrorBoundary extends Component<
  { readonly driveClock: boolean; readonly children: ReactNode },
  { readonly failed: boolean }
> {
  public override state = { failed: false };

  public static getDerivedStateFromError() {
    return { failed: true };
  }

  public override render() {
    if (!this.state.failed) {
      return this.props.children;
    }
    return (
      <div className="viewport-placeholder" role="alert">
        <div>
          <div className="viewport-placeholder__title">3D view unavailable</div>
          <div className="viewport-placeholder__sub">
            Charts and telemetry keep running. Reload the page to retry the 3D view.
          </div>
        </div>
        {this.props.driveClock && <FallbackClock />}
      </div>
    );
  }
}
