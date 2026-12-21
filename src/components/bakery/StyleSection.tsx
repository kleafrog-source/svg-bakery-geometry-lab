'use client';

// Секция «Стиль»: три режима — глобальный, по измерениям (10 слотов по осям)
// и 10 визуальных пресетов со свотчами.
import * as React from 'react';
import { getAxisName } from '@/lib/renderer/geometry';
import { STYLE_PRESETS, type PerDimSlot, type StyleConfig } from '@/lib/baker/config';
import { NumberField } from './NumberField';
import { Chip, ColorInput, LabelRow, TipSwitchRow } from './fields';
import { InfoTip } from './InfoTip';
import { cn } from '@/lib/utils';

type StyleMode = 'global' | 'perDim' | 'presets';

const MODES: { id: StyleMode; label: string }[] = [
  { id: 'global', label: 'Глобальный' },
  { id: 'perDim', label: 'По измерениям' },
  { id: 'presets', label: 'Пресеты' },
];

interface StyleSectionProps {
  style: StyleConfig;
  onChange: (patch: Partial<StyleConfig>) => void;
  dim: number;
  maxVertexIndex: number;
  lastPresetId: string | null;
  onApplyPreset: (id: string) => void;
}

export function StyleSection({
  style,
  onChange,
  dim,
  maxVertexIndex,
  lastPresetId,
  onApplyPreset,
}: StyleSectionProps) {
  const [mode, setMode] = React.useState<StyleMode>('global');
  const slots = style.perDim.slots;

  const patchSlot = (i: number, patch: Partial<PerDimSlot>) => {
    const next = slots.map((s, j) => (j === i ? { ...s, ...patch } : s));
    onChange({ perDim: { ...style.perDim, slots: next } });
  };

  return (
    <div className="space-y-3 px-3">
      <div className="flex flex-wrap gap-1">
        {MODES.map((m) => (
          <Chip key={m.id} active={mode === m.id} onClick={() => setMode(m.id)}>
            {m.label}
          </Chip>
        ))}
      </div>

      {mode === 'global' ? (
        <div className="space-y-3">
          <div className="space-y-1">
            <LabelRow
              label="Цвет линий"
              tip="stroke рёбер. При сплошном фоне прозрачность заранее «запекается» в цвет (opacity-baking), при прозрачном — остаётся stroke-opacity."
            />
            <ColorInput
              value={style.edge.color}
              onChange={(v) => onChange({ edge: { ...style.edge, color: v } })}
            />
          </div>
          <NumberField
            label="Толщина линий"
            unit="px"
            value={style.edge.width}
            onChange={(v) => onChange({ edge: { ...style.edge, width: v } })}
            min={0.1}
            max={24}
            step={0.1}
            precision={1}
            tip="stroke-width рёбер в координатах viewBox иконки."
          />
          <NumberField
            label="Прозрачность линий"
            value={style.edge.opacity}
            onChange={(v) => onChange({ edge: { ...style.edge, opacity: v } })}
            min={0.05}
            max={1}
            step={0.01}
            precision={2}
            tip="При сплошном фоне цвет линий смешивается с фоном заранее — меньше атрибутов в файле. При прозрачном фоне пишется stroke-opacity."
          />

          <div className={cn('space-y-2 border-t border-zinc-800/60 pt-2', !style.vertices.show && 'opacity-50')}>
            <TipSwitchRow
              label="Показывать вершины"
              tip="Точки-вершины агрегируются в один path (M…h.01) со скруглёнными наконечниками — дёшево по размеру файла."
              checked={style.vertices.show}
              onChange={(v) => onChange({ vertices: { ...style.vertices, show: v } })}
            />
            <div className="space-y-1">
              <LabelRow label="Цвет вершин" />
              <ColorInput
                value={style.vertices.color}
                onChange={(v) => onChange({ vertices: { ...style.vertices, color: v } })}
                disabled={!style.vertices.show}
              />
            </div>
            <NumberField
              label="Радиус точек"
              unit="px"
              value={style.vertices.width}
              onChange={(v) => onChange({ vertices: { ...style.vertices, width: v } })}
              min={0.5}
              max={36}
              step={0.5}
              precision={1}
              disabled={!style.vertices.show}
              tip="Размер маркера вершины: в запечённом SVG — толщина штриха-точки, в превью — круг половинного диаметра."
            />
            <NumberField
              label="Прозрачность вершин"
              value={style.vertices.opacity}
              onChange={(v) => onChange({ vertices: { ...style.vertices, opacity: v } })}
              min={0.05}
              max={1}
              step={0.01}
              precision={2}
              disabled={!style.vertices.show}
              tip="Аналогично линиям: на сплошном фоне запекается в цвет, на прозрачном — fill-opacity."
            />
          </div>

          <div className="space-y-2 border-t border-zinc-800/60 pt-2">
            <TipSwitchRow
              label="Прозрачный фон"
              tip="Иконка без подложки: сквозь неё виден фон контейнера. Прозрачность стилей в этом случае остаётся атрибутами opacity."
              checked={style.background.mode === 'transparent'}
              onChange={(v) =>
                onChange({ background: { ...style.background, mode: v ? 'transparent' : 'solid' } })
              }
            />
            <div className="space-y-1">
              <LabelRow label="Цвет фона" />
              <ColorInput
                value={style.background.color}
                onChange={(v) => onChange({ background: { ...style.background, color: v } })}
                disabled={style.background.mode === 'transparent'}
              />
            </div>
            <NumberField
              label="Скругление фона"
              unit="%"
              value={style.background.cornerRadiusPercent}
              onChange={(v) =>
                onChange({ background: { ...style.background, cornerRadiusPercent: v } })
              }
              min={0}
              max={50}
              step={1}
              disabled={style.background.mode === 'transparent'}
              tip="Радиус rx скруглённого прямоугольника фона, в % от половины меньшей стороны иконки; 0 — обычный прямоугольник."
            />
          </div>

          <div className="space-y-2 border-t border-zinc-800/60 pt-2">
            <TipSwitchRow
              label="Свечение (glow)"
              tip="Фильтр feGaussianBlur + feMerge на группе рёбер: неоновый ореол. Увеличивает файл незначительно, рендерится GPU."
              checked={style.glow.enabled}
              onChange={(v) => onChange({ glow: { ...style.glow, enabled: v } })}
            />
            <NumberField
              label="Сила свечения"
              value={style.glow.strength}
              onChange={(v) => onChange({ glow: { ...style.glow, strength: v } })}
              min={1}
              max={20}
              step={0.5}
              precision={1}
              disabled={!style.glow.enabled}
              tip="stdDeviation фильтра GaussianBlur в px; в живом превью — shadowBlur = 2 × сила."
            />
          </div>

          <NumberField
            label="Поворот камеры"
            unit="°"
            value={style.cameraRotationDeg}
            onChange={(v) => onChange({ cameraRotationDeg: v })}
            min={-360}
            max={360}
            step={1}
            tip="Статический поворот всего рисунка (transform=rotate вокруг центра иконки) — как в референс-примере mmss."
          />

          <div className="space-y-2 border-t border-zinc-800/60 pt-2">
            <TipSwitchRow
              label="Капсула-маркер"
              tip="Круг, следующий за выбранной вершиной через animateTransform translate — как в референс-примере."
              checked={style.capsule.show}
              onChange={(v) => onChange({ capsule: { ...style.capsule, show: v } })}
            />
            {style.capsule.show ? (
              <div className="space-y-2">
                <NumberField
                  label="Индекс вершины"
                  value={Math.min(style.capsule.vertexIndex, Math.max(0, maxVertexIndex - 1))}
                  onChange={(v) =>
                    onChange({
                      capsule: {
                        ...style.capsule,
                        vertexIndex: Math.max(0, Math.min(maxVertexIndex - 1, Math.round(v))),
                      },
                    })
                  }
                  min={0}
                  max={Math.max(0, maxVertexIndex - 1)}
                  step={1}
                  tip={`К какой вершине прикреплена капсула: 0..${Math.max(0, maxVertexIndex - 1)}.`}
                />
                <NumberField
                  label="Радиус капсулы"
                  unit="px"
                  value={style.capsule.radius}
                  onChange={(v) => onChange({ capsule: { ...style.capsule, radius: v } })}
                  min={0.5}
                  max={64}
                  step={0.5}
                  precision={1}
                  tip="Радиус круга-маркера в координатах иконки."
                />
                <div className="space-y-1">
                  <LabelRow label="Цвет капсулы" />
                  <ColorInput
                    value={style.capsule.color}
                    onChange={(v) => onChange({ capsule: { ...style.capsule, color: v } })}
                  />
                </div>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}

      {mode === 'perDim' ? (
        <div className="space-y-3">
          <TipSwitchRow
            label="включить"
            tip="Рёбра красятся по «доминирующей оси»: слот оси с наибольшей компонентой вектора ребра (vb − va). Тот же алгоритм (edge_axis) зеркалится в Python-бейкер, превью и файл совпадают."
            checked={style.perDim.enabled}
            onChange={(v) => onChange({ perDim: { ...style.perDim, enabled: v } })}
          />
          <div className={cn('space-y-2', !style.perDim.enabled && 'opacity-50')}>
            {Array.from({ length: Math.min(dim, 10) }, (_, i) => {
              const slot = slots[i];
              return (
                <div
                  key={i}
                  className="space-y-1.5 rounded-md border border-zinc-800/70 p-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <LabelRow
                      label={`Ось ${i + 1} (${getAxisName(i)})`}
                      tip={`Стиль рёбер, чей вектор доминирует по оси ${i + 1} (${getAxisName(i)}).`}
                    />
                    <ColorInput
                      value={slot.color}
                      onChange={(v) => patchSlot(i, { color: v })}
                      disabled={!style.perDim.enabled}
                    />
                  </div>
                  <NumberField
                    compact
                    label="Толщ."
                    value={slot.width}
                    onChange={(v) => patchSlot(i, { width: v })}
                    min={0.2}
                    max={24}
                    step={0.1}
                    precision={1}
                    disabled={!style.perDim.enabled}
                    tip="stroke-width рёбер этой оси."
                  />
                  <NumberField
                    compact
                    label="Прозр."
                    value={slot.opacity}
                    onChange={(v) => patchSlot(i, { opacity: v })}
                    min={0.05}
                    max={1}
                    step={0.01}
                    precision={2}
                    disabled={!style.perDim.enabled}
                    tip="Прозрачность рёбер этой оси."
                  />
                </div>
              );
            })}
            <div className="flex gap-2">
              <button
                type="button"
                className="h-7 flex-1 rounded-md border border-zinc-700 bg-zinc-800/60 text-xs text-zinc-300 transition-colors hover:border-zinc-500 hover:text-zinc-100"
                onClick={() =>
                  onChange({
                    perDim: {
                      ...style.perDim,
                      slots: slots.map(() => ({ ...slots[0] })),
                    },
                  })
                }
                title="Слот оси 1 копируется во все 10 слотов"
              >
                Применить ко всем
              </button>
              <button
                type="button"
                className="h-7 flex-1 rounded-md border border-zinc-700 bg-zinc-800/60 text-xs text-zinc-300 transition-colors hover:border-zinc-500 hover:text-zinc-100"
                onClick={() =>
                  onChange({
                    perDim: {
                      ...style.perDim,
                      slots: Array.from({ length: 10 }, () => ({
                        color: style.edge.color,
                        width: style.edge.width,
                        opacity: style.edge.opacity,
                      })),
                    },
                  })
                }
                title="Все слоты = текущий глобальный стиль линий"
              >
                Сбросить к общему
              </button>
            </div>
            <p className="text-[10px] text-zinc-600">
              Показаны слоты 1..{Math.min(dim, 10)} текущей размерности; всего слотов 10 (1D–10D).
            </p>
          </div>
        </div>
      ) : null}

      {mode === 'presets' ? (
        <div className="grid grid-cols-2 gap-2">
          {STYLE_PRESETS.map((preset) => {
            const active = lastPresetId === preset.id;
            return (
              <div
                key={preset.id}
                className={cn(
                  'relative rounded-lg border p-2 pr-6 transition-colors',
                  active
                    ? 'border-amber-400/60 bg-amber-400/10'
                    : 'border-zinc-800 bg-zinc-900/50 hover:border-zinc-600'
                )}
              >
                <button
                  type="button"
                  onClick={() => onApplyPreset(preset.id)}
                  className="w-full text-left text-xs font-medium text-zinc-200"
                >
                  {preset.name}
                </button>
                <div className="mt-1.5 flex items-center gap-1">
                  {preset.swatch.slice(0, 4).map((c, i) => (
                    <span
                      key={i}
                      className="h-2.5 w-2.5 rounded-full border border-zinc-700/80"
                      style={{ background: c }}
                    />
                  ))}
                </div>
                <div
                  className="mt-1.5 h-1.5 rounded-full"
                  style={{ background: `linear-gradient(90deg, ${preset.swatch.join(', ')})` }}
                />
                <span className="absolute right-1 top-1">
                  <InfoTip text={preset.description} />
                </span>
              </div>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
