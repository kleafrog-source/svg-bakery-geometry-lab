// The Python baker engine. Emitted verbatim into every generated script,
// between the injected CONFIG dict and the file end by buildPythonScript().
// Stdlib only, Python 3.8+, deterministic: same CONFIG -> same SVG bytes.
//
// The shape catalog (build_shape) mirrors src/lib/renderer/shapeRegistry.ts
// 1:1: same ids, same enumeration order of vertices/edges, same math, so the
// live preview and the baked SVG agree on the geometry.
//
// Embedding constraints: the engine text must not contain backslashes or
// template-literal interpolation sequences, so newlines inside the generated
// SVG are built with chr(10) and strings use %-formatting.
export const PYTHON_ENGINE = String.raw`import json
import math
import sys

TAU = 2.0 * math.pi
NL = chr(10)
PHI = (1.0 + math.sqrt(5.0)) / 2.0

# ============================ GEOMETRY ============================
# Mirrors src/lib/renderer/shapeRegistry.ts: shape ids, enumeration order
# of vertices/edges, and the math itself are identical (1:1 parity).

SPHERE_SAMPLES = {
    2: (0, 24), 3: (8, 12), 4: (6, 12), 5: (5, 10), 6: (4, 10),
    7: (4, 8), 8: (4, 6), 9: (4, 6), 10: (4, 4),
}

FAMILY_RANGES = {
    "hypercube": (1, 10), "simplex": (1, 10), "orthoplex": (1, 10),
    "hypersphere": (1, 10), "pyramid": (3, 10), "magnetic-orbital": (3, 10),
}

FIXED_DIMS = {
    "polygon5": 2, "polygon6": 2, "polygon7": 2, "polygon8": 2, "ngon": 2,
    "dodecahedron": 3, "icosahedron": 3, "torus3d": 3,
    "triangularPrism": 3, "hexagonalPrism": 3,
    "cell24": 4, "cell600": 4, "cell120": 4,
    "prismTet": 4, "prismOct": 4, "prismDodeca": 4, "prismIco": 4,
    "spherinder": 4, "cubinder": 4,
    "duoprism33": 4, "duoprism34": 4, "duoprism45": 4, "duoprism55": 4,
    "duoprism": 4, "cliffordTorus": 4,
    "torus3": 6, "gosset221": 6, "gosset122": 6,
    "gosset321": 7, "gosset231": 7,
    "gosset421": 8,
}


def _clamp_int(v, lo, hi):
    v = int(round(v))
    if v < lo:
        return lo
    if v > hi:
        return hi
    return v


def _finalize(verts, edges):
    out = []
    for v in verts:
        if len(v) == 1:
            out.append([v[0], 0.0])
        else:
            out.append(list(v))
    return out, [[a, b] for a, b in edges]


def _min_dist_edges(verts):
    n = len(verts)
    dim = len(verts[0])
    d2 = [[0.0] * n for _ in range(n)]
    best = float("inf")
    for i in range(n):
        vi = verts[i]
        for j in range(i):
            s = 0.0
            for k in range(dim):
                t = vi[k] - verts[j][k]
                s += t * t
            d2[i][j] = s
            if s < best:
                best = s
    tol = max(1e-9, best * 1e-9)
    edges = []
    for i in range(n):
        for j in range(i):
            if abs(d2[i][j] - best) <= tol:
                edges.append([j, i])
    return edges


def _hypercube(dim):
    if dim == 1:
        return _finalize([[-1.0], [1.0]], [[0, 1]])
    n = 1 << dim
    verts = []
    for i in range(n):
        v = []
        for d in range(dim):
            v.append(1.0 if ((i >> (dim - 1 - d)) & 1) else -1.0)
        verts.append(v)
    edges = []
    for d in range(dim):
        bit = 1 << (dim - 1 - d)
        for i in range(n):
            j = i ^ bit
            if i < j:
                edges.append([i, j])
    return _finalize(verts, edges)


def _simplex(dim):
    if dim == 1:
        return _finalize([[-1.0], [1.0]], [[0, 1]])
    n = dim
    u = []
    for k in range(n + 1):
        v = [-1.0 / (n + 1)] * (n + 1)
        v[k] += 1.0
        u.append(v)
    g = []
    for j in range(n):
        w = list(u[j])
        for gi in g:
            c = 0.0
            for t in range(len(w)):
                c += u[j][t] * gi[t]
            for t in range(len(w)):
                w[t] -= c * gi[t]
        length = math.sqrt(sum(x * x for x in w))
        g.append([x / length for x in w])
    verts = []
    for k in range(n + 1):
        verts.append([sum(u[k][t] * gi[t] for t in range(n + 1)) for gi in g])
    edges = []
    for a in range(n + 1):
        for b in range(a + 1, n + 1):
            edges.append([a, b])
    return _finalize(verts, edges)


def _orthoplex(dim):
    verts = []
    for i in range(dim):
        plus = [0.0] * dim
        plus[i] = 1.0
        minus = [0.0] * dim
        minus[i] = -1.0
        verts.append(plus)
        verts.append(minus)
    if dim == 1:
        return _finalize(verts, [[0, 1]])
    edges = []
    count = 2 * dim
    for i in range(count):
        for j in range(i + 1, count):
            if (i >> 1) == (j >> 1) and (i ^ 1) == j:
                continue
            edges.append([i, j])
    return _finalize(verts, edges)


def _hypersphere(dim):
    if dim == 1:
        return _finalize([[-1.0], [1.0]], [[0, 1]])
    polar_m, az_m = SPHERE_SAMPLES[dim]
    polar_count = dim - 2
    sizes = [polar_m] * polar_count
    sizes.append(az_m)
    total = 1
    for s in sizes:
        total *= s
    verts_raw = []
    for flat in range(total):
        rest = flat
        index = [0] * len(sizes)
        for a in range(len(sizes) - 1, -1, -1):
            index[a] = rest % sizes[a]
            rest //= sizes[a]
        point = [0.0] * dim
        running = 1.0
        sin_product = 1.0
        for c in range(dim - 1):
            is_azimuth = c == dim - 2
            if is_azimuth:
                theta = TAU * index[c] / sizes[c]
            else:
                theta = math.pi * index[c] / (sizes[c] - 1)
            ct = math.cos(theta)
            st = math.sin(theta)
            point[c] = running * ct
            sin_product *= st
            running *= st
        point[dim - 1] = sin_product
        verts_raw.append(point)
    mapping = {}
    verts = []
    remap = [0] * total
    for i in range(total):
        v = verts_raw[i]
        key = ",".join(
            ("0.000000" if ("%.6f" % x) == "-0.000000" else "%.6f" % x) for x in v
        )
        if key in mapping:
            remap[i] = mapping[key]
        else:
            mapping[key] = len(verts)
            remap[i] = len(verts)
            verts.append(v)
    edge_map = {}
    for flat in range(total):
        rest = flat
        idx = [0] * len(sizes)
        for a in range(len(sizes) - 1, -1, -1):
            idx[a] = rest % sizes[a]
            rest //= sizes[a]
        for a in range(len(sizes)):
            wrap = a == len(sizes) - 1
            nxt = list(idx)
            if wrap:
                nxt[a] = (idx[a] + 1) % sizes[a]
            else:
                nxt[a] = idx[a] + 1
                if nxt[a] >= sizes[a]:
                    continue
            flat_next = 0
            for aa in range(len(sizes)):
                flat_next = flat_next * sizes[aa] + nxt[aa]
            uu = remap[flat]
            vv = remap[flat_next]
            if uu == vv:
                continue
            key = (uu, vv) if uu < vv else (vv, uu)
            if key not in edge_map:
                edge_map[key] = [key[0], key[1]]
    edges = list(edge_map.values())
    return _finalize(verts, edges)


def _polygon(n):
    verts = []
    for i in range(n):
        a = TAU * i / n
        verts.append([math.cos(a), math.sin(a)])
    edges = [[i, (i + 1) % n] for i in range(n)]
    return _finalize(verts, edges)


def _dodecahedron():
    verts = []
    for mask in range(8):
        verts.append([
            1.0 if mask & 1 else -1.0,
            1.0 if mask & 2 else -1.0,
            1.0 if mask & 4 else -1.0,
        ])
    inv = 1.0 / PHI
    for cyc in range(3):
        for s1 in (1.0, -1.0):
            for s2 in (1.0, -1.0):
                v = [0.0, 0.0, 0.0]
                v[cyc] = inv * s1
                v[(cyc + 1) % 3] = PHI * s2
                verts.append(v)
    return _finalize(verts, _min_dist_edges(verts))


def _icosahedron():
    verts = []
    for cyc in range(3):
        for s1 in (1.0, -1.0):
            for s2 in (1.0, -1.0):
                v = [0.0, 0.0, 0.0]
                v[(cyc + 1) % 3] = s1
                v[(cyc + 2) % 3] = PHI * s2
                verts.append(v)
    return _finalize(verts, _min_dist_edges(verts))


def _cell24():
    verts = []
    pairs = [(0, 1), (0, 2), (0, 3), (1, 2), (1, 3), (2, 3)]
    for p, q in pairs:
        for sa in (1.0, -1.0):
            for sb in (1.0, -1.0):
                v = [0.0, 0.0, 0.0, 0.0]
                v[p] = sa
                v[q] = sb
                verts.append(v)
    return _finalize(verts, _min_dist_edges(verts))


def _even_perms4():
    out = []
    for a in range(4):
        for b in range(4):
            for c in range(4):
                if a == b or b == c or a == c:
                    continue
                d = 6 - a - b - c
                p = [a, b, c, d]
                inv = 0
                for i in range(4):
                    for j in range(i + 1, 4):
                        if p[i] > p[j]:
                            inv += 1
                if inv % 2 == 0:
                    out.append(p)
    return out


def _cell600():
    verts = []
    for pos in range(4):
        for s in (1.0, -1.0):
            v = [0.0] * 4
            v[pos] = s
            verts.append(v)
    for mask in range(16):
        verts.append([
            0.5 if mask & 1 else -0.5,
            0.5 if mask & 2 else -0.5,
            0.5 if mask & 4 else -0.5,
            0.5 if mask & 8 else -0.5,
        ])
    base = [PHI / 2.0, 0.5, 1.0 / (2.0 * PHI), 0.0]
    for perm in _even_perms4():
        for sm in range(8):
            src = [
                -base[0] if sm & 1 else base[0],
                -base[1] if sm & 2 else base[1],
                -base[2] if sm & 4 else base[2],
                0.0,
            ]
            v = [0.0] * 4
            for dst in range(4):
                v[perm[dst]] = src[dst]
            verts.append(v)
    return _finalize(verts, _min_dist_edges(verts))


def _cell120():
    verts, edges = _cell600()
    adj = [set() for _ in verts]
    for i, j in edges:
        adj[i].add(j)
        adj[j].add(i)
    faces = {}
    for i, j in edges:
        common = sorted(x for x in adj[i] if x in adj[j])
        for w in common:
            tri = tuple(sorted((i, j, w)))
            if tri not in faces:
                faces[tri] = tri
    cells = {}
    for tri in faces.values():
        a, b, c = tri
        common = sorted(
            x for x in adj[a] if x in adj[b] and x in adj[c] and x not in tri
        )
        for x in common:
            cell = tuple(sorted(list(tri) + [x]))
            if cell not in cells:
                cells[cell] = cell
    dual = []
    for cell in cells.values():
        s = [0.0] * 4
        for vi in cell:
            for k in range(4):
                s[k] += verts[vi][k]
        n = math.sqrt(sum(x * x for x in s))
        dual.append([x / n for x in s])
    return _finalize(dual, _min_dist_edges(dual))


def _prism_over(base_verts, base_edges):
    n = len(base_verts)
    verts = []
    for v in base_verts:
        verts.append(list(v) + [-1.0])
    for v in base_verts:
        verts.append(list(v) + [1.0])
    edges = []
    for i, j in base_edges:
        edges.append([i, j])
    for i, j in base_edges:
        edges.append([i + n, j + n])
    for i in range(n):
        edges.append([i, i + n])
    return _finalize(verts, edges)


def _cubinder():
    m = 12
    scale = math.sqrt(3.0)
    verts = []
    for y in (-1.0, 1.0):
        for z in (-1.0, 1.0):
            for k in range(m):
                th = TAU * k / m
                verts.append(
                    [math.cos(th) / scale, math.sin(th) / scale, y / scale, z / scale]
                )
    edges = []

    def level(yi, zi):
        return (yi * 2 + zi) * m

    for yi in range(2):
        for zi in range(2):
            off = level(yi, zi)
            for k in range(m):
                edges.append([off + k, off + (k + 1) % m])
    for zi in range(2):
        for k in range(m):
            edges.append([level(0, zi) + k, level(1, zi) + k])
    for yi in range(2):
        for k in range(m):
            edges.append([level(yi, 0) + k, level(yi, 1) + k])
    return _finalize(verts, edges)


def _duoprism(p, q):
    verts = []
    r = math.sqrt(0.5)
    for j in range(q):
        for i in range(p):
            a = TAU * i / p
            b = TAU * j / q
            verts.append(
                [r * math.cos(a), r * math.sin(a), r * math.cos(b), r * math.sin(b)]
            )

    def vid(i, j):
        return j * p + i

    edges = []
    for j in range(q):
        for i in range(p):
            edges.append([vid(i, j), vid((i + 1) % p, j)])
    for i in range(p):
        for j in range(q):
            edges.append([vid(i, j), vid(i, (j + 1) % q)])
    return _finalize(verts, edges)


def _torus3d():
    minor_m = 10
    major_m = 14
    big_r = 1.0
    small_r = 0.4
    norm_scale = big_r + small_r
    verts = []
    for v in range(major_m):
        for u in range(minor_m):
            th = TAU * u / minor_m
            ph = TAU * v / major_m
            cx = big_r + small_r * math.cos(th)
            verts.append([
                (cx * math.cos(ph)) / norm_scale,
                (cx * math.sin(ph)) / norm_scale,
                (small_r * math.sin(th)) / norm_scale,
            ])

    def vid(u, v):
        return v * minor_m + u

    edges = []
    for v in range(major_m):
        for u in range(minor_m):
            edges.append([vid(u, v), vid((u + 1) % minor_m, v)])
    for v in range(major_m):
        for u in range(minor_m):
            edges.append([vid(u, v), vid(u, (v + 1) % major_m)])
    return _finalize(verts, edges)


def _clifford_torus():
    m = 12
    r = math.sqrt(0.5)
    verts = []
    for j in range(m):
        for i in range(m):
            a = TAU * i / m
            b = TAU * j / m
            verts.append(
                [r * math.cos(a), r * math.sin(a), r * math.cos(b), r * math.sin(b)]
            )

    def vid(i, j):
        return j * m + i

    edges = []
    for j in range(m):
        for i in range(m):
            edges.append([vid(i, j), vid((i + 1) % m, j)])
    for j in range(m):
        for i in range(m):
            edges.append([vid(i, j), vid(i, (j + 1) % m)])
    return _finalize(verts, edges)


def _torus3():
    m = 8
    r = math.sqrt(1.0 / 3.0)
    verts = []
    for w in range(m):
        for v in range(m):
            for u in range(m):
                a = TAU * u / m
                b = TAU * v / m
                c = TAU * w / m
                verts.append([
                    r * math.cos(a), r * math.sin(a),
                    r * math.cos(b), r * math.sin(b),
                    r * math.cos(c), r * math.sin(c),
                ])

    def vid(u, v, w):
        return (w * m + v) * m + u

    edges = []
    for w in range(m):
        for v in range(m):
            for u in range(m):
                edges.append([vid(u, v, w), vid((u + 1) % m, v, w)])
    for w in range(m):
        for v in range(m):
            for u in range(m):
                edges.append([vid(u, v, w), vid(u, (v + 1) % m, w)])
    for w in range(m):
        for v in range(m):
            for u in range(m):
                edges.append([vid(u, v, w), vid(u, v, (w + 1) % m)])
    return _finalize(verts, edges)


def _e8_roots():
    roots = []
    for p in range(8):
        for q in range(p + 1, 8):
            for sa in (2.0, -2.0):
                for sb in (2.0, -2.0):
                    v = [0.0] * 8
                    v[p] = sa
                    v[q] = sb
                    roots.append(v)
    for mask in range(256):
        pop = 0
        v = [0.0] * 8
        for i in range(8):
            bit = (mask >> i) & 1
            v[i] = -1.0 if bit else 1.0
            pop += bit
        if pop % 2 == 0:
            roots.append(v)
    return roots


def _gosset221_raw():
    verts = []

    def put(entries):
        v = [0.0] * 8
        for pos, val in entries:
            v[pos] = val
        verts.append(v)

    for k in (0, 1, 2, 3, 7):
        put([(4, -2.0), (k, -2.0)])
    put([(5, -2.0), (6, -2.0)])
    for k in (0, 1, 2, 3, 7):
        put([(4, -2.0), (k, 2.0)])
    for mask in range(32):
        pop = 0
        free = [0.0] * 5
        for i in range(5):
            bit = (mask >> i) & 1
            free[i] = -1.0 if bit else 1.0
            pop += bit
        if pop % 2 == 1:
            verts.append(
                [free[0], free[1], free[2], free[3], -1.0, -1.0, -1.0, free[4]]
            )
    return verts


def _gosset321_raw():
    verts = []
    for p in range(8):
        for q in range(p + 1, 8):
            v = [1.0] * 8
            v[p] = -3.0
            v[q] = -3.0
            verts.append(v)
            verts.append([-x for x in v])
    return verts


def _rank(vecs):
    m = [list(v) for v in vecs]
    rows = len(m)
    cols = len(m[0])
    r = 0
    for c in range(cols):
        if r >= rows:
            break
        piv = -1
        best = 1e-9
        for i in range(r, rows):
            if abs(m[i][c]) > best:
                best = abs(m[i][c])
                piv = i
        if piv < 0:
            continue
        m[r], m[piv] = m[piv], m[r]
        for i in range(rows):
            if i != r and abs(m[i][c]) > 1e-12:
                f = m[i][c] / m[r][c]
                for j in range(c, cols):
                    m[i][j] -= f * m[r][j]
        r += 1
    return r


def _project_to_intrinsic(verts, target_dim, subtract_centroid):
    pts = verts
    if subtract_centroid:
        c = [0.0] * len(verts[0])
        for v in pts:
            for i in range(len(c)):
                c[i] += v[i]
        for i in range(len(c)):
            c[i] /= len(verts)
        pts = [[v[i] - c[i] for i in range(len(c))] for v in verts]
    basis_src = []
    for v in pts:
        if len(basis_src) >= target_dim:
            break
        cand = basis_src + [v]
        if _rank(cand) == len(cand):
            basis_src.append(v)
    g = []
    for src in basis_src:
        w = list(src)
        for gi in g:
            cc = 0.0
            for t in range(len(w)):
                cc += src[t] * gi[t]
            for t in range(len(w)):
                w[t] -= cc * gi[t]
        length = math.sqrt(sum(x * x for x in w))
        g.append([x / length for x in w])
    out = []
    for v in pts:
        row = []
        for gi in g:
            row.append(sum(v[t] * gi[t] for t in range(len(v))))
        out.append(row)
    return out


def _dot(a, b):
    s = 0.0
    for i in range(len(a)):
        s += a[i] * b[i]
    return s


def _gosset221():
    raw = _gosset221_raw()
    proj = _project_to_intrinsic(raw, 6, True)
    return _finalize(proj, _min_dist_edges(proj))


def _gosset122():
    v1 = [1.0, 1.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0]
    v2 = [-1.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 0.0]
    raw = [r for r in _e8_roots() if abs(_dot(r, v1)) < 1e-9 and abs(_dot(r, v2)) < 1e-9]
    proj = _project_to_intrinsic(raw, 6, False)
    return _finalize(proj, _min_dist_edges(proj))


def _gosset321():
    raw = _gosset321_raw()
    proj = _project_to_intrinsic(raw, 7, False)
    return _finalize(proj, _min_dist_edges(proj))


def _gosset231():
    raw = [r for r in _e8_roots() if abs(sum(r)) < 1e-9]
    proj = _project_to_intrinsic(raw, 7, False)
    return _finalize(proj, _min_dist_edges(proj))


def _gosset421():
    raw = _e8_roots()
    return _finalize(raw, _min_dist_edges(raw))


def _pyramid(dim):
    base_verts, base_edges = _hypercube(dim - 1)
    n = len(base_verts)
    verts = []
    for v in base_verts:
        verts.append(list(v) + [-1.0])
    apex = [0.0] * dim
    apex[dim - 1] = 1.0
    verts.append(apex)
    edges = []
    for i, j in base_edges:
        edges.append([i, j])
    for i in range(n):
        edges.append([i, n])
    return _finalize(verts, edges)


def _prism_legacy(sides, dim):
    verts = []
    for z in (-1.0, 1.0):
        for i in range(sides):
            a = TAU * i / sides
            v = [0.0] * dim
            v[0] = math.cos(a)
            v[1] = math.sin(a)
            v[dim - 1] = z
            verts.append(v)
    edges = []
    for base in (0, 1):
        off = base * sides
        for i in range(sides):
            edges.append([off + i, off + (i + 1) % sides])
    for i in range(sides):
        edges.append([i, i + sides])
    return _finalize(verts, edges)


def effective_dim(geo):
    name = geo["shape"]
    if name in FIXED_DIMS:
        return FIXED_DIMS[name]
    lo, hi = FAMILY_RANGES[name]
    d = int(geo["dimension"])
    if d < lo:
        return lo
    if d > hi:
        return hi
    return d


def _fact(n):
    out = 1
    for i in range(2, n + 1): out *= i
    return out

def _legendre(l, m, x):
    pmm = 1.0
    if m > 0:
        root = math.sqrt(max(0.0, 1.0 - x*x)); fact = 1.0
        for _ in range(1, m + 1): pmm *= -fact * root; fact += 2.0
    if l == m: return pmm
    pmmp1 = x * (2*m + 1) * pmm
    if l == m + 1: return pmmp1
    pll = 0.0
    for ll in range(m + 2, l + 1):
        pll = ((2*ll-1)*x*pmmp1 - (ll+m-1)*pmm)/(ll-m); pmm, pmmp1 = pmmp1, pll
    return pll

def build_magnetic_orbital(cfg):
    preset = cfg.get("preset", "s"); mode = cfg.get("mode", "real")
    defaults = {"s": (0,0), "p_z": (1,0), "d_z2": (2,0), "d_xy": (2,2), "d_x2y2": (2,2)}
    preset_values = {
        "salcuni-axial": {"family":"hall-dipole","l":2,"m":0,"sensorTilt":0,"threshold":0.18,"mode":"signed","shellCount":1},
        "salcuni-tilted-45": {"family":"hall-dipole","l":2,"m":0,"sensorTilt":45,"threshold":0.22,"mode":"signed","shellCount":1},
        "salcuni-transverse": {"family":"hall-dipole","l":1,"m":0,"sensorTilt":90,"threshold":0.20,"mode":"signed","shellCount":1},
        "ct-multilayer": {"family":"hall-dipole","l":2,"m":0,"sensorTilt":0,"threshold":0.15,"mode":"signed","shellCount":2},
        "f-octupole": {"family":"harmonic","l":3,"m":2,"sensorTilt":0,"threshold":0.25,"mode":"signed","shellCount":1},
    }
    if preset in preset_values:
        for key, value in preset_values[preset].items(): cfg[key] = value
    if preset in defaults: cfg["l"], cfg["m"] = defaults[preset]
    dimension = int(cfg.get("dimension", 3)); family = cfg.get("family", "harmonic")
    l = int(cfg.get("l", 0)); m = int(cfg.get("m", 0)); tilt = float(cfg.get("sensorTilt", 0.0))
    resolution = int(cfg.get("resolution", 16)); radius = float(cfg.get("radius", 1.0)); threshold = float(cfg.get("threshold", 0.0))
    topology = cfg.get("topology", "grid"); shell_count = int(cfg.get("shellCount", 1))
    if not (3 <= dimension <= 10): raise ValueError("Orbital dimension must be an integer from 3 to 10.")
    if family not in ("harmonic", "hall-dipole"): raise ValueError("Unknown orbital family.")
    if not (0 <= tilt <= 180): raise ValueError("Sensor tilt must be from 0 to 180 degrees.")
    if not (8 <= resolution <= 20): raise ValueError("Orbital resolution must be an integer from 8 to 20.")
    if not (0 <= l <= 3 and abs(m) <= l): raise ValueError("Orbital quantum numbers require 0 <= l <= 3 and |m| <= l.")
    if not (1 <= shell_count <= 3): raise ValueError("Shell count must be an integer from 1 to 3.")
    if topology not in ("grid", "latitude", "longitude"): raise ValueError("Unknown orbital topology.")
    if mode == "imag" and (m == 0 or family == "hall-dipole"): raise ValueError("Imaginary mode requires a harmonic family with m != 0.")
    am = abs(m); norm = math.sqrt((2*l+1)/(4*math.pi) * _fact(l-am)/_fact(l+am)); phase = -1.0 if am % 2 else 1.0
    def harmonic(theta, phi):
        if family == "hall-dipole":
            alpha = math.radians(tilt)
            amp = 3*math.sin(theta)*math.cos(theta)*math.cos(phi)*math.sin(alpha) + (3*math.cos(theta)**2-1)*math.cos(alpha)
            return (abs(amp) if mode == "modulus" else amp), 0.0
        p = _legendre(l, am, math.cos(theta))
        re = math.sqrt(2.0)*norm*phase*p*math.cos(am*phi); im = math.sqrt(2.0)*norm*phase*p*math.sin(am*phi)
        if mode == "modulus": amp = math.hypot(re, im)/math.sqrt(2.0)
        elif mode == "imag" or (preset == "d_xy" and mode != "signed"): amp = im
        else: amp = re
        return amp, im
    around = resolution*2; samples=[]; maxamp=0.0
    for ti in range(resolution+1):
        theta=math.pi*ti/resolution
        for pi in range(around):
            phi=2.0*math.pi*pi/around; amp, imag=harmonic(theta,phi); samples.append((theta,phi,amp,imag)); maxamp=max(maxamp,abs(amp))
    verts=[]; vertex_polarity=[]; edges=[]; edge_polarity=[]; edge_shell=[]; max_safe=max(maxamp,1e-30)
    for shell in range(shell_count):
        shell_threshold = 0.15*(shell+1) if threshold == 0 and shell_count > 1 else min(0.85, threshold*(1+0.35*shell))
        vmap={}; ids=[]
        for theta,phi,amp,imag in samples:
            if maxamp and abs(amp)/maxamp < shell_threshold: ids.append(None); continue
            r=radius*abs(amp)/max_safe
            point=[r*math.sin(theta)*math.cos(phi),r*math.sin(theta)*math.sin(phi),r*math.cos(theta)]
            if dimension >= 4: point.append(radius*amp/max_safe)
            if dimension >= 5:
                point.append(r*math.sin(theta)*math.sin(2*phi) if m == 0 or family == "hall-dipole" else radius*imag/max_safe)
            if dimension >= 6: point.append(r*math.cos(2*theta))
            for d in range(6, dimension):
                k=d-4; point.append(r*math.sin(k*theta)*math.cos(k*phi))
            key=tuple(round(v*1e9) for v in point)
            if key not in vmap:
                vmap[key]=len(verts); verts.append(point); vertex_polarity.append(1 if amp>1e-9 else -1 if amp < -1e-9 else 0)
            ids.append(vmap[key])
        seen=set()
        def add(a,b):
            if a is None or b is None or a==b:return
            key=(min(a,b),max(a,b))
            if key in seen:return
            seen.add(key); edges.append([a,b]); pa=vertex_polarity[a]; pb=vertex_polarity[b]
            edge_polarity.append(pa if pa == pb and pa != 0 else 0); edge_shell.append(shell)
        for ti in range(resolution+1):
            for pi in range(around):
                i=ti*around+pi
                if topology != "longitude": add(ids[i],ids[ti*around+(pi+1)%around])
                if topology != "latitude" and ti<resolution: add(ids[i],ids[(ti+1)*around+pi])
    return verts,edges,{"vertex_polarity":vertex_polarity,"edge_polarity":edge_polarity,"edge_shell":edge_shell}
def _build_shape_pair(name, dim, params, orbital=None):
    params = list(params or [])
    if name == "hypercube":
        return _hypercube(_clamp_int(dim, 1, 10))
    if name == "simplex":
        return _simplex(_clamp_int(dim, 1, 10))
    if name == "orthoplex":
        return _orthoplex(_clamp_int(dim, 1, 10))
    if name == "hypersphere":
        return _hypersphere(_clamp_int(dim, 1, 10))
    if name == "pyramid":
        return _pyramid(_clamp_int(dim, 3, 10))
    if name == "polygon5":
        return _polygon(5)
    if name == "polygon6":
        return _polygon(6)
    if name == "polygon7":
        return _polygon(7)
    if name == "polygon8":
        return _polygon(8)
    if name == "ngon":
        n = _clamp_int(params[0] if len(params) > 0 else 9, 3, 12)
        return _polygon(n)
    if name == "dodecahedron":
        return _dodecahedron()
    if name == "icosahedron":
        return _icosahedron()
    if name == "cell24":
        return _cell24()
    if name == "cell600":
        return _cell600()
    if name == "cell120":
        return _cell120()
    if name == "prismTet":
        base = _simplex(3)
        return _prism_over(base[0], base[1])
    if name == "prismOct":
        base = _orthoplex(3)
        return _prism_over(base[0], base[1])
    if name == "prismDodeca":
        base = _dodecahedron()
        return _prism_over(base[0], base[1])
    if name == "prismIco":
        base = _icosahedron()
        return _prism_over(base[0], base[1])
    if name == "spherinder":
        base = _hypersphere(3)
        return _prism_over(base[0], base[1])
    if name == "cubinder":
        return _cubinder()
    if name == "duoprism33":
        return _duoprism(3, 3)
    if name == "duoprism34":
        return _duoprism(3, 4)
    if name == "duoprism45":
        return _duoprism(4, 5)
    if name == "duoprism55":
        return _duoprism(5, 5)
    if name == "duoprism":
        p = _clamp_int(params[0] if len(params) > 0 else 5, 3, 12)
        q = _clamp_int(params[1] if len(params) > 1 else 7, 3, 12)
        return _duoprism(p, q)
    if name == "torus3d":
        return _torus3d()
    if name == "cliffordTorus":
        return _clifford_torus()
    if name == "torus3":
        return _torus3()
    if name == "gosset221":
        return _gosset221()
    if name == "gosset122":
        return _gosset122()
    if name == "gosset321":
        return _gosset321()
    if name == "gosset231":
        return _gosset231()
    if name == "gosset421":
        return _gosset421()
    if name == "triangularPrism":
        return _prism_legacy(3, 3)
    if name == "hexagonalPrism":
        return _prism_legacy(6, 3)
    raise ValueError("unknown shape: " + str(name))

def build_shape(name, dim, params, orbital=None):
    if name == "magnetic-orbital":
        return build_magnetic_orbital(dict(orbital or {}, dimension=dim))
    verts, edges = _build_shape_pair(name, dim, params, orbital)
    return verts, edges, {}

def unpack_shape(result):
    return result


# ============================ OPTIMIZATION ============================


def subsample_edges(edges, percent):
    # Deterministic even selection, mirrors JS subsampleEdges.
    total = len(edges)
    if percent >= 100 or total == 0:
        return edges
    target = max(1, int(math.ceil(total * percent / 100.0)))
    out = []
    for i in range(total):
        if (i * target) // total != ((i + 1) * target) // total:
            out.append(edges[i])
    return out


def edge_axis(verts, edge):
    # Dominant absolute component of (vb - va), rounded to 6 decimals;
    # ties resolve to the lowest index. Mirrors JS edgeAxis.
    a = verts[edge[0]]
    b = verts[edge[1]]
    best = 0
    best_val = -1.0
    for i in range(len(a)):
        d = round(abs(b[i] - a[i]) * 1000000.0) / 1000000.0
        if d > best_val:
            best_val = d
            best = i
    return best


# ============================ MATH ============================
# Same pipeline as the renderer's Canvas draw loop: compose rotation
# matrices in the order the planes are listed, apply to the vertex, then
# collapse nD -> 2D one axis at a time with a perspective factor
# (isometric uses 1.0), then scale by the icon scale.


def rotation_matrix(a1, a2, dim, angle):
    m = [[1.0 if r == c else 0.0 for c in range(dim)] for r in range(dim)]
    ca, sa = math.cos(angle), math.sin(angle)
    m[a1][a1] = ca
    m[a1][a2] = -sa
    m[a2][a1] = sa
    m[a2][a2] = ca
    return m


def mat_mul(a, b):
    rows, inner, cols = len(a), len(b), len(b[0])
    out = [[0.0] * cols for _ in range(rows)]
    for r in range(rows):
        arow, orow = a[r], out[r]
        for k in range(inner):
            aik = arow[k]
            if aik != 0.0:
                brow = b[k]
                for c in range(cols):
                    orow[c] += aik * brow[c]
    return out


def mat_vec(m, v):
    return [sum(m[r][c] * v[c] for c in range(len(v))) for r in range(len(m))]


def identity(dim):
    return [[1.0 if r == c else 0.0 for c in range(dim)] for r in range(dim)]


# ============================ FORMATTING ============================

PRECISION = 1
FMT = "%.1f"


def set_precision(p):
    global PRECISION, FMT
    PRECISION = max(0, min(5, int(p)))
    FMT = "%%.%df" % PRECISION


def fmt(v):
    s = FMT % (v,)
    if "." in s:
        s = s.rstrip("0").rstrip(".")
        if s == "" or s == "-":
            s = "0"
    if s == "-0":
        s = "0"
    return s


def g(v):
    return "%g" % (v,)


def xml_escape(s):
    return (
        s.replace("&", "&amp;")
        .replace("<", "&lt;")
        .replace(">", "&gt;")
        .replace('"', "&quot;")
    )


def hex_to_rgb(h):
    return (int(h[1:3], 16), int(h[3:5], 16), int(h[5:7], 16))


def mix(fg, bg, alpha):
    fr, fgn, fb = hex_to_rgb(fg)
    br, bgn, bb = hex_to_rgb(bg)
    return "#%02X%02X%02X" % (
        round(alpha * fr + (1 - alpha) * br),
        round(alpha * fgn + (1 - alpha) * bgn),
        round(alpha * fb + (1 - alpha) * bb),
    )


def d_edges(pts, edges):
    return "".join(
        "M%s %sL%s %s" % (fmt(pts[i][0]), fmt(pts[i][1]), fmt(pts[j][0]), fmt(pts[j][1]))
        for i, j in edges
    )


def d_verts(pts):
    return "".join("M%s %sh.01" % (fmt(x), fmt(y)) for x, y in pts)

def d_verts_selected(pts, indices):
    return "".join("M%s %sh.01" % (fmt(pts[i][0]), fmt(pts[i][1])) for i in indices)


def command_signature(d):
    out = []
    for ch in d:
        if ch in "MLHVmlhvzZ":
            out.append(ch)
    return "".join(out)


def key_times(k):
    return ";".join(g(i / k) for i in range(k + 1))


def key_splines(k, easing):
    spline = "0.5 0 0.5 1" if easing == "smooth" else "0 0 1 1"
    return ";".join([spline] * k)


def stroke_paint(color, opacity, bg_mode, bg_color, bg_opacity):
    # Opacity-baking per the skill: with a known solid background, mix the
    # stroke color into it. With a transparent background baking is invalid,
    # so fall back to a static stroke-opacity attribute (never animated).
    if bg_mode == "solid" and bg_opacity >= 1.0 and opacity < 1.0:
        return mix(color, bg_color, opacity), None
    if opacity >= 1.0:
        return color, None
    return color, g(opacity)


# ============================ BAKE ============================


def bake(cfg):
    geo = cfg["geometry"]
    dim = effective_dim(geo)
    verts, edges, shape_meta = unpack_shape(build_shape(geo["shape"], dim, geo.get("params", []), geo.get("orbital")))
    rotations = [tuple(p) for p in geo["rotations"]]
    isometric = bool(geo["isometric"])
    distance = float(geo["distance"])
    icon = cfg["icon"]
    w, h = int(icon["width"]), int(icon["height"])
    cx, cy = float(icon["center_x"]), float(icon["center_y"])
    style = cfg["style"]
    palette = style.get("polarity_palette")
    vertex_polarity = shape_meta.get("vertex_polarity", [])
    edge_polarity = shape_meta.get("edge_polarity", [])
    edge_shell = shape_meta.get("edge_shell", [])
    polarity_active = bool(palette and len(vertex_polarity) == len(verts) and len(edge_polarity) == len(edges))
    if polarity_active and style["background"]["mode"] == "solid":
        style = dict(style)
        style["background"] = dict(style["background"], color=palette["background"])
    timing = cfg["timing"]
    acc = cfg["access"]
    cap_cfg = style["capsule"]
    opt = cfg.get("optimization", {})
    k = int(timing["keyframes"])
    set_precision(opt.get("precision", 1))
    edge_percent = float(opt.get("edge_percent", 100))
    cull_dedup = bool(opt.get("cull_dedup", True))
    auto_hide = bool(opt.get("auto_hide_vertices", False))
    auto_hide_threshold = int(opt.get("auto_hide_threshold", 400))
    minify = bool(opt.get("minify", True))
    per_dim = style.get("per_dim", {})
    per_dim_enabled = bool(per_dim.get("enabled", False))

    edge_paint_meta = {}
    for i, edge in enumerate(edges):
        key = (min(edge[0], edge[1]), max(edge[0], edge[1]))
        # Ordinary shapes have no polarity metadata. Keep their default style
        # path valid instead of indexing the empty metadata arrays.
        edge_paint_meta[key] = (
            edge_polarity[i] if i < len(edge_polarity) else 0,
            edge_shell[i] if i < len(edge_shell) else 0,
        )
    edges_total = len(edges)
    edges = subsample_edges(edges, edge_percent)
    edges_after_lod = len(edges)

    # Padded coordinate count (1D shapes are stored with 2 coordinates),
    # used for matrix sizes and the perspective collapse, exactly like the
    # renderer's projectVertex(vertex.length).
    coord_dim = len(verts[0]) if verts else dim

    if cap_cfg["show"] and not (0 <= int(cap_cfg["vertex_index"]) < len(verts)):
        raise ValueError(
            "capsule vertexIndex %d out of range (0..%d)"
            % (cap_cfg["vertex_index"], len(verts) - 1)
        )

    def frame_unit_points(t):
        # Matrices are sized by the padded coordinate count (1D shapes are
        # padded to 2 coordinates), mirroring the renderer's projectVertex.
        m = identity(coord_dim)
        for a1, a2 in rotations:
            if a1 < coord_dim and a2 < coord_dim:
                m = mat_mul(m, rotation_matrix(a1, a2, coord_dim, t))
        pts = []
        for v in verts:
            p = mat_vec(m, v)
            for j in range(coord_dim, 2, -1):
                persp = 1.0 if isometric else 1.0 / (distance + p[j - 1])
                p = [persp * p[i] for i in range(j - 1)]
            pts.append((p[0], p[1]))
        return pts

    margin = min(cx, cy, w - cx, h - cy)

    if icon["fit"] == "auto":
        samples = max(4 * k, 32) + 1
        max_r = 1e-12
        for s in range(samples):
            t = TAU * s / (samples - 1)
            for x, y in frame_unit_points(t):
                r = max(abs(x), abs(y))
                if r > max_r:
                    max_r = r
        scale = margin * (1.0 - float(icon["padding_percent"]) / 100.0) / max_r
    else:
        scale = float(icon["manual_scale"])

    def to_icon(pts):
        return [(cx + x * scale, cy + y * scale) for x, y in pts]

    unit_frames = [frame_unit_points(TAU * i / k) for i in range(k)]
    unit_frames.append(unit_frames[0])
    icon_frames = [to_icon(f) for f in unit_frames]

    # ---- culling & deduplication ----
    culled = 0
    if cull_dedup:
        seen = {}
        dedup = []
        for e in edges:
            a, b = e[0], e[1]
            if a == b:
                culled += 1
                continue
            key = (a, b) if a < b else (b, a)
            if key in seen:
                culled += 1
                continue
            seen[key] = True
            dedup.append([a, b])
        edges = dedup
        # offscreen culling: drop edges outside the icon in EVERY frame
        m = float(style["edge"]["width"]) + 2.0

        def offscreen(p):
            return p[0] < -m or p[0] > w + m or p[1] < -m or p[1] > h + m

        keep = []
        for e in edges:
            outside_every = True
            for f in icon_frames:
                if not (offscreen(f[e[0]]) and offscreen(f[e[1]])):
                    outside_every = False
                    break
            if outside_every:
                culled += 1
            else:
                keep.append(e)
        edges = keep

    show_verts = bool(style["vertices"]["show"])
    vertices_hidden = False
    if auto_hide and len(verts) > auto_hide_threshold:
        show_verts = False
        vertices_hidden = True

    # ---- style buckets (polarity, then per-dimension, then global) ----
    bucket_defs = []
    if polarity_active:
        grouped = {}
        for edge in edges:
            key = (min(edge[0], edge[1]), max(edge[0], edge[1]))
            polarity, shell = edge_paint_meta.get(key, (0, 0))
            side = "positive" if polarity > 0 else "negative" if polarity < 0 else "neutral"
            entry = palette[side]
            if side == "neutral": color, opacity = entry["edge"], float(entry["opacity"])
            else:
                color = entry.get("innerEdge", entry["edge"]) if shell > 0 else entry["edge"]
                opacity = 1.0
            bucket_key = (color, float(style["edge"]["width"]), opacity)
            grouped.setdefault(bucket_key, []).append(edge)
        for (color, width, opacity), group_edges in grouped.items():
            bucket_defs.append({"axis": None, "edges": group_edges, "color": color, "width": width, "opacity": opacity})
    elif per_dim_enabled:
        slots = per_dim["slots"]
        axes = [edge_axis(verts, e) for e in edges]
        used = sorted(set(axes))
        for axis in used:
            slot = slots[axis]
            bucket_defs.append({
                "axis": axis,
                "edges": [e for e, a in zip(edges, axes) if a == axis],
                "color": slot["color"],
                "width": slot["width"],
                "opacity": float(slot["opacity"]),
            })
    else:
        bucket_defs.append({
            "axis": None,
            "edges": edges,
            "color": style["edge"]["color"],
            "width": style["edge"]["width"],
            "opacity": float(style["edge"]["opacity"]),
        })

    edge_ds = []
    for bdef in bucket_defs:
        edge_ds.append([d_edges(f, bdef["edges"]) for f in icon_frames])
    vertex_bucket_defs = []
    if polarity_active:
        grouped_vertices = {}
        for i, polarity in enumerate(vertex_polarity):
            side = "positive" if polarity > 0 else "negative" if polarity < 0 else "neutral"
            entry = palette[side]
            color = entry["vertex"]
            opacity = float(style["vertices"]["opacity"]) * (float(entry["opacity"]) if side == "neutral" else 1.0)
            grouped_vertices.setdefault((color, opacity), []).append(i)
        for (color, opacity), indices in grouped_vertices.items():
            vertex_bucket_defs.append({"color": color, "opacity": opacity, "width": style["vertices"]["width"], "indices": indices})
    else:
        vertex_bucket_defs.append({"color": style["vertices"]["color"], "opacity": float(style["vertices"]["opacity"]), "width": style["vertices"]["width"], "indices": list(range(len(verts)))})
    vert_ds = [[d_verts_selected(f, bdef["indices"]) for f in icon_frames] for bdef in vertex_bucket_defs]
    cap_xy = [
        (f[int(cap_cfg["vertex_index"])][0], f[int(cap_cfg["vertex_index"])][1])
        for f in icon_frames
    ]

    # ---- validation ----
    topology_ok = True
    for ds in edge_ds:
        sigs = set(command_signature(d) for d in ds)
        if len(sigs) != 1:
            topology_ok = False
    if show_verts:
        # Each polarity bucket has a different number of vertices. Compare
        # frames within that bucket, rather than comparing buckets to each other.
        for tracks in vert_ds:
            sigs = set(command_signature(d) for d in tracks)
            if len(sigs) != 1:
                topology_ok = False
    loop_ok = all(ds[0] == ds[-1] for ds in edge_ds) and (
        not show_verts or all(track[0] == track[-1] for track in vert_ds)
    )

    worst_chord = 0.0
    for i in range(k):
        a, b = icon_frames[i], icon_frames[i + 1]
        true_mid = to_icon(frame_unit_points(TAU * (i + 0.5) / k))
        for (ax, ay), (bx, by), (tx, ty) in zip(a, b, true_mid):
            err = math.hypot(tx - (ax + bx) / 2.0, ty - (ay + by) / 2.0)
            if err > worst_chord:
                worst_chord = err

    max_radius = 0.0
    for f in icon_frames:
        for x, y in f:
            r = max(abs(x - cx), abs(y - cy))
            if r > max_radius:
                max_radius = r

    warnings = []
    if not rotations:
        warnings.append("no rotation planes selected: the animation is static")
    if max_radius > margin + 0.05:
        warnings.append(
            "figure may be clipped: max radius %.1f exceeds margin %.1f" % (max_radius, margin)
        )
    if worst_chord > 0.025 * min(w, h):
        warnings.append(
            "interpolation deviation %.1f px is high: consider more keyframes" % worst_chord
        )
    if dim >= 7:
        warnings.append("dimension %d: heavy geometry, the SVG may render slowly" % dim)
    if edges_after_lod < edges_total:
        warnings.append(
            "edge LOD active: %d of %d edges (%.0f%%)"
            % (edges_after_lod, edges_total, edge_percent)
        )
    if culled > 0:
        warnings.append("culling removed %d edges" % culled)
    if vertices_hidden:
        warnings.append(
            "vertices hidden automatically: %d exceeds threshold %d"
            % (len(verts), auto_hide_threshold)
        )

    svg = assemble_svg(cfg, edge_ds, vert_ds, cap_xy, k, scale, False, show_verts, bucket_defs, vertex_bucket_defs, edges)
    static_svg = (
        assemble_svg(cfg, edge_ds, vert_ds, cap_xy, k, scale, True, show_verts, bucket_defs, vertex_bucket_defs, edges)
        if acc.get("static_fallback")
        else None
    )

    report = {
        "ok": bool(topology_ok and loop_ok),
        "svg_bytes": len(svg),
        "frames": k + 1,
        "keyframes": k,
        "vertices": len(verts),
        "edges": len(edges),
        "edges_before_lod": edges_total,
        "edges_after_lod": edges_after_lod,
        "culled_edges": culled,
        "per_dim_buckets": len(bucket_defs),
        "precision": PRECISION,
        "topology_ok": bool(topology_ok),
        "loop_ok": bool(loop_ok),
        "max_chord_error_px": round(worst_chord, 3),
        "fit": {
            "mode": icon["fit"],
            "scale": round(scale, 4),
            "max_radius": round(max_radius, 1),
            "margin": round(margin, 1),
        },
        "warnings": warnings,
        "static_bytes": len(static_svg) if static_svg is not None else None,
    }
    return svg, static_svg, report


def assemble_svg(cfg, edge_ds, vert_ds, cap_xy, k, scale, static, show_verts, bucket_defs, vertex_bucket_defs, edges):
    icon = cfg["icon"]
    w, h = int(icon["width"]), int(icon["height"])
    cx, cy = float(icon["center_x"]), float(icon["center_y"])
    style = cfg["style"]
    bg = style["background"]
    timing = cfg["timing"]
    acc = cfg["access"]
    cap_cfg = style["capsule"]
    opt = cfg.get("optimization", {})
    minify = bool(opt.get("minify", True))
    dur = float(timing["duration_seconds"])
    easing = timing["easing"]

    sep = "" if minify else NL
    ind = "" if minify else "  "
    ind2 = "" if minify else "    "
    lines = []
    lines.append(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 %d %d" width="%d" height="%d" role="img" aria-label="%s">'
        % (w, h, w, h, xml_escape(acc["title"]))
    )
    lines.append(ind + "<title>%s</title>" % xml_escape(acc["title"]))
    if acc.get("desc"):
        lines.append(ind + "<desc>%s</desc>" % xml_escape(acc["desc"]))
    if bg["mode"] == "solid":
        rx = float(bg["corner_radius_percent"]) / 100.0 * (min(w, h) / 2.0)
        lines.append(
            ind
            + '<rect width="%d" height="%d" fill="%s"%s%s/>'
            % (w, h, bg["color"], (' fill-opacity="%s"' % g(float(bg.get("opacity", 1.0)))) if float(bg.get("opacity", 1.0)) < 1.0 else "", (' rx="%s"' % g(rx)) if rx > 0 else "")
        )

    camera = float(style["camera_rotation_deg"])
    if camera != 0.0:
        lines.append(ind + '<g transform="rotate(%s %s %s)">' % (g(camera), g(cx), g(cy)))
    else:
        lines.append(ind + "<g>")
    def paint(color, opacity):
        c, op = stroke_paint(color, opacity, bg["mode"], bg["color"], float(bg.get("opacity", 1.0)))
        return c, (' stroke-opacity="%s"' % op) if op is not None else ""

    # edges: one path per bucket (per-dimension styling or single global)
    for bi, bdef in enumerate(bucket_defs):
        color, op_attr = paint(bdef["color"], bdef["opacity"])
        if static:
            lines.append(
                ind2
                + '<path d="%s" stroke="%s" stroke-width="%s"%s fill="none" stroke-linejoin="round"/>'
                % (edge_ds[bi][0], color, g(bdef["width"]), op_attr)
            )
        else:
            lines.append(
                ind2
                + '<path stroke="%s" stroke-width="%s"%s fill="none" stroke-linejoin="round">'
                % (color, g(bdef["width"]), op_attr)
            )
            lines.append(
                ind2
                + ind
                + '<animate attributeName="d" values="%s" %s/>'
                % (";".join(edge_ds[bi]), anim_attrs(k, easing, dur))
            )
            lines.append(ind2 + "</path>")

    if show_verts:
        for bi, bdef in enumerate(vertex_bucket_defs):
            vcolor, vop_attr = paint(bdef["color"], float(bdef["opacity"]))
            if static:
                lines.append(ind2 + '<path d="%s" stroke="%s" stroke-width="%s"%s stroke-linecap="round" fill="none"/>' % (vert_ds[bi][0], vcolor, g(bdef["width"]), vop_attr))
            else:
                lines.append(ind2 + '<path stroke="%s" stroke-width="%s"%s stroke-linecap="round" fill="none">' % (vcolor, g(bdef["width"]), vop_attr))
                lines.append(ind2 + ind + '<animate attributeName="d" values="%s" %s/>' % (";".join(vert_ds[bi]), anim_attrs(k, easing, dur)))
                lines.append(ind2 + "</path>")

    if cap_cfg["show"]:
        if static:
            lines.append(
                ind2
                + '<g transform="translate(%s %s)">'
                % (fmt(cap_xy[0][0]), fmt(cap_xy[0][1]))
            )
        else:
            lines.append(ind2 + "<g>")
            lines.append(
                ind2
                + ind
                + '<animateTransform attributeName="transform" type="translate" values="%s" %s/>'
                % (
                    ";".join("%s,%s" % (fmt(x), fmt(y)) for x, y in cap_xy),
                    anim_attrs(k, easing, dur),
                )
            )
        lines.append(
            ind2 + ind + '<circle r="%s" fill="%s"/>' % (g(cap_cfg["radius"]), cap_cfg["color"])
        )
        lines.append(ind2 + "</g>")

    lines.append(ind + "</g>")
    lines.append("</svg>")
    return sep.join(lines)


def anim_attrs(k, easing, dur):
    return (
        'dur="%ss" repeatCount="indefinite" calcMode="spline" keyTimes="%s" keySplines="%s"'
        % (g(dur), key_times(k), key_splines(k, easing))
    )


# ============================ DUMP (parity check) ============================


def dump_geometry(cfg):
    geo = cfg["geometry"]
    dim = effective_dim(geo)
    verts, edges, shape_meta = unpack_shape(build_shape(geo["shape"], dim, geo.get("params", []), geo.get("orbital")))
    axes = [edge_axis(verts, e) for e in edges]
    lod = subsample_edges(edges, float(cfg.get("optimization", {}).get("edge_percent", 100)))
    print(json.dumps({
        "shape": geo["shape"],
        "dim": dim,
        "params": geo.get("params", []),
        "vertices": [[round(x, 6) + 0.0 for x in v] for v in verts],
        "edges": [[e[0], e[1]] for e in edges],
        "vertex_polarity": shape_meta.get("vertex_polarity", []),
        "edge_polarity": shape_meta.get("edge_polarity", []),
        "edge_shell": shape_meta.get("edge_shell", []),
        "axes": axes,
        "lod_edges": len(lod),
    }))


# ============================ MAIN ============================


def main(argv):
    dump_mode = "--dump-geometry" in argv
    json_mode = "--json" in argv
    args = [a for a in argv[1:] if not a.startswith("--")]
    out_path = args[0] if args else cfg_filename()
    if dump_mode:
        dump_geometry(CONFIG)
        return
    svg, static_svg, report = bake(CONFIG)
    with open(out_path, "w", encoding="utf-8") as f:
        f.write(svg)
    report["filename"] = out_path
    if static_svg is not None:
        static_path = out_path[:-4] + "-static.svg"
        with open(static_path, "w", encoding="utf-8") as f:
            f.write(static_svg)
        report["static_filename"] = static_path

    if json_mode:
        print(json.dumps(report, ensure_ascii=False))
    else:
        print("Baked: %s (%d bytes)" % (out_path, len(svg)))
        print(
            "  frames: %d (K=%d) | vertices: %d | edges: %d (LOD from %d)"
            % (report["frames"], report["keyframes"], report["vertices"],
               report["edges"], report["edges_before_lod"])
        )
        print(
            "  topology: %s | loop: %s | buckets: %d | precision: %d"
            % ("OK" if report["topology_ok"] else "FAILED",
               "OK" if report["loop_ok"] else "FAILED",
               report["per_dim_buckets"], report["precision"])
        )
        print("  interpolation deviation: max %.2f px" % report["max_chord_error_px"])
        fit = report["fit"]
        print(
            "  fit: %s, scale %.2f, max radius %.1f / margin %.1f"
            % (fit["mode"], fit["scale"], fit["max_radius"], fit["margin"])
        )
        if report["warnings"]:
            for warning in report["warnings"]:
                print("  warning: %s" % warning)
        else:
            print("  warnings: none")
    if not report["ok"]:
        sys.exit(1)


def cfg_filename():
    name = CONFIG["filename"]
    return name if name.endswith(".svg") else name + ".svg"


if __name__ == "__main__":
    main(sys.argv)
`
