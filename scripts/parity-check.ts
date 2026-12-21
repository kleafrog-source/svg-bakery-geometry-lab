// Parity check: verifies that the JS shape registry (src/lib/renderer/
// shapeRegistry.ts) and the Python baker engine (src/lib/baker/pythonEngine.ts
// build_shape) produce identical geometry 1:1: same vertices (to 6 decimals),
// same edges in the same order, same per-edge axis buckets, same LOD counts.
//
// Usage: bun run scripts/parity-check.ts
import { execFileSync } from 'child_process';
import { writeFileSync, readFileSync, mkdtempSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import {
  getShape,
  edgeAxes,
  subsampleEdges,
  SHAPE_REGISTRY,
} from '../src/lib/renderer/shapeRegistry';
import { PYTHON_ENGINE } from '../src/lib/baker/pythonEngine';

interface PyDump {
  shape: string;
  dim: number;
  params: number[];
  vertices: number[][];
  edges: [number, number][];
  axes: number[];
  lod_edges: number;
}

// Build the test matrix: every registry entry at every meaningful dimension.
const cases: { id: string; dim: number; params: number[]; label: string }[] = [];
for (const def of SHAPE_REGISTRY) {
  const [lo, hi] = def.dimRange;
  if (def.params && def.params.length === 1) {
    for (const n of [3, 5, 9, 12]) cases.push({ id: def.id, dim: lo, params: [n], label: `${def.id}(${n})` });
  } else if (def.params && def.params.length === 2) {
    for (const [p, q] of [[3, 3], [5, 7], [12, 12]] as [number, number][]) {
      cases.push({ id: def.id, dim: lo, params: [p, q], label: `${def.id}(${p},${q})` });
    }
  } else if (lo === hi) {
    cases.push({ id: def.id, dim: lo, params: [], label: `${def.id}` });
  } else {
    for (let d = lo; d <= hi; d++) cases.push({ id: def.id, dim: d, params: [], label: `${def.id}@${d}` });
  }
}

// Python side: engine + harness dumping every case to a JSON file.
const configs = cases.map((c) => ({
  geometry: { shape: c.id, dimension: c.dim, params: c.params, rotations: [], isometric: true, distance: 3 },
  optimization: { precision: 1, edge_percent: 50 },
}));
const outJsonPath = '/tmp/svg-bakery-parity-out.json';
const harness = `
def dump_geometry_dict(cfg):
    geo = cfg["geometry"]
    dim = effective_dim(geo)
    verts, edges = build_shape(geo["shape"], dim, geo.get("params", []))
    axes = [edge_axis(verts, e) for e in edges]
    lod = subsample_edges(edges, float(cfg.get("optimization", {}).get("edge_percent", 100)))
    return {"shape": geo["shape"], "dim": dim, "params": geo.get("params", []),
        "vertices": [[round(x, 6) + 0.0 for x in v] for v in verts],
        "edges": [[e[0], e[1]] for e in edges], "axes": axes, "lod_edges": len(lod)}

PARITY_CASES = json.loads(r'''${JSON.stringify(configs)}''')
RESULTS = []
for i, cfg in enumerate(PARITY_CASES):
    RESULTS.append(dump_geometry_dict(cfg))
with open(r'''${outJsonPath}''', "w") as f:
    f.write(json.dumps(RESULTS))
`;
const pyScript =
  'CONFIG = None\n' +
  PYTHON_ENGINE.replace(/if __name__ == "__main__":\n    main\(sys\.argv\)\n$/, '') +
  harness;

const dir = mkdtempSync(join(tmpdir(), 'parity-'));
let failures = 0;
try {
  const pyPath = join(dir, 'parity.py');
  writeFileSync(pyPath, pyScript, 'utf-8');
  execFileSync('python3', [pyPath], { timeout: 280_000 });
  const dumps = JSON.parse(readFileSync(outJsonPath, 'utf-8')) as PyDump[];

  let i = 0;
  for (const c of cases) {
    const dump = dumps[i++];
    const js = getShape(c.id, c.dim, c.params);
    const jsAxes = edgeAxes(js);
    const jsLod = subsampleEdges(js.connections, 50).length;

    const problems: string[] = [];
    if (dump.vertices.length !== js.vertices.length) {
      problems.push(`vertex count: js ${js.vertices.length} vs py ${dump.vertices.length}`);
    } else {
      let maxDiff = 0;
      for (let v = 0; v < js.vertices.length; v++) {
        const a = js.vertices[v];
        const b = dump.vertices[v];
        if (a.length !== b.length) { problems.push(`vertex ${v} arity ${a.length} vs ${b.length}`); break; }
        for (let t = 0; t < a.length; t++) {
          const d = Math.abs(a[t] - b[t]);
          if (d > maxDiff) maxDiff = d;
        }
      }
      if (maxDiff > 1e-5) problems.push(`vertex coords max diff ${maxDiff.toExponential(2)}`);
    }
    if (dump.edges.length !== js.connections.length) {
      problems.push(`edge count: js ${js.connections.length} vs py ${dump.edges.length}`);
    } else {
      for (let e = 0; e < js.connections.length; e++) {
        if (js.connections[e][0] !== dump.edges[e][0] || js.connections[e][1] !== dump.edges[e][1]) {
          problems.push(`edge ${e}: js [${js.connections[e]}] vs py [${dump.edges[e]}]`);
          break;
        }
      }
    }
    if (dump.axes.length === jsAxes.length) {
      for (let e = 0; e < jsAxes.length; e++) {
        if (jsAxes[e] !== dump.axes[e]) { problems.push(`axis edge ${e}: js ${jsAxes[e]} vs py ${dump.axes[e]}`); break; }
      }
    } else {
      problems.push('axes length mismatch');
    }
    if (dump.lod_edges !== jsLod) problems.push(`lod: js ${jsLod} vs py ${dump.lod_edges}`);

    if (problems.length) {
      failures++;
      console.log(`FAIL ${c.label} (${js.vertices.length}v/${js.connections.length}e): ${problems.join('; ')}`);
    } else {
      console.log(`ok   ${c.label} (${js.vertices.length}v/${js.connections.length}e)`);
    }
  }
  console.log(failures === 0 ? `\nPARITY OK: ${cases.length}/${cases.length} cases` : `\nPARITY FAILURES: ${failures}/${cases.length}`);
  process.exit(failures === 0 ? 0 : 1);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
