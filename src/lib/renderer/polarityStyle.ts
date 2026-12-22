export type PolarityTheme = 'none' | 'salcuni-bipolar-led' | 'magnetic-ct-tomography' | 'lab-blueprint';

export interface PolarityPalette {
  background: string;
  positive: { edge: string; vertex: string; innerEdge?: string };
  negative: { edge: string; vertex: string; innerEdge?: string };
  neutral: { edge: string; vertex: string; opacity: number };
}

export const POLARITY_PALETTES: Record<Exclude<PolarityTheme, 'none'>, PolarityPalette> = {
  'salcuni-bipolar-led': {
    background: '#0B0E14',
    positive: { edge: '#FF2A55', vertex: '#FF8FA3' },
    negative: { edge: '#00A8FF', vertex: '#90E0EF' },
    neutral: { edge: '#C77DFF', vertex: '#C77DFF', opacity: 0.35 },
  },
  'magnetic-ct-tomography': {
    background: '#0B0E14',
    positive: { edge: '#FF6B35', vertex: '#FF6B35', innerEdge: '#FFD166' },
    negative: { edge: '#06D6A0', vertex: '#06D6A0', innerEdge: '#E0FBFC' },
    neutral: { edge: '#94A3B8', vertex: '#94A3B8', opacity: 0.35 },
  },
  'lab-blueprint': {
    background: '#F8FAFC',
    positive: { edge: '#D90429', vertex: '#EF233C' },
    negative: { edge: '#023E8A', vertex: '#0077B6' },
    neutral: { edge: '#64748B', vertex: '#64748B', opacity: 0.4 },
  },
};

export function getPolarityPalette(theme: PolarityTheme): PolarityPalette | null {
  return theme === 'none' ? null : POLARITY_PALETTES[theme];
}

export function edgePolarityPaint(palette: PolarityPalette, polarity: -1 | 0 | 1, shell = 0): { color: string; opacity: number } {
  if (polarity > 0) return { color: shell > 0 ? palette.positive.innerEdge ?? palette.positive.edge : palette.positive.edge, opacity: 1 };
  if (polarity < 0) return { color: shell > 0 ? palette.negative.innerEdge ?? palette.negative.edge : palette.negative.edge, opacity: 1 };
  return { color: palette.neutral.edge, opacity: palette.neutral.opacity };
}
