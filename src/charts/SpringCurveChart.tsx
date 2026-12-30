/**
 * Spring Force vs. Stroke Fixed-Axis uPlot Chart + 60 fps Canvas 2D Overlay (M3-03)
 * Redraws base uPlot curves ONLY on data/config change; moves operating dot imperatively.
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
  syncOverlayCanvasSize,
} from './uPlotTheme';

function buildEmptyData(): uPlot.AlignedData {
  return [[0, 1], [null, null], [null, null], [null, null]];
}

export const SpringCurveChart = React.memo(function SpringCurveChart() {
  const platformId = useSimConfigStore((s) => s.tuning.platformId);
  const pinnedBaselineLabel = useSimConfigStore((s) => s.pinnedBaselineLabel);

  const hostRef = useRef<HTMLDivElement | null>(null);
  const overlayRef = useRef<HTMLCanvasElement | null>(null);
  const plotRef = useRef<uPlot | null>(null);
  const sizeRef = useRef<{ width: number; height: number }>({ width: 420, height: 180 });
  const ghostAlignedRef = useRef<Float32Array | null>(null);

  useEffect(() => {
    const host = hostRef.current;
    const overlay = overlayRef.current;
    if (!host || !overlay) {
      return;
    }

    const domain = CHART_DOMAINS[platformId];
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
          min: 0,
          max: domain.strokeMax_mm,
        },
        y: {
          auto: false,
          min: domain.springY[0],
          max: domain.springY[1],
        },
      },
      axes: [
        createBaseAxis({
          size: 26,
          space: 44,
          values: (_u, splits) => splits.map((v) => `${Math.round(v)}`),
        }),
        createBaseAxis({
          size: 46,
          space: 28,
          values: (_u, splits) => splits.map((v) => (v >= 1000 ? `${(v / 1000).toFixed(1)}k` : `${Math.round(v)}`)),
        }),
      ],
      series: [
        {},
        {
          label: 'Ghost A (Dyn)',
          stroke: CHART_COLORS.ghost,
          width: 1.5,
          dash: [5, 4],
          points: { show: false },
        },
        {
          label: 'Static (γ=1.0)',
          stroke: CHART_COLORS.springStatic,
          width: 1.5,
          dash: [3, 3],
          points: { show: false },
        },
        {
          label: 'Dynamic (γ=1.3)',
          stroke: CHART_COLORS.springDynamic,
          width: 2.2,
          points: { show: false },
        },
      ],
      hooks: {
        draw: [
          (u) => drawCurveOutOfRange(u, [1, 2, 3], domain.springY[0], domain.springY[1]),
          (u) => {
            const ctx = u.ctx;
            const pxRatio = uPlot.pxRatio || 1;
            const top = u.bbox.top;
            const bottom = u.bbox.top + u.bbox.height;

            // HBO active zone shading (final 20% stroke) on RC2T
            if (domain.hboStart_mm !== null) {
              const xHbo = u.valToPos(domain.hboStart_mm, 'x', true);
              const xEnd = u.valToPos(domain.strokeMax_mm, 'x', true);
              ctx.save();
              ctx.fillStyle = CHART_COLORS.hboFill;
              ctx.fillRect(xHbo, top, Math.max(0, xEnd - xHbo), u.bbox.height);
              ctx.fillStyle = CHART_COLORS.hbo;
              ctx.font = `${Math.round(9 * pxRatio)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
              ctx.textAlign = 'right';
              ctx.fillText('HBO', xEnd - 4 * pxRatio, top + 11 * pxRatio);
              ctx.restore();
            }

            // Static sag vertical reference line
            const sag = playbackController.getActiveStaticSag();
            if (sag) {
              const sagMm = sag.staticSag_m * 1000;
              if (sagMm >= 0 && sagMm <= domain.strokeMax_mm) {
                const xSag = u.valToPos(sagMm, 'x', true);
                ctx.save();
                ctx.strokeStyle = CHART_COLORS.sagLine;
                ctx.lineWidth = Math.max(1, pxRatio);
                ctx.setLineDash([4 * pxRatio, 3 * pxRatio]);
                ctx.beginPath();
                ctx.moveTo(xSag, top);
                ctx.lineTo(xSag, bottom);
                ctx.stroke();
                ctx.setLineDash([]);
                ctx.fillStyle = CHART_COLORS.sagLine;
                ctx.font = `600 ${Math.round(9 * pxRatio)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
                ctx.textAlign = sagMm > domain.strokeMax_mm * 0.72 ? 'right' : 'left';
                const labelX = sagMm > domain.strokeMax_mm * 0.72 ? xSag - 4 * pxRatio : xSag + 4 * pxRatio;
                ctx.fillText(`SAG ${sagMm.toFixed(1)}mm`, labelX, top + 11 * pxRatio);
                ctx.restore();
              }
            }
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
      const n = curves.stroke_mm.length;
      const baseline = playbackController.getPinnedBaseline();
      const sameStrokeDomain =
        baseline &&
        SUSPENSION_MODELS[baseline.tuning.platformId].maxStroke_m ===
          SUSPENSION_MODELS[platformId].maxStroke_m &&
        baseline.curves.dynamicSpringForce_N.length === n;

      let ghostSeries: Float32Array | Array<number | null>;
      if (sameStrokeDomain && baseline) {
        if (!ghostAlignedRef.current || ghostAlignedRef.current.length !== n) {
          ghostAlignedRef.current = new Float32Array(n);
        }
        ghostAlignedRef.current.set(baseline.curves.dynamicSpringForce_N);
        ghostSeries = ghostAlignedRef.current;
      } else {
        ghostSeries = new Array<number | null>(n).fill(null);
      }

      // Explicit locked scales: redraw() would re-apply uPlot's still-uncommitted (null) x scale
      // right after mount and leave the chart permanently blank (ISS-001).
      plot.batch(() => {
        plot.setData(
          [curves.stroke_mm, ghostSeries, curves.staticSpringForce_N, curves.dynamicSpringForce_N],
          false,
        );
        plot.setScale('x', { min: 0, max: domain.strokeMax_mm });
        plot.setScale('y', { min: domain.springY[0], max: domain.springY[1] });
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
      const baseline = playbackController.getPinnedBaseline();
      const sameEnd =
        baseline &&
        SUSPENSION_MODELS[baseline.tuning.platformId].maxStroke_m ===
          SUSPENSION_MODELS[platformId].maxStroke_m;

      if (sameEnd && frame.ghost) {
        drawOperatingDot(
          ctx,
          plot,
          frame.ghost.stroke_m * 1000,
          frame.ghost.springForce_N,
          CHART_COLORS.ghost,
          {
            isGhost: true,
            xMin: 0,
            xMax: domain.strokeMax_mm,
            yMin: domain.springY[0],
            yMax: domain.springY[1],
          },
        );
      }

      drawOperatingDot(
        ctx,
        plot,
        frame.current.stroke_m * 1000,
        frame.current.springForce_N,
        CHART_COLORS.springDynamic,
        {
          xMin: 0,
          xMax: domain.strokeMax_mm,
          yMin: domain.springY[0],
          yMax: domain.springY[1],
        },
      );
    };

    syncStaticCurves();
    drawFrameOverlay();

    const unsubData = playbackController.subscribeData((reason: DataChangeReason) => {
      // Never trigger uPlot redraw on 60 Hz rolling liveTrace ticks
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
    <section className="chart-card" aria-label="Spring Force vs Stroke Chart">
      <header className="chart-card__header">
        <span className="chart-card__title">Spring Force vs. Stroke</span>
        <span className="chart-card__meta">
          0–{domain.strokeMax_mm} mm · 0–{(domain.springY[1] / 1000).toFixed(0)} kN
        </span>
      </header>
      <div className="chart-card__legend">
        <span className="chart-legend-item">
          <i style={{ background: CHART_COLORS.springDynamic }} /> Dyn (γ=1.3)
        </span>
        <span className="chart-legend-item">
          <i style={{ background: CHART_COLORS.springStatic }} /> Static (γ=1.0)
        </span>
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
