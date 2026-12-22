// ============================================================================
// SVG Bakery — единый реестр фигур (1D–10D).
//
// Этот модуль — единственный источник геометрии для JS-рендерера (превью).
// Тот же каталог и те же генераторы зеркалируются 1:1 в Python-бейкере
// (src/lib/baker/pythonEngine.ts, функция build_shape): идентификаторы,
// порядок перечисления вершин/рёбер и математика совпадают, поэтому превью
// и запечённый SVG согласны между собой.
//
// Все конструкции проверены численно против эталонных счётчиков
// (вершины/рёбра регулярных политоп).
// ============================================================================
import { Point, Shape } from '@/lib/renderer/types';
import { buildMagneticOrbital, DEFAULT_ORBITAL_CONFIG, type OrbitalConfig } from '@/lib/renderer/magneticOrbital';

export type ShapeCategory = 'families' | 'regular' | 'composite' | 'legacy';

export interface ParamSpec {
  key: 'sides' | 'p' | 'q';
  label: string;
  min: number;
  max: number;
  default: number;
}

export interface ShapeDef {
  /** Registry id, identical in JS and the Python baker. */
  id: string;
  category: ShapeCategory;
  /** Intrinsic dimension range [min, max]; fixed shapes use [d, d]. */
  dimRange: [number, number];
  /** Parametric inputs (ngon sides, duoprism p/q). */
  params?: ParamSpec[];
  /**
   * Builds vertices/edges. `dim` is clamped by the caller to dimRange.
   * Vertices always have >= 2 coordinates (1D shapes are padded with 0).
   */
  build: (dim: number, params: number[]) => Shape;
}

// ------------------------------ small helpers ------------------------------

const TAU = Math.PI * 2;
const PHI = (1 + Math.sqrt(5)) / 2;

function dot(a: Point, b: Point): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
}

function norm(a: Point): number {
  return Math.sqrt(dot(a, a));
}

/** Pads 1D vertices with a zero second coordinate. */
function pad2(verts: Point[]): Point[] {
  return verts.map((v) => (v.length >= 2 ? v : [v[0], 0]));
}

function finalize(verts: Point[], edges: [number, number][]): Shape {
  return { vertices: pad2(verts), connections: edges };
}

/** Connects every pair at the (unique) minimal squared distance. */
function minDistEdges(verts: Point[]): [number, number][] {
  const n = verts.length;
  let best = Infinity;
  const d2: number[][] = [];
  for (let i = 0; i < n; i++) {
    d2[i] = [];
    for (let j = 0; j < i; j++) {
      const vi = verts[i];
      const vj = verts[j];
      let s = 0;
      for (let k = 0; k < vi.length; k++) {
        const t = vi[k] - vj[k];
        s += t * t;
      }
      d2[i][j] = s;
      if (s < best - 1e-12) best = s;
      else if (s < best) best = s; // keep strict min
    }
  }
  // second pass with tolerance (min may have been revised during the loop)
  best = Infinity;
  for (let i = 0; i < n; i++)
    for (let j = 0; j < i; j++) if (d2[i][j] < best) best = d2[i][j];
  const tol = Math.max(1e-9, best * 1e-9);
  const edges: [number, number][] = [];
  for (let i = 0; i < n; i++)
    for (let j = 0; j < i; j++)
      if (Math.abs(d2[i][j] - best) <= tol) edges.push([j, i]);
  return edges;
}

/** Key used for exact-ish deduplication of grid vertices. */
function coordKey(v: Point): string {
  return v
    .map((x) => {
      const s = x.toFixed(6);
      return s === '-0.000000' ? '0.000000' : s;
    })
    .join(',');
}

// ------------------------------ family: hypercube ---------------------------

function hypercube(dim: number): Shape {
  if (dim === 1) {
    return finalize(
      [
        [-1],
        [1],
      ],
      [[0, 1]]
    );
  }
  const n = 1 << dim;
  const verts: Point[] = [];
  for (let i = 0; i < n; i++) {
    const v: number[] = new Array(dim);
    for (let d = 0; d < dim; d++) v[d] = (i >> (dim - 1 - d)) & 1 ? 1 : -1;
    verts.push(v);
  }
  const edges: [number, number][] = [];
  for (let d = 0; d < dim; d++) {
    const bit = 1 << (dim - 1 - d);
    for (let i = 0; i < n; i++) {
      const j = i ^ bit;
      if (i < j) edges.push([i, j]);
    }
  }
  return finalize(verts, edges);
}

// ------------------------------ family: simplex ------------------------------

function simplex(dim: number): Shape {
  if (dim === 1) {
    return finalize(
      [
        [-1],
        [1],
      ],
      [[0, 1]]
    );
  }
  // Regular simplex via centered (n+1)-dim coordinates + Gram-Schmidt.
  const n = dim;
  const u: Point[] = [];
  for (let k = 0; k <= n; k++) {
    const v: number[] = new Array(n + 1).fill(-1 / (n + 1));
    v[k] += 1;
    u.push(v);
  }
  // Orthonormal basis of the sum-zero hyperplane from u[0..n-1].
  const g: Point[] = [];
  for (let j = 0; j < n; j++) {
    const w = u[j].slice();
    for (const gi of g) {
      const c = dot(u[j], gi);
      for (let t = 0; t < w.length; t++) w[t] -= c * gi[t];
    }
    const len = norm(w);
    g.push(w.map((x) => x / len));
  }
  const verts: Point[] = [];
  for (let k = 0; k <= n; k++) {
    const v: number[] = [];
    for (const gi of g) v.push(dot(u[k], gi));
    verts.push(v);
  }
  const edges: [number, number][] = [];
  for (let a = 0; a <= n; a++)
    for (let b = a + 1; b <= n; b++) edges.push([a, b]);
  return finalize(verts, edges);
}

// ------------------------------ family: orthoplex ----------------------------

function orthoplex(dim: number): Shape {
  const n = dim;
  const verts: Point[] = [];
  for (let i = 0; i < n; i++) {
    const plus: number[] = new Array(n).fill(0);
    const minus: number[] = new Array(n).fill(0);
    plus[i] = 1;
    minus[i] = -1;
    verts.push(plus, minus);
  }
  if (n === 1) return finalize(verts, [[0, 1]]);
  const edges: [number, number][] = [];
  const count = 2 * n;
  for (let i = 0; i < count; i++)
    for (let j = i + 1; j < count; j++) {
      // antipodal pairs are (2k, 2k+1): skip those
      if ((i >> 1) === (j >> 1) && (i ^ 1) === j) continue;
      edges.push([i, j]);
    }
  return finalize(verts, edges);
}

// ------------------------------ family: hypersphere -------------------------

// polar/azimuth sample counts per dimension (2..10)
const SPHERE_SAMPLES: Record<number, [number, number]> = {
  2: [0, 24],
  3: [8, 12],
  4: [6, 12],
  5: [5, 10],
  6: [4, 10],
  7: [4, 8],
  8: [4, 6],
  9: [4, 6],
  10: [4, 4],
};

function hypersphere(dim: number): Shape {
  if (dim === 1) {
    return finalize(
      [
        [-1],
        [1],
      ],
      [[0, 1]]
    );
  }
  const [polarM, azM] = SPHERE_SAMPLES[dim];
  const polarCount = dim - 2; // number of polar angles
  // grid sizes per angle: polar angles -> polarM, last angle -> azM (wrap)
  const sizes: number[] = [];
  for (let a = 0; a < polarCount; a++) sizes.push(polarM);
  sizes.push(azM);

  const total = sizes.reduce((acc, s) => acc * s, 1);
  const vertsRaw: Point[] = [];
  const index = new Array(sizes.length).fill(0);
  for (let flat = 0; flat < total; flat++) {
    // decompose flat -> multi-index (lexicographic)
    let rest = flat;
    for (let a = sizes.length - 1; a >= 0; a--) {
      index[a] = rest % sizes[a];
      rest = Math.floor(rest / sizes[a]);
    }
    // spherical coordinates (polar samples include both 0 and pi endpoints)
    const point: number[] = new Array(dim);
    let running = 1;
    let sinProduct = 1;
    for (let c = 0; c < dim - 1; c++) {
      const isAzimuth = c === dim - 2;
      const theta = isAzimuth
        ? (TAU * index[c]) / sizes[c]
        : (Math.PI * index[c]) / (sizes[c] - 1);
      const ct = Math.cos(theta);
      const st = Math.sin(theta);
      point[c] = running * ct;
      sinProduct *= st;
      running *= st;
    }
    point[dim - 1] = sinProduct;
    vertsRaw.push(point);
  }
  // deduplicate collapsed (pole) vertices
  const map = new Map<string, number>();
  const verts: Point[] = [];
  const remap: number[] = [];
  vertsRaw.forEach((v, i) => {
    const key = coordKey(v);
    const found = map.get(key);
    if (found === undefined) {
      map.set(key, verts.length);
      remap[i] = verts.length;
      verts.push(v);
    } else {
      remap[i] = found;
    }
  });
  // edges along each angle axis (+1 step, azimuth wraps)
  const edgeSet = new Map<string, [number, number]>();
  for (let flat = 0; flat < total; flat++) {
    let rest = flat;
    const idx: number[] = [];
    for (let a = sizes.length - 1; a >= 0; a--) {
      idx[a] = rest % sizes[a];
      rest = Math.floor(rest / sizes[a]);
    }
    for (let a = 0; a < sizes.length; a++) {
      const wrap = a === sizes.length - 1;
      const next = idx.slice();
      next[a] = wrap ? (idx[a] + 1) % sizes[a] : idx[a] + 1;
      if (!wrap && next[a] >= sizes[a]) continue;
      const flatNext = multiToFlat(next, sizes);
      const u = remap[flat];
      const v = remap[flatNext];
      if (u === v) continue;
      const key = u < v ? `${u}-${v}` : `${v}-${u}`;
      if (!edgeSet.has(key)) {
        edgeSet.set(key, u < v ? [u, v] : [v, u]);
      }
    }
  }
  return finalize(verts, Array.from(edgeSet.values()));
}

function multiToFlat(idx: number[], sizes: number[]): number {
  let flat = 0;
  for (let a = 0; a < sizes.length; a++) flat = flat * sizes[a] + idx[a];
  return flat;
}

// ------------------------------ regular polygons ----------------------------

function polygon(n: number): Shape {
  const verts: Point[] = [];
  for (let i = 0; i < n; i++) {
    const a = (TAU * i) / n;
    verts.push([Math.cos(a), Math.sin(a)]);
  }
  const edges: [number, number][] = [];
  for (let i = 0; i < n; i++) edges.push([i, (i + 1) % n]);
  return finalize(verts, edges);
}

// ------------------------------ platonic solids -----------------------------

function dodecahedron(): Shape {
  const verts: Point[] = [];
  for (let mask = 0; mask < 8; mask++) {
    verts.push([
      mask & 1 ? 1 : -1,
      mask & 2 ? 1 : -1,
      mask & 4 ? 1 : -1,
    ]);
  }
  const inv = 1 / PHI;
  for (let cyc = 0; cyc < 3; cyc++) {
    for (const s1 of [1, -1]) {
      for (const s2 of [1, -1]) {
        const v: number[] = [0, 0, 0];
        v[cyc] = inv * s1;
        v[(cyc + 1) % 3] = PHI * s2;
        verts.push(v);
      }
    }
  }
  return finalize(verts, minDistEdges(verts));
}

function icosahedron(): Shape {
  const verts: Point[] = [];
  for (let cyc = 0; cyc < 3; cyc++) {
    for (const s1 of [1, -1]) {
      for (const s2 of [1, -1]) {
        const v: number[] = [0, 0, 0];
        v[cyc] = 0;
        v[(cyc + 1) % 3] = s1;
        v[(cyc + 2) % 3] = PHI * s2;
        verts.push(v);
      }
    }
  }
  return finalize(verts, minDistEdges(verts));
}

// ------------------------------ regular polychora ---------------------------

function cell24(): Shape {
  const verts: Point[] = [];
  const pairs: [number, number][] = [
    [0, 1],
    [0, 2],
    [0, 3],
    [1, 2],
    [1, 3],
    [2, 3],
  ];
  for (const [p, q] of pairs) {
    for (const sa of [1, -1]) {
      for (const sb of [1, -1]) {
        const v = [0, 0, 0, 0];
        v[p] = sa;
        v[q] = sb;
        verts.push(v);
      }
    }
  }
  return finalize(verts, minDistEdges(verts));
}

function cell600(): Shape {
  const verts: Point[] = [];
  // 8: permutations of (+-1,0,0,0)
  for (let pos = 0; pos < 4; pos++) {
    for (const s of [1, -1]) {
      const v = [0, 0, 0, 0];
      v[pos] = s;
      verts.push(v);
    }
  }
  // 16: (+-0.5)^4
  for (let mask = 0; mask < 16; mask++) {
    verts.push([
      mask & 1 ? 0.5 : -0.5,
      mask & 2 ? 0.5 : -0.5,
      mask & 4 ? 0.5 : -0.5,
      mask & 8 ? 0.5 : -0.5,
    ]);
  }
  // 96: even permutations of (+-phi/2, +-1/2, +-1/(2phi), 0)
  const base = [PHI / 2, 0.5, 1 / (2 * PHI), 0];
  const evenPerms = evenPermutations4();
  for (const perm of evenPerms) {
    for (let sm = 0; sm < 8; sm++) {
      const src = [
        sm & 1 ? -base[0] : base[0],
        sm & 2 ? -base[1] : base[1],
        sm & 4 ? -base[2] : base[2],
        0,
      ];
      const v = [0, 0, 0, 0];
      for (let dst = 0; dst < 4; dst++) v[perm[dst]] = src[dst];
      verts.push(v);
    }
  }
  return finalize(verts, minDistEdges(verts));
}

/** The 12 even permutations of (0,1,2,3). */
function evenPermutations4(): number[][] {
  const out: number[][] = [];
  for (let a = 0; a < 4; a++)
    for (let b = 0; b < 4; b++)
      for (let c = 0; c < 4; c++) {
        if (a === b || b === c || a === c) continue;
        const d = 6 - a - b - c;
        // parity via inversion count
        const p = [a, b, c, d];
        let inv = 0;
        for (let i = 0; i < 4; i++)
          for (let j = i + 1; j < 4; j++) if (p[i] > p[j]) inv++;
        if (inv % 2 === 0) out.push(p);
      }
  return out;
}

/** 120-cell as the dual of the 600-cell (cell centroids, normalized). */
function cell120(): Shape {
  const base = cell600();
  const verts = base.vertices;
  const edges = base.connections;
  const adj: Set<number>[] = verts.map(() => new Set<number>());
  for (const [i, j] of edges) {
    adj[i].add(j);
    adj[j].add(i);
  }
  // triangular faces (ordered set via Map)
  const faces = new Map<string, [number, number, number]>();
  for (const [i, j] of edges) {
    const common = [...adj[i]].filter((x) => adj[j].has(x)).sort((a, b) => a - b);
    for (const w of common) {
      const tri = [i, j, w].sort((a, b) => a - b) as [number, number, number];
      const key = tri.join(',');
      if (!faces.has(key)) faces.set(key, tri);
    }
  }
  // tetrahedral cells: face + common neighbor of all three (ordered set)
  const cells = new Map<string, number[]>();
  for (const tri of faces.values()) {
    const [a, b, c] = tri;
    const common = [...adj[a]].filter(
      (x) => adj[b].has(x) && adj[c].has(x) && !tri.includes(x)
    );
    for (const x of common) {
      const cell = [...tri, x].sort((p, q) => p - q);
      const key = cell.join(',');
      if (!cells.has(key)) cells.set(key, cell);
    }
  }
  // dual vertices: normalized centroids of cells
  const dual: Point[] = [];
  for (const cell of cells.values()) {
    const s = [0, 0, 0, 0];
    for (const vi of cell) {
      for (let k = 0; k < 4; k++) s[k] += verts[vi][k];
    }
    const n = norm(s);
    dual.push(s.map((x) => x / n));
  }
  return finalize(dual, minDistEdges(dual));
}

// ------------------------------ prisms --------------------------------------

/** Extrudes a base shape along a new axis: two copies + struts. */
function prismOver(base: Shape): Shape {
  const n = base.vertices.length;
  const verts: Point[] = [];
  for (const v of base.vertices) verts.push([...v, -1]);
  for (const v of base.vertices) verts.push([...v, 1]);
  const edges: [number, number][] = [];
  for (const [i, j] of base.connections) edges.push([i, j]);
  for (const [i, j] of base.connections) edges.push([i + n, j + n]);
  for (let i = 0; i < n; i++) edges.push([i, i + n]);
  return finalize(verts, edges);
}

// ------------------------------ hypercylinders -------------------------------

function cubinder(): Shape {
  const M = 12;
  const scale = Math.sqrt(3);
  const verts: Point[] = [];
  for (const y of [-1, 1]) {
    for (const z of [-1, 1]) {
      for (let k = 0; k < M; k++) {
        const th = (TAU * k) / M;
        verts.push([Math.cos(th) / scale, Math.sin(th) / scale, y / scale, z / scale]);
      }
    }
  }
  // grid: (y, z) level -> ring of M; ring edges per level; struts along y and z
  const edges: [number, number][] = [];
  const level = (yIdx: number, zIdx: number) => (yIdx * 2 + zIdx) * M;
  for (let yIdx = 0; yIdx < 2; yIdx++) {
    for (let zIdx = 0; zIdx < 2; zIdx++) {
      const off = level(yIdx, zIdx);
      for (let k = 0; k < M; k++) edges.push([off + k, off + ((k + 1) % M)]);
    }
  }
  // struts along y (zIdx fixed): level(0,z) <-> level(1,z)
  for (let zIdx = 0; zIdx < 2; zIdx++) {
    for (let k = 0; k < M; k++) {
      edges.push([level(0, zIdx) + k, level(1, zIdx) + k]);
    }
  }
  // struts along z (yIdx fixed)
  for (let yIdx = 0; yIdx < 2; yIdx++) {
    for (let k = 0; k < M; k++) {
      edges.push([level(yIdx, 0) + k, level(yIdx, 1) + k]);
    }
  }
  return finalize(verts, edges);
}

// ------------------------------ duoprisms ------------------------------------

function duoprism(p: number, q: number): Shape {
  const verts: Point[] = [];
  const r = Math.SQRT1_2;
  for (let j = 0; j < q; j++) {
    for (let i = 0; i < p; i++) {
      const a = (TAU * i) / p;
      const b = (TAU * j) / q;
      verts.push([r * Math.cos(a), r * Math.sin(a), r * Math.cos(b), r * Math.sin(b)]);
    }
  }
  const id = (i: number, j: number) => j * p + i;
  const edges: [number, number][] = [];
  for (let j = 0; j < q; j++) {
    for (let i = 0; i < p; i++) {
      edges.push([id(i, j), id((i + 1) % p, j)]);
    }
  }
  for (let i = 0; i < p; i++) {
    for (let j = 0; j < q; j++) {
      edges.push([id(i, j), id(i, (j + 1) % q)]);
    }
  }
  return finalize(verts, edges);
}

// ------------------------------ hypertori -----------------------------------

/** Torus (T^2) wireframe: minor x major ring grid. */
function torus3d(): Shape {
  const minorM = 10;
  const majorM = 14;
  const R = 1;
  const r = 0.4;
  const normScale = R + r;
  const verts: Point[] = [];
  for (let v = 0; v < majorM; v++) {
    for (let u = 0; u < minorM; u++) {
      const th = (TAU * u) / minorM;
      const ph = (TAU * v) / majorM;
      const cx = R + r * Math.cos(th);
      verts.push([
        (cx * Math.cos(ph)) / normScale,
        (cx * Math.sin(ph)) / normScale,
        (r * Math.sin(th)) / normScale,
      ]);
    }
  }
  const id = (u: number, v: number) => v * minorM + u;
  const edges: [number, number][] = [];
  for (let v = 0; v < majorM; v++) {
    for (let u = 0; u < minorM; u++) {
      edges.push([id(u, v), id((u + 1) % minorM, v)]);
    }
  }
  for (let v = 0; v < majorM; v++) {
    for (let u = 0; u < minorM; u++) {
      edges.push([id(u, v), id(u, (v + 1) % majorM)]);
    }
  }
  return finalize(verts, edges);
}

/** Clifford torus: flat in R^4 = S^1 x S^1. */
function cliffordTorus(): Shape {
  const M = 12;
  const r = Math.SQRT1_2;
  const verts: Point[] = [];
  for (let j = 0; j < M; j++) {
    for (let i = 0; i < M; i++) {
      const a = (TAU * i) / M;
      const b = (TAU * j) / M;
      verts.push([r * Math.cos(a), r * Math.sin(a), r * Math.cos(b), r * Math.sin(b)]);
    }
  }
  const id = (i: number, j: number) => j * M + i;
  const edges: [number, number][] = [];
  for (let j = 0; j < M; j++)
    for (let i = 0; i < M; i++) edges.push([id(i, j), id((i + 1) % M, j)]);
  for (let j = 0; j < M; j++)
    for (let i = 0; i < M; i++) edges.push([id(i, j), id(i, (j + 1) % M)]);
  return finalize(verts, edges);
}

/** 3-torus (T^3 = S^1 x S^1 x S^1) embedded in R^6. */
function torus3(): Shape {
  const M = 8;
  const r = Math.sqrt(1 / 3);
  const verts: Point[] = [];
  for (let w = 0; w < M; w++) {
    for (let v = 0; v < M; v++) {
      for (let u = 0; u < M; u++) {
        const a = (TAU * u) / M;
        const b = (TAU * v) / M;
        const c = (TAU * w) / M;
        verts.push([
          r * Math.cos(a),
          r * Math.sin(a),
          r * Math.cos(b),
          r * Math.sin(b),
          r * Math.cos(c),
          r * Math.sin(c),
        ]);
      }
    }
  }
  const id = (u: number, v: number, w: number) => (w * M + v) * M + u;
  const edges: [number, number][] = [];
  for (let w = 0; w < M; w++)
    for (let v = 0; v < M; v++)
      for (let u = 0; u < M; u++) edges.push([id(u, v, w), id((u + 1) % M, v, w)]);
  for (let w = 0; w < M; w++)
    for (let v = 0; v < M; v++)
      for (let u = 0; u < M; u++) edges.push([id(u, v, w), id(u, (v + 1) % M, w)]);
  for (let w = 0; w < M; w++)
    for (let v = 0; v < M; v++)
      for (let u = 0; u < M; u++) edges.push([id(u, v, w), id(u, v, (w + 1) % M)]);
  return finalize(verts, edges);
}

// ------------------------------ Gosset polytopes ----------------------------

/** E8 root system in the even coordinate system (x2 scale). */
function e8Roots(): Point[] {
  const roots: Point[] = [];
  // (+-2,+-2,0^6) permutations
  for (let p = 0; p < 8; p++) {
    for (let q = p + 1; q < 8; q++) {
      for (const sa of [2, -2]) {
        for (const sb of [2, -2]) {
          const v = new Array(8).fill(0);
          v[p] = sa;
          v[q] = sb;
          roots.push(v);
        }
      }
    }
  }
  // (+-1)^8 with an even number of minus signs
  for (let mask = 0; mask < 256; mask++) {
    let pop = 0;
    const v: number[] = new Array(8);
    for (let i = 0; i < 8; i++) {
      const bit = (mask >> i) & 1;
      v[i] = bit ? -1 : 1;
      pop += bit;
    }
    if (pop % 2 === 0) roots.push(v);
  }
  return roots;
}

/** 2_21 polytope (27 vertices) — Wikipedia explicit coordinates. */
function gosset221Raw(): Point[] {
  const verts: Point[] = [];
  const put = (entries: [number, number][]) => {
    const v = new Array(8).fill(0);
    for (const [pos, val] of entries) v[pos] = val;
    verts.push(v);
  };
  // 5: (-2 at 4) + (-2 at k), k in {0,1,2,3,7}
  for (const k of [0, 1, 2, 3, 7]) {
    put([
      [4, -2],
      [k, -2],
    ]);
  }
  // 1: (0,0,0,0,0,-2,-2,0)
  put([
    [5, -2],
    [6, -2],
  ]);
  // 5: (+2 at k, -2 at 4), k in {0,1,2,3,7}
  for (const k of [0, 1, 2, 3, 7]) {
    put([
      [4, -2],
      [k, 2],
    ]);
  }
  // 16: (±1,±1,±1,±1,-1,-1,-1,±1) with odd minus count among the 5 free
  for (let mask = 0; mask < 32; mask++) {
    let pop = 0;
    const free: number[] = new Array(5);
    for (let i = 0; i < 5; i++) {
      const bit = (mask >> i) & 1;
      free[i] = bit ? -1 : 1;
      pop += bit;
    }
    if (pop % 2 === 1) {
      verts.push([free[0], free[1], free[2], free[3], -1, -1, -1, free[4]]);
    }
  }
  return verts;
}

/** 3_21 polytope (56 vertices): ± the 28 permutations of (-3,-3,1,1,1,1,1,1). */
function gosset321Raw(): Point[] {
  const verts: Point[] = [];
  for (let p = 0; p < 8; p++) {
    for (let q = p + 1; q < 8; q++) {
      const v = new Array(8).fill(1);
      v[p] = -3;
      v[q] = -3;
      verts.push(v);
      verts.push(v.map((x) => -x));
    }
  }
  return verts;
}

/**
 * Projects vertices to their intrinsic-dimensional orthonormal coordinates.
 * Optionally subtracts the centroid first (affine embeddings like 2_21).
 */
function projectToIntrinsic(verts: Point[], targetDim: number, subtractCentroid: boolean): Point[] {
  let pts = verts;
  if (subtractCentroid) {
    const c = new Array(verts[0].length).fill(0);
    for (const v of verts) for (let i = 0; i < c.length; i++) c[i] += v[i];
    for (let i = 0; i < c.length; i++) c[i] /= verts.length;
    pts = verts.map((v) => v.map((x, i) => x - c[i]));
  }
  // greedy pick of targetDim independent vectors
  const basisSrc: Point[] = [];
  for (const v of pts) {
    if (basisSrc.length >= targetDim) break;
    const cand = [...basisSrc, v];
    if (rankOf(cand) === cand.length) basisSrc.push(v);
  }
  // Gram-Schmidt
  const g: Point[] = [];
  for (const src of basisSrc) {
    const w = src.slice();
    for (const gi of g) {
      const cc = dot(src, gi);
      for (let t = 0; t < w.length; t++) w[t] -= cc * gi[t];
    }
    const len = norm(w);
    g.push(w.map((x) => x / len));
  }
  return pts.map((v) => {
    const out: number[] = [];
    for (const gi of g) out.push(dot(v, gi));
    return out;
  });
}

function rankOf(vecs: Point[]): number {
  // Gaussian elimination with partial pivoting, tolerance 1e-9
  const m = vecs.map((v) => v.slice());
  const rows = m.length;
  const cols = m[0].length;
  let r = 0;
  for (let c = 0; c < cols && r < rows; c++) {
    let piv = -1;
    let best = 1e-9;
    for (let i = r; i < rows; i++) {
      if (Math.abs(m[i][c]) > best) {
        best = Math.abs(m[i][c]);
        piv = i;
      }
    }
    if (piv < 0) continue;
    const tmp = m[r];
    m[r] = m[piv];
    m[piv] = tmp;
    for (let i = 0; i < rows; i++) {
      if (i !== r && Math.abs(m[i][c]) > 1e-12) {
        const f = m[i][c] / m[r][c];
        for (let j = c; j < cols; j++) m[i][j] -= f * m[r][j];
      }
    }
    r++;
  }
  return r;
}

// ------------------------------ legacy shapes -------------------------------

function pyramid(dim: number): Shape {
  const base = hypercube(dim - 1);
  const n = base.vertices.length;
  const verts: Point[] = [];
  for (const v of base.vertices) verts.push([...v, -1]);
  verts.push(new Array(dim).fill(0).map((_, i) => (i === dim - 1 ? 1 : 0)));
  const edges: [number, number][] = [];
  for (const [i, j] of base.connections) edges.push([i, j]);
  for (let i = 0; i < n; i++) edges.push([i, n]);
  return finalize(verts, edges);
}

function prism(sides: number, dim: number): Shape {
  const verts: Point[] = [];
  for (const z of [-1, 1]) {
    for (let i = 0; i < sides; i++) {
      const a = (TAU * i) / sides;
      const v = new Array(dim).fill(0);
      v[0] = Math.cos(a);
      v[1] = Math.sin(a);
      v[dim - 1] = z;
      verts.push(v);
    }
  }
  const edges: [number, number][] = [];
  for (const base of [0, 1]) {
    const off = base * sides;
    for (let i = 0; i < sides; i++) edges.push([off + i, off + ((i + 1) % sides)]);
  }
  for (let i = 0; i < sides; i++) edges.push([i, i + sides]);
  return finalize(verts, edges);
}

// ------------------------------ the registry -------------------------------

export const SHAPE_REGISTRY: ShapeDef[] = [
  // ---- Category 1: universal families (1D..10D) ----
  { id: 'hypercube', category: 'families', dimRange: [1, 10], build: (d) => hypercube(d) },
  { id: 'simplex', category: 'families', dimRange: [1, 10], build: (d) => simplex(d) },
  { id: 'orthoplex', category: 'families', dimRange: [1, 10], build: (d) => orthoplex(d) },
  { id: 'hypersphere', category: 'families', dimRange: [1, 10], build: (d) => hypersphere(d) },
  { id: 'magnetic-orbital', category: 'regular', dimRange: [3, 10], build: () => buildMagneticOrbital(DEFAULT_ORBITAL_CONFIG) },
  // ---- Category 2: regular polygons / platonic / polychora ----
  { id: 'polygon5', category: 'regular', dimRange: [2, 2], build: () => polygon(5) },
  { id: 'polygon6', category: 'regular', dimRange: [2, 2], build: () => polygon(6) },
  { id: 'polygon7', category: 'regular', dimRange: [2, 2], build: () => polygon(7) },
  { id: 'polygon8', category: 'regular', dimRange: [2, 2], build: () => polygon(8) },
  {
    id: 'ngon',
    category: 'regular',
    dimRange: [2, 2],
    params: [{ key: 'sides', label: 'Сторон (N)', min: 3, max: 12, default: 9 }],
    build: (_d, p) => polygon(clampInt(p[0] ?? 9, 3, 12)),
  },
  { id: 'dodecahedron', category: 'regular', dimRange: [3, 3], build: () => dodecahedron() },
  { id: 'icosahedron', category: 'regular', dimRange: [3, 3], build: () => icosahedron() },
  { id: 'cell24', category: 'regular', dimRange: [4, 4], build: () => cell24() },
  { id: 'cell120', category: 'regular', dimRange: [4, 4], build: () => cell120() },
  { id: 'cell600', category: 'regular', dimRange: [4, 4], build: () => cell600() },
  // ---- Category 3: prisms, cylinders, duoprisms, tori, Gosset ----
  { id: 'prismTet', category: 'composite', dimRange: [4, 4], build: () => prismOver(simplex(3)) },
  { id: 'prismOct', category: 'composite', dimRange: [4, 4], build: () => prismOver(orthoplex(3)) },
  { id: 'prismDodeca', category: 'composite', dimRange: [4, 4], build: () => prismOver(dodecahedron()) },
  { id: 'prismIco', category: 'composite', dimRange: [4, 4], build: () => prismOver(icosahedron()) },
  { id: 'spherinder', category: 'composite', dimRange: [4, 4], build: () => prismOver(hypersphere(3)) },
  { id: 'cubinder', category: 'composite', dimRange: [4, 4], build: () => cubinder() },
  { id: 'duoprism33', category: 'composite', dimRange: [4, 4], build: () => duoprism(3, 3) },
  { id: 'duoprism34', category: 'composite', dimRange: [4, 4], build: () => duoprism(3, 4) },
  { id: 'duoprism45', category: 'composite', dimRange: [4, 4], build: () => duoprism(4, 5) },
  { id: 'duoprism55', category: 'composite', dimRange: [4, 4], build: () => duoprism(5, 5) },
  {
    id: 'duoprism',
    category: 'composite',
    dimRange: [4, 4],
    params: [
      { key: 'p', label: 'Сторон p', min: 3, max: 12, default: 5 },
      { key: 'q', label: 'Сторон q', min: 3, max: 12, default: 7 },
    ],
    build: (_d, p) => duoprism(clampInt(p[0] ?? 5, 3, 12), clampInt(p[1] ?? 7, 3, 12)),
  },
  { id: 'torus3d', category: 'composite', dimRange: [3, 3], build: () => torus3d() },
  { id: 'cliffordTorus', category: 'composite', dimRange: [4, 4], build: () => cliffordTorus() },
  { id: 'torus3', category: 'composite', dimRange: [6, 6], build: () => torus3() },
  // Gosset polytopes
  {
    id: 'gosset221',
    category: 'composite',
    dimRange: [6, 6],
    build: () => {
      const raw = gosset221Raw();
      const proj = projectToIntrinsic(raw, 6, true);
      return finalize(proj, minDistEdges(proj));
    },
  },
  {
    id: 'gosset122',
    category: 'composite',
    dimRange: [6, 6],
    build: () => {
      const v1 = [1, 1, 0, 0, 0, 0, 0, 0];
      const v2 = [-1, 0, 1, 0, 0, 0, 0, 0];
      const raw = e8Roots().filter(
        (r) => Math.abs(dot(r, v1)) < 1e-9 && Math.abs(dot(r, v2)) < 1e-9
      );
      const proj = projectToIntrinsic(raw, 6, false);
      return finalize(proj, minDistEdges(proj));
    },
  },
  {
    id: 'gosset321',
    category: 'composite',
    dimRange: [7, 7],
    build: () => {
      const raw = gosset321Raw();
      const proj = projectToIntrinsic(raw, 7, false);
      return finalize(proj, minDistEdges(proj));
    },
  },
  {
    id: 'gosset231',
    category: 'composite',
    dimRange: [7, 7],
    build: () => {
      const raw = e8Roots().filter((r) => Math.abs(r.reduce((a, b) => a + b, 0)) < 1e-9);
      const proj = projectToIntrinsic(raw, 7, false);
      return finalize(proj, minDistEdges(proj));
    },
  },
  {
    id: 'gosset421',
    category: 'composite',
    dimRange: [8, 8],
    build: () => finalize(e8Roots(), minDistEdges(e8Roots())),
  },
  // ---- legacy shapes from the original renderer ----
  { id: 'pyramid', category: 'legacy', dimRange: [3, 10], build: (d) => pyramid(d) },
  { id: 'triangularPrism', category: 'legacy', dimRange: [3, 3], build: () => prism(3, 3) },
  { id: 'hexagonalPrism', category: 'legacy', dimRange: [3, 3], build: () => prism(6, 3) },
];

function clampInt(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(v)));
}

const REGISTRY_MAP = new Map(SHAPE_REGISTRY.map((d) => [d.id, d]));

export function getShapeDef(id: string): ShapeDef | undefined {
  return REGISTRY_MAP.get(id);
}

export function listShapeIds(): string[] {
  return SHAPE_REGISTRY.map((d) => d.id);
}

// ------------------------------ caching -------------------------------------

const SHAPE_CACHE = new Map<string, Shape>();
const CACHE_CAP = 48;

function shapeKey(id: string, dim: number, params: number[], orbital?: OrbitalConfig): string {
  return `${id}|${dim}|${params.join(',')}|${orbital ? JSON.stringify(orbital) : ''}`;
}

/** Builds (or returns cached) geometry. Params default when omitted. */
export function getShape(id: string, dim: number, params: number[] = [], orbital?: OrbitalConfig): Shape {
  const def = REGISTRY_MAP.get(id);
  if (!def) throw new Error(`unknown shape id: ${id}`);
  const [dmin, dmax] = def.dimRange;
  const d = Math.max(dmin, Math.min(dmax, Math.round(dim)));
  const spec = def.params ?? [];
  const normParams = spec.map((s, i) => clampInt(params[i] ?? s.default, s.min, s.max));
  const key = shapeKey(id, d, normParams, orbital);
  const hit = SHAPE_CACHE.get(key);
  if (hit) return hit;
  const shape = id === 'magnetic-orbital' ? buildMagneticOrbital({ ...(orbital ?? DEFAULT_ORBITAL_CONFIG), dimension: d }) : def.build(d, normParams);
  if (SHAPE_CACHE.size >= CACHE_CAP) {
    const first = SHAPE_CACHE.keys().next().value;
    if (first !== undefined) SHAPE_CACHE.delete(first);
  }
  SHAPE_CACHE.set(key, shape);
  return shape;
}

export function clearShapeCache(): void {
  SHAPE_CACHE.clear();
}

/** The intrinsic dimension a config resolves to (family dim is clamped). */
export function effectiveShapeDimension(id: string, dim: number): number {
  const def = REGISTRY_MAP.get(id);
  if (!def) return 3;
  const [dmin, dmax] = def.dimRange;
  return Math.max(dmin, Math.min(dmax, Math.round(dim)));
}

/** Vertex/edge counts (builds once, cached). */
export function shapeCounts(id: string, dim: number, params: number[] = [], orbital?: OrbitalConfig): { vertices: number; edges: number } {
  const s = getShape(id, dim, params, orbital);
  return { vertices: s.vertices.length, edges: s.connections.length };
}

/** Deterministic edge subsampling: keeps ceil(percent%) edges, evenly spaced. */
export function subsampleEdges(edges: [number, number][], percent: number): [number, number][] {
  const total = edges.length;
  if (percent >= 100 || total === 0) return edges;
  const target = Math.max(1, Math.ceil((total * percent) / 100));
  const out: [number, number][] = [];
  for (let i = 0; i < total; i++) {
    if (Math.floor((i * target) / total) !== Math.floor(((i + 1) * target) / total)) {
      out.push(edges[i]);
    }
  }
  return out;
}

/**
 * Axis bucket of an edge for «стиль по измерениям»: доминирующая координата
 * вектора (vb − va) с округлением до 6 знаков; при равенстве — младший индекс.
 * Зеркалируется в Python-бейкере (edge_axis).
 */
export function edgeAxis(vertices: Point[], edge: [number, number]): number {
  const a = vertices[edge[0]];
  const b = vertices[edge[1]];
  let best = 0;
  let bestVal = -1;
  for (let i = 0; i < a.length; i++) {
    const d = Math.round(Math.abs(b[i] - a[i]) * 1e6) / 1e6;
    if (d > bestVal) {
      bestVal = d;
      best = i;
    }
  }
  return best;
}

/** Ось (0..9) для каждого ребра фигуры. */
export function edgeAxes(shape: Shape): number[] {
  return shape.connections.map((e) => edgeAxis(shape.vertices, e));
}
