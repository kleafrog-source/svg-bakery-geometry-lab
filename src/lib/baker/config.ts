// Bakery domain: configuration types, defaults, presets, validation and
// size estimation for the animated-SMIL-SVG baking pipeline.
//
// Геометрия разрешается через единый реестр фигур (shapeRegistry):
// те же id и генераторы использует Python-бейкер (см. pythonEngine.ts).
import { z } from 'zod';
import {
  getShapeDef,
  effectiveShapeDimension,
  shapeCounts,
  listShapeIds,
} from '@/lib/renderer/shapeRegistry';
import { shapeName } from '@/lib/renderer/shapeCatalog';
import { STYLE_PRESETS, StylePreset, applyStylePreset } from '@/lib/baker/stylePresets';
import { DEFAULT_ORBITAL_CONFIG, type OrbitalConfig } from '@/lib/renderer/magneticOrbital';

export type EaseMode = 'linear' | 'smooth';
export type FitMode = 'auto' | 'manual';
export type BackgroundMode = 'solid' | 'transparent';

/** 10 слотов стиля по осям (1D..10D = оси 0..9). */
export interface PerDimSlot {
  color: string;
  width: number;
  opacity: number;
}

export interface PerDimConfig {
  enabled: boolean;
  slots: PerDimSlot[];
}

export interface GeometryConfig {
  /** Идентификатор из реестра фигур (совпадает с Python build_shape). */
  shape: string;
  /** Только для семейств/пирамиды; у фиксированных фигур игнорируется. */
  dimension: number;
  /** Параметрические данные: ngon -> [N], duoprism -> [p, q]. */
  params: number[];
  orbital: OrbitalConfig;
  /** Rotation planes [axis1, axis2]; composed in list order, one shared angle. */
  rotations: [number, number][];
  isometric: boolean;
  distance: number;
  /** Множитель на авто-подгонку превью (1 = занять холст с отступом). */
  previewZoom: number;
  previewCanvas: { width: number; height: number };
}

export interface IconConfig {
  width: number;
  height: number;
  centerX: number;
  centerY: number;
  fitMode: FitMode;
  /** Renderer-style scale applied to unit-projected coords (manual mode). */
  manualScale: number;
  /** Inner margin percent for auto-fit. */
  paddingPercent: number;
}

export interface TimingConfig {
  /** Полный цикл анимации (2π) в секундах. */
  durationSeconds: number;
  /** K keyframes; the SVG holds K+1 frames with an exact loop closure. */
  keyframes: number;
  easing: EaseMode;
  /** Множитель скорости живого предпросмотра (1 = совпадает с запечённой). */
  speedMultiplier: number;
}

export interface OptimizationConfig {
  /** Знаков после запятой в координатах SVG: 0..5. */
  precision: number;
  /** Процент отображаемых рёбер (LOD): 5..100. */
  edgePercent: number;
  /** Дедупликация рёбер/вершин + отсечение невидимых за экраном. */
  cullDedup: boolean;
  /** Скрыть вершины, когда их больше порога. */
  autoHideVertices: boolean;
  autoHideThreshold: number;
  /** Минификация SMIL SVG (без отступов, общие стили в <g>). */
  minify: boolean;
}

export interface CapsuleConfig {
  show: boolean;
  /** Vertex index the capsule is anchored to. */
  vertexIndex: number;
  radius: number;
  color: string;
}

export interface StyleConfig {
  background: {
    mode: BackgroundMode;
    color: string;
    opacity: number;
    /** Percent of half the shorter icon side. */
    cornerRadiusPercent: number;
  };
  edge: { color: string; opacity: number; width: number };
  vertices: { show: boolean; color: string; opacity: number; width: number };
  perDim: PerDimConfig;
  polarityTheme: 'none' | 'salcuni-bipolar-led' | 'magnetic-ct-tomography' | 'lab-blueprint';
  /** Static camera rotation of the whole figure (reference example parity). */
  cameraRotationDeg: number;
  /** Marker circle following a vertex (reference example parity). */
  capsule: CapsuleConfig;
}

export interface AccessConfig {
  title: string;
  desc: string;
  /** Also emit a static first-frame SVG for <picture> reduced-motion fallback. */
  staticFallback: boolean;
}

export interface BakeConfig {
  geometry: GeometryConfig;
  icon: IconConfig;
  timing: TimingConfig;
  optimization: OptimizationConfig;
  style: StyleConfig;
  access: AccessConfig;
  filename: string;
}

export const MIN_DIMENSION = 1;
export const MAX_DIMENSION = 10;

export function effectiveDimension(shape: string, dimension: number): number {
  return effectiveShapeDimension(shape, dimension);
}

export function shapeVertexEdgeCounts(
  shape: string,
  dimension: number,
  params: number[] = [],
  orbital?: OrbitalConfig
): { vertices: number; edges: number } {
  return shapeCounts(shape, dimension, params, orbital);
}

/** Человекочитаемое имя фигуры для текущей размерности. */
export function shapeTitle(shape: string, dimension: number): string {
  return shapeName(shape, effectiveDimension(shape, dimension));
}

const hexColor = /^#[0-9a-fA-F]{6}$/;
const slug = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/;

const perDimSlotSchema = z.object({
  color: z.string().regex(hexColor),
  width: z.number().min(0.2).max(24),
  opacity: z.number().min(0.05).max(1),
});

const shapeIdSchema = z.enum(listShapeIds() as [string, ...string[]]);

export const bakeConfigSchema = z
  .object({
    geometry: z.object({
      shape: shapeIdSchema,
      dimension: z.number().int().min(MIN_DIMENSION).max(MAX_DIMENSION),
      params: z.array(z.number().int().min(0).max(64)).max(4),
      orbital: z.object({
        preset: z.enum(['s', 'p_z', 'd_z2', 'd_xy', 'd_x2y2', 'custom', 'salcuni-axial', 'salcuni-tilted-45', 'salcuni-transverse', 'ct-multilayer', 'f-octupole']).default(DEFAULT_ORBITAL_CONFIG.preset),
        dimension: z.number().int().min(3).max(10).default(3),
        family: z.enum(['harmonic', 'hall-dipole']).default('harmonic'),
        sensorTilt: z.number().min(0).max(180).default(0),
        l: z.number().int().min(0).max(3).default(0), m: z.number().int().min(-3).max(3).default(0),
        mode: z.enum(['modulus', 'real', 'imag', 'signed']).default('real'),
        resolution: z.number().int().min(8).max(20).default(16), radius: z.number().positive().max(10).default(1),
        threshold: z.number().min(0).max(0.4).default(0),
        topology: z.enum(['grid', 'latitude', 'longitude']).default('grid'),
        shellCount: z.number().int().min(1).max(3).default(1),
      }).default(DEFAULT_ORBITAL_CONFIG),
      rotations: z
        .array(z.tuple([z.number().int().min(0).max(9), z.number().int().min(0).max(9)]))
        .max(45),
      isometric: z.boolean(),
      distance: z.number().min(1.05).max(20),
      previewZoom: z.number().min(0.2).max(5),
      previewCanvas: z.object({
        width: z.number().int().min(240).max(1600),
        height: z.number().int().min(240).max(1600),
      }),
    }),
    icon: z.object({
      width: z.number().int().min(32).max(2048),
      height: z.number().int().min(32).max(2048),
      centerX: z.number().min(0).max(2048),
      centerY: z.number().min(0).max(2048),
      fitMode: z.enum(['auto', 'manual']),
      manualScale: z.number().min(1).max(5000),
      paddingPercent: z.number().min(0).max(40),
    }),
    timing: z.object({
      durationSeconds: z.number().min(1).max(180),
      keyframes: z.number().int().min(4).max(48),
      easing: z.enum(['linear', 'smooth']),
      speedMultiplier: z.number().min(0.05).max(8),
    }),
    optimization: z.object({
      precision: z.number().int().min(0).max(5),
      edgePercent: z.number().min(5).max(100),
      cullDedup: z.boolean(),
      autoHideVertices: z.boolean(),
      autoHideThreshold: z.number().int().min(20).max(4000),
      minify: z.boolean(),
    }),
    style: z.object({
      background: z.object({
        mode: z.enum(['solid', 'transparent']),
        color: z.string().regex(hexColor),
        opacity: z.number().min(0).max(1).default(1),
        cornerRadiusPercent: z.number().min(0).max(50),
      }),
      edge: z.object({
        color: z.string().regex(hexColor),
        opacity: z.number().min(0.05).max(1),
        width: z.number().min(0.1).max(24),
      }),
      vertices: z.object({
        show: z.boolean(),
        color: z.string().regex(hexColor),
        opacity: z.number().min(0.05).max(1),
        width: z.number().min(0.5).max(36),
      }),
      perDim: z.object({
        enabled: z.boolean(),
        slots: z.array(perDimSlotSchema).length(10),
      }),
      polarityTheme: z.enum(['none', 'salcuni-bipolar-led', 'magnetic-ct-tomography', 'lab-blueprint']).default('none'),
      cameraRotationDeg: z.number().min(-360).max(360),
      capsule: z.object({
        show: z.boolean(),
        vertexIndex: z.number().int().min(0).max(1023),
        radius: z.number().min(0.5).max(64),
        color: z.string().regex(hexColor),
      }),
    }),
    access: z.object({
      title: z.string().trim().min(1).max(120),
      desc: z.string().trim().max(300),
      staticFallback: z.boolean(),
    }),
    filename: z.string().regex(slug),
  })
  .transform((cfg) => {
    if (cfg.geometry.shape === 'magnetic-orbital') {
      cfg.geometry.orbital = { ...cfg.geometry.orbital, dimension: cfg.geometry.dimension };
    }
    return cfg;
  })
  .superRefine((cfg, ctx) => {
    const def = getShapeDef(cfg.geometry.shape);
    if (!def) {
      ctx.addIssue({
        code: 'custom',
        path: ['geometry', 'shape'],
        message: `unknown shape: ${cfg.geometry.shape}`,
      });
      return;
    }
    const dim = effectiveDimension(cfg.geometry.shape, cfg.geometry.dimension);
    // dimension must be inside the shape's own range
    if (
      cfg.geometry.dimension < def.dimRange[0] ||
      cfg.geometry.dimension > def.dimRange[1]
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['geometry', 'dimension'],
        message: `${cfg.geometry.shape}: размерность должна быть ${def.dimRange[0]}..${def.dimRange[1]}`,
      });
    }
    // parametric validation
    (def.params ?? []).forEach((spec, i) => {
      const value = cfg.geometry.params[i];
      if (value === undefined || value < spec.min || value > spec.max) {
        ctx.addIssue({
          code: 'custom',
          path: ['geometry', 'params'],
          message: `параметр «${spec.label}» должен быть ${spec.min}..${spec.max}`,
        });
      }
    });
    const orbital = cfg.geometry.orbital;
    const invalidOrbitalNumbers = cfg.geometry.shape === 'magnetic-orbital' && Math.abs(orbital.m) > orbital.l;
    if (invalidOrbitalNumbers) ctx.addIssue({ code: 'custom', path: ['geometry', 'orbital', 'm'], message: 'Magnetic quantum number must satisfy |m| ≤ l.' });
    const invalidImaginary = cfg.geometry.shape === 'magnetic-orbital' && orbital.mode === 'imag' && (orbital.m === 0 || orbital.family === 'hall-dipole');
    if (invalidImaginary) ctx.addIssue({ code: 'custom', path: ['geometry', 'orbital', 'mode'], message: 'Imaginary mode requires a harmonic family with m ≠ 0.' });
    const counts = invalidOrbitalNumbers || invalidImaginary
      ? { vertices: 0, edges: 0 }
      : shapeVertexEdgeCounts(cfg.geometry.shape, cfg.geometry.dimension, cfg.geometry.params, orbital);
    if (cfg.style.capsule.show && cfg.style.capsule.vertexIndex >= counts.vertices) {
      ctx.addIssue({
        code: 'custom',
        path: ['style', 'capsule', 'vertexIndex'],
        message: `capsule vertex index must be < ${counts.vertices}`,
      });
    }
    const seen = new Set<string>();
    for (const [a1, a2] of cfg.geometry.rotations) {
      if (a1 >= dim || a2 >= dim || a1 === a2) {
        ctx.addIssue({
          code: 'custom',
          path: ['geometry', 'rotations'],
          message: `rotation plane [${a1},${a2}] is invalid for dimension ${dim}`,
        });
      }
      const key = `${a1}-${a2}`;
      if (seen.has(key)) {
        ctx.addIssue({
          code: 'custom',
          path: ['geometry', 'rotations'],
          message: `duplicate rotation plane [${a1},${a2}]`,
        });
      }
      seen.add(key);
    }
    if (cfg.icon.centerX > cfg.icon.width || cfg.icon.centerY > cfg.icon.height) {
      ctx.addIssue({
        code: 'custom',
        path: ['icon'],
        message: 'center must be inside the icon',
      });
    }
  });

export type BakeConfigInput = z.infer<typeof bakeConfigSchema>;

/** Hard cap for generated SVG characters (browser/decode friendliness). */
export const MAX_SVG_BYTES = 6 * 1024 * 1024;
/** Above this we warn the user before baking. */
export const WARN_SVG_BYTES = 1.5 * 1024 * 1024;

/** Conservative estimate of the baked SVG size in characters. */
export function estimateSvgBytes(cfg: BakeConfig): number {
  const { vertices, edges } = shapeVertexEdgeCounts(cfg.geometry.shape, cfg.geometry.dimension, cfg.geometry.params, cfg.geometry.orbital);
  const frames = cfg.timing.keyframes + 1;
  const p = cfg.optimization.precision;
  // "M-102.4 108.0L-89.6 12.3" style: ~2 numbers per endpoint
  const numChars = 4 + Math.max(1, p);
  const edgeChars = 2 * 2 * (numChars + 1) + 2; // M x y L x y
  const showVerts =
    cfg.style.vertices.show &&
    !(cfg.optimization.autoHideVertices && vertices > cfg.optimization.autoHideThreshold);
  const vertChars = showVerts ? 2 * (numChars + 1) + 4 : 0; // "M12.3 45.6h.01"
  const lodFactor = Math.max(0.05, cfg.optimization.edgePercent / 100);
  const perDimFactor = cfg.style.perDim.enabled ? 1.15 : 1;
  const minifyFactor = cfg.optimization.minify ? 0.9 : 1;
  return Math.round(
    frames *
      (edges * lodFactor * edgeChars * perDimFactor + (showVerts ? vertices * vertChars : 0)) *
      minifyFactor +
      900
  );
}

export const DEFAULT_CONFIG: BakeConfig = {
  geometry: {
    shape: 'hypercube',
    dimension: 4,
    params: [],
    orbital: { ...DEFAULT_ORBITAL_CONFIG },
    rotations: [
      [0, 1],
      [1, 2],
    ],
    isometric: false,
    distance: 3,
    previewZoom: 1,
    previewCanvas: { width: 640, height: 560 },
  },
  icon: {
    width: 512,
    height: 512,
    centerX: 256,
    centerY: 256,
    fitMode: 'auto',
    manualScale: 200,
    paddingPercent: 12,
  },
  timing: { durationSeconds: 12, keyframes: 24, easing: 'linear', speedMultiplier: 1 },
  optimization: {
    precision: 1,
    edgePercent: 100,
    cullDedup: true,
    autoHideVertices: true,
    autoHideThreshold: 400,
    minify: true,
  },
  style: {
    background: { mode: 'solid', color: '#0B0F1A', opacity: 1, cornerRadiusPercent: 0 },
    edge: { color: '#64748B', opacity: 1, width: 2 },
    vertices: { show: true, color: '#22D3EE', opacity: 1, width: 3 },
    perDim: {
      enabled: false,
      slots: applyStylePreset(STYLE_PRESETS[0]).perDim.slots,
    },
    polarityTheme: 'none',
    cameraRotationDeg: 0,
    capsule: { show: false, vertexIndex: 0, radius: 4, color: '#F59E0B' },
  },
  access: {
    title: 'Rotating tesseract',
    desc: 'A 4-dimensional hypercube rotating in the XZ and YW planes.',
    staticFallback: false,
  },
  filename: 'tesseract-4d.svg',
};

/** Глубокий клон JSON-структур конфигурации. */
function cloneConfig<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

/**
 * Чистые базовые значения для полного сброса (Reset All / «Создать новый»).
 * Обязательные инварианты сброса:
 *  - все прозрачности линий (глобально и в каждом слоте 1D–10D) строго 1;
 * Остальное — чистые базовые значения DEFAULT_CONFIG.
 */
export function cleanDefaults(): BakeConfig {
  const base = cloneConfig(DEFAULT_CONFIG);
  base.style.edge = { ...base.style.edge, opacity: 1 };
  base.style.vertices = { ...base.style.vertices, opacity: 1 };
  base.style.perDim = {
    ...base.style.perDim,
    slots: base.style.perDim.slots.map((slot) => ({ ...slot, opacity: 1 })),
  };
  return base;
}

export interface Preset {
  id: string;
  name: string;
  description: string;
  config: BakeConfig;
}

function presetConfig(
  shape: string,
  dimension: number,
  params: number[],
  rotations: [number, number][],
  icon: Partial<IconConfig>,
  timing: Partial<TimingConfig>,
  edge: { color: string; opacity: number; width: number },
  vertices: { color: string; opacity: number; width: number },
  background: { color: string; mode?: 'solid' | 'transparent' },
  filename: string,
  title: string,
  desc: string
): BakeConfig {
  return {
    ...DEFAULT_CONFIG,
    geometry: {
      ...DEFAULT_CONFIG.geometry,
      shape,
      dimension,
      params,
      rotations,
    },
    icon: { ...DEFAULT_CONFIG.icon, ...icon },
    timing: { ...DEFAULT_CONFIG.timing, ...timing },
    style: {
      ...DEFAULT_CONFIG.style,
      background: {
        ...DEFAULT_CONFIG.style.background,
        ...background,
        mode: background.mode ?? 'solid',
      },
      edge: { ...DEFAULT_CONFIG.style.edge, ...edge },
      vertices: { ...DEFAULT_CONFIG.style.vertices, show: true, ...vertices },
    },
    access: { title, desc, staticFallback: false },
    filename,
  };
}

export const PRESETS: Preset[] = [
  {
    id: 'reference-hypercube',
    name: 'Тессеракт-иконка (референс)',
    description:
      'Пример mmss-safe-task-icon.py: 4D-куб, плоскости XZ+YW, автоподбор масштаба, поворот камеры 120°, капсула на вершине 0.',
    config: presetConfig(
      'hypercube',
      4,
      [],
      [
        [0, 2],
        [1, 3],
      ],
      { width: 128, height: 128, centerX: 60, centerY: 66, paddingPercent: 10 },
      { durationSeconds: 12, keyframes: 8, easing: 'smooth' },
      { color: '#4B5563', opacity: 1, width: 2 },
      { color: '#22D3EE', opacity: 1, width: 3 },
      { color: '#0B0F1A' },
      'hypercube-4d-icon.svg',
      '4D Hypercube Animation',
      'A rotating 4D hypercube with perspective projection.'
    ),
  },
  {
    id: 'cube-3d',
    name: 'Куб 3D, прозрачный фон',
    description: 'Обычный куб с прозрачным фоном — стили через stroke-opacity.',
    config: presetConfig(
      'hypercube',
      3,
      [],
      [
        [0, 1],
        [1, 2],
      ],
      { paddingPercent: 10 },
      { durationSeconds: 10, keyframes: 24 },
      { color: '#52525B', opacity: 1, width: 2.5 },
      { color: '#F59E0B', opacity: 1, width: 4 },
      { color: '#0B0F1A', mode: 'transparent' },
      'cube-3d.svg',
      'Rotating cube',
      'A 3D cube rotating in the XY and YZ planes.'
    ),
  },
  {
    id: 'penteract-5d',
    name: 'Пентаракт 5D',
    description: 'Пятимерный гиперкуб, три плоскости вращения, 24 ключевых кадра.',
    config: presetConfig(
      'hypercube',
      5,
      [],
      [
        [0, 1],
        [2, 3],
        [1, 4],
      ],
      {},
      { durationSeconds: 16, keyframes: 24 },
      { color: '#3F4658', opacity: 1, width: 1.5 },
      { color: '#2DD4BF', opacity: 1, width: 2.5 },
      { color: '#0B0F1A' },
      'penteract-5d.svg',
      'Rotating penteract',
      'A 5-dimensional hypercube tumbling through three rotation planes.'
    ),
  },
  {
    id: 'cell120',
    name: '120-ячейка',
    description: '600 вершин / 1200 рёбер: включён LOD 60% и автоскрытие вершин.',
    config: presetConfig(
      'cell120',
      4,
      [],
      [
        [0, 2],
        [1, 3],
      ],
      {},
      { durationSeconds: 20, keyframes: 16 },
      { color: '#8D99AE', opacity: 1, width: 1 },
      { color: '#EF476F', opacity: 1, width: 1.6 },
      { color: '#09090F' },
      'cell-120.svg',
      'Rotating 120-cell',
      'The 120-cell (hyperdodecahedron) with 600 vertices.'
    ),
  },
  {
    id: 'gosset-421',
    name: 'Политоп Госсета 4_21',
    description: 'E8: 240 вершин / 6720 рёбер, LOD 35%, скрытые вершины.',
    config: presetConfig(
      'gosset421',
      8,
      [],
      [
        [0, 1],
        [2, 4],
        [3, 5],
        [6, 7],
      ],
      {},
      { durationSeconds: 24, keyframes: 12 },
      { color: '#7F8C8D', opacity: 1, width: 0.7 },
      { color: '#F4D06F', opacity: 1, width: 1.4 },
      { color: '#07070A' },
      'gosset-421.svg',
      'Rotating 4_21 polytope',
      'The E8 root polytope (240 vertices, 6720 edges).'
    ),
  },
  {
    id: 'clifford-duoprism',
    name: 'Дуопризма 5-5 (тор Клиффорда)',
    description: 'Произведение двух пятиугольников в R⁴, аккуратная иконка.',
    config: presetConfig(
      'duoprism55',
      4,
      [],
      [
        [0, 2],
        [1, 3],
      ],
      { width: 256, height: 256, centerX: 128, centerY: 128 },
      { durationSeconds: 10, keyframes: 24, easing: 'smooth' },
      { color: '#94A3B8', opacity: 1, width: 1.8 },
      { color: '#38BDF8', opacity: 1, width: 2.6 },
      { color: '#0B0F1A' },
      'duoprism-5-5.svg',
      'Rotating 5-5 duoprism',
      'The cartesian product of two pentagons in 4D space.'
    ),
  },
];

export { STYLE_PRESETS, type StylePreset };
