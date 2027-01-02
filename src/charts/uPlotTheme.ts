/**
 * Fixed-Axis Engineering Dark-Mode Theme & Canvas 2D Helpers for uPlot (M3-03)
 * Source of Truth: implementation_plan.md §1.1, §3.2, §4
 */

import uPlot from 'uplot';
import 'uplot/dist/uPlot.min.css';
import type { SuspensionPlatformId } from '../types/contracts';

export const CHART_COLORS = {
  bg: '#0d131a',
  cardBg: '#111821',
  grid: 'rgba(139, 148, 158, 0.14)',
  axis: '#8b949e',
  zeroLine: 'rgba(139, 148, 158, 0.42)',
  travel: '#38bdf8',
  terrain: '#a78bfa',
  terrainFill: 'rgba(167, 139, 250, 0.12)',
  berm: '#34d399',
  bermFill: 'rgba(52, 211, 153, 0.10)',
  springStatic: '#60a5fa',
  springDynamic: '#34d399',
  damper: '#38bdf8',
  hbo: '#f43f5e',
  hboFill: 'rgba(244, 63, 94, 0.16)',
  ghost: 'rgba(253, 224, 189, 0.85)',
  sagLine: '#f59e0b',
  bottomOutLine: '#ef4444',
  dotCore: '#f8fafc',
  dotStroke: '#0b0f14',
  outOfRange: '#f97316',
  playhead: 'rgba(248, 250, 252, 0.65)',
  badgeBg: 'rgba(13, 19, 26, 0.88)',
  badgeBorder: 'rgba(148, 163, 184, 0.30)',
} as const;

export interface PlatformChartDomain {
  readonly strokeMax_mm: number;
  readonly springY: readonly [number, number];
  readonly velX: readonly [number, number];
  readonly damperY: readonly [number, number];
  readonly travelY: readonly [number, number];
  readonly hboStart_mm: number | null;
}

/**
 * Locked component chart domains so A/B tuning comparisons remain visually honest (§4).
 */
export const CHART_DOMAINS: Readonly<Record<SuspensionPlatformId, PlatformChartDomain>> = {
  fox38: {
    strokeMax_mm: 170,
    springY: [0, 6000],
    velX: [-3.5, 3.5],
    damperY: [-3000, 2500],
    travelY: [0, 105],
    hboStart_mm: null,
  },
  floatX2: {
    strokeMax_mm: 65,
    springY: [0, 14000],
    velX: [-1.6, 1.6],
    damperY: [-6500, 4500],
    travelY: [0, 105],
    hboStart_mm: null,
  },
  superDeluxeCoil: {
    strokeMax_mm: 65,
    springY: [0, 14000],
    velX: [-1.6, 1.6],
    damperY: [-6500, 4500],
    travelY: [0, 105],
    hboStart_mm: 52,
  },
};

export interface CssPlotBox {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

/** Convert uPlot's canvas-pixel bbox into CSS pixels relative to the uPlot root. */
export function getPlotBoxCss(u: uPlot): CssPlotBox {
  const pxRatio = uPlot.pxRatio || (typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1);
  return {
    left: u.bbox.left / pxRatio,
    top: u.bbox.top / pxRatio,
    width: u.bbox.width / pxRatio,
    height: u.bbox.height / pxRatio,
  };
}

/** Synchronize an overlay `<canvas>` backing store with the container CSS size and DPR. */
export function syncOverlayCanvasSize(
  canvas: HTMLCanvasElement,
  widthCss: number,
  heightCss: number,
): CanvasRenderingContext2D | null {
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  const targetW = Math.max(1, Math.round(widthCss * dpr));
  const targetH = Math.max(1, Math.round(heightCss * dpr));
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return null;
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return ctx;
}

export interface OperatingDotOptions {
  readonly radius?: number;
  readonly fill?: string;
  readonly ringColor?: string;
  readonly isGhost?: boolean;
  readonly xMin: number;
  readonly xMax: number;
  readonly yMin: number;
  readonly yMax: number;
}

/**
 * Draw an operating dot on the overlay Canvas 2D layer in CSS pixels.
 * When the operating point exceeds the fixed axis domain, clamps to the border
 * and renders an amber out-of-range marker pill ("OOR") instead of auto-scaling.
 */
export function drawOperatingDot(
  ctx: CanvasRenderingContext2D,
  u: uPlot,
  xVal: number,
  yVal: number,
  color: string,
  options: OperatingDotOptions,
): void {
  if (!Number.isFinite(xVal) || !Number.isFinite(yVal)) {
    return;
  }

  const box = getPlotBoxCss(u);
  if (box.width <= 0 || box.height <= 0) {
    return;
  }

  const xClamped = Math.max(options.xMin, Math.min(options.xMax, xVal));
  const yClamped = Math.max(options.yMin, Math.min(options.yMax, yVal));
  const outOfRange =
    xVal < options.xMin || xVal > options.xMax || yVal < options.yMin || yVal > options.yMax;

  const px = box.left + u.valToPos(xClamped, 'x', false);
  const py = box.top + u.valToPos(yClamped, 'y', false);
  const r = options.radius ?? (options.isGhost ? 4 : 5);

  ctx.save();

  if (outOfRange) {
    // Edge-clamp ring + compact "OOR" pill: amber for the live dot, ghost-toned for Baseline A
    const accent = options.isGhost ? CHART_COLORS.ghost : CHART_COLORS.outOfRange;
    ctx.beginPath();
    ctx.arc(px, py, r + 3, 0, Math.PI * 2);
    ctx.fillStyle = options.isGhost ? 'rgba(253, 224, 189, 0.18)' : 'rgba(249, 115, 22, 0.25)';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fillStyle = accent;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = CHART_COLORS.dotStroke;
    ctx.stroke();

    const pillW = options.isGhost ? 40 : 30;
    const pillH = 14;
    const pillX = Math.max(
      box.left + 2,
      Math.min(box.left + box.width - pillW - 2, px - pillW * 0.5),
    );
    // The ghost pill sits one row further from the dot so both stay readable when they coincide
    const lift = options.isGhost ? pillH + 2 : 0;
    const pillY = Math.max(
      box.top + 2,
      Math.min(
        box.top + box.height - pillH - 2,
        py < box.top + 40 ? py + 9 + lift : py - pillH - 9 - lift,
      ),
    );
    ctx.fillStyle = options.isGhost ? CHART_COLORS.badgeBg : 'rgba(124, 45, 18, 0.92)';
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1;
    ctx.fillRect(pillX, pillY, pillW, pillH);
    ctx.strokeRect(pillX, pillY, pillW, pillH);
    ctx.fillStyle = '#ffedd5';
    ctx.font = '700 9px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(options.isGhost ? 'A OOR' : 'OOR', pillX + pillW * 0.5, pillY + pillH * 0.5 + 0.5);
    ctx.restore();
    return;
  }

  if (options.isGhost) {
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(253, 224, 189, 0.25)';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = CHART_COLORS.ghost;
    ctx.stroke();
    ctx.restore();
    return;
  }

  // Subtle halo ring
  ctx.beginPath();
  ctx.arc(px, py, r + 4, 0, Math.PI * 2);
  ctx.fillStyle = options.ringColor ?? `${color}33`;
  ctx.fill();

  // Crisp core operating dot
  ctx.beginPath();
  ctx.arc(px, py, r, 0, Math.PI * 2);
  ctx.fillStyle = options.fill ?? CHART_COLORS.dotCore;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = color;
  ctx.stroke();

  ctx.restore();
}

export function createBaseAxis(overrides: Partial<uPlot.Axis> = {}): uPlot.Axis {
  return {
    stroke: CHART_COLORS.axis,
    font: '10px ui-monospace, SFMono-Regular, Menlo, monospace',
    labelFont: '600 10px system-ui, -apple-system, sans-serif',
    grid: {
      show: true,
      stroke: CHART_COLORS.grid,
      width: 1,
    },
    ticks: {
      show: true,
      stroke: CHART_COLORS.grid,
      width: 1,
      size: 4,
    },
    ...overrides,
  };
}

/**
 * Mark where plotted curves leave the locked Y domain (ADR-P6): an amber bar along the crossed edge
 * over the affected x range, labelled with the limit. Call from a uPlot `draw` hook.
 */
export function drawCurveOutOfRange(
  u: uPlot,
  seriesIndices: readonly number[],
  yMin: number,
  yMax: number,
): void {
  const xs = u.data?.[0];
  if (!xs) {
    return;
  }
  const ctx = u.ctx;
  const pxRatio = uPlot.pxRatio || 1;
  const { left, top, width, height } = u.bbox;
  const barH = 3 * pxRatio;

  for (const isTop of [true, false]) {
    let lo = Infinity;
    let hi = -Infinity;
    for (const s of seriesIndices) {
      const ys = u.data[s];
      if (!ys) continue;
      for (let i = 0; i < xs.length; i++) {
        const y = ys[i];
        if (y == null || !(isTop ? y > yMax : y < yMin)) continue;
        const x = xs[i]!;
        if (x < lo) lo = x;
        if (x > hi) hi = x;
      }
    }
    if (hi < lo) continue;

    // At least 8 px wide, so a single out-of-range sample at the end of stroke is still visible
    const minW = 8 * pxRatio;
    let x0 = u.valToPos(lo, 'x', true);
    let x1 = u.valToPos(hi, 'x', true);
    if (x1 - x0 < minW) {
      x0 -= (minW - (x1 - x0)) / 2;
      x1 = x0 + minW;
    }
    x0 = Math.max(left, Math.min(left + width - minW, x0));
    x1 = Math.min(left + width, Math.max(x1, x0 + minW));

    const limit = (isTop ? yMax : yMin) / 1000;
    const alignRight = x0 + (x1 - x0) / 2 > left + width / 2;
    ctx.save();
    ctx.fillStyle = CHART_COLORS.outOfRange;
    ctx.fillRect(x0, isTop ? top : top + height - barH, x1 - x0, barH);
    ctx.font = `700 ${Math.round(9 * pxRatio)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    ctx.textAlign = alignRight ? 'right' : 'left';
    ctx.textBaseline = isTop ? 'top' : 'bottom';
    ctx.fillText(
      `OOR ${isTop ? '>' : '<'}${limit} kN`,
      alignRight ? x1 : x0,
      // Second row: the first holds the SAG / HBO / COMP captions
      isTop ? top + 15 * pxRatio : top + height - 15 * pxRatio,
    );
    ctx.restore();
  }
}
