// Десять предустановленных пресетов стилей с визуальными свотчами.
// Пресет применяется к config.style патчем (Python-бейкер видит уже
// применённые значения, поэтому отдельного зеркала не требуется).
import type { PerDimSlot } from '@/lib/baker/config';

export interface StylePreset {
  id: string;
  name: string;
  /** Короткое описание для tooltip. */
  description: string;
  background: { mode: 'solid' | 'transparent'; color: string };
  edge: { color: string; opacity: number; width: number };
  vertices: { show: boolean; color: string; opacity: number; width: number };
  glow: { enabled: boolean; strength: number };
  /** 10 слотов по осям (для пресетов с раскраской по измерениям). */
  perDimSlots?: PerDimSlot[];
  /** Цвета для мини-превью-свотча (2-4 цвета). */
  swatch: string[];
}

/** Равномерная радуга по 10 осям (HSL-разброс). */
function rainbowSlots(sat: number, light: number): PerDimSlot[] {
  return Array.from({ length: 10 }, (_, i) => {
    const h = Math.round((i * 36) % 360);
    return {
      color: hslHex(h, sat, light),
      width: 1.6,
      opacity: 0.9,
    };
  });
}

/** Линейная градиентная шкала между цветами по 10 осям. */
function gradientSlots(from: string, to: string, width = 1.6, opacity = 0.9): PerDimSlot[] {
  const a = hexToRgb(from);
  const b = hexToRgb(to);
  return Array.from({ length: 10 }, (_, i) => {
    const t = i / 9;
    const c = mixRgb(a, b, t);
    return { color: rgbToHex(c), width, opacity };
  });
}

function hexToRgb(h: string): [number, number, number] {
  return [
    parseInt(h.slice(1, 3), 16),
    parseInt(h.slice(3, 5), 16),
    parseInt(h.slice(5, 7), 16),
  ];
}
function mixRgb(
  a: [number, number, number],
  b: [number, number, number],
  t: number
): [number, number, number] {
  return [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t),
  ];
}
function rgbToHex(c: [number, number, number]): string {
  return '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('').toUpperCase();
}
function hslHex(h: number, s: number, l: number): string {
  const sN = s / 100;
  const lN = l / 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = sN * Math.min(lN, 1 - lN);
  const f = (n: number) =>
    Math.round(255 * (lN - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))));
  return rgbToHex([f(0), f(8), f(4)]);
}

export const STYLE_PRESETS: StylePreset[] = [
  {
    id: 'blueprint',
    name: 'Blueprint',
    description: 'Инженерный чертёж: тёмно-синий фон, белые и голубые тонкие линии.',
    background: { mode: 'solid', color: '#10294F' },
    edge: { color: '#9FC2FF', opacity: 0.9, width: 1.2 },
    vertices: { show: true, color: '#FFFFFF', opacity: 1, width: 1.8 },
    glow: { enabled: false, strength: 4 },
    swatch: ['#10294F', '#9FC2FF', '#FFFFFF'],
  },
  {
    id: 'cyber-neon',
    name: 'Cyber Neon',
    description: 'Чёрный фон, неоновые циан и маджента со свечением.',
    background: { mode: 'solid', color: '#050508' },
    edge: { color: '#00E5FF', opacity: 1, width: 1.6 },
    vertices: { show: true, color: '#FF00E5', opacity: 1, width: 2.4 },
    glow: { enabled: true, strength: 6 },
    swatch: ['#050508', '#00E5FF', '#FF00E5'],
  },
  {
    id: 'minimalist-ink',
    name: 'Minimalist Ink',
    description: 'Чистый белый/бумажный фон, контрастные чёрные линии.',
    background: { mode: 'solid', color: '#FBFAF6' },
    edge: { color: '#141414', opacity: 1, width: 1.6 },
    vertices: { show: true, color: '#000000', opacity: 1, width: 2.2 },
    glow: { enabled: false, strength: 4 },
    swatch: ['#FBFAF6', '#141414', '#000000'],
  },
  {
    id: 'golden-ratio',
    name: 'Golden Ratio',
    description: 'Тёмный графит, золотые и янтарные градиенты по измерениям.',
    background: { mode: 'solid', color: '#1B1814' },
    edge: { color: '#C9A227', opacity: 0.9, width: 1.5 },
    vertices: { show: true, color: '#FFE9A0', opacity: 1, width: 2.2 },
    glow: { enabled: true, strength: 3 },
    perDimSlots: gradientSlots('#5C4A14', '#FFD24A', 1.5, 0.9),
    swatch: ['#1B1814', '#C9A227', '#FFD24A'],
  },
  {
    id: 'matrix-terminal',
    name: 'Matrix Terminal',
    description: 'Глубокий чёрный, фосфорный зелёный.',
    background: { mode: 'solid', color: '#010803' },
    edge: { color: '#00FF41', opacity: 0.85, width: 1.2 },
    vertices: { show: true, color: '#7CFF9E', opacity: 1, width: 2 },
    glow: { enabled: true, strength: 4 },
    swatch: ['#010803', '#00FF41', '#7CFF9E'],
  },
  {
    id: 'holographic-prism',
    name: 'Holographic Prism',
    description: 'Радужное разделение цветов по каждому измерению 1D–10D.',
    background: { mode: 'solid', color: '#0B0B14' },
    edge: { color: '#BFC9D4', opacity: 0.9, width: 1.5 },
    vertices: { show: true, color: '#F2F5F7', opacity: 1, width: 1.8 },
    glow: { enabled: true, strength: 3 },
    perDimSlots: rainbowSlots(90, 62),
    swatch: ['#0B0B14', '#FF5F6D', '#4ECDC4', '#C7F464'],
  },
  {
    id: 'infrared-thermal',
    name: 'Infrared Thermal',
    description: 'Тёмно-фиолетовый фон, переход от синего к оранжево-красному по осям.',
    background: { mode: 'solid', color: '#150022' },
    edge: { color: '#6C4CE0', opacity: 0.9, width: 1.4 },
    vertices: { show: true, color: '#FF6B35', opacity: 1, width: 2 },
    glow: { enabled: true, strength: 3 },
    perDimSlots: gradientSlots('#2E5BFF', '#FF4E1F', 1.4, 0.9),
    swatch: ['#150022', '#2E5BFF', '#FF4E1F'],
  },
  {
    id: 'monochrome-ghost',
    name: 'Monochrome Ghost',
    description: 'Полупрозрачные дымчатые линии, акцент на вершинах.',
    background: { mode: 'solid', color: '#0E0E11' },
    edge: { color: '#E8E8EC', opacity: 0.28, width: 1.4 },
    vertices: { show: true, color: '#FFFFFF', opacity: 0.95, width: 2.6 },
    glow: { enabled: false, strength: 4 },
    swatch: ['#0E0E11', '#E8E8EC', '#FFFFFF'],
  },
  {
    id: 'laser-vector',
    name: 'Laser Vector',
    description: 'Осциллограф: тёмно-изумрудный фон, ярко-салатовый луч со свечением.',
    background: { mode: 'solid', color: '#01150E' },
    edge: { color: '#39FF14', opacity: 1, width: 1.4 },
    vertices: { show: true, color: '#B7FFC1', opacity: 0.9, width: 1.8 },
    glow: { enabled: true, strength: 5 },
    swatch: ['#01150E', '#39FF14', '#B7FFC1'],
  },
  {
    id: 'cosmic-void',
    name: 'Cosmic Void',
    description: 'Глубокий космос: индиго, фиолетовый и звёздные белые точки.',
    background: { mode: 'solid', color: '#050014' },
    edge: { color: '#5D5AFF', opacity: 0.75, width: 1.2 },
    vertices: { show: true, color: '#FFFFFF', opacity: 1, width: 2 },
    glow: { enabled: true, strength: 4 },
    perDimSlots: gradientSlots('#1B1464', '#B26BFF', 1.2, 0.85),
    swatch: ['#050014', '#5D5AFF', '#B26BFF', '#FFFFFF'],
  },
];

export function applyStylePreset(
  preset: StylePreset
): {
  background: { mode: 'solid' | 'transparent'; color: string };
  edge: { color: string; opacity: number; width: number };
  vertices: { show: boolean; color: string; opacity: number; width: number };
  glow: { enabled: boolean; strength: number };
  perDim: { slots: PerDimSlot[] };
} {
  return {
    background: { ...preset.background, mode: 'solid' },
    edge: { ...preset.edge },
    vertices: { ...preset.vertices },
    glow: { ...preset.glow },
    perDim: {
      slots:
        preset.perDimSlots ??
        Array.from({ length: 10 }, () => ({
          color: preset.edge.color,
          width: preset.edge.width,
          opacity: preset.edge.opacity,
        })),
    },
  };
}
