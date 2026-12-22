import type { Shape } from '@/lib/renderer/types';

export type OrbitalPreset = 's' | 'p_z' | 'd_z2' | 'd_xy' | 'd_x2y2' | 'custom';
export type OrbitalMode = 'modulus' | 'real' | 'imag' | 'signed';
export interface OrbitalConfig {
  preset: OrbitalPreset;
  l: number;
  m: number;
  mode: OrbitalMode;
  resolution: number;
  radius: number;
  threshold: number;
}

export const DEFAULT_ORBITAL_CONFIG: OrbitalConfig = {
  preset: 's', l: 0, m: 0, mode: 'real', resolution: 16, radius: 1, threshold: 0,
};

const PRESETS: Record<Exclude<OrbitalPreset, 'custom'>, [number, number]> = {
  s: [0, 0], p_z: [1, 0], d_z2: [2, 0], d_xy: [2, 2], d_x2y2: [2, 2],
};

export function canonicalOrbitalConfig(input: OrbitalConfig): OrbitalConfig {
  const presetPair = input.preset === 'custom' ? null : PRESETS[input.preset];
  const l = presetPair?.[0] ?? input.l;
  const m = presetPair?.[1] ?? input.m;
  if (!Number.isInteger(l) || l < 0 || l > 2 || !Number.isInteger(m) || Math.abs(m) > l) {
    throw new Error('Orbital quantum numbers require 0 ≤ l ≤ 2 and |m| ≤ l.');
  }
  if (!Number.isInteger(input.resolution) || input.resolution < 8 || input.resolution > 20) {
    throw new Error('Orbital resolution must be an integer from 8 to 20.');
  }
  if (!Number.isFinite(input.radius) || input.radius <= 0 || input.radius > 10) {
    throw new Error('Orbital radius must be greater than 0 and at most 10.');
  }
  if (!Number.isFinite(input.threshold) || input.threshold < 0 || input.threshold > 0.4) {
    throw new Error('Orbital threshold must be from 0 to 0.4.');
  }
  if (input.mode === 'imag' && m === 0) {
    throw new Error('Imaginary part is identically zero for m=0.');
  }
  return { ...input, l, m };
}

function factorial(n: number): number {
  let out = 1;
  for (let i = 2; i <= n; i++) out *= i;
  return out;
}

function associatedLegendre(l: number, m: number, x: number): number {
  let pmm = 1;
  if (m > 0) {
    const root = Math.sqrt(Math.max(0, 1 - x * x));
    let fact = 1;
    for (let i = 1; i <= m; i++) { pmm *= -fact * root; fact += 2; }
  }
  if (l === m) return pmm;
  let pmmp1 = x * (2 * m + 1) * pmm;
  if (l === m + 1) return pmmp1;
  let pll = 0;
  for (let ll = m + 2; ll <= l; ll++) {
    pll = ((2 * ll - 1) * x * pmmp1 - (ll + m - 1) * pmm) / (ll - m);
    pmm = pmmp1; pmmp1 = pll;
  }
  return pll;
}

function harmonic(cfg: OrbitalConfig, theta: number, phi: number): number {
  const { l, m, preset, mode } = cfg;
  const am = Math.abs(m);
  const norm = Math.sqrt(((2 * l + 1) / (4 * Math.PI)) * factorial(l - am) / factorial(l + am));
  const p = associatedLegendre(l, am, Math.cos(theta));
  const phase = am % 2 ? -1 : 1;
  const real = Math.SQRT2 * norm * phase * p * Math.cos(am * phi);
  const imag = Math.SQRT2 * norm * phase * p * Math.sin(am * phi);
  if (mode === 'modulus') return Math.hypot(real, imag) / Math.SQRT2;
  if (mode === 'imag') return imag;
  if (preset === 'd_xy') return imag;
  if (preset === 'd_x2y2') return real;
  return real;
}

export function buildMagneticOrbital(input: OrbitalConfig): Shape {
  const cfg = canonicalOrbitalConfig(input);
  const rings = cfg.resolution;
  const around = cfg.resolution * 2;
  const raw: { theta: number; phi: number; amp: number }[] = [];
  let max = 0;
  for (let ti = 0; ti <= rings; ti++) {
    const theta = Math.PI * ti / rings;
    for (let pi = 0; pi < around; pi++) {
      const phi = 2 * Math.PI * pi / around;
      const amp = harmonic(cfg, theta, phi);
      raw.push({ theta, phi, amp }); max = Math.max(max, Math.abs(amp));
    }
  }
  const vertices: [number, number, number][] = [];
  const vertexIndex = new Map<string, number>();
  const sampleIndex: (number | undefined)[] = [];
  const keep = (amp: number) => max === 0 || Math.abs(amp) / max >= cfg.threshold;
  for (const sample of raw) {
    if (!keep(sample.amp)) { sampleIndex.push(undefined); continue; }
    const r = cfg.radius * Math.abs(sample.amp) / Math.max(max, 1e-30);
    const point: [number, number, number] = [r * Math.sin(sample.theta) * Math.cos(sample.phi), r * Math.sin(sample.theta) * Math.sin(sample.phi), r * Math.cos(sample.theta)];
    // Merge the longitude seam, poles, and coincident nodal samples.
    const key = point.map((v) => Math.round(v * 1e9)).join(',');
    let idx = vertexIndex.get(key);
    if (idx === undefined) { idx = vertices.length; vertices.push(point); vertexIndex.set(key, idx); }
    sampleIndex.push(idx);
  }
  const connections: [number, number][] = [];
  const edgeSet = new Set<string>();
  const connect = (a: number | undefined, b: number | undefined) => {
    if (a === undefined || b === undefined || a === b) return;
    const key = a < b ? `${a}:${b}` : `${b}:${a}`;
    if (!edgeSet.has(key)) { edgeSet.add(key); connections.push([a, b]); }
  };
  for (let ti = 0; ti <= rings; ti++) for (let pi = 0; pi < around; pi++) {
    const i = ti * around + pi;
    connect(sampleIndex[i], sampleIndex[ti * around + ((pi + 1) % around)]);
    if (ti < rings) connect(sampleIndex[i], sampleIndex[(ti + 1) * around + pi]);
  }
  return { vertices, connections };
}
