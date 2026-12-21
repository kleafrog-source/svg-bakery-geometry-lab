'use client';

// Секция «Фигура»: поиск по каталогу, группы по категориям,
// выбор фигуры, инлайн-размерность у семейств и параметры у параметрических.
import * as React from 'react';
import { Flame, Search } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import {
  CATEGORY_LABELS,
  SHAPE_CATALOG,
  shapeDescription,
} from '@/lib/renderer/shapeCatalog';
import { getShapeDef, shapeCounts, type ShapeCategory } from '@/lib/renderer/shapeRegistry';
import { type GeometryConfig } from '@/lib/baker/config';
import { NumberField } from './NumberField';
import { InfoTip } from './InfoTip';
import { cn } from '@/lib/utils';

const CATEGORY_ORDER: ShapeCategory[] = ['families', 'regular', 'composite', 'legacy'];

const HEAVY_TOOLTIP =
  'Тяжёлая фигура — включите LOD (прореживание рёбер) на шаге «Оптимизация», иначе SVG будет огромным.';

interface ShapeSectionProps {
  geometry: GeometryConfig;
  onSelectShape: (id: string) => void;
  onChange: (patch: Partial<GeometryConfig>) => void;
}

interface ShapeRow {
  id: string;
  category: ShapeCategory;
  dimRange: [number, number];
  dim: number;
  label: string;
  description: string;
  vertices: number;
  edges: number;
  isVariable: boolean;
  params: { key: string; label: string; min: number; max: number; default: number }[];
}

export function ShapeSection({ geometry, onSelectShape, onChange }: ShapeSectionProps) {
  const [query, setQuery] = React.useState('');

  const rows = React.useMemo<ShapeRow[]>(() => {
    return SHAPE_CATALOG.map((meta) => {
      const [dmin, dmax] = meta.dimRange;
      const dim = Math.max(dmin, Math.min(dmax, geometry.dimension));
      const counts = shapeCounts(meta.id, dim);
      return {
        id: meta.id,
        category: meta.category,
        dimRange: meta.dimRange,
        dim,
        label: meta.nameForDim(dim),
        description: meta.description,
        vertices: counts.vertices,
        edges: counts.edges,
        isVariable: dmin !== dmax,
        params: getShapeDef(meta.id)?.params ?? [],
      };
    });
  }, [geometry.dimension]);

  const q = query.trim().toLowerCase();
  const filtered = q
    ? rows.filter(
        (r) =>
          r.label.toLowerCase().includes(q) ||
          r.description.toLowerCase().includes(q) ||
          r.id.toLowerCase().includes(q)
      )
    : rows;

  return (
    <div className="space-y-2 px-3">
      <div className="relative">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
        <Input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Поиск фигуры…"
          aria-label="поиск фигуры"
          className="h-8 border-zinc-700 bg-zinc-900 pl-8 text-xs text-zinc-200"
        />
      </div>

      {CATEGORY_ORDER.map((cat) => {
        const items = filtered.filter((r) => r.category === cat);
        if (items.length === 0) return null;
        return (
          <div key={cat}>
            <p className="px-1 pb-1 pt-1 text-[10px] font-semibold uppercase tracking-widest text-zinc-600">
              {CATEGORY_LABELS[cat]}
            </p>
            <div className="space-y-0.5">
              {items.map((r) => {
                const active = geometry.shape === r.id;
                return (
                  <div key={r.id}>
                    <div
                      className={cn(
                        'flex items-center gap-1.5 rounded-md px-1.5 py-1',
                        active
                          ? 'bg-amber-400/10 ring-1 ring-amber-400/50'
                          : 'hover:bg-zinc-800/70'
                      )}
                    >
                      <button
                        type="button"
                        onClick={() => onSelectShape(r.id)}
                        aria-pressed={active}
                        className="min-w-0 flex-1 truncate text-left text-xs text-zinc-200"
                        title={r.isVariable ? `${r.label} (${r.dimRange[0]}–${r.dimRange[1]}D)` : r.label}
                      >
                        {r.label}
                      </button>
                      <span className="shrink-0 font-mono text-[10px] text-zinc-500">
                        {r.isVariable ? `${r.dimRange[0]}–${r.dimRange[1]}D` : `${r.dim}D`}
                      </span>
                      {!r.isVariable ? (
                        <span className="shrink-0 font-mono text-[10px] text-zinc-600">
                          {r.vertices}v·{r.edges}e
                        </span>
                      ) : null}
                      {r.edges > 3000 ? (
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <span
                              tabIndex={0}
                              className="inline-flex shrink-0 items-center"
                              aria-label="тяжёлая фигура"
                            >
                              <Flame className="h-3 w-3 text-amber-500/80" />
                            </span>
                          </TooltipTrigger>
                          <TooltipContent
                            side="top"
                            className="max-w-[220px] text-left font-normal leading-relaxed"
                          >
                            {HEAVY_TOOLTIP}
                          </TooltipContent>
                        </Tooltip>
                      ) : null}
                      <InfoTip text={r.description || shapeDescription(r.id)} />
                    </div>
                    {active && r.isVariable ? (
                      <div className="mt-1 ml-1 border-l-2 border-amber-400/40 pl-2">
                        <NumberField
                          compact
                          label="Размерность"
                          value={geometry.dimension}
                          min={r.dimRange[0]}
                          max={r.dimRange[1]}
                          step={1}
                          onChange={(v) => onChange({ dimension: Math.round(v) })}
                          tip="Универсальные семейства живут в 1D–10D: размерность меняет число вершин и рёбер экспоненциально."
                        />
                      </div>
                    ) : null}
                    {active && r.params.length > 0 ? (
                      <div className="mt-1 ml-1 space-y-1 border-l-2 border-amber-400/40 pl-2">
                        {r.params.map((spec, i) => (
                          <NumberField
                            key={spec.key}
                            compact
                            label={spec.label}
                            value={geometry.params[i] ?? spec.default}
                            min={spec.min}
                            max={spec.max}
                            step={1}
                            onChange={(v) => {
                              const params = r.params.map((s, j) =>
                                j === i ? Math.round(v) : geometry.params[j] ?? s.default
                              );
                              onChange({ params });
                            }}
                            tip={`Параметр генератора фигуры: допустимо ${spec.min}..${spec.max}.`}
                          />
                        ))}
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
      {filtered.length === 0 ? (
        <p className="py-3 text-center text-[11px] text-zinc-600">Ничего не найдено</p>
      ) : null}
    </div>
  );
}
