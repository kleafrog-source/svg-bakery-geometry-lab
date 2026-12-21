// Стартовая коллекция галереи: 50 вручную выверенных вариаций
// (2D..10D), по одному пресету стиля на фигуру. Каждая конфигурация
// собирается из клона DEFAULT_CONFIG: пресет стиля применяется так же,
// как это делает конструктор (page.tsx), затем переопределяются
// геометрия/тайминги/оптимизация/иконка/доступность.
//
// Имя элемента всегда null: стор присвоит автогенерированное имя.
import { type BakeConfig, DEFAULT_CONFIG } from '@/lib/baker/config';
import { STYLE_PRESETS, applyStylePreset } from '@/lib/baker/stylePresets';

interface SeedSpec {
  shape: string;
  dimension: number;
  params?: number[];
  presetId: string;
  rotations: [number, number][];
  durationSeconds: number;
  keyframes: number;
  edgePercent?: number;
  autoHideVertices?: boolean;
  precision?: number;
  easing?: 'linear' | 'smooth';
  distance?: number;
  cameraRotationDeg?: number;
  /** [width, height] */
  icon: [number, number];
  filename: string;
  title: string;
  desc: string;
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function buildSeed(spec: SeedSpec): BakeConfig {
  const preset = STYLE_PRESETS.find((p) => p.id === spec.presetId);
  if (!preset) throw new Error(`unknown style preset: ${spec.presetId}`);
  const base = clone(DEFAULT_CONFIG);
  const applied = applyStylePreset(preset);
  // Пресет мержится в style ровно как в конструкторе (applyStylePresetById),
  // плюс включаем per-dim раскраску для пресетов, у которых есть слоты.
  const style: BakeConfig['style'] = {
    ...base.style,
    background: { ...base.style.background, ...applied.background },
    edge: { ...applied.edge },
    vertices: { ...applied.vertices },
    glow: { ...applied.glow },
    perDim: {
      ...base.style.perDim,
      enabled: preset.perDimSlots !== undefined,
      slots: applied.perDim.slots,
    },
    cameraRotationDeg: spec.cameraRotationDeg ?? base.style.cameraRotationDeg,
  };
  const [iw, ih] = spec.icon;
  return {
    ...base,
    geometry: {
      ...base.geometry,
      shape: spec.shape,
      dimension: spec.dimension,
      params: spec.params ?? [],
      rotations: spec.rotations,
      distance: spec.distance ?? base.geometry.distance,
    },
    icon: {
      ...base.icon,
      width: iw,
      height: ih,
      centerX: iw / 2,
      centerY: ih / 2,
      paddingPercent: 10,
    },
    timing: {
      ...base.timing,
      durationSeconds: spec.durationSeconds,
      keyframes: spec.keyframes,
      easing: spec.easing ?? base.timing.easing,
    },
    optimization: {
      ...base.optimization,
      precision: spec.precision ?? 1,
      edgePercent: spec.edgePercent ?? base.optimization.edgePercent,
      autoHideVertices: spec.autoHideVertices ?? base.optimization.autoHideVertices,
    },
    style,
    access: {
      title: spec.title,
      desc: spec.desc,
      staticFallback: false,
    },
    filename: spec.filename,
  };
}

const SPECS: SeedSpec[] = [
  // ------------------------------ 2D ------------------------------
  {
    shape: 'polygon5', dimension: 2, presetId: 'blueprint', rotations: [[0, 1]],
    durationSeconds: 6, keyframes: 48, icon: [256, 256],
    filename: 'pentagon-2d-blueprint.svg',
    title: 'Blueprint pentagon',
    desc: 'A regular pentagon rotating in the XY plane on a drafting-blue background.',
  },
  {
    shape: 'polygon6', dimension: 2, presetId: 'cyber-neon', rotations: [[0, 1]],
    durationSeconds: 8, keyframes: 8, easing: 'smooth', icon: [512, 512],
    filename: 'hexagon-2d-cyber-neon.svg',
    title: 'Neon hexagon',
    desc: 'A regular hexagon traced in glowing cyan over a black background.',
  },
  {
    shape: 'polygon7', dimension: 2, presetId: 'minimalist-ink', rotations: [[0, 1]],
    durationSeconds: 7, keyframes: 36, precision: 2, icon: [256, 256],
    filename: 'heptagon-2d-minimalist-ink.svg',
    title: 'Ink heptagon',
    desc: 'A minimal seven-sided polygon in clean black ink on paper.',
  },
  {
    shape: 'polygon8', dimension: 2, presetId: 'golden-ratio', rotations: [[0, 1]],
    durationSeconds: 10, keyframes: 32, cameraRotationDeg: 30, icon: [512, 512],
    filename: 'octagon-2d-golden-ratio.svg',
    title: 'Golden octagon',
    desc: 'A regular octagon with golden gradient strokes per dimension.',
  },
  {
    shape: 'ngon', dimension: 2, params: [9], presetId: 'holographic-prism', rotations: [[0, 1]],
    durationSeconds: 12, keyframes: 48, precision: 2, icon: [256, 256],
    filename: 'nonagon-2d-holographic-prism.svg',
    title: 'Holographic nonagon',
    desc: 'A nine-sided polygon with rainbow strokes split per axis.',
  },
  {
    shape: 'ngon', dimension: 2, params: [12], presetId: 'matrix-terminal', rotations: [[0, 1]],
    durationSeconds: 14, keyframes: 24, icon: [512, 512],
    filename: 'dodecagon-2d-matrix-terminal.svg',
    title: 'Matrix dodecagon',
    desc: 'A twelve-sided polygon in phosphor green on a terminal black background.',
  },
  // ------------------------------ 3D ------------------------------
  {
    shape: 'hypercube', dimension: 3, presetId: 'laser-vector',
    rotations: [[0, 1], [1, 2]],
    durationSeconds: 9, keyframes: 32, icon: [256, 256],
    filename: 'cube-3d-laser-vector.svg',
    title: 'Laser cube',
    desc: 'A cube spinning in two planes with a bright laser-green outline.',
  },
  {
    shape: 'simplex', dimension: 3, presetId: 'cosmic-void',
    rotations: [[0, 2], [0, 1]],
    durationSeconds: 12, keyframes: 40, icon: [512, 512],
    filename: 'tetrahedron-3d-cosmic-void.svg',
    title: 'Cosmic tetrahedron',
    desc: 'A regular tetrahedron tumbling through deep indigo space.',
  },
  {
    shape: 'orthoplex', dimension: 3, presetId: 'blueprint',
    rotations: [[0, 2], [1, 2]],
    durationSeconds: 10, keyframes: 28, icon: [256, 256],
    filename: 'octahedron-3d-blueprint.svg',
    title: 'Blueprint octahedron',
    desc: 'A regular octahedron drawn with thin white lines on drafting blue.',
  },
  {
    shape: 'dodecahedron', dimension: 3, presetId: 'golden-ratio',
    rotations: [[0, 1], [1, 2]],
    durationSeconds: 16, keyframes: 24, cameraRotationDeg: -30, icon: [512, 512],
    filename: 'dodecahedron-3d-golden-ratio.svg',
    title: 'Golden dodecahedron',
    desc: 'A regular dodecahedron with warm golden edges on dark graphite.',
  },
  {
    shape: 'icosahedron', dimension: 3, presetId: 'cyber-neon',
    rotations: [[0, 1], [0, 2]],
    durationSeconds: 8, keyframes: 36, icon: [256, 256],
    filename: 'icosahedron-3d-cyber-neon.svg',
    title: 'Neon icosahedron',
    desc: 'A regular icosahedron with neon cyan edges and magenta vertices.',
  },
  {
    shape: 'hypersphere', dimension: 3, presetId: 'holographic-prism',
    rotations: [[0, 2], [1, 2]],
    durationSeconds: 18, keyframes: 32, distance: 2.6, icon: [512, 512],
    filename: 'sphere-3d-holographic-prism.svg',
    title: 'Holographic sphere',
    desc: 'A latitude-longitude sphere wireframe with rainbow axis coloring.',
  },
  {
    shape: 'torus3d', dimension: 3, presetId: 'infrared-thermal',
    rotations: [[0, 1], [0, 2]],
    durationSeconds: 20, keyframes: 48, easing: 'smooth', icon: [256, 256],
    filename: 'torus-3d-infrared-thermal.svg',
    title: 'Thermal torus',
    desc: 'A 3D torus wireframe with a blue-to-red thermal axis gradient.',
  },
  {
    shape: 'triangularPrism', dimension: 3, presetId: 'minimalist-ink',
    rotations: [[0, 1], [1, 2]],
    durationSeconds: 10, keyframes: 24, precision: 2, icon: [512, 512],
    filename: 'triangular-prism-3d-minimalist-ink.svg',
    title: 'Ink triangular prism',
    desc: 'A triangular prism rendered as a clean black line drawing.',
  },
  {
    shape: 'hexagonalPrism', dimension: 3, presetId: 'matrix-terminal',
    rotations: [[0, 2], [1, 2]],
    durationSeconds: 12, keyframes: 32, icon: [256, 256],
    filename: 'hexagonal-prism-3d-matrix-terminal.svg',
    title: 'Matrix hex prism',
    desc: 'A hexagonal prism in phosphor green like an old terminal plot.',
  },
  // ------------------------------ 4D ------------------------------
  {
    shape: 'hypercube', dimension: 4, presetId: 'cyber-neon',
    rotations: [[0, 1], [2, 3]],
    durationSeconds: 12, keyframes: 24, icon: [512, 512],
    filename: 'tesseract-4d-cyber-neon.svg',
    title: 'Neon tesseract',
    desc: 'A 4D hypercube rotating in the XW and YZ planes with neon glow.',
  },
  {
    shape: 'hypercube', dimension: 4, presetId: 'blueprint',
    rotations: [[0, 2], [1, 3]],
    durationSeconds: 16, keyframes: 32, cameraRotationDeg: 120, icon: [256, 256],
    filename: 'tesseract-4d-blueprint.svg',
    title: 'Blueprint tesseract',
    desc: 'A tesseract rotating in the XZ and YW planes as an engineering drawing.',
  },
  {
    shape: 'simplex', dimension: 4, presetId: 'minimalist-ink',
    rotations: [[0, 1], [2, 3]],
    durationSeconds: 10, keyframes: 28, precision: 2, icon: [512, 512],
    filename: 'pentachoron-4d-minimalist-ink.svg',
    title: 'Ink pentachoron',
    desc: 'The 5-cell (4D simplex) as a minimalist black line drawing.',
  },
  {
    shape: 'orthoplex', dimension: 4, presetId: 'laser-vector',
    rotations: [[0, 2], [1, 3]],
    durationSeconds: 14, keyframes: 24, icon: [256, 256],
    filename: 'hexadecachoron-4d-laser-vector.svg',
    title: 'Laser 16-cell',
    desc: 'The 4D orthoplex (16-cell) traced by a bright laser beam.',
  },
  {
    shape: 'hypersphere', dimension: 4, presetId: 'cosmic-void',
    rotations: [[0, 1], [2, 3]],
    durationSeconds: 18, keyframes: 36, icon: [512, 512],
    filename: 'glome-4d-cosmic-void.svg',
    title: 'Cosmic glome',
    desc: 'A 3-sphere wireframe with a violet axis gradient in deep space.',
  },
  {
    shape: 'cell24', dimension: 4, presetId: 'holographic-prism',
    rotations: [[0, 1], [0, 2], [1, 3]],
    durationSeconds: 12, keyframes: 32, precision: 2, icon: [256, 256],
    filename: 'cell-24-4d-holographic-prism.svg',
    title: 'Holographic 24-cell',
    desc: 'The 24-cell polychoron with rainbow per-axis edges.',
  },
  {
    shape: 'cell120', dimension: 4, presetId: 'golden-ratio',
    rotations: [[0, 2], [1, 3]],
    durationSeconds: 20, keyframes: 16, edgePercent: 60, autoHideVertices: true, icon: [512, 512],
    filename: 'cell-120-4d-golden-ratio.svg',
    title: 'Golden 120-cell',
    desc: 'The 120-cell with 600 vertices, LOD 60% and hidden vertices.',
  },
  {
    shape: 'cell600', dimension: 4, presetId: 'cyber-neon',
    rotations: [[0, 1], [2, 3]],
    durationSeconds: 24, keyframes: 12, edgePercent: 50, autoHideVertices: true, icon: [256, 256],
    filename: 'cell-600-4d-cyber-neon.svg',
    title: 'Neon 600-cell',
    desc: 'The 600-cell (120 vertices) with neon edges at 50% LOD.',
  },
  {
    shape: 'cliffordTorus', dimension: 4, presetId: 'matrix-terminal',
    rotations: [[0, 2], [1, 3]],
    durationSeconds: 10, keyframes: 36, easing: 'smooth', cameraRotationDeg: 90, icon: [512, 512],
    filename: 'clifford-torus-4d-matrix-terminal.svg',
    title: 'Matrix Clifford torus',
    desc: 'The flat Clifford torus in R^4 as a green terminal plot.',
  },
  {
    shape: 'spherinder', dimension: 4, presetId: 'infrared-thermal',
    rotations: [[0, 1], [1, 2]],
    durationSeconds: 18, keyframes: 24, icon: [256, 256],
    filename: 'spherinder-4d-infrared-thermal.svg',
    title: 'Thermal spherinder',
    desc: 'A sphere-times-interval prism with a thermal axis gradient.',
  },
  {
    shape: 'cubinder', dimension: 4, presetId: 'blueprint',
    rotations: [[0, 2], [1, 3]],
    durationSeconds: 14, keyframes: 32, precision: 2, icon: [512, 512],
    filename: 'cubinder-4d-blueprint.svg',
    title: 'Blueprint cubinder',
    desc: 'The cubinder (circle x square product) as a drafting drawing.',
  },
  {
    shape: 'duoprism33', dimension: 4, presetId: 'minimalist-ink',
    rotations: [[0, 1], [2, 3]],
    durationSeconds: 8, keyframes: 40, icon: [256, 256],
    filename: 'duoprism-3-3-4d-minimalist-ink.svg',
    title: 'Ink 3-3 duoprism',
    desc: 'The cartesian product of two triangles, drawn in black ink.',
  },
  {
    shape: 'duoprism34', dimension: 4, presetId: 'golden-ratio',
    rotations: [[0, 2], [1, 3]],
    durationSeconds: 12, keyframes: 36, icon: [512, 512],
    filename: 'duoprism-3-4-4d-golden-ratio.svg',
    title: 'Golden 3-4 duoprism',
    desc: 'A triangle-times-square duoprism with golden per-axis edges.',
  },
  {
    shape: 'duoprism45', dimension: 4, presetId: 'holographic-prism',
    rotations: [[0, 1], [2, 3]],
    durationSeconds: 14, keyframes: 32, precision: 2, icon: [256, 256],
    filename: 'duoprism-4-5-4d-holographic-prism.svg',
    title: 'Holographic 4-5 duoprism',
    desc: 'A square-times-pentagon duoprism with rainbow axis edges.',
  },
  {
    shape: 'duoprism55', dimension: 4, presetId: 'cosmic-void',
    rotations: [[0, 2], [1, 3]],
    durationSeconds: 16, keyframes: 28, icon: [512, 512],
    filename: 'duoprism-5-5-4d-cosmic-void.svg',
    title: 'Cosmic 5-5 duoprism',
    desc: 'The Clifford torus of two pentagons in violet cosmic tones.',
  },
  {
    shape: 'duoprism', dimension: 4, params: [6, 9], presetId: 'laser-vector',
    rotations: [[0, 1], [2, 3]],
    durationSeconds: 18, keyframes: 24, icon: [256, 256],
    filename: 'duoprism-6-9-4d-laser-vector.svg',
    title: 'Laser 6-9 duoprism',
    desc: 'A hexagon-times-nonagon duoprism traced by a laser beam.',
  },
  {
    shape: 'prismTet', dimension: 4, presetId: 'matrix-terminal',
    rotations: [[0, 1], [0, 2]],
    durationSeconds: 10, keyframes: 40, icon: [512, 512],
    filename: 'tetrahedral-prism-4d-matrix-terminal.svg',
    title: 'Matrix tetrahedral prism',
    desc: 'A tetrahedron prism in phosphor green terminal style.',
  },
  {
    shape: 'prismOct', dimension: 4, presetId: 'infrared-thermal',
    rotations: [[0, 2], [1, 3]],
    durationSeconds: 12, keyframes: 36, precision: 2, icon: [256, 256],
    filename: 'octahedral-prism-4d-infrared-thermal.svg',
    title: 'Thermal octahedral prism',
    desc: 'An octahedron prism with a thermal per-axis gradient.',
  },
  {
    shape: 'prismDodeca', dimension: 4, presetId: 'blueprint',
    rotations: [[0, 1], [0, 3]],
    durationSeconds: 20, keyframes: 20, icon: [512, 512],
    filename: 'dodecahedral-prism-4d-blueprint.svg',
    title: 'Blueprint dodecahedral prism',
    desc: 'A dodecahedron prism drawn as an engineering blueprint.',
  },
  {
    shape: 'prismIco', dimension: 4, presetId: 'cyber-neon',
    rotations: [[0, 2], [1, 3]],
    durationSeconds: 22, keyframes: 16, icon: [256, 256],
    filename: 'icosahedral-prism-4d-cyber-neon.svg',
    title: 'Neon icosahedral prism',
    desc: 'An icosahedron prism with neon edges and glow.',
  },
  // ------------------------------ 5D ------------------------------
  {
    shape: 'hypercube', dimension: 5, presetId: 'golden-ratio',
    rotations: [[0, 1], [2, 3], [1, 4]],
    durationSeconds: 18, keyframes: 24, icon: [512, 512],
    filename: 'penteract-5d-golden-ratio.svg',
    title: 'Golden penteract',
    desc: 'The 5-dimensional hypercube with golden per-axis edges.',
  },
  {
    shape: 'simplex', dimension: 5, presetId: 'holographic-prism',
    rotations: [[0, 2], [1, 4]],
    durationSeconds: 14, keyframes: 32, precision: 2, icon: [256, 256],
    filename: 'hexateron-5d-holographic-prism.svg',
    title: 'Holographic hexateron',
    desc: 'The 5-simplex with rainbow per-dimension edges.',
  },
  {
    shape: 'orthoplex', dimension: 5, presetId: 'matrix-terminal',
    rotations: [[0, 2], [3, 4], [1, 3]],
    durationSeconds: 16, keyframes: 20, icon: [512, 512],
    filename: 'triacontakaiditeron-5d-matrix-terminal.svg',
    title: 'Matrix 5-orthoplex',
    desc: 'The 5D cross-polytope in phosphor green.',
  },
  {
    shape: 'hypersphere', dimension: 5, presetId: 'infrared-thermal',
    rotations: [[0, 1], [2, 3], [0, 4]],
    durationSeconds: 20, keyframes: 16, icon: [256, 256],
    filename: 'hypersphere-5d-infrared-thermal.svg',
    title: 'Thermal 4-sphere',
    desc: 'A 4-sphere wireframe with a thermal axis gradient.',
  },
  // ------------------------------ 6D ------------------------------
  {
    shape: 'hypercube', dimension: 6, presetId: 'cosmic-void',
    rotations: [[0, 1], [2, 4], [3, 5]],
    durationSeconds: 20, keyframes: 20, icon: [512, 512],
    filename: 'hexeract-6d-cosmic-void.svg',
    title: 'Cosmic hexeract',
    desc: 'The 6D hypercube tumbling through violet deep space.',
  },
  {
    shape: 'torus3', dimension: 6, presetId: 'minimalist-ink',
    rotations: [[0, 1], [2, 3], [4, 5]],
    durationSeconds: 24, keyframes: 24, precision: 2, cameraRotationDeg: 30, icon: [256, 256],
    filename: 'triple-torus-6d-minimalist-ink.svg',
    title: 'Ink triple torus',
    desc: 'The 3-torus (S^1 x S^1 x S^1) as a black line drawing.',
  },
  {
    shape: 'gosset221', dimension: 6, presetId: 'laser-vector',
    rotations: [[0, 1], [2, 4], [3, 5]],
    durationSeconds: 20, keyframes: 12, edgePercent: 45, autoHideVertices: true, icon: [512, 512],
    filename: 'gosset-221-6d-laser-vector.svg',
    title: 'Laser 2_21 polytope',
    desc: 'The Gosset 2_21 polytope with 27 vertices at 45% LOD.',
  },
  {
    shape: 'gosset122', dimension: 6, presetId: 'matrix-terminal',
    rotations: [[0, 2], [1, 3], [4, 5]],
    durationSeconds: 22, keyframes: 12, edgePercent: 40, autoHideVertices: true, icon: [256, 256],
    filename: 'gosset-122-6d-matrix-terminal.svg',
    title: 'Matrix 1_22 polytope',
    desc: 'The Gosset 1_22 polytope in green terminal style at 40% LOD.',
  },
  // ------------------------------ 7D ------------------------------
  {
    shape: 'hypercube', dimension: 7, presetId: 'blueprint',
    rotations: [[0, 1], [2, 3], [4, 5], [6, 2]],
    durationSeconds: 22, keyframes: 16, icon: [512, 512],
    filename: 'hepteract-7d-blueprint.svg',
    title: 'Blueprint hepteract',
    desc: 'The 7-dimensional hypercube as a drafting drawing.',
  },
  {
    shape: 'gosset321', dimension: 7, presetId: 'cyber-neon',
    rotations: [[0, 1], [2, 4], [3, 6], [5, 6]],
    durationSeconds: 24, keyframes: 12, edgePercent: 35, icon: [256, 256],
    filename: 'gosset-321-7d-cyber-neon.svg',
    title: 'Neon 3_21 polytope',
    desc: 'The Gosset 3_21 polytope (56 vertices) with neon edges at 35% LOD.',
  },
  {
    shape: 'gosset231', dimension: 7, presetId: 'golden-ratio',
    rotations: [[0, 2], [1, 3], [4, 5], [6, 4]],
    durationSeconds: 26, keyframes: 10, edgePercent: 30, icon: [512, 512],
    filename: 'gosset-231-7d-golden-ratio.svg',
    title: 'Golden 2_31 polytope',
    desc: 'The Gosset 2_31 polytope with golden edges at 30% LOD.',
  },
  // ------------------------------ 8D ------------------------------
  {
    shape: 'hypercube', dimension: 8, presetId: 'holographic-prism',
    rotations: [[0, 1], [2, 3], [4, 5], [6, 7]],
    durationSeconds: 24, keyframes: 16, precision: 2, easing: 'smooth', icon: [512, 512],
    filename: 'octeract-8d-holographic-prism.svg',
    title: 'Holographic octeract',
    desc: 'The 8D hypercube with rainbow per-dimension edges.',
  },
  {
    shape: 'gosset421', dimension: 8, presetId: 'infrared-thermal',
    rotations: [[0, 1], [2, 4], [3, 5], [6, 7]],
    durationSeconds: 28, keyframes: 10, edgePercent: 25, autoHideVertices: true, icon: [256, 256],
    filename: 'gosset-421-8d-infrared-thermal.svg',
    title: 'Thermal E8 4_21',
    desc: 'The E8 root polytope (240 vertices) with thermal edges at 25% LOD.',
  },
  // ------------------------------ 9D ------------------------------
  {
    shape: 'hypercube', dimension: 9, presetId: 'cosmic-void',
    rotations: [[0, 1], [2, 3], [4, 5], [6, 7], [8, 0]],
    durationSeconds: 26, keyframes: 12, distance: 4, icon: [512, 512],
    filename: 'enneract-9d-cosmic-void.svg',
    title: 'Cosmic enneract',
    desc: 'The 9-dimensional hypercube in violet cosmic tones.',
  },
  // ------------------------------ 10D ------------------------------
  {
    shape: 'hypercube', dimension: 10, presetId: 'minimalist-ink',
    rotations: [[0, 1], [2, 3], [4, 5], [6, 7], [8, 9]],
    durationSeconds: 30, keyframes: 10, edgePercent: 60, icon: [512, 512],
    filename: 'dekeract-10d-minimalist-ink.svg',
    title: 'Ink dekeract',
    desc: 'The 10D hypercube as a minimalist black line drawing at 60% LOD.',
  },
];

/**
 * 50 стартовых вариаций галереи. Имя каждого элемента null — стор
 * сгенерирует его автоматически при сохранении/сидировании.
 */
export function buildSeedVariations(): { config: BakeConfig; name: string | null }[] {
  return SPECS.map((spec) => ({ config: buildSeed(spec), name: null }));
}
