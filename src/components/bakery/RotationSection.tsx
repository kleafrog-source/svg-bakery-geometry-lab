'use client';

// Секция «Вращение/Проекция»: плоскости вращения, перспектива/изометрия,
// зум и холст превью + пресеты выпечки (полная замена конфигурации).
import { getListOfRotations, getAxisName } from '@/lib/renderer/geometry';
import { effectiveDimension, PRESETS, type GeometryConfig } from '@/lib/baker/config';
import { NumberField } from './NumberField';
import { Chip, LabelRow, TipSwitchRow } from './fields';
import { InfoTip } from './InfoTip';
import { cn } from '@/lib/utils';

const CANVAS_PRESETS: [number, number][] = [
  [400, 400],
  [640, 560],
  [800, 800],
  [1024, 1024],
];

interface RotationSectionProps {
  geometry: GeometryConfig;
  onChange: (patch: Partial<GeometryConfig>) => void;
  onApplyPreset: (id: string) => void;
  activePresetId: string | null;
}

export function RotationSection({
  geometry,
  onChange,
  onApplyPreset,
  activePresetId,
}: RotationSectionProps) {
  const dim = effectiveDimension(geometry.shape, geometry.dimension);
  const planes = getListOfRotations(dim);
  const count = geometry.rotations.length;

  const togglePlane = (plane: [number, number], checked: boolean) => {
    const rotations = checked
      ? [...geometry.rotations, plane]
      : geometry.rotations.filter((r) => !(r[0] === plane[0] && r[1] === plane[1]));
    onChange({ rotations });
  };

  return (
    <div className="space-y-3 px-3">
      <div className="space-y-1.5">
        <LabelRow
          label={`Плоскости вращения (${count})`}
          tip="Плоскость (i, j) — вращение в осях i и j. Все выбранные плоскости вращаются с одной общей угловой скоростью; порядок в списке = порядок умножения матриц."
        />
        <div className="flex flex-wrap gap-1">
          {planes.map(([a1, a2]) => {
            const label = getAxisName(a1) + getAxisName(a2);
            const isActive = geometry.rotations.some((r) => r[0] === a1 && r[1] === a2);
            return (
              <Chip
                key={label}
                active={isActive}
                onClick={() => togglePlane([a1, a2], !isActive)}
                title={`оси ${a1}–${a2}`}
              >
                {label}
              </Chip>
            );
          })}
        </div>
        {count === 0 ? (
          <p className="text-[11px] text-amber-400">
            Не выбрано ни одной плоскости — анимация будет статичной.
          </p>
        ) : null}
      </div>

      <TipSwitchRow
        label="Изометрия (ортографическая проекция)"
        tip="Ортографическая проекция: перспектива отключена, размер фигуры не зависит от «глубины». Рисунок ближе к чертежу, дистанция камеры игнорируется."
        checked={geometry.isometric}
        onChange={(v) => onChange({ isometric: v })}
      />

      <NumberField
        label="Дистанция проекции"
        value={geometry.distance}
        onChange={(v) => onChange({ distance: v })}
        min={1.05}
        max={20}
        step={0.05}
        precision={2}
        disabled={geometry.isometric}
        tip="Дистанция камеры при перспективном коллапсе nD→2D: масштаб каждого среза = 1/(d + w). Меньше — сильнее перспектива. Не используется в изометрии."
      />

      <NumberField
        label="Zoom превью"
        value={geometry.previewZoom}
        onChange={(v) => onChange({ previewZoom: v })}
        min={0.2}
        max={5}
        step={0.05}
        precision={2}
        tip="Множитель на авто-подгонку живого превью: 1 — фигура занимает холст с внутренним отступом 8%. Не влияет на выходной SVG."
      />

      <div className="space-y-1.5">
        <LabelRow
          label="Холст превью"
          tip="Размер canvas живого предпросмотра. Не связан с viewBox выходной иконки — тот задаётся на шаге «Бейкинг»."
        />
        <div className="flex flex-wrap gap-1">
          {CANVAS_PRESETS.map(([w, h]) => (
            <Chip
              key={`${w}x${h}`}
              active={geometry.previewCanvas.width === w && geometry.previewCanvas.height === h}
              onClick={() => onChange({ previewCanvas: { width: w, height: h } })}
            >
              {w}×{h}
            </Chip>
          ))}
        </div>
      </div>

      <div className="space-y-1.5 border-t border-zinc-800/60 pt-2">
        <LabelRow
          label="Пресеты выпечки"
          tip="Полная замена конфигурации: геометрия, стиль, тайминги и иконка. Текущий результат сбрасывается."
        />
        <div className="grid grid-cols-2 gap-1">
          {PRESETS.map((preset) => {
            const active = activePresetId === preset.id;
            return (
              <div
                key={preset.id}
                className={cn(
                  'relative rounded-md border px-2 py-1.5 pr-5 transition-colors',
                  active
                    ? 'border-amber-400/60 bg-amber-400/10'
                    : 'border-zinc-800 bg-zinc-900/50 hover:border-zinc-600'
                )}
              >
                <button
                  type="button"
                  onClick={() => onApplyPreset(preset.id)}
                  className="w-full truncate text-left text-[11px] font-medium text-zinc-200"
                  title={preset.name}
                >
                  {preset.name}
                </button>
                <span className="absolute right-1 top-1.5">
                  <InfoTip text={preset.description} />
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
