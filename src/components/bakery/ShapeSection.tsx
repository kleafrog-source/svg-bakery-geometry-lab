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
      const counts = shapeCounts(meta.id, dim, [], meta.id === geometry.shape ? geometry.orbital : undefined);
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
  }, [geometry.dimension, geometry.shape, geometry.orbital]);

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
                    {active && r.id === 'magnetic-orbital' ? (
                      <div className="mt-1 ml-1 space-y-1 border-l-2 border-amber-400/40 pl-2">
                        <label className="block text-[10px] text-zinc-400">Orbital preset
                          <select className="mt-1 h-7 w-full rounded border border-zinc-700 bg-zinc-900 px-2 text-xs" value={geometry.orbital.preset} onChange={(e) => {
                            const preset = e.target.value as typeof geometry.orbital.preset;
                            const pair: Record<string, [number, number]> = { s:[0,0], p_z:[1,0], d_z2:[2,0], d_xy:[2,2], d_x2y2:[2,2] };
                            const [l,m] = pair[preset] ?? [geometry.orbital.l, geometry.orbital.m];
                            const mode = m === 0 && geometry.orbital.mode === 'imag' ? 'real' : geometry.orbital.mode;
                            onChange({ orbital: { ...geometry.orbital, preset, l, m, mode } });
                          }}>
                            <option value="s">s</option><option value="p_z">p_z</option><option value="d_z2">d_z2</option><option value="d_xy">d_xy</option><option value="d_x2y2">d_x2y2</option><option value="custom">custom</option>
                          </select>
                        </label>
                        <label className="block text-[10px] text-zinc-400">Mode
                          <select className="mt-1 h-7 w-full rounded border border-zinc-700 bg-zinc-900 px-2 text-xs" value={geometry.orbital.mode} onChange={(e) => onChange({ orbital: { ...geometry.orbital, mode: e.target.value as typeof geometry.orbital.mode } })}>
                            <option value="real">real</option><option value="modulus">modulus</option><option value="imag" disabled={geometry.orbital.m === 0}>imag{geometry.orbital.m === 0 ? " (requires m ≠ 0)" : ""}</option><option value="signed">signed (real)</option>
                          </select>
                        </label>
                        {geometry.orbital.preset === 'custom' ? <div className="grid grid-cols-2 gap-1">
                          <NumberField compact label="l" value={geometry.orbital.l} min={0} max={2} step={1} onChange={(v) => {
                            const l = Math.round(v);
                            const m = Math.max(-l, Math.min(l, geometry.orbital.m));
                            const mode = m === 0 && geometry.orbital.mode === 'imag' ? 'real' : geometry.orbital.mode;
                            onChange({ orbital: { ...geometry.orbital, l, m, mode } });
                          }} />
                          <NumberField compact label="m" value={geometry.orbital.m} min={-geometry.orbital.l} max={geometry.orbital.l} step={1} onChange={(v) => {
                            const m = Math.round(v);
                            const mode = m === 0 && geometry.orbital.mode === 'imag' ? 'real' : geometry.orbital.mode;
                            onChange({ orbital: { ...geometry.orbital, m, mode } });
                          }} />
                        </div> : null}
                        <NumberField compact label="Resolution" value={geometry.orbital.resolution} min={8} max={20} step={1} onChange={(v) => onChange({ orbital: { ...geometry.orbital, resolution: Math.round(v) } })} />
                        <NumberField compact label="Radius" value={geometry.orbital.radius} min={0.1} max={10} step={0.1} onChange={(v) => onChange({ orbital: { ...geometry.orbital, radius: v } })} />
                        <NumberField compact label="Threshold" value={geometry.orbital.threshold} min={0} max={0.4} step={0.01} onChange={(v) => onChange({ orbital: { ...geometry.orbital, threshold: v } })} />
                        <p className="text-[9px] leading-snug text-zinc-500">Geometric analogy of spherical harmonics Y_lm. Not a physical simulation.</p>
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
