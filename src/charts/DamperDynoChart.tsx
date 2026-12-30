/**
 * Damper Force vs. Shaft Velocity (Shock Dyno) Fixed-Axis uPlot Chart + 60 fps Overlay (M3-03)
 * Shows dual-slope compression/rebound curves, RC2T HBO envelope at 90% stroke,
 * pinned Ghost A baseline, and live hysteresis loop in Live Dyno mode.
 */

import React, { useEffect, useRef } from 'react';
import uPlot from 'uplot';
import { SUSPENSION_MODELS } from '../data/models';
import { useSimConfigStore } from '../store/useSimConfigStore';
import { type DataChangeReason, playbackController } from '../telemetry/playbackController';
import {
  CHART_COLORS,
  CHART_DOMAINS,
  createBaseAxis,
  drawCurveOutOfRange,
  drawOperatingDot,
  getPlotBoxCss,
  syncOverlayCanvasSize,
} from './uPlotTheme';

function buildEmptyData(): uPlot.AlignedData {
  return [[-1, 1], [null, null], [null, null], [null, null]];
}

export const DamperDynoChart = React.memo(function DamperDynoChart() {
  const platformId = useSimConfigStore((s) => s.tuning.platformId);
  const pinnedBaselineLabel = useSimConfigStore((s) => s.pinnedBaselineLabel);

  const hostRef = useRef<HTMLDivElement | null>(null);
  const overlayRef = useRef<HTMLCanvasElement | null>(null);
  const plotRef = useRef<uPlot | null>(null);
  const sizeRef = useRef<{ width: number; height: number }>({ width: 420, height: 180 });
  const hboSumRef = useRef<Float32Array | null>(null);
  const ghostAlignedRef = useRef<Float32Array | null>(null);

  useEffect(() => {
    const host = hostRef.current;
    const overlay = overlayRef.current;
    if (!host || !overlay) {
      return;
    }

    const domain = CHART_DOMAINS[platformId];
    const isCoilRc2t = platformId === 'superDeluxeCoil';
    const initialW = Math.max(260, Math.floor(host.clientWidth || 420));
    const initialH = Math.max(130, Math.floor(host.clientHeight || 180));
    sizeRef.current = { width: initialW, height: initialH };
    syncOverlayCanvasSize(overlay, initialW, initialH);

    const opts: uPlot.Options = {
      width: initialW,
      height: initialH,
      padding: [10, 12, 4, 4],
      legend: { show: false },
      cursor: { show: false },
      scales: {
        x: {
          time: false,
          auto: false,
          min: domain.velX[0],
          max: domain.velX[1],
        },
        y: {
          auto: false,
          min: domain.damperY[0],
          max: domain.damperY[1],
        },
      },
      axes: [
        createBaseAxis({
          size: 26,
          space: 44,
          values: (_u, splits) => splits.map((v) => v.toFixed(1)),
        }),
        createBaseAxis({
          size: 46,
          space: 28,
          values: (_u, splits) =>
            splits.map((v) => (Math.abs(v) >= 1000 ? `${(v / 1000).toFixed(1)}k` : `${Math.round(v)}`)),
        }),
      ],
      series: [
        {},
        {
          label: 'Ghost A',
          stroke: CHART_COLORS.ghost,
          width: 1.5,
          dash: [5, 4],
          points: { show: false },
        },
        {
          label: 'Damper Base',
          stroke: CHART_COLORS.damper,
          width: 2.2,
          points: { show: false },
        },
        {
          label: 'Damper + HBO @90%',
          stroke: CHART_COLORS.hbo,
          width: 1.6,
          show: isCoilRc2t,
          points: { show: false },
        },
      ],
      bands: isCoilRc2t
        ? [
            {
              series: [3, 2],
              fill: CHART_COLORS.hboFill,
            },
          ]
        : [],
      hooks: {
        draw: [
          (u) => drawCurveOutOfRange(u, isCoilRc2t ? [1, 2, 3] : [1, 2], domain.damperY[0], domain.damperY[1]),
          (u) => {
            const ctx = u.ctx;
            const pxRatio = uPlot.pxRatio || 1;
            const left = u.bbox.left;
            const right = u.bbox.left + u.bbox.width;
            const top = u.bbox.top;
            const bottom = u.bbox.top + u.bbox.height;
            const x0 = u.valToPos(0, 'x', true);
            const y0 = u.valToPos(0, 'y', true);

            ctx.save();
            ctx.strokeStyle = CHART_COLORS.zeroLine;
            ctx.lineWidth = Math.max(1, pxRatio);

            ctx.beginPath();
            ctx.moveTo(x0, top);
            ctx.lineTo(x0, bottom);
            ctx.moveTo(left, y0);
            ctx.lineTo(right, y0);
            ctx.stroke();

            ctx.fillStyle = 'rgba(139, 148, 158, 0.72)';
            ctx.font = `600 ${Math.round(9 * pxRatio)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
            ctx.textAlign = 'right';
            ctx.fillText('COMP +', right - 5 * pxRatio, top + 11 * pxRatio);
            ctx.textAlign = 'left';
            ctx.fillText('REB −', left + 5 * pxRatio, bottom - 5 * pxRatio);
            ctx.restore();
          },
        ],
      },
    };

    const u = new uPlot(opts, buildEmptyData(), host);
    plotRef.current = u;

    const syncStaticCurves = () => {
      const plot = plotRef.current;
      if (!plot) {
        return;
      }
      const curves = playbackController.getActiveCurves();
      if (!curves) {
        plot.setData(buildEmptyData(), false);
        return;
      }
      const n = curves.velocity_mps.length;

      if (!hboSumRef.current || hboSumRef.current.length !== n) {
        hboSumRef.current = new Float32Array(n);
      }
      const hboSum = hboSumRef.current;
      for (let i = 0; i < n; i++) {
        hboSum[i] = curves.damperForce_N[i]! + curves.hboForceAt90Pct_N[i]!;
      }

      const baseline = playbackController.getPinnedBaseline();
      const sameEnd =
        baseline &&
        SUSPENSION_MODELS[baseline.tuning.platformId].end === SUSPENSION_MODELS[platformId].end &&
        baseline.curves.damperForce_N.length === n;

      let ghostSeries: Float32Array | Array<number | null>;
      if (sameEnd && baseline) {
        if (!ghostAlignedRef.current || ghostAlignedRef.current.length !== n) {
          ghostAlignedRef.current = new Float32Array(n);
        }
        ghostAlignedRef.current.set(baseline.curves.damperForce_N);
        ghostSeries = ghostAlignedRef.current;
      } else {
        ghostSeries = new Array<number | null>(n).fill(null);
      }

      // Explicit locked scales: redraw() would re-apply uPlot's still-uncommitted (null) x scale
      // right after mount and leave the chart permanently blank (ISS-001).
      plot.batch(() => {
        plot.setData([curves.velocity_mps, ghostSeries, curves.damperForce_N, hboSum], false);
        plot.setScale('x', { min: domain.velX[0], max: domain.velX[1] });
        plot.setScale('y', { min: domain.damperY[0], max: domain.damperY[1] });
      });
    };

    const drawFrameOverlay = () => {
      const plot = plotRef.current;
      if (!plot) {
        return;
      }
      const { width, height } = sizeRef.current;
      const ctx = syncOverlayCanvasSize(overlay, width, height);
      if (!ctx) {
        return;
      }
      ctx.clearRect(0, 0, width, height);

      const frame = playbackController.getFrameView();

      // Draw subtle live hysteresis loop trail in Live Dyno mode
      if (frame.mode === 'liveDyno') {
        const slab = playbackController.getActiveSlab();
        const count = frame.liveTraceCount;
        if (slab && count > 2) {
          const box = getPlotBoxCss(plot);
          const start = Math.max(0, count - 140);
          ctx.save();
          ctx.beginPath();
          ctx.rect(box.left, box.top, box.width, box.height);
          ctx.clip();
          ctx.beginPath();
          let started = false;
          for (let i = start; i < count; i++) {
            const vx = Math.max(domain.velX[0], Math.min(domain.velX[1], slab.shaftVel_mps[i]!));
            const fy = Math.max(
              domain.damperY[0],
              Math.min(domain.damperY[1], slab.dampingForce_N[i]! + slab.hboForce_N[i]!),
            );
            const px = box.left + plot.valToPos(vx, 'x', false);
            const py = box.top + plot.valToPos(fy, 'y', false);
            if (!started) {
              ctx.moveTo(px, py);
              started = true;
            } else {
              ctx.lineTo(px, py);
            }
          }
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
          ctx.lineWidth = 1.5;
          ctx.stroke();
          ctx.restore();
        }
      }

      const baseline = playbackController.getPinnedBaseline();
      const sameEnd =
        baseline &&
        SUSPENSION_MODELS[baseline.tuning.platformId].end === SUSPENSION_MODELS[platformId].end;

      if (sameEnd && frame.ghost) {
        drawOperatingDot(
          ctx,
          plot,
          frame.ghost.shaftVel_mps,
          frame.ghost.dampingForce_N + frame.ghost.hboForce_N,
          CHART_COLORS.ghost,
          {
            isGhost: true,
            xMin: domain.velX[0],
            xMax: domain.velX[1],
            yMin: domain.damperY[0],
            yMax: domain.damperY[1],
          },
        );
      }

      const activeForce_N = frame.current.dampingForce_N + frame.current.hboForce_N;
      drawOperatingDot(
        ctx,
        plot,
        frame.current.shaftVel_mps,
        activeForce_N,
        frame.current.hboForce_N > 10 ? CHART_COLORS.hbo : CHART_COLORS.damper,
        {
          xMin: domain.velX[0],
          xMax: domain.velX[1],
          yMin: domain.damperY[0],
          yMax: domain.damperY[1],
        },
      );
    };

    syncStaticCurves();
    drawFrameOverlay();

    const unsubData = playbackController.subscribeData((reason: DataChangeReason) => {
      if (reason === 'trailRun' || reason === 'curves' || reason === 'baseline') {
        syncStaticCurves();
      }
    });

    const unsubFrame = playbackController.subscribeFrame(() => {
      drawFrameOverlay();
    });

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry || !plotRef.current) {
        return;
      }
      const nextW = Math.max(200, Math.floor(entry.contentRect.width));
      const nextH = Math.max(110, Math.floor(entry.contentRect.height));
      if (nextW === sizeRef.current.width && nextH === sizeRef.current.height) {
        return;
      }
      sizeRef.current = { width: nextW, height: nextH };
      plotRef.current.setSize({ width: nextW, height: nextH });
      drawFrameOverlay();
    });
    observer.observe(host);

    return () => {
      observer.disconnect();
      unsubData();
      unsubFrame();
      u.destroy();
      plotRef.current = null;
    };
  }, [platformId]);

  const domain = CHART_DOMAINS[platformId];

  return (
    <section className="chart-card" aria-label="Damper Force vs Velocity Chart">
      <header className="chart-card__header">
        <span className="chart-card__title">Damping Force vs. Velocity (Dyno)</span>
        <span className="chart-card__meta">
          ±{domain.velX[1].toFixed(1)} m/s · {(domain.damperY[0] / 1000).toFixed(1)}…+
          {(domain.damperY[1] / 1000).toFixed(1)} kN
        </span>
      </header>
      <div className="chart-card__legend">
        <span className="chart-legend-item">
          <i style={{ background: CHART_COLORS.damper }} /> Dual-Slope Damper
        </span>
        {platformId === 'superDeluxeCoil' && (
          <span className="chart-legend-item">
            <i style={{ background: CHART_COLORS.hbo }} /> +HBO @ 90%
          </span>
        )}
        {pinnedBaselineLabel && (
          <span className="chart-legend-item chart-legend-item--ghost">
            <i style={{ background: CHART_COLORS.ghost }} /> Ghost A
          </span>
        )}
      </div>
      <div className="chart-card__canvas-wrap" ref={hostRef}>
        <canvas className="chart-overlay-canvas" ref={overlayRef} />
      </div>
    </section>
  );
});
