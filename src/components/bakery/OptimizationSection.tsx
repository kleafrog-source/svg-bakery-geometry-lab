'use client';

// Секция «Оптимизация»: рычаги размера файла + живая оценка LOD.
import { type OptimizationConfig } from '@/lib/baker/config';
import { NumberField } from './NumberField';
import { TipSwitchRow } from './fields';

interface OptimizationSectionProps {
  optimization: OptimizationConfig;
  onChange: (patch: Partial<OptimizationConfig>) => void;
  edgesAfterLod: number;
  edgesTotal: number;
}

export function OptimizationSection({
  optimization,
  onChange,
  edgesAfterLod,
  edgesTotal,
}: OptimizationSectionProps) {
  return (
    <div className="space-y-3 px-3">
      <NumberField
        label="Точность координат"
        value={optimization.precision}
        onChange={(v) => onChange({ precision: Math.round(v) })}
        min={0}
        max={5}
        step={1}
        tip="Знаков после запятой в path d: 1 зн. обычно достаточен для иконок, 0 — самый компактный вариант (дуги чуть угловатее)."
      />
      <NumberField
        label="Прореживание рёбер (LOD)"
        unit="%"
        value={optimization.edgePercent}
        onChange={(v) => onChange({ edgePercent: v })}
        min={5}
        max={100}
        step={1}
        tip="Равномерный детерминированный отбор рёбер (зеркалится в Python). Актуально для 120-cell, 600-cell, 10-cube и 4_21."
      />
      <TipSwitchRow
        label="Дедупликация и отсечение"
        tip="Дедупликация рёбер/вершин и отсечение геометрии за пределами viewBox — уменьшает файл без визуальных потерь."
        checked={optimization.cullDedup}
        onChange={(v) => onChange({ cullDedup: v })}
      />
      <TipSwitchRow
        label="Автоскрытие вершин"
        tip="Если вершин больше порога, точки не рисуются вовсе: у тяжёлых фигур вершины всё равно сливаются в шум."
        checked={optimization.autoHideVertices}
        onChange={(v) => onChange({ autoHideVertices: v })}
      />
      <NumberField
        label="Порог вершин"
        value={optimization.autoHideThreshold}
        onChange={(v) => onChange({ autoHideThreshold: Math.round(v) })}
        min={20}
        max={4000}
        step={1}
        disabled={!optimization.autoHideVertices}
        tip="Верхний предел числа вершин, при котором они ещё рисуются."
      />
      <TipSwitchRow
        label="Минификация SVG"
        tip="Без отступов и переносов строк, общие стили выносятся в <g> — примерно минус 10% размера файла."
        checked={optimization.minify}
        onChange={(v) => onChange({ minify: v })}
      />
      <p className="font-mono text-[10px] text-zinc-500">
        рёбер после LOD: {edgesAfterLod} из {edgesTotal}
      </p>
    </div>
  );
}
