// Builds the standalone, inspectable Python baker script for a BakeConfig:
// shebang + docstring summary + CONFIG dict (Python literals) + engine.
import { getAxisName } from '@/lib/renderer/geometry';
import {
  BakeConfig,
  effectiveDimension,
  shapeTitle,
  shapeVertexEdgeCounts,
} from '@/lib/baker/config';
import { PYTHON_ENGINE } from '@/lib/baker/pythonEngine';
import { getPolarityPalette } from '@/lib/renderer/polarityStyle';
import type { OrbitalConfig } from '@/lib/renderer/magneticOrbital';

/** Serializes a plain JS value as a Python literal (True/False/None aware). */
function pyLiteral(v: unknown, indent = 0): string {
  const pad = '  '.repeat(indent);
  const padIn = '  '.repeat(indent + 1);
  if (v === null || v === undefined) return 'None';
  if (v === true) return 'True';
  if (v === false) return 'False';
  if (typeof v === 'number') return String(v);
  if (typeof v === 'string') return JSON.stringify(v); // JSON string == valid Python literal
  if (Array.isArray(v)) {
    if (v.length === 0) return '[]';
    if (v.every((x) => typeof x === 'number' || typeof x === 'string')) {
      // compact single line for short flat lists
      if (v.length <= 8) return '[' + v.map((x) => pyLiteral(x, 0)).join(', ') + ']';
    }
    return (
      '[\n' +
      v.map((item) => padIn + pyLiteral(item, indent + 1)).join(',\n') +
      ',\n' +
      pad +
      ']'
    );
  }
  if (typeof v === 'object') {
    const entries = Object.entries(v as Record<string, unknown>).map(
      ([k, val]) => padIn + JSON.stringify(k) + ': ' + pyLiteral(val, indent + 1)
    );
    if (entries.length === 0) return '{}';
    return '{\n' + entries.join(',\n') + ',\n' + pad + '}';
  }
  throw new Error('cannot serialize value to Python: ' + String(v));
}

export interface PythonConfig {
  geometry: {
    shape: string;
    dimension: number;
    params: number[];
    orbital: OrbitalConfig;
    rotations: number[][];
    isometric: boolean;
    distance: number;
  };
  icon: {
    width: number;
    height: number;
    center_x: number;
    center_y: number;
    fit: string;
    manual_scale: number;
    padding_percent: number;
  };
  timing: { duration_seconds: number; keyframes: number; easing: string };
  optimization: {
    precision: number;
    edge_percent: number;
    cull_dedup: boolean;
    auto_hide_vertices: boolean;
    auto_hide_threshold: number;
    minify: boolean;
  };
  style: {
    background: { mode: string; color: string; opacity: number; corner_radius_percent: number };
    edge: { color: string; opacity: number; width: number };
    vertices: { show: boolean; color: string; opacity: number; width: number };
    per_dim: { enabled: boolean; slots: { color: string; width: number; opacity: number }[] };
    polarity_theme: string;
    polarity_palette: ReturnType<typeof getPolarityPalette>;
    camera_rotation_deg: number;
    capsule: { show: boolean; vertex_index: number; radius: number; color: string };
  };
  access: { title: string; desc: string; static_fallback: boolean };
  filename: string;
}

/** Maps the app config to the snake_case dict embedded in the Python script. */
export function toPythonConfig(cfg: BakeConfig): PythonConfig {
  return {
    geometry: {
      shape: cfg.geometry.shape,
      dimension: cfg.geometry.dimension,
      params: cfg.geometry.params.map((p) => Math.round(p)),
      orbital: { ...cfg.geometry.orbital, dimension: cfg.geometry.dimension },
      rotations: cfg.geometry.rotations.map(([a, b]) => [a, b]),
      isometric: cfg.geometry.isometric,
      distance: cfg.geometry.distance,
    },
    icon: {
      width: cfg.icon.width,
      height: cfg.icon.height,
      center_x: cfg.icon.centerX,
      center_y: cfg.icon.centerY,
      fit: cfg.icon.fitMode,
      manual_scale: cfg.icon.manualScale,
      padding_percent: cfg.icon.paddingPercent,
    },
    timing: {
      duration_seconds: cfg.timing.durationSeconds,
      keyframes: cfg.timing.keyframes,
      easing: cfg.timing.easing,
    },
    optimization: {
      precision: cfg.optimization.precision,
      edge_percent: cfg.optimization.edgePercent,
      cull_dedup: cfg.optimization.cullDedup,
      auto_hide_vertices: cfg.optimization.autoHideVertices,
      auto_hide_threshold: cfg.optimization.autoHideThreshold,
      minify: cfg.optimization.minify,
    },
    style: {
      background: {
        mode: cfg.style.background.mode,
        color: cfg.style.background.color,
        opacity: cfg.style.background.opacity,
        corner_radius_percent: cfg.style.background.cornerRadiusPercent,
      },
      edge: { ...cfg.style.edge },
      vertices: { ...cfg.style.vertices },
      per_dim: {
        enabled: cfg.style.perDim.enabled,
        slots: cfg.style.perDim.slots.map((s) => ({ ...s })),
      },
      polarity_theme: cfg.style.polarityTheme,
      polarity_palette: getPolarityPalette(cfg.style.polarityTheme),
      camera_rotation_deg: cfg.style.cameraRotationDeg,
      capsule: {
        show: cfg.style.capsule.show,
        vertex_index: cfg.style.capsule.vertexIndex,
        radius: cfg.style.capsule.radius,
        color: cfg.style.capsule.color,
      },
    },
    access: {
      title: cfg.access.title,
      desc: cfg.access.desc,
      static_fallback: cfg.access.staticFallback,
    },
    filename: cfg.filename,
  };
}

function planeLabel([a, b]: [number, number]): string {
  return getAxisName(a) + getAxisName(b);
}

function summaryLines(cfg: BakeConfig): string[] {
  const g = cfg.geometry;
  const counts = shapeVertexEdgeCounts(g.shape, g.dimension, g.params, g.orbital);
  const dim = effectiveDimension(g.shape, g.dimension);
  const title = shapeTitle(g.shape, g.dimension);
  const planes = g.rotations.length
    ? g.rotations.map(planeLabel).join(', ')
    : 'none (static)';
  const projection = g.isometric
    ? 'isometric (orthographic collapse)'
    : 'perspective (distance ' + g.distance + ')';
  const paramsNote = g.params.length ? ', params ' + g.params.join('/') : '';
  const icon =
    cfg.icon.fitMode === 'auto'
      ? cfg.icon.width + 'x' + cfg.icon.height +
        ', center (' + cfg.icon.centerX + ', ' + cfg.icon.centerY +
        '), auto-fit with ' + cfg.icon.paddingPercent + '% padding'
      : cfg.icon.width + 'x' + cfg.icon.height +
        ', center (' + cfg.icon.centerX + ', ' + cfg.icon.centerY +
        '), manual scale ' + cfg.icon.manualScale;
  const bg =
    cfg.style.background.mode === 'solid'
      ? 'solid ' + cfg.style.background.color +
        ' (corner radius ' + cfg.style.background.cornerRadiusPercent + '%)'
      : 'transparent';
  const opt =
    'precision ' + cfg.optimization.precision +
    ', LOD ' + cfg.optimization.edgePercent + '%' +
    (cfg.optimization.cullDedup ? ', cull+dedup' : '') +
    (cfg.optimization.minify ? ', minified' : '');
  return [
    'Configuration summary:',
    '  shape      : ' + title + ' (dimension ' + dim + paramsNote + ', ' +
      counts.vertices + ' vertices / ' + counts.edges + ' edges)',
    '  rotations  : ' + planes + ' (shared angle, one full 2*pi loop)',
    '  projection : ' + projection,
    '  icon       : ' + icon,
    '  timing     : ' + cfg.timing.durationSeconds + 's, ' +
      cfg.timing.keyframes + ' keyframes (' + (cfg.timing.keyframes + 1) +
      ' frames), ' + cfg.timing.easing + ' easing',
    '  style      : background ' + bg + ', camera ' +
      cfg.style.cameraRotationDeg + ' deg' +
      (cfg.style.perDim.enabled ? ', per-dimension styling' : '') +
      (cfg.access.staticFallback ? ', static fallback enabled' : ''),
    '  optimize   : ' + opt,
  ];
}

export function buildPythonScript(cfg: BakeConfig): string {
  const pyConfig = toPythonConfig(cfg);
  const scriptName = cfg.filename.replace(/\.svg$/, '') + '.py';
  const header = [
    '#!/usr/bin/env python3',
    '# -*- coding: utf-8 -*-',
    '"""',
    'Animated SMIL SVG baker, generated by the SVG Bakery constructor.',
    '',
    ...summaryLines(cfg),
    '',
    'Usage:',
    '    python3 ' + scriptName + '              # bake to CONFIG["filename"]',
    '    python3 ' + scriptName + ' out.svg      # bake to out.svg',
    '    python3 ' + scriptName + ' --json       # machine-readable report on stdout',
    '    python3 ' + scriptName + ' --dump-geometry  # geometry JSON (parity check)',
    '',
    'Requires Python 3.8+ (standard library only). Deterministic: the same',
    'CONFIG always produces identical SVG bytes.',
    '',
    'Geometry mirrors src/lib/renderer/shapeRegistry.ts 1:1 (shape ids,',
    'vertex/edge enumeration, math), so the live preview and this baker',
    'agree on the figure. Rotation matrices are composed in the order the',
    'planes are listed, then coordinates collapse nD -> 2D one axis at a',
    'time with a perspective factor (1.0 for isometric), exactly like the',
    'renderer canvas draw loop. Edges are aggregated into one <path> per',
    'style bucket, so every keyframe shares the same command structure and',
    'the d attribute can be interpolated by SMIL (calcMode="spline").',
    '"""',
    '',
    '# =====================================================================',
    '# CONFIGURATION - the single source of truth. Edit and re-run.',
    '# =====================================================================',
    'CONFIG = ' + pyLiteral(pyConfig),
    '',
    '',
  ].join('\n');
  return header + PYTHON_ENGINE;
}
