// Каталог фигур для интерфейса: названия (по размерности для семейств),
// категории и короткие описания для tooltip-подсказок.
import { ShapeCategory, ShapeDef } from '@/lib/renderer/shapeRegistry';

export interface ShapeMeta {
  id: string;
  category: ShapeCategory;
  dimRange: [number, number];
  /** Название для конкретной размерности (у семейств меняется). */
  nameForDim: (dim: number) => string;
  /** Короткое описание для tooltip. */
  description: string;
}

const HYPERCUBE_NAMES: Record<number, string> = {
  1: 'Line segment (1-cube)',
  2: 'Square',
  3: 'Cube',
  4: 'Tesseract',
  5: 'Penteract',
  6: 'Hexeract',
  7: 'Hepteract',
  8: 'Octeract',
  9: 'Enneract',
  10: 'Dekeract',
};

const SIMPLEX_NAMES: Record<number, string> = {
  1: '1-simplex (Line segment)',
  2: 'Equilateral triangle',
  3: 'Regular tetrahedron',
  4: 'Pentachoron (5-cell)',
  5: '5-simplex (Hexateron)',
  6: '6-simplex (Heptapeton)',
  7: '7-simplex (Octaexon)',
  8: '8-simplex (Enneazetton)',
  9: '9-simplex (Decayotton)',
  10: '10-simplex (Hendecaxennon)',
};

const ORTHOPLEX_NAMES: Record<number, string> = {
  1: '1-orthoplex',
  2: 'Diamond (2-orthoplex)',
  3: 'Regular octahedron',
  4: 'Hexadecachoron (16-cell)',
  5: '5-orthoplex (Triacontakaiditeron)',
  6: '6-orthoplex (Hexacontatetrapeton)',
  7: '7-orthoplex (Hecatonicosoctaexon)',
  8: '8-orthoplex (Diacosipentacontahexazetton)',
  9: '9-orthoplex (Pentacosidodecayotton)',
  10: '10-orthoplex (Chiliaicositetraxennon)',
};

const SPHERE_NAMES: Record<number, string> = {
  1: '0-sphere (Pair of points)',
  2: 'Circle (1-sphere)',
  3: 'Sphere (2-sphere)',
  4: 'Glome (3-sphere)',
  5: '4-sphere',
  6: '5-sphere',
  7: '6-sphere',
  8: '7-sphere',
  9: '8-sphere',
  10: '9-sphere',
};

function familyName(table: Record<number, string>) {
  return (dim: number) => table[Math.max(1, Math.min(10, Math.round(dim)))];
}

export const SHAPE_CATALOG: ShapeMeta[] = [
  // ---- Категория 1: универсальные семейства и гиперсферы (1D-10D) ----
  {
    id: 'hypercube',
    category: 'families',
    dimRange: [1, 10],
    nameForDim: familyName(HYPERCUBE_NAMES),
    description:
      'Семейство n-кубов: 2^n вершин и n·2^(n−1) рёбер. Все вершины — (±1)^n, рёбра соединяют вершины, отличающиеся одной координатой. Размерность 1..10.',
  },
  { id: 'magnetic-orbital', category: 'regular', dimRange: [3, 10], nameForDim: (d) => `Magnetic orbital ${d}D`, description: 'Sampled spherical-harmonic or normalized Hall-dipole field geometry, lifted into 3D–10D. A geometric analogy, not a physical simulation.' },
  {
    id: 'simplex',
    category: 'families',
    dimRange: [1, 10],
    nameForDim: familyName(SIMPLEX_NAMES),
    description:
      'Семейство n-симплексов: n+1 вершина, все пары соединены (полный граф). Правильный симплекс строится через центрирование и ортогонализацию Грама-Шмидта.',
  },
  {
    id: 'orthoplex',
    category: 'families',
    dimRange: [1, 10],
    nameForDim: familyName(ORTHOPLEX_NAMES),
    description:
      'Семейство n-ортоплексов (кросс-политопов): 2n вершин ±e_i, каждая вершина соединена со всеми, кроме своей противоположности. 2n(n−1) рёбер.',
  },
  {
    id: 'hypersphere',
    category: 'families',
    dimRange: [1, 10],
    nameForDim: familyName(SPHERE_NAMES),
    description:
      '(n−1)-сфера в n-мерном пространстве: параметрическая сетка вершин и рёбер (параллели/меридианы). Плюсы склеиваются, дубликаты вершин удаляются.',
  },
  // ---- Категория 2: уникальные правильные фигуры ----
  {
    id: 'polygon5',
    category: 'regular',
    dimRange: [2, 2],
    nameForDim: () => 'Pentagon',
    description: 'Правильный пятиугольник, 5 вершин на единичной окружности.',
  },
  {
    id: 'polygon6',
    category: 'regular',
    dimRange: [2, 2],
    nameForDim: () => 'Hexagon',
    description: 'Правильный шестиугольник.',
  },
  {
    id: 'polygon7',
    category: 'regular',
    dimRange: [2, 2],
    nameForDim: () => 'Heptagon',
    description: 'Правильный семиугольник.',
  },
  {
    id: 'polygon8',
    category: 'regular',
    dimRange: [2, 2],
    nameForDim: () => 'Octagon',
    description: 'Правильный восьмиугольник.',
  },
  {
    id: 'ngon',
    category: 'regular',
    dimRange: [2, 2],
    nameForDim: () => 'N-gon (параметрический)',
    description: 'Параметрический правильный N-угольник, N = 3..12.',
  },
  {
    id: 'dodecahedron',
    category: 'regular',
    dimRange: [3, 3],
    nameForDim: () => 'Regular dodecahedron',
    description: 'Правильный додекаэдр: 20 вершин, 30 рёбер. Координаты через золотое сечение φ.',
  },
  {
    id: 'icosahedron',
    category: 'regular',
    dimRange: [3, 3],
    nameForDim: () => 'Regular icosahedron',
    description: 'Правильный икосаэдр: 12 вершин, 30 рёбер.',
  },
  {
    id: 'cell24',
    category: 'regular',
    dimRange: [4, 4],
    nameForDim: () => 'Icositetrachoron (24-cell)',
    description: '24-ячейка (октаплекс): 24 вершины — перестановки (±1,±1,0,0); 96 рёбер.',
  },
  {
    id: 'cell120',
    category: 'regular',
    dimRange: [4, 4],
    nameForDim: () => 'Hecatonicosachoron (120-cell)',
    description:
      '120-ячейка (гипердодекаэдр): 600 вершин, 1200 рёбер. Строится как двойственная к 600-ячейке (центры тетраэдрических ячеек).',
  },
  {
    id: 'cell600',
    category: 'regular',
    dimRange: [4, 4],
    nameForDim: () => 'Hexacosichoron (600-cell)',
    description: '600-ячейка (гиперикосаэдр): 120 вершин, 720 рёбер.',
  },
  // ---- Категория 3: составные, искривлённые и исключительные ----
  {
    id: 'prismTet',
    category: 'composite',
    dimRange: [4, 4],
    nameForDim: () => 'Tetrahedral prism',
    description: 'Тетраэдральная призма: вытягивание тетраэдра вдоль четвёртой оси. 8 вершин, 16 рёбер.',
  },
  {
    id: 'prismOct',
    category: 'composite',
    dimRange: [4, 4],
    nameForDim: () => 'Octahedral prism',
    description: 'Октаэдральная призма: 12 вершин, 30 рёбер.',
  },
  {
    id: 'prismDodeca',
    category: 'composite',
    dimRange: [4, 4],
    nameForDim: () => 'Dodecahedral prism',
    description: 'Додекаэдральная призма: 40 вершин, 80 рёбер.',
  },
  {
    id: 'prismIco',
    category: 'composite',
    dimRange: [4, 4],
    nameForDim: () => 'Icosahedral prism',
    description: 'Икосаэдральная призма: 24 вершины, 72 ребра.',
  },
  {
    id: 'spherinder',
    category: 'composite',
    dimRange: [4, 4],
    nameForDim: () => 'Spherinder',
    description: 'Сфериндер (S²×I): каркас сферы, вытянутый вдоль четвёртой оси.',
  },
  {
    id: 'cubinder',
    category: 'composite',
    dimRange: [4, 4],
    nameForDim: () => 'Cubinder',
    description: 'Кубиндр: произведение окружности и квадрата, 4 кольца + перемычки.',
  },
  {
    id: 'duoprism33',
    category: 'composite',
    dimRange: [4, 4],
    nameForDim: () => '3-3 duoprism',
    description: 'Дуопризма 3-3: произведение двух треугольников. 9 вершин, 18 рёбер.',
  },
  {
    id: 'duoprism34',
    category: 'composite',
    dimRange: [4, 4],
    nameForDim: () => '3-4 duoprism',
    description: 'Дуопризма 3-4: произведение треугольника и квадрата.',
  },
  {
    id: 'duoprism45',
    category: 'composite',
    dimRange: [4, 4],
    nameForDim: () => '4-5 duoprism',
    description: 'Дуопризма 4-5: произведение квадрата и пятиугольника.',
  },
  {
    id: 'duoprism55',
    category: 'composite',
    dimRange: [4, 4],
    nameForDim: () => '5-5 duoprism',
    description: 'Дуопризма 5-5: произведение двух пятиугольников (тор Клиффорда с 25 вершинами).',
  },
  {
    id: 'duoprism',
    category: 'composite',
    dimRange: [4, 4],
    nameForDim: () => 'p-q duoprism (параметрическая)',
    description: 'Параметрическая дуопризма p-q: декартово произведение двух правильных многоугольников.',
  },
  {
    id: 'torus3d',
    category: 'composite',
    dimRange: [3, 3],
    nameForDim: () => 'Torus (T²)',
    description: 'Обычный тор: параметрическая сетка (малый × большой круг).',
  },
  {
    id: 'cliffordTorus',
    category: 'composite',
    dimRange: [4, 4],
    nameForDim: () => 'Clifford torus',
    description: 'Тор Клиффорда: плоское вложение S¹×S¹ в R⁴.',
  },
  {
    id: 'torus3',
    category: 'composite',
    dimRange: [6, 6],
    nameForDim: () => '3-torus (T³)',
    description: '3-тор: произведение трёх окружностей, вложение в R⁶ (по паре координат на каждую).',
  },
  {
    id: 'gosset221',
    category: 'composite',
    dimRange: [6, 6],
    nameForDim: () => '2_21 polytope',
    description: 'Политоп Госсета 2_21 (E6, минускул): 27 вершин, 216 рёбер.',
  },
  {
    id: 'gosset122',
    category: 'composite',
    dimRange: [6, 6],
    nameForDim: () => '1_22 polytope',
    description: 'Политоп Госсета 1_22 — корневой политоп E6: 72 вершины, 720 рёбер.',
  },
  {
    id: 'gosset321',
    category: 'composite',
    dimRange: [7, 7],
    nameForDim: () => '3_21 polytope',
    description: 'Политоп Госсета 3_21 (E7, минускул): 56 вершин, 756 рёбер.',
  },
  {
    id: 'gosset231',
    category: 'composite',
    dimRange: [7, 7],
    nameForDim: () => '2_31 polytope',
    description: 'Политоп Госсета 2_31 — корневой политоп E7: 126 вершин, 2016 рёбер.',
  },
  {
    id: 'gosset421',
    category: 'composite',
    dimRange: [8, 8],
    nameForDim: () => '4_21 polytope (E8 root)',
    description: 'Политоп Госсета 4_21 — корневой политоп E8: 240 вершин, 6720 рёбер. Тяжёлый.',
  },
  // ---- легаси исходного рендерера ----
  {
    id: 'pyramid',
    category: 'legacy',
    dimRange: [3, 10],
    nameForDim: () => 'Pyramid (n-cube base)',
    description: 'Пирамида из исходного рендерера: (n−1)-куб в основании + вершина.',
  },
  {
    id: 'triangularPrism',
    category: 'legacy',
    dimRange: [3, 3],
    nameForDim: () => 'Triangular prism',
    description: 'Треугольная призма из исходного рендерера: 6 вершин, 9 рёбер.',
  },
  {
    id: 'hexagonalPrism',
    category: 'legacy',
    dimRange: [3, 3],
    nameForDim: () => 'Hexagonal prism',
    description: 'Шестигранная призма из исходного рендерера: 12 вершин, 18 рёбер.',
  },
];

export const CATEGORY_LABELS: Record<ShapeCategory, string> = {
  families: 'Универсальные семейства (1D–10D)',
  regular: 'Уникальные правильные (2D–10D)',
  composite: 'Составные, искривлённые и исключительные',
  legacy: 'Из исходного рендерера',
};

export function shapeName(id: string, dim: number): string {
  const meta = SHAPE_CATALOG.find((m) => m.id === id);
  if (!meta) return id;
  return meta.nameForDim(dim);
}

export function shapeDescription(id: string): string {
  const meta = SHAPE_CATALOG.find((m) => m.id === id);
  return meta?.description ?? '';
}

export type { ShapeDef };
