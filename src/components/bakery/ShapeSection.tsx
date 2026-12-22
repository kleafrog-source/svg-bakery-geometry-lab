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
import { ORBITAL_PRESETS } from '@/lib/renderer/magneticOrbital';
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
                          onChange={(v) => onChange({
                            dimension: Math.round(v),
                            ...(r.id === 'magnetic-orbital' ? { orbital: { ...geometry.orbital, dimension: Math.round(v) } } : {}),
                          })}
                          tip={r.id === 'magnetic-orbital' ? 'Выберите размерность 3D–10D для вложения sampled orbital geometry.' : 'Универсальные семейства живут в 1D–10D: размерность меняет число вершин и рёбер экспоненциально.'}
                        />
                      </div>
                    ) : null}
                    {active && r.id === 'magnetic-orbital' ? (
                      <div className="mt-1 ml-1 space-y-1 border-l-2 border-amber-400/40 pl-2">
                        <label className="block text-[10px] text-zinc-400">Orbital preset
                          <select className="mt-1 h-7 w-full rounded border border-zinc-700 bg-zinc-900 px-2 text-xs" value={geometry.orbital.preset} onChange={(e) => {
                            const preset = e.target.value as typeof geometry.orbital.preset;
                            const values = preset === 'custom' ? {} : ORBITAL_PRESETS[preset];
                            const m = values?.m ?? geometry.orbital.m;
                            const family = preset === 'custom' ? geometry.orbital.family : (values?.family ?? 'harmonic');
                            const mode = (m === 0 || family === 'hall-dipole') && geometry.orbital.mode === 'imag' ? 'real' : geometry.orbital.mode;
                            onChange({ orbital: { ...geometry.orbital, ...values, preset, family, mode, dimension: geometry.dimension } });
                          }}>
                            <option value="s">s</option><option value="p_z">p_z</option><option value="d_z2">d_z2</option><option value="d_xy">d_xy</option><option value="d_x2y2">d_x2y2</option><option value="custom">custom</option>
                            <option value="salcuni-axial">Salcuni axial</option><option value="salcuni-tilted-45">Salcuni tilted 45°</option><option value="salcuni-transverse">Salcuni transverse</option><option value="ct-multilayer">CT multilayer</option><option value="f-octupole">f-octupole</option>
                          </select>
                        </label>
                        <label className="block text-[10px] text-zinc-400">Family
                          <select className="mt-1 h-7 w-full rounded border border-zinc-700 bg-zinc-900 px-2 text-xs" value={geometry.orbital.family} onChange={(e) => onChange({ orbital: { ...geometry.orbital, family: e.target.value as typeof geometry.orbital.family, preset: 'custom', mode: e.target.value === 'hall-dipole' && geometry.orbital.mode === 'imag' ? 'signed' : geometry.orbital.mode } })}>
                            <option value="harmonic">Spherical harmonic</option><option value="hall-dipole">Hall dipole</option>
                          </select>
                        </label>
                        {geometry.orbital.family === 'hall-dipole' ? <NumberField compact label="Sensor tilt" unit="°" value={geometry.orbital.sensorTilt} min={0} max={180} step={1} onChange={(v) => onChange({ orbital: { ...geometry.orbital, sensorTilt: v, preset: 'custom' } })} /> : null}
                        <label className="block text-[10px] text-zinc-400">Mode
                          <select className="mt-1 h-7 w-full rounded border border-zinc-700 bg-zinc-900 px-2 text-xs" value={geometry.orbital.mode} onChange={(e) => onChange({ orbital: { ...geometry.orbital, mode: e.target.value as typeof geometry.orbital.mode } })}>
                            <option value="real">real</option><option value="modulus">modulus</option><option value="imag" disabled={geometry.orbital.m === 0 || geometry.orbital.family === 'hall-dipole'}>imag</option><option value="signed">signed (real)</option>
                          </select>
                        </label>
                        {geometry.orbital.preset === 'custom' ? <div className="grid grid-cols-2 gap-1">
                          <NumberField compact label="l" value={geometry.orbital.l} min={0} max={3} step={1} onChange={(v) => {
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
                        <label className="block text-[10px] text-zinc-400">Topology
                          <select className="mt-1 h-7 w-full rounded border border-zinc-700 bg-zinc-900 px-2 text-xs" value={geometry.orbital.topology} onChange={(e) => onChange({ orbital: { ...geometry.orbital, topology: e.target.value as typeof geometry.orbital.topology } })}><option value="grid">Grid</option><option value="latitude">Latitude rings</option><option value="longitude">Longitude meridians</option></select>
                        </label>
                        <NumberField compact label="Resolution" value={geometry.orbital.resolution} min={8} max={20} step={1} onChange={(v) => onChange({ orbital: { ...geometry.orbital, resolution: Math.round(v) } })} />
                        <NumberField compact label="Radius" value={geometry.orbital.radius} min={0.1} max={10} step={0.1} onChange={(v) => onChange({ orbital: { ...geometry.orbital, radius: v } })} />
                        <NumberField compact label="Threshold" value={geometry.orbital.threshold} min={0} max={0.4} step={0.01} onChange={(v) => onChange({ orbital: { ...geometry.orbital, threshold: v } })} />
                        <NumberField compact label="Shell count" value={geometry.orbital.shellCount} min={1} max={3} step={1} onChange={(v) => onChange({ orbital: { ...geometry.orbital, shellCount: Math.round(v) } })} />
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
