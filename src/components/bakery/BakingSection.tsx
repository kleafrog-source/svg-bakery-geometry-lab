'use client';

// Секция «Бейкинг»: параметры выходной иконки, имя файла и доступность.
import { type AccessConfig, type IconConfig } from '@/lib/baker/config';
import { NumberField } from './NumberField';
import { Chip, LabelRow, TextInput, TipSwitchRow } from './fields';

interface BakingSectionProps {
  icon: IconConfig;
  access: AccessConfig;
  filename: string;
  onIconChange: (patch: Partial<IconConfig>) => void;
  onAccessChange: (patch: Partial<AccessConfig>) => void;
  onFilenameChange: (v: string) => void;
}

export function BakingSection({
  icon,
  access,
  filename,
  onIconChange,
  onAccessChange,
  onFilenameChange,
}: BakingSectionProps) {
  return (
    <div className="space-y-3 px-3">
      <div className="grid grid-cols-2 gap-2">
        <NumberField
          label="Ширина иконки"
          unit="px"
          value={icon.width}
          onChange={(v) => onIconChange({ width: Math.round(v) })}
          min={32}
          max={2048}
          step={1}
          tip="Ширина viewBox итогового SVG. При изменении центр X автоматически переносится в середину. Размер живого превью задаётся отдельно."
        />
        <NumberField
          label="Высота иконки"
          unit="px"
          value={icon.height}
          onChange={(v) => onIconChange({ height: Math.round(v) })}
          min={32}
          max={2048}
          step={1}
          tip="Высота viewBox итогового SVG. При изменении центр Y автоматически переносится в середину. Размер живого превью задаётся отдельно."
        />
        <NumberField
          label="Центр X"
          value={icon.centerX}
          onChange={(v) => onIconChange({ centerX: Math.round(v) })}
          min={0}
          max={icon.width}
          step={1}
          tip="Координата X центра проекции в viewBox. Для центрирования укажите половину ширины."
        />
        <NumberField
          label="Центр Y"
          value={icon.centerY}
          onChange={(v) => onIconChange({ centerY: Math.round(v) })}
          min={0}
          max={icon.height}
          step={1}
          tip="Координата Y центра проекции в viewBox. Для центрирования укажите половину высоты."
        />
      </div>
      <button
        type="button"
        onClick={() => onIconChange({ centerX: Math.round(icon.width / 2), centerY: Math.round(icon.height / 2) })}
        className="h-7 rounded border border-zinc-700 bg-zinc-900 px-2 text-[10px] text-zinc-300 hover:border-amber-400/60 hover:text-amber-200"
        title="Разместить центр фигуры в середине выходного SVG"
      >
        Центрировать в SVG
      </button>

      <div className="space-y-1.5">
        <LabelRow
          label="Подгонка масштаба"
          tip="Авто: фигура вписывается по максимуму радиуса за всю петлю (33 сэмпла). Ручной: множитель на спроецированные координаты — возможна обрезка, отчёт предупредит."
        />
        <div className="flex flex-wrap gap-1">
          <Chip
            active={icon.fitMode === 'auto'}
            onClick={() => onIconChange({ fitMode: 'auto' })}
            title="Автоподбор масштаба"
          >
            авто-подгонка
          </Chip>
          <Chip
            active={icon.fitMode === 'manual'}
            onClick={() => onIconChange({ fitMode: 'manual' })}
            title="Ручной множитель масштаба"
          >
            ручной масштаб
          </Chip>
        </div>
      </div>

      {icon.fitMode === 'auto' ? (
        <NumberField
          label="Внутренний отступ"
          unit="%"
          value={icon.paddingPercent}
          onChange={(v) => onIconChange({ paddingPercent: v })}
          min={0}
          max={40}
          step={1}
          tip="Фигура вписывается в (100% − отступ) половины меньшей стороны — запас на толщину линий."
        />
      ) : (
        <NumberField
          label="Ручной масштаб"
          value={icon.manualScale}
          onChange={(v) => onIconChange({ manualScale: v })}
          min={1}
          max={5000}
          step={10}
          tip="Множитель на спроецированные единичные координаты (те же единицы, что у рендерера)."
        />
      )}

      <div className="space-y-1">
        <LabelRow
          label="Имя файла"
          tip="Базовое имя артефактов: {имя}.svg и {имя}.py. Только латиница, цифры, точка, дефис и подчёркивание."
        />
        <div className="flex items-center gap-2">
          <TextInput
            value={filename}
            onChange={onFilenameChange}
            className="font-mono text-xs"
            aria-label="имя файла"
          />
          <span className="shrink-0 font-mono text-[10px] text-zinc-500">.svg/.py</span>
        </div>
      </div>

      <div className="space-y-2 border-t border-zinc-800/60 pt-2">
        <div className="space-y-1">
          <LabelRow
            label="Title (доступность)"
            tip="Попадает в <title> и aria-label корневого <svg> — имя для скринридеров."
          />
          <TextInput
            value={access.title}
            onChange={(v) => onAccessChange({ title: v })}
            maxLength={120}
            placeholder="Rotating tesseract"
          />
        </div>
        <div className="space-y-1">
          <LabelRow
            label="Desc (доступность)"
            tip="Короткое описание для <desc> — что изображает анимация."
          />
          <TextInput
            value={access.desc}
            onChange={(v) => onAccessChange({ desc: v })}
            maxLength={300}
            placeholder="A 4D hypercube rotating in two planes."
          />
        </div>
        <TipSwitchRow
          label="Статический фолбэк"
          tip="Дополнительно испечь первый кадр без <animate> ({имя}-static.svg) — для <picture> и prefers-reduced-motion."
          checked={access.staticFallback}
          onChange={(v) => onAccessChange({ staticFallback: v })}
        />
      </div>
    </div>
  );
}
