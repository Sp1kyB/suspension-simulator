/**
 * Travel (%) & Terrain z_r vs. Time Fixed-Axis uPlot Chart + Interactive Scrub Overlay (M3-03)
 * Keeps Y fixed at 0–105% stroke, renders Static Sag & 98% Bottom-Out guides, Ghost A trace,
 * and imperatively draws the 60 fps playhead hairline and operating dot on the overlay canvas.
 */

import React, { useEffect, useRef } from 'react';
import uPlot from 'uplot';
import { useSimConfigStore } from '../store/useSimConfigStore';
import { type DataChangeReason, playbackController } from '../telemetry/playbackController';
import {
  CHART_COLORS,
  CHART_DOMAINS,
  createBaseAxis,
  drawOperatingDot,
  getPlotBoxCss,
  syncOverlayCanvasSize,
} from './uPlotTheme';

function buildEmptyData(): uPlot.AlignedData {
  return [[0, 8], [null, null], [null, null], [null, null]];
}

export const TravelTraceChart = React.memo(function TravelTraceChart() {
  const platformId = useSimConfigStore((s) => s.tuning.platformId);
  const pinnedBaselineLabel = useSimConfigStore((s) => s.pinnedBaselineLabel);

  const hostRef = useRef<HTMLDivElement | null>(null);
  const overlayRef = useRef<HTMLCanvasElement | null>(null);
  const plotRef = useRef<uPlot | null>(null);
  const sizeRef = useRef<{ width: number; height: number }>({ width: 420, height: 190 });
  const scrubbingRef = useRef(false);

  // Reusable zero-GC scratch arrays for normalized terrain & aligned ghost stroke
  const terrainPctRef = useRef<Float32Array | null>(null);
  const ghostPctRef = useRef<Float32Array | null>(null);

  useEffect(() => {
    const host = hostRef.current;
    const overlay = overlayRef.current;
    if (!host || !overlay) {
      return;
    }

    const domain = CHART_DOMAINS[platformId];
    const initialW = Math.max(260, Math.floor(host.clientWidth || 420));
    const initialH = Math.max(130, Math.floor(host.clientHeight || 190));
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
          max: 8,
        },
        y: {
          auto: false,
          min: domain.travelY[0],
          max: domain.travelY[1],
        },
      },
      axes: [
        createBaseAxis({
          size: 26,
          space: 44,
          values: (_u, splits) => splits.map((v) => `${v.toFixed(1)}s`),
        }),
        createBaseAxis({
          size: 46,
          space: 28,
          values: (_u, splits) => splits.map((v) => `${Math.round(v)}%`),
        }),
      ],
      series: [
        {},
        {
          label: 'Terrain z_r (norm)',
          stroke: CHART_COLORS.terrain,
          fill: CHART_COLORS.terrainFill,
          width: 1.2,
          points: { show: false },
        },
        {
          label: 'Ghost A Travel',
          stroke: CHART_COLORS.ghost,
          width: 1.5,
          dash: [5, 4],
          points: { show: false },
        },
        {
          label: 'Travel (%)',
          stroke: CHART_COLORS.travel,
          width: 2.0,
          points: { show: false },
        },
      ],
      hooks: {
        draw: [
          (u) => {
            const ctx = u.ctx;
            const pxRatio = uPlot.pxRatio || 1;
            const left = u.bbox.left;
            const right = u.bbox.left + u.bbox.width;

            // Bottom-out 98% threshold line
            const yBo = u.valToPos(98, 'y', true);
            ctx.save();
            ctx.strokeStyle = CHART_COLORS.bottomOutLine;
            ctx.lineWidth = Math.max(1, pxRatio);
            ctx.setLineDash([4 * pxRatio, 3 * pxRatio]);
            ctx.beginPath();
            ctx.moveTo(left, yBo);
            ctx.lineTo(right, yBo);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.fillStyle = CHART_COLORS.bottomOutLine;
            ctx.font = `600 ${Math.round(8.5 * pxRatio)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
            ctx.textAlign = 'right';
            ctx.fillText('BO 98%', right - 4 * pxRatio, yBo - 3 * pxRatio);

            // Static sag reference line
            const sag = playbackController.getActiveStaticSag();
            if (sag && sag.staticSagPct >= 0 && sag.staticSagPct <= 105) {
              const ySag = u.valToPos(sag.staticSagPct, 'y', true);
              ctx.strokeStyle = CHART_COLORS.sagLine;
              ctx.lineWidth = Math.max(1, pxRatio);
              ctx.setLineDash([5 * pxRatio, 4 * pxRatio]);
              ctx.beginPath();
              ctx.moveTo(left, ySag);
              ctx.lineTo(right, ySag);
              ctx.stroke();
              ctx.setLineDash([]);
              ctx.fillStyle = CHART_COLORS.sagLine;
              ctx.textAlign = 'left';
              ctx.fillText(`SAG ${sag.staticSagPct.toFixed(1)}%`, left + 4 * pxRatio, ySag - 3 * pxRatio);
            }
            ctx.restore();
          },
        ],
      },
    };

    const u = new uPlot(opts, buildEmptyData(), host);
    plotRef.current = u;

    const syncTraceData = () => {
      const plot = plotRef.current;
      if (!plot) {
        return;
      }
      const slab = playbackController.getActiveSlab();
      if (!slab) {
        plot.setData(buildEmptyData(), false);
        return;
      }

      const frame = playbackController.getFrameView();
      const count =
        frame.mode === 'trailRun'
          ? slab.sampleCount
          : Math.max(0, Math.min(frame.liveTraceCount, slab.sampleCount));

      if (count < 2) {
        return;
      }

      // Slice views when live ring is partially filled (zero copy of underlying slab)
      const timeArr = count === slab.sampleCount ? slab.time_s : slab.time_s.subarray(0, count);
      const strokeArr =
        count === slab.sampleCount ? slab.strokePct : slab.strokePct.subarray(0, count);

      if (!terrainPctRef.current || terrainPctRef.current.length !== count) {
        terrainPctRef.current = new Float32Array(count);
      }
      const terrainPct = terrainPctRef.current;
      let zMin = Infinity;
      let zMax = -Infinity;
      for (let i = 0; i < count; i++) {
        const z = slab.terrainZ_m[i]!;
        if (z < zMin) zMin = z;
        if (z > zMax) zMax = z;
      }
      const zSpan = zMax - zMin;
      if (zSpan > 1e-4) {
        const scale = 36 / zSpan;
        for (let i = 0; i < count; i++) {
          terrainPct[i] = (slab.terrainZ_m[i]! - zMin) * scale;
        }
      } else {
        terrainPct.fill(0);
      }

      // Align Ghost A trace by time lookup (Trail Run only)
      const baseline = playbackController.getPinnedBaseline();
      let ghostSeries: Float32Array | Array<number | null>;
      if (frame.mode === 'trailRun' && baseline?.slab && baseline.slab.sampleCount > 1) {
        if (!ghostPctRef.current || ghostPctRef.current.length !== count) {
          ghostPctRef.current = new Float32Array(count);
        }
        const ghostArr = ghostPctRef.current;
        const bSlab = baseline.slab;
        const bMaxIdx = bSlab.sampleCount - 1;
        const bT0 = bSlab.time_s[0] ?? 0;
        const bRate = bSlab.sampleRate_Hz;
        for (let i = 0; i < count; i++) {
          const t = timeArr[i]!;
          const idx = Math.max(0, Math.min(bMaxIdx, Math.round((t - bT0) * bRate)));
          ghostArr[i] = t <= bSlab.duration_s ? bSlab.strokePct[idx]! : Number.NaN;
        }
        ghostSeries = ghostArr;
      } else {
        ghostSeries = new Array<number | null>(count).fill(null);
      }

      const xMin = frame.mode === 'trailRun' ? 0 : Math.max(0, timeArr[count - 1]! - 5);
      const xMax = frame.mode === 'trailRun' ? Math.max(1, slab.duration_s) : Math.max(5, timeArr[count - 1]!);

      plot.batch(() => {
        plot.setScale('x', { min: xMin, max: xMax });
        plot.setData([timeArr, terrainPct, ghostSeries, strokeArr], false);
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
      const box = getPlotBoxCss(plot);
      if (box.width <= 0 || box.height <= 0) {
        return;
      }

      const xMin = plot.scales.x?.min ?? 0;
      const xMax = plot.scales.x?.max ?? 8;
      const t = frame.current.time_s;

      if (t >= xMin && t <= xMax) {
        const px = box.left + plot.valToPos(t, 'x', false);
        ctx.save();
        ctx.strokeStyle = CHART_COLORS.playhead;
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.moveTo(px, box.top);
        ctx.lineTo(px, box.top + box.height);
        ctx.stroke();
        ctx.restore();
      }

      if (frame.mode === 'trailRun' && frame.ghost && t <= (playbackController.getPinnedBaseline()?.slab?.duration_s ?? 0)) {
        drawOperatingDot(ctx, plot, t, frame.ghost.strokePct, CHART_COLORS.ghost, {
          isGhost: true,
          xMin,
          xMax,
          yMin: domain.travelY[0],
          yMax: domain.travelY[1],
        });
      }

      const dotColor = frame.current.bottomOutActive
        ? CHART_COLORS.bottomOutLine
        : CHART_COLORS.travel;
      drawOperatingDot(ctx, plot, t, frame.current.strokePct, dotColor, {
        xMin,
        xMax,
        yMin: domain.travelY[0],
        yMax: domain.travelY[1],
      });

      // Compact Canvas 2D status readout pill (0 React re-renders)
      const statusSuffix = frame.current.bottomOutActive
        ? ' · BO!'
        : frame.current.airborne
          ? ' · AIR'
          : '';
      const label = `${t.toFixed(2)}s · ${frame.current.strokePct.toFixed(1)}%${statusSuffix}`;
      ctx.save();
      ctx.font = '600 9.5px ui-monospace, SFMono-Regular, Menlo, monospace';
      const tw = ctx.measureText(label).width;
      const pillW = tw + 12;
      const pillH = 17;
      const pillX = box.left + 6;
      const pillY = box.top + 5;
      ctx.fillStyle = CHART_COLORS.badgeBg;
      ctx.strokeStyle = frame.current.bottomOutActive
        ? CHART_COLORS.bottomOutLine
        : frame.current.airborne
          ? CHART_COLORS.terrain
          : CHART_COLORS.badgeBorder;
      ctx.lineWidth = 1;
      ctx.fillRect(pillX, pillY, pillW, pillH);
      ctx.strokeRect(pillX, pillY, pillW, pillH);
      ctx.fillStyle = '#e2e8f0';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, pillX + 6, pillY + pillH * 0.5 + 0.5);
      ctx.restore();
    };

    const scrubFromPointer = (clientX: number) => {
      const plot = plotRef.current;
      if (!plot) {
        return;
      }
      if (playbackController.getFrameView().mode !== 'trailRun') {
        return;
      }
      const rect = plot.over.getBoundingClientRect();
      const relX = clientX - rect.left;
      const t = plot.posToVal(relX, 'x');
      if (Number.isFinite(t)) {
        playbackController.scrubTo(t);
      }
    };

    const handlePointerDown = (ev: PointerEvent) => {
      if (playbackController.getFrameView().mode !== 'trailRun') {
        return;
      }
      scrubbingRef.current = true;
      host.setPointerCapture(ev.pointerId);
      scrubFromPointer(ev.clientX);
    };

    const handlePointerMove = (ev: PointerEvent) => {
      if (!scrubbingRef.current) {
        return;
      }
      scrubFromPointer(ev.clientX);
    };

    const handlePointerUp = (ev: PointerEvent) => {
      if (!scrubbingRef.current) {
        return;
      }
      scrubbingRef.current = false;
      try {
        host.releasePointerCapture(ev.pointerId);
      } catch {
        // Ignore if capture was already released
      }
    };

    host.addEventListener('pointerdown', handlePointerDown);
    host.addEventListener('pointermove', handlePointerMove);
    host.addEventListener('pointerup', handlePointerUp);
    host.addEventListener('pointercancel', handlePointerUp);

    syncTraceData();
    drawFrameOverlay();

    const unsubData = playbackController.subscribeData((reason: DataChangeReason) => {
      if (reason === 'trailRun' || reason === 'baseline' || reason === 'liveTrace') {
        syncTraceData();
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
      host.removeEventListener('pointerdown', handlePointerDown);
      host.removeEventListener('pointermove', handlePointerMove);
      host.removeEventListener('pointerup', handlePointerUp);
      host.removeEventListener('pointercancel', handlePointerUp);
      observer.disconnect();
      unsubData();
      unsubFrame();
      u.destroy();
      plotRef.current = null;
    };
  }, [platformId]);

  return (
    <section className="chart-card" aria-label="Travel and Terrain Trace Chart">
      <header className="chart-card__header">
        <span className="chart-card__title">Travel (%) &amp; Terrain z_r vs. Time</span>
        <span className="chart-card__meta">Fixed 0–105% Stroke · Drag to Scrub</span>
      </header>
      <div className="chart-card__legend">
        <span className="chart-legend-item">
          <i style={{ background: CHART_COLORS.travel }} /> Travel %
        </span>
        <span className="chart-legend-item">
          <i style={{ background: CHART_COLORS.terrain }} /> Terrain (norm)
        </span>
        {pinnedBaselineLabel && (
          <span className="chart-legend-item chart-legend-item--ghost">
            <i style={{ background: CHART_COLORS.ghost }} /> Ghost A
          </span>
        )}
      </div>
      <div className="chart-card__canvas-wrap chart-card__canvas-wrap--scrub" ref={hostRef}>
        <canvas className="chart-overlay-canvas" ref={overlayRef} />
      </div>
    </section>
  );
});
