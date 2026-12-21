'use client';

// Секция «Анимация»: тайминги SMIL и множитель скорости живого превью.
import { type TimingConfig } from '@/lib/baker/config';
import { NumberField } from './NumberField';
import { Chip, LabelRow } from './fields';

const EASINGS: { value: 'linear' | 'smooth'; label: string; tip: string }[] = [
  {
    value: 'linear',
    label: 'linear',
    tip: 'keySplines 0 0 1 1 — постоянная угловая скорость, как в исходном рендерере.',
  },
  {
    value: 'smooth',
    label: 'smooth',
    tip: 'keySplines .5 0 .5 1 — мягкий разгон/торможение между кадрами, как в референс-примере mmss.',
  },
];

interface AnimationSectionProps {
  timing: TimingConfig;
  onChange: (patch: Partial<TimingConfig>) => void;
}

export function AnimationSection({ timing, onChange }: AnimationSectionProps) {
  const revolution = timing.durationSeconds / timing.speedMultiplier;

  return (
    <div className="space-y-3 px-3">
      <NumberField
        label="Множитель скорости"
        value={timing.speedMultiplier}
        onChange={(v) => onChange({ speedMultiplier: v })}
        min={0.05}
        max={8}
        step={0.05}
        precision={2}
        tip="Влияет только на живое превью: 1 = скорость запечённой анимации. На выходной SVG не влияет."
      />
      <NumberField
        label="Длительность цикла"
        unit="с"
        value={timing.durationSeconds}
        onChange={(v) => onChange({ durationSeconds: v })}
        min={1}
        max={180}
        step={0.5}
        precision={1}
        tip="Полный оборот 2π в запечённом SMIL: begin=0s, dur, repeatCount=indefinite."
      />
      <NumberField
        label="Ключевые кадры"
        value={timing.keyframes}
        onChange={(v) => onChange({ keyframes: Math.round(v) })}
        min={4}
        max={48}
        step={1}
        tip="Сколько сэмплов по 2π берёт бейкер; 24 = плавная петля, каждый кадр ~+4% размера файла. В SVG K+1 значений: последний замыкает петлю."
      />
      <div className="space-y-1.5">
        <LabelRow
          label="Интерполяция"
          tip="Сглаживание сегментов между кадрами через calcMode=spline и keySplines у каждого <animate>."
        />
        <div className="flex flex-wrap gap-1">
          {EASINGS.map((e) => (
            <Chip
              key={e.value}
              active={timing.easing === e.value}
              onClick={() => onChange({ easing: e.value })}
              title={e.tip}
            >
              {e.label}
            </Chip>
          ))}
        </div>
      </div>
      <p className="font-mono text-[10px] text-zinc-500">
        Превью: полный оборот за {revolution.toFixed(1)} с
      </p>
    </div>
  );
}
