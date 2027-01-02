/**
 * Travel (%) & Terrain z_r vs. Time Fixed-Axis uPlot Chart + Interactive Scrub Overlay (M3-03)
 * Keeps Y fixed at 0–105% stroke, renders Static Sag & 98% Bottom-Out guides, Ghost A trace,
 * and imperatively draws the 60 fps playhead hairline and operating dot on the overlay canvas.
 */

import React, { useEffect, useRef } from 'react';
import uPlot from 'uplot';
import { getBermSections_m } from '../physics/tracks/scenarios';
import { useSimConfigStore } from '../store/useSimConfigStore';
import { type DataChangeReason, playbackController } from '../telemetry/playbackController';
import {
  CHART_COLORS,
  CHART_DOMAINS,
  type CssPlotBox,
  createBaseAxis,
  drawOperatingDot,
  getPlotBoxCss,
  syncOverlayCanvasSize,
} from './uPlotTheme';

/**
 * In Live mode the base trace is redrawn at most once per this much simulated time. The overlay
 * draws the samples in between, so the trace still reaches the playhead on every frame.
 */
const LIVE_REDRAW_INTERVAL_S = 0.1;
const LIVE_WINDOW_S = 5;

/** `buf` if it already holds `length` samples, else a new array. */
function ensureLength(buf: Float32Array | null, length: number): Float32Array {
  return buf?.length === length ? buf : new Float32Array(length);
}

function buildEmptyData(): uPlot.AlignedData {
  return [[0, 8], [null, null], [null, null], [null, null]];
}

/**
 * Mark the berms of the Trail Run on screen: a shaded band, the terrain line picked out, and a
 * label. Distance becomes time at that run's own speed, not at the slider's.
 */
function drawBerms(u: uPlot, pxRatio: number) {
  if (playbackController.getFrameView().mode !== 'trailRun') return;
  const trail = playbackController.getLastTrailRun()?.trail;
  if (!trail) return;
  const sections = getBermSections_m(trail.scenarioId);
  if (sections.length === 0) return;

  const { ctx, bbox } = u;
  const [time = [], terrain = []] = u.data ?? [];
  ctx.save();
  ctx.beginPath();
  ctx.rect(bbox.left, bbox.top, bbox.width, bbox.height);
  ctx.clip();
  ctx.font = `600 ${Math.round(8.5 * pxRatio)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.textAlign = 'center';
  for (const [start_m, end_m] of sections) {
    const from_s = start_m / trail.riderSpeed_mps;
    const to_s = end_m / trail.riderSpeed_mps;
    const x0 = u.valToPos(from_s, 'x', true);
    const x1 = u.valToPos(to_s, 'x', true);
    ctx.fillStyle = CHART_COLORS.bermFill;
    ctx.fillRect(x0, bbox.top, x1 - x0, bbox.height);

    ctx.strokeStyle = CHART_COLORS.berm;
    ctx.lineWidth = 2.5 * pxRatio;
    ctx.beginPath();
    let started = false;
    for (let i = 0; i < time.length; i++) {
      const t = time[i]!;
      if (t < from_s) continue;
      if (t > to_s) break;
      const x = u.valToPos(t, 'x', true);
      const y = u.valToPos(terrain[i] ?? 0, 'y', true);
      if (started) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
      started = true;
    }
    ctx.stroke();

    // At the foot of the band: clear of the readout pill and the travel trace
    const centre = (x0 + x1) / 2;
    const bottom = bbox.top + bbox.height;
    ctx.fillStyle = CHART_COLORS.badgeBg;
    ctx.beginPath();
    ctx.roundRect(centre - 14 * pxRatio, bottom - 14 * pxRatio, 28 * pxRatio, 12 * pxRatio, 6 * pxRatio);
    ctx.fill();
    ctx.fillStyle = CHART_COLORS.berm;
    ctx.fillText('BERM', centre, bottom - 5 * pxRatio);
  }
  ctx.restore();
}

export const TravelTraceChart = React.memo(function TravelTraceChart() {
  const platformId = useSimConfigStore((s) => s.tuning.platformId);
  const pinnedBaselineLabel = useSimConfigStore((s) => s.pinnedBaselineLabel);
  const hasBerms = useSimConfigStore(
    (s) => s.simulationMode === 'trailRun' && getBermSections_m(s.trail.scenarioId).length > 0,
  );

  const hostRef = useRef<HTMLDivElement | null>(null);
  const overlayRef = useRef<HTMLCanvasElement | null>(null);
  const plotRef = useRef<uPlot | null>(null);
  const sizeRef = useRef<{ width: number; height: number }>({ width: 420, height: 190 });
  const scrubbingRef = useRef(false);

  // Reusable full-slab scratch arrays: normalized terrain, aligned ghost stroke, and an all-null
  // series for when there is no ghost
  const terrainPctRef = useRef<Float32Array | null>(null);
  const ghostPctRef = useRef<Float32Array | null>(null);
  const noGhostRef = useRef<null[]>([]);
  // uPlot repaints from its data at any time (e.g. on resize) but the live slab is a view into a
  // ring that keeps changing, so live redraws hand it a copy
  const liveTimeRef = useRef<Float32Array | null>(null);
  const liveStrokeRef = useRef<Float32Array | null>(null);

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
      padding: [10, 22, 4, 4],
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

            drawBerms(u, pxRatio);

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
              ctx.textAlign = 'left';
              const sagLabel = `SAG ${sag.staticSagPct.toFixed(1)}%`;
              // Dark pill so the label stays legible where the travel trace runs through it
              ctx.fillStyle = CHART_COLORS.badgeBg;
              ctx.beginPath();
              ctx.roundRect(
                left + 2 * pxRatio,
                ySag - 13 * pxRatio,
                // 8.5 px monospace advances 0.6 em per character
                (sagLabel.length * 5.1 + 6) * pxRatio,
                12 * pxRatio,
                6 * pxRatio,
              );
              ctx.fill();
              ctx.fillStyle = CHART_COLORS.sagLine;
              ctx.fillText(sagLabel, left + 5 * pxRatio, ySag - 3.5 * pxRatio);
            }
            ctx.restore();
          },
        ],
      },
    };

    const u = new uPlot(opts, buildEmptyData(), host);
    plotRef.current = u;

    /** Live time of the last base redraw; samples after it are drawn on the overlay. */
    let liveDrawnTo_s = Number.NEGATIVE_INFINITY;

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
      const isLive = frame.mode !== 'trailRun';
      const capacity = slab.sampleCount;
      const count = isLive
        ? Math.max(0, Math.min(playbackController.getLiveTraceCount(), capacity))
        : capacity;

      liveDrawnTo_s = Number.NEGATIVE_INFINITY;
      if (count < 2) {
        return;
      }

      let timeArr = slab.time_s;
      let strokeArr = slab.strokePct;
      if (isLive) {
        liveTimeRef.current = ensureLength(liveTimeRef.current, capacity);
        liveStrokeRef.current = ensureLength(liveStrokeRef.current, capacity);
        liveTimeRef.current.set(slab.time_s);
        liveStrokeRef.current.set(slab.strokePct);
        timeArr = liveTimeRef.current.subarray(0, count);
        strokeArr = liveStrokeRef.current.subarray(0, count);
      }

      terrainPctRef.current = ensureLength(terrainPctRef.current, capacity);
      const terrainPct = terrainPctRef.current.subarray(0, count);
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
      let ghostSeries: Float32Array | null[];
      if (frame.mode === 'trailRun' && baseline?.slab && baseline.slab.sampleCount > 1) {
        ghostPctRef.current = ensureLength(ghostPctRef.current, count);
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
        // May be longer than the trace: uPlot reads only as far as the time channel goes
        while (noGhostRef.current.length < capacity) {
          noGhostRef.current.push(null);
        }
        ghostSeries = noGhostRef.current;
      }

      let xMin = 0;
      let xMax = Math.max(1, slab.duration_s);
      if (isLive) {
        liveDrawnTo_s = timeArr[count - 1]!;
        // Leave room for the samples that arrive before the next base redraw
        xMax = Math.max(LIVE_WINDOW_S, liveDrawnTo_s + LIVE_REDRAW_INTERVAL_S);
        xMin = xMax - LIVE_WINDOW_S;
      }

      plot.batch(() => {
        plot.setScale('x', { min: xMin, max: xMax });
        plot.setData([timeArr, terrainPct, ghostSeries, strokeArr], false);
      });
    };

    /** True when the base trace is due: interval elapsed, or time jumped back to a new session. */
    const isLiveRedrawDue = () => {
      const t = playbackController.getFrameView().current.time_s;
      return !(t >= liveDrawnTo_s && t < liveDrawnTo_s + LIVE_REDRAW_INTERVAL_S);
    };

    /** Continue the base trace up to the newest sample. */
    const drawLiveTail = (ctx: CanvasRenderingContext2D, plot: uPlot, box: CssPlotBox) => {
      const slab = playbackController.getActiveSlab();
      const last = playbackController.getLiveTraceCount() - 1;
      if (!slab || !Number.isFinite(liveDrawnTo_s) || !(slab.time_s[last]! > liveDrawnTo_s)) {
        return;
      }
      ctx.save();
      ctx.beginPath();
      ctx.rect(box.left, box.top, box.width, box.height);
      ctx.clip();
      ctx.strokeStyle = CHART_COLORS.travel;
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = last; i >= 0; i--) {
        const time_s = slab.time_s[i]!;
        const x = box.left + plot.valToPos(time_s, 'x', false);
        const y = box.top + plot.valToPos(slab.strokePct[i]!, 'y', false);
        if (i === last) {
          ctx.moveTo(x, y);
        } else {
          ctx.lineTo(x, y);
        }
        if (time_s <= liveDrawnTo_s) {
          break;
        }
      }
      ctx.stroke();
      ctx.restore();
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

      if (frame.mode !== 'trailRun') {
        drawLiveTail(ctx, plot, box);
      }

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
      // 'curves' means a parameter edit, which can move the sag line even while live time is paused
      if (reason !== 'liveTrace' || isLiveRedrawDue()) {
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
        {hasBerms && (
          <span className="chart-legend-item">
            <i style={{ background: CHART_COLORS.berm }} /> Berm
          </span>
        )}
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
