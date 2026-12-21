'use client';

// Строчка навигации по шагам в шапке: компактные пилюли.
// Клик открывает и подсвечивает соответствующую секцию в боковой панели.
import { cn } from '@/lib/utils';

export interface StepDef {
  id: string;
  label: string;
  sidebar: 'left' | 'right';
  sectionIds: string[];
  color: string;
}

export const STEPS: StepDef[] = [
  { id: 'shape', label: 'Фигура', sidebar: 'left', sectionIds: ['section-shape'], color: 'amber' },
  { id: 'rotation', label: 'Вращение/Проекция', sidebar: 'left', sectionIds: ['section-rotation'], color: 'cyan' },
  { id: 'style', label: 'Стиль', sidebar: 'right', sectionIds: ['section-style'], color: 'violet' },
  {
    id: 'animation',
    label: 'Анимация/Оптимизация',
    sidebar: 'right',
    sectionIds: ['section-animation', 'section-optimization'],
    color: 'emerald',
  },
  { id: 'baking', label: 'Бейкинг', sidebar: 'right', sectionIds: ['section-baking'], color: 'orange' },
  { id: 'ai-chat', label: 'Чат', sidebar: 'left', sectionIds: ['section-needle'], color: 'sky' },
  { id: 'ai-tools', label: 'Команды', sidebar: 'left', sectionIds: ['section-needle'], color: 'blue' },
  { id: 'ai-pipelines', label: 'Пайплайны', sidebar: 'right', sectionIds: ['section-pipelines'], color: 'fuchsia' },
];

const colors: Record<string, { idle: string; active: string }> = {
  amber: { idle: 'border-amber-900/60 bg-amber-950/20 text-amber-300/70 hover:border-amber-500/60 hover:text-amber-200', active: 'border-amber-400 bg-amber-400/25 text-amber-100 shadow-[0_0_12px_rgba(251,191,36,0.3)]' },
  cyan: { idle: 'border-cyan-900/60 bg-cyan-950/20 text-cyan-300/70 hover:border-cyan-500/60 hover:text-cyan-200', active: 'border-cyan-400 bg-cyan-400/25 text-cyan-100 shadow-[0_0_12px_rgba(34,211,238,0.3)]' },
  violet: { idle: 'border-violet-900/60 bg-violet-950/20 text-violet-300/70 hover:border-violet-500/60 hover:text-violet-200', active: 'border-violet-400 bg-violet-400/25 text-violet-100 shadow-[0_0_12px_rgba(167,139,250,0.3)]' },
  emerald: { idle: 'border-emerald-900/60 bg-emerald-950/20 text-emerald-300/70 hover:border-emerald-500/60 hover:text-emerald-200', active: 'border-emerald-400 bg-emerald-400/25 text-emerald-100 shadow-[0_0_12px_rgba(52,211,153,0.3)]' },
  orange: { idle: 'border-orange-900/60 bg-orange-950/20 text-orange-300/70 hover:border-orange-500/60 hover:text-orange-200', active: 'border-orange-400 bg-orange-400/25 text-orange-100 shadow-[0_0_12px_rgba(251,146,60,0.3)]' },
  sky: { idle: 'border-sky-900/60 bg-sky-950/20 text-sky-300/70 hover:border-sky-500/60 hover:text-sky-200', active: 'border-sky-400 bg-sky-400/25 text-sky-100 shadow-[0_0_12px_rgba(56,189,248,0.3)]' },
  blue: { idle: 'border-blue-900/60 bg-blue-950/20 text-blue-300/70 hover:border-blue-500/60 hover:text-blue-200', active: 'border-blue-400 bg-blue-400/25 text-blue-100 shadow-[0_0_12px_rgba(96,165,250,0.3)]' },
  fuchsia: { idle: 'border-fuchsia-900/60 bg-fuchsia-950/20 text-fuchsia-300/70 hover:border-fuchsia-500/60 hover:text-fuchsia-200', active: 'border-fuchsia-400 bg-fuchsia-400/25 text-fuchsia-100 shadow-[0_0_12px_rgba(232,121,249,0.3)]' },
};

export function StepNav({
  active,
  onSelect,
}: {
  active: string;
  onSelect: (step: StepDef) => void;
}) {
  return (
    <nav className="flex flex-wrap items-center justify-center gap-1" aria-label="шаги конструктора">
      {STEPS.map((step, i) => (
        <button
          key={step.id}
          type="button"
          onClick={() => onSelect(step)}
          aria-current={active === step.id}
          className={cn(
            'rounded-full border px-2.5 py-1 text-[11px] font-medium whitespace-nowrap transition-colors',
            active === step.id
              ? colors[step.color].active
              : colors[step.color].idle
          )}
        >
          <span className="mr-1 font-mono text-zinc-500">{i + 1}</span>
          {step.label}
        </button>
      ))}
    </nav>
  );
}
