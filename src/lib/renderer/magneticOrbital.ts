import type { Shape } from '@/lib/renderer/types';

export type OrbitalPreset =
  | 's' | 'p_z' | 'd_z2' | 'd_xy' | 'd_x2y2' | 'custom'
  | 'salcuni-axial' | 'salcuni-tilted-45' | 'salcuni-transverse' | 'ct-multilayer' | 'f-octupole';
export type OrbitalMode = 'modulus' | 'real' | 'imag' | 'signed';
export type OrbitalFamily = 'harmonic' | 'hall-dipole';
export type OrbitalTopology = 'grid' | 'latitude' | 'longitude';

export interface OrbitalConfig {
  preset: OrbitalPreset;
  dimension: number;
  family: OrbitalFamily;
  sensorTilt: number;
  l: number;
  m: number;
  mode: OrbitalMode;
  resolution: number;
  radius: number;
  threshold: number;
  topology: OrbitalTopology;
  shellCount: number;
}

export const DEFAULT_ORBITAL_CONFIG: OrbitalConfig = {
  preset: 's', dimension: 3, family: 'harmonic', sensorTilt: 0,
  l: 0, m: 0, mode: 'real', resolution: 16, radius: 1,
  threshold: 0, topology: 'grid', shellCount: 1,
};

export const ORBITAL_PRESETS: Record<Exclude<OrbitalPreset, 'custom'>, Partial<OrbitalConfig>> = {
  s: { l: 0, m: 0 },
  p_z: { l: 1, m: 0 },
  d_z2: { l: 2, m: 0 },
  d_xy: { l: 2, m: 2 },
  d_x2y2: { l: 2, m: 2 },
  'salcuni-axial': { family: 'hall-dipole', l: 2, m: 0, sensorTilt: 0, threshold: 0.18, mode: 'signed', shellCount: 1 },
  'salcuni-tilted-45': { family: 'hall-dipole', l: 2, m: 0, sensorTilt: 45, threshold: 0.22, mode: 'signed', shellCount: 1 },
  'salcuni-transverse': { family: 'hall-dipole', l: 1, m: 0, sensorTilt: 90, threshold: 0.20, mode: 'signed', shellCount: 1 },
  'ct-multilayer': { family: 'hall-dipole', l: 2, m: 0, sensorTilt: 0, threshold: 0.15, mode: 'signed', shellCount: 2 },
  'f-octupole': { family: 'harmonic', l: 3, m: 2, sensorTilt: 0, threshold: 0.25, mode: 'signed', shellCount: 1 },
};

export function canonicalOrbitalConfig(input: OrbitalConfig | Partial<OrbitalConfig>): OrbitalConfig {
  const cfg = { ...DEFAULT_ORBITAL_CONFIG, ...input } as OrbitalConfig;
  const preset = cfg.preset === 'custom' ? undefined : ORBITAL_PRESETS[cfg.preset];
  if (preset) Object.assign(cfg, preset);
  if (!Number.isInteger(cfg.dimension) || cfg.dimension < 3 || cfg.dimension > 10) throw new Error('Orbital dimension must be an integer from 3 to 10.');
  if (cfg.family !== 'harmonic' && cfg.family !== 'hall-dipole') throw new Error('Unknown orbital family.');
  if (!Number.isFinite(cfg.sensorTilt) || cfg.sensorTilt < 0 || cfg.sensorTilt > 180) throw new Error('Sensor tilt must be from 0 to 180 degrees.');
  if (!Number.isInteger(cfg.l) || cfg.l < 0 || cfg.l > 3 || !Number.isInteger(cfg.m) || Math.abs(cfg.m) > cfg.l) throw new Error('Orbital quantum numbers require 0 ≤ l ≤ 3 and |m| ≤ l.');
  if (!Number.isInteger(cfg.resolution) || cfg.resolution < 8 || cfg.resolution > 20) throw new Error('Orbital resolution must be an integer from 8 to 20.');
  if (!Number.isFinite(cfg.radius) || cfg.radius <= 0 || cfg.radius > 10) throw new Error('Orbital radius must be greater than 0 and at most 10.');
  if (!Number.isFinite(cfg.threshold) || cfg.threshold < 0 || cfg.threshold > 0.4) throw new Error('Orbital threshold must be from 0 to 0.4.');
  if (!Number.isInteger(cfg.shellCount) || cfg.shellCount < 1 || cfg.shellCount > 3) throw new Error('Shell count must be an integer from 1 to 3.');
  if (!['grid', 'latitude', 'longitude'].includes(cfg.topology)) throw new Error('Unknown orbital topology.');
  if (cfg.mode === 'imag' && (cfg.m === 0 || cfg.family === 'hall-dipole')) throw new Error('Imaginary mode requires a harmonic family with m ≠ 0.');
  return cfg;
}

function factorial(n: number): number { let out = 1; for (let i = 2; i <= n; i++) out *= i; return out; }

function associatedLegendre(l: number, m: number, x: number): number {
  let pmm = 1;
  if (m > 0) {
    const root = Math.sqrt(Math.max(0, 1 - x * x)); let fact = 1;
    for (let i = 1; i <= m; i++) { pmm *= -fact * root; fact += 2; }
  }
  if (l === m) return pmm;
  let pmmp1 = x * (2 * m + 1) * pmm;
  if (l === m + 1) return pmmp1;
  let pll = 0;
  for (let ll = m + 2; ll <= l; ll++) { pll = ((2 * ll - 1) * x * pmmp1 - (ll + m - 1) * pmm) / (ll - m); pmm = pmmp1; pmmp1 = pll; }
  return pll;
}

function harmonicParts(cfg: OrbitalConfig, theta: number, phi: number): { amp: number; imag: number } {
  if (cfg.family === 'hall-dipole') {
    const alpha = cfg.sensorTilt * Math.PI / 180;
    const amp = 3 * Math.sin(theta) * Math.cos(theta) * Math.cos(phi) * Math.sin(alpha) + (3 * Math.cos(theta) ** 2 - 1) * Math.cos(alpha);
    return { amp: cfg.mode === 'modulus' ? Math.abs(amp) : amp, imag: 0 };
  }
  const am = Math.abs(cfg.m);
  const norm = Math.sqrt(((2 * cfg.l + 1) / (4 * Math.PI)) * factorial(cfg.l - am) / factorial(cfg.l + am));
  const p = associatedLegendre(cfg.l, am, Math.cos(theta));
  const phase = am % 2 ? -1 : 1;
  const real = Math.SQRT2 * norm * phase * p * Math.cos(am * phi);
  const imag = Math.SQRT2 * norm * phase * p * Math.sin(am * phi);
  const selected = cfg.mode === 'modulus' ? Math.hypot(real, imag) / Math.SQRT2 : cfg.mode === 'imag' || (cfg.preset === 'd_xy' && cfg.mode !== 'signed') ? imag : real;
  return { amp: selected, imag };
}

export function buildMagneticOrbital(input: OrbitalConfig | Partial<OrbitalConfig>): Shape {
  const cfg = canonicalOrbitalConfig(input);
  const rings = cfg.resolution, around = cfg.resolution * 2;
  const raw: { theta: number; phi: number; amp: number; imag: number }[] = [];
  let max = 0;
  for (let ti = 0; ti <= rings; ti++) for (let pi = 0; pi < around; pi++) {
    const theta = Math.PI * ti / rings, phi = 2 * Math.PI * pi / around;
    const parts = harmonicParts(cfg, theta, phi);
    raw.push({ theta, phi, ...parts }); max = Math.max(max, Math.abs(parts.amp));
  }

  const vertices: number[][] = [], connections: [number, number][] = [];
  const vertexPolarity: (-1 | 0 | 1)[] = [], edgePolarity: (-1 | 0 | 1)[] = [], edgeShell: number[] = [];
  const maxSafe = Math.max(max, 1e-30);
  for (let shell = 0; shell < cfg.shellCount; shell++) {
    const shellThreshold = cfg.threshold === 0 && cfg.shellCount > 1
      ? 0.15 * (shell + 1)
      : Math.min(0.85, cfg.threshold * (1 + 0.35 * shell));
    const indices: (number | undefined)[] = [];
    const vertexIndex = new Map<string, number>();
    for (const sample of raw) {
      if (max > 0 && Math.abs(sample.amp) / max < shellThreshold) { indices.push(undefined); continue; }
      const r = cfg.radius * Math.abs(sample.amp) / maxSafe;
      const point = [r * Math.sin(sample.theta) * Math.cos(sample.phi), r * Math.sin(sample.theta) * Math.sin(sample.phi), r * Math.cos(sample.theta)];
      const normalizedAmp = sample.amp / maxSafe;
      if (cfg.dimension >= 4) point.push(cfg.radius * normalizedAmp);
      if (cfg.dimension >= 5) point.push(cfg.radius * (cfg.m === 0 || cfg.family === 'hall-dipole' ? (r / cfg.radius) * Math.sin(sample.theta) * Math.sin(2 * sample.phi) : sample.imag / maxSafe));
      if (cfg.dimension >= 6) point.push(r * Math.cos(2 * sample.theta));
      for (let d = 6; d < cfg.dimension; d++) { const k = d - 4; point.push(r * Math.sin(k * sample.theta) * Math.cos(k * sample.phi)); }
      const key = point.map((v) => Math.round(v * 1e9)).join(',');
      let idx = vertexIndex.get(key);
      if (idx === undefined) {
        idx = vertices.length; vertices.push(point); vertexIndex.set(key, idx);
        vertexPolarity.push(sample.amp > 1e-9 ? 1 : sample.amp < -1e-9 ? -1 : 0);
      }
      indices.push(idx);
    }
    const edgeSet = new Set<string>();
    const connect = (a: number | undefined, b: number | undefined) => {
      if (a === undefined || b === undefined || a === b) return;
      const key = a < b ? `${a}:${b}` : `${b}:${a}`;
      if (edgeSet.has(key)) return;
      edgeSet.add(key); connections.push([a, b]);
      const pa = vertexPolarity[a], pb = vertexPolarity[b];
      edgePolarity.push(pa === pb && pa !== 0 ? pa : 0); edgeShell.push(shell);
    };
    for (let ti = 0; ti <= rings; ti++) for (let pi = 0; pi < around; pi++) {
      const i = ti * around + pi;
      if (cfg.topology !== 'longitude') connect(indices[i], indices[ti * around + ((pi + 1) % around)]);
      if (cfg.topology !== 'latitude' && ti < rings) connect(indices[i], indices[(ti + 1) * around + pi]);
    }
  }
  return { vertices, connections, vertexPolarity, edgePolarity, edgeShell };
}
