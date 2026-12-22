'use client';

// Центральный вьюпорт: живой canvas-рендер (rAF) или запечённый SMIL-SVG,
// HUD-чипы (FPS, вершины/рёбра/размер) и переключатель режимов.
import * as React from 'react';
import { Pause, Play } from 'lucide-react';
import { framePoints, autoFitScale } from '@/lib/renderer/engine';
import { edgeAxes, getShape, subsampleEdges } from '@/lib/renderer/shapeRegistry';
import type { Shape } from '@/lib/renderer/types';
import { edgePolarityPaint, getPolarityPalette } from '@/lib/renderer/polarityStyle';
import {
  effectiveDimension,
  type GeometryConfig,
  type OptimizationConfig,
  type StyleConfig,
  type TimingConfig,
} from '@/lib/baker/config';
import { formatBytes } from './format';
import { cn } from '@/lib/utils';

const TAU = Math.PI * 2;

function hexToRgb(h: string): [number, number, number] {
  return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
}

function mix(fg: string, bg: string, alpha: number): string {
  const [fr, fgn, fb] = hexToRgb(fg);
  const [br, bgn, bb] = hexToRgb(bg);
  const to = (v: number) => Math.round(v).toString(16).padStart(2, '0');
  return `#${to(alpha * fr + (1 - alpha) * br)}${to(alpha * fgn + (1 - alpha) * bgn)}${to(
    alpha * fb + (1 - alpha) * bb
  )}`;
}

interface ViewportProps {
  geometry: GeometryConfig;
  style: StyleConfig;
  timing: TimingConfig;
  optimization: OptimizationConfig;
  mode: 'live' | 'baked';
  bakedSvg: string | null;
  refreshKey: number;
  estimateBytes: number;
  onModeChange?: (mode: 'live' | 'baked') => void;
  onFps?: (fps: number) => void;
}

export function Viewport({
  geometry,
  style,
  timing,
  optimization,
  mode,
  bakedSvg,
  refreshKey,
  estimateBytes,
  onModeChange,
  onFps,
}: ViewportProps) {
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const angleRef = React.useRef(0);
  const [playing, setPlaying] = React.useState(true);
  const playingRef = React.useRef(true);
  React.useEffect(() => {
    playingRef.current = playing;
  }, [playing]);
  const onFpsRef = React.useRef(onFps);
  React.useEffect(() => {
    onFpsRef.current = onFps;
  }, [onFps]);
  const [fps, setFps] = React.useState<number | null>(null);

  const dim = effectiveDimension(geometry.shape, geometry.dimension);
  const { width, height } = geometry.previewCanvas;

  const stats = React.useMemo(() => {
    try {
      const shape = getShape(geometry.shape, dim, geometry.params, geometry.orbital);
      const lodEdges = subsampleEdges(shape.connections, optimization.edgePercent).length;
      return {
        vertices: shape.vertices.length,
        edges: shape.connections.length,
        lodEdges,
      };
    } catch {
      return null;
    }
  }, [geometry.shape, geometry.params, geometry.orbital, dim, optimization.edgePercent]);

  React.useEffect(() => {
    if (mode !== 'live') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let shape: Shape;
    try {
      shape = getShape(geometry.shape, dim, geometry.params, geometry.orbital);
    } catch {
      return;
    }

    const scale = autoFitScale(
      shape,
      geometry.rotations,
      { isometric: geometry.isometric, distance: geometry.distance },
      geometry.previewCanvas,
      geometry.previewZoom
    );

    const keptSet = new Set(subsampleEdges(shape.connections, optimization.edgePercent));
    const axes = style.perDim.enabled ? edgeAxes(shape) : null;
    const slots = style.perDim.slots;
    const solidBg = style.background.mode === 'solid';
    const opaqueSolidBg = solidBg && style.background.opacity >= 1;
    const palette = getPolarityPalette(style.polarityTheme);
    const polarityActive = !!palette && !!shape.vertexPolarity && !!shape.edgePolarity;
    const bgColor = polarityActive && palette ? palette.background : style.background.color;
    const cameraRad = (style.cameraRotationDeg * Math.PI) / 180;
    const showVerts =
      style.vertices.show &&
      !(optimization.autoHideVertices && shape.vertices.length > optimization.autoHideThreshold);

    const edgeStyle = (i: number): { color: string; alpha: number; width: number } => {
      if (polarityActive && palette && shape.edgePolarity) {
        const paint = edgePolarityPaint(palette, shape.edgePolarity[i], shape.edgeShell?.[i] ?? 0);
        return { color: opaqueSolidBg ? mix(paint.color, bgColor, paint.opacity) : paint.color, alpha: opaqueSolidBg ? 1 : paint.opacity, width: style.edge.width };
      }
      if (axes) {
        const slot = slots[axes[i]] ?? slots[9];
        return {
          color: opaqueSolidBg ? mix(slot.color, bgColor, slot.opacity) : slot.color,
          alpha: opaqueSolidBg ? 1 : slot.opacity,
          width: slot.width,
        };
      }
      return {
        color: opaqueSolidBg ? mix(style.edge.color, bgColor, style.edge.opacity) : style.edge.color,
        alpha: opaqueSolidBg ? 1 : style.edge.opacity,
        width: style.edge.width,
      };
    };
    const vertColor = opaqueSolidBg
      ? mix(style.vertices.color, bgColor, style.vertices.opacity)
      : style.vertices.color;
    const vertAlpha = opaqueSolidBg ? 1 : style.vertices.opacity;

    let raf = 0;
    let lastT = performance.now();
    let emaDelta = 16.7;
    let lastHud = 0;

    const draw = (now: number) => {
      const delta = Math.min(200, now - lastT);
      lastT = now;
      emaDelta = emaDelta * 0.9 + delta * 0.1;
      if (now - lastHud > 500) {
        lastHud = now;
        const value = Math.round(1000 / Math.max(1e-6, emaDelta));
        setFps(value);
        onFpsRef.current?.(value);
      }
      if (playingRef.current) {
        angleRef.current =
          (angleRef.current + (TAU * timing.speedMultiplier) / (60 * timing.durationSeconds)) % TAU;
      }

      ctx.setTransform(1, 0, 0, 1, width / 2, height / 2);

      if (solidBg) {
        if (style.background.opacity >= 1) {
          ctx.fillStyle = bgColor;
          ctx.fillRect(-width / 2, -height / 2, width, height);
        } else {
          ctx.fillStyle = '#27272a';
          ctx.fillRect(-width / 2, -height / 2, width, height);
          ctx.fillStyle = '#3f3f46';
          const cell = 20;
          for (let y = -height / 2, ry = 0; y < height / 2; y += cell, ry++) {
            for (let x = -width / 2, rx = 0; x < width / 2; x += cell, rx++) {
              if ((rx + ry) % 2 === 0) ctx.fillRect(x, y, cell, cell);
            }
          }
          ctx.globalAlpha = style.background.opacity;
          ctx.fillStyle = bgColor;
          ctx.fillRect(-width / 2, -height / 2, width, height);
          ctx.globalAlpha = 1;
        }
      } else {
        const cell = 20;
        ctx.fillStyle = '#27272a';
        ctx.fillRect(-width / 2, -height / 2, width, height);
        ctx.fillStyle = '#3f3f46';
        for (let y = -height / 2, ry = 0; y < height / 2; y += cell, ry++) {
          for (let x = -width / 2, rx = 0; x < width / 2; x += cell, rx++) {
            if ((rx + ry) % 2 === 0) ctx.fillRect(x, y, cell, cell);
          }
        }
      }

      if (cameraRad) ctx.rotate(cameraRad);

      const points = framePoints(
        shape,
        angleRef.current,
        geometry.rotations,
        { isometric: geometry.isometric, distance: geometry.distance },
        scale
      );

      ctx.lineCap = 'round';
      shape.connections.forEach((edge, i) => {
        if (!keptSet.has(edge)) return;
        const s = edgeStyle(i);
        const [i1, i2] = edge;
        ctx.globalAlpha = s.alpha;
        ctx.strokeStyle = s.color;
        ctx.lineWidth = s.width;
        ctx.beginPath();
        ctx.moveTo(points[i1][0], points[i1][1]);
        ctx.lineTo(points[i2][0], points[i2][1]);
        ctx.stroke();
      });
      ctx.globalAlpha = 1;

      if (showVerts && points.length > 0) {
        ctx.fillStyle = vertColor;
        ctx.globalAlpha = vertAlpha;
        const r = Math.max(0.5, style.vertices.width / 2);
        for (let i = 0; i < points.length; i++) {
          const p = points[i];
          if (polarityActive && palette && shape.vertexPolarity) {
            const polarity = shape.vertexPolarity[i];
            const side = polarity > 0 ? palette.positive : polarity < 0 ? palette.negative : palette.neutral;
            const alpha = style.vertices.opacity * (polarity === 0 ? palette.neutral.opacity : 1);
            ctx.fillStyle = opaqueSolidBg ? mix(side.vertex, bgColor, alpha) : side.vertex;
            ctx.globalAlpha = opaqueSolidBg ? 1 : alpha;
          } else {
            ctx.fillStyle = vertColor;
            ctx.globalAlpha = vertAlpha;
          }
          ctx.beginPath();
          ctx.arc(p[0], p[1], r, 0, TAU);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }

      if (style.capsule.show && points.length > 0) {
        const vi = Math.min(style.capsule.vertexIndex, points.length - 1);
        const p = points[vi];
        ctx.beginPath();
        ctx.arc(p[0], p[1], style.capsule.radius, 0, TAU);
        ctx.fillStyle = style.capsule.color;
        ctx.fill();
      }

      raf = requestAnimationFrame(draw);
    };

    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [mode, geometry, style, timing, optimization, refreshKey, dim]);

  const modeChip = (m: 'live' | 'baked', label: string) => (
    <button
      type="button"
      onClick={() => onModeChange?.(m)}
      className={cn(
        'rounded px-2 py-0.5 font-mono text-[10px] backdrop-blur transition-colors',
        mode === m ? 'bg-amber-400/90 text-zinc-950' : 'bg-black/60 text-zinc-300 hover:text-zinc-100'
      )}
    >
      {label}
    </button>
  );

  return (
    <div className="relative flex min-h-0 w-full flex-1 items-center justify-center">
      <div
        className="relative flex max-h-full w-full items-center justify-center"
        style={{ aspectRatio: `${width} / ${height}` }}
      >
        {mode === 'live' ? (
          <canvas
            ref={canvasRef}
            width={width}
            height={height}
            className="h-full w-full rounded-lg border border-zinc-800 object-contain"
            role="img"
            aria-label="живой предпросмотр геометрии"
          />
        ) : bakedSvg ? (
          <div
            data-testid="baked-preview"
            className={cn(
              'flex h-full w-full items-center justify-center overflow-hidden rounded-lg border border-zinc-700',
              style.background.mode === 'transparent' ? 'bakery-checker' : 'bg-white'
            )}
          >
            <div
              className="flex max-h-full max-w-full items-center justify-center [&>svg]:h-auto [&>svg]:max-h-full [&>svg]:max-w-full [&>svg]:w-auto"
              dangerouslySetInnerHTML={{ __html: bakedSvg }}
            />
          </div>
        ) : (
          <div className="flex h-full w-full items-center justify-center rounded-lg border border-dashed border-zinc-800 text-sm text-zinc-500">
            Сначала испеките SVG
          </div>
        )}

        <div className="absolute left-1/2 top-2 flex -translate-x-1/2 gap-1">
          {modeChip('live', 'Живой')}
          {modeChip('baked', 'Запечённый')}
        </div>
        {mode === 'live' ? (
          <span className="absolute left-2 top-2 rounded bg-black/60 px-2 py-0.5 font-mono text-[10px] text-zinc-200 backdrop-blur">
            {fps ?? '—'} fps
          </span>
        ) : null}
        {stats ? (
          <span className="absolute right-2 top-2 rounded bg-black/60 px-2 py-0.5 font-mono text-[10px] text-zinc-200 backdrop-blur">
            {stats.vertices}v · {stats.lodEdges}/{stats.edges}e · ~{formatBytes(estimateBytes)}
          </span>
        ) : null}
        {mode === 'live' ? (
          <button
            type="button"
            onClick={() => setPlaying((p) => !p)}
            title={playing ? 'Пауза' : 'Продолжить'}
            aria-label={playing ? 'Пауза' : 'Продолжить'}
            className="absolute bottom-2 right-2 rounded-md border border-zinc-700 bg-black/60 p-1.5 text-zinc-200 backdrop-blur transition-colors hover:text-white"
          >
            {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          </button>
        ) : null}
      </div>
    </div>
  );
}
