'use client';

// Точное числовое поле: label + input + слайдер под ним.
// Клавиатура: стрелки ±step, Shift ×10, Alt ×0.1; Enter/blur коммитит,
// Escape откатывает.
//
// ЗАЩИТА ОТ СЛУЧАЙНОГО СКРОЛЛА: колесо мыши НЕ меняет значение, пока
// курсор просто проезжает над полем/слайдером (панели скроллятся свободно).
// Изменение значения колесом/перетаскиванием доступно только через
// компактную ручку захвата ⇅ рядом с инпутом — и пока фокус зажат
// внутри самого инпута (см. микс `wheelBadge` и `onWheel` логику).
import * as React from 'react';
import { Input } from '@/components/ui/input';
import { Slider } from '@/components/ui/slider';
import { cn } from '@/lib/utils';
import { InfoTip } from './InfoTip';

const SLIDER_CLASS =
  '[&_[data-slot=slider-track]]:h-1 [&_[data-slot=slider-track]]:bg-zinc-800 [&_[data-slot=slider-range]]:bg-zinc-500 [&_[data-slot=slider-thumb]]:size-2.5 [&_[data-slot=slider-thumb]]:border-zinc-400 [&_[data-slot=slider-thumb]]:bg-zinc-300 [&_[data-slot=slider-thumb]]:shadow-none';

function stepDecimals(step: number): number {
  const s = String(step);
  if (s.includes('e-')) return Number(s.split('e-')[1]);
  const dot = s.indexOf('.');
  return dot === -1 ? 0 : s.length - dot - 1;
}

interface NumberFieldProps {
  value: number;
  onChange: (v: number) => void;
  min: number;
  max: number;
  step?: number;
  /** Знаков после запятой в отображении (по умолчанию — из step). */
  precision?: number;
  label: string;
  tip?: string;
  unit?: string;
  disabled?: boolean;
  /** Горизонтальный вариант: label + input + слайдер в одну строку. */
  compact?: boolean;
  className?: string;
}

/** Микро-ручка захвата скролла: ⇅. Колесо и вертикальный drag меняют значение. */
function WheelHandle({
  disabled,
  onWheelDelta,
  onDragDelta,
  title,
}: {
  disabled?: boolean;
  /** deltaY>0 (вниз) => dir -1, deltaY<0 (вверх) => +1; mult из модификаторов. */
  onWheelDelta: (dir: number, mult: number) => void;
  /** Пиксели перетаскивания (вверх отрицательные) => шаги. */
  onDragDelta: (px: number, mult: number) => void;
  title: string;
}) {
  const badgeRef = React.useRef<HTMLSpanElement>(null);

  // --- колесо строго над ручкой (non-passive + preventDefault) ---
  React.useEffect(() => {
    const el = badgeRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (disabled) return;
      e.preventDefault();
      e.stopPropagation();
      const mult = e.shiftKey ? 10 : e.altKey ? 0.1 : 1;
      onWheelDelta(e.deltaY < 0 ? 1 : -1, mult);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [disabled, onWheelDelta]);

  // --- перетаскивание ручки по вертикали ---
  React.useEffect(() => {
    const el = badgeRef.current;
    if (!el) return;
    let dragging = false;
    let lastY = 0;
    let mult = 1;
    const onPointerDown = (e: PointerEvent) => {
      if (disabled || e.button !== 0) return;
      dragging = true;
      lastY = e.clientY;
      mult = e.shiftKey ? 10 : e.altKey ? 0.1 : 1;
      el.setPointerCapture(e.pointerId);
      el.dataset.dragging = '1';
      e.preventDefault();
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!dragging) return;
      const dy = lastY - e.clientY; // вверх => положительные шаги
      lastY = e.clientY;
      if (dy !== 0) onDragDelta(dy, mult);
    };
    const onPointerUp = (e: PointerEvent) => {
      if (!dragging) return;
      dragging = false;
      delete el.dataset.dragging;
      try {
        el.releasePointerCapture(e.pointerId);
      } catch {
        // pointer уже освобождён — не критично
      }
    };
    el.addEventListener('pointerdown', onPointerDown);
    el.addEventListener('pointermove', onPointerMove);
    el.addEventListener('pointerup', onPointerUp);
    el.addEventListener('pointercancel', onPointerUp);
    return () => {
      el.removeEventListener('pointerdown', onPointerDown);
      el.removeEventListener('pointermove', onPointerMove);
      el.removeEventListener('pointerup', onPointerUp);
      el.removeEventListener('pointercancel', onPointerUp);
    };
  }, [disabled, onDragDelta]);

  const onHandleKeyDown = (e: React.KeyboardEvent<HTMLSpanElement>) => {
    const mult = e.shiftKey ? 10 : e.altKey ? 0.1 : 1;
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      onWheelDelta(1, mult);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      onWheelDelta(-1, mult);
    }
  };

  return (
    <span
      ref={badgeRef}
      aria-label="ручка изменения значения колесом или перетаскиванием"
      tabIndex={disabled ? -1 : 0}
      title={title}
      onKeyDown={onHandleKeyDown}
      className={cn(
        'inline-flex h-7 w-5 shrink-0 cursor-ns-resize select-none items-center justify-center rounded border border-zinc-700 bg-zinc-800/80 font-mono text-[10px] leading-none text-zinc-400 transition-colors',
        'hover:border-amber-400/60 hover:text-amber-300 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-amber-400/60',
        'data-[dragging=1]:border-amber-400 data-[dragging=1]:bg-amber-400/20 data-[dragging=1]:text-amber-300',
        disabled && 'pointer-events-none opacity-40'
      )}
    >
      ⇅
    </span>
  );
}

export function NumberField({
  value,
  onChange,
  min,
  max,
  step = 1,
  precision,
  label,
  tip,
  unit,
  disabled,
  compact,
  className,
}: NumberFieldProps) {
  const dp = precision ?? stepDecimals(step);
  const [draft, setDraft] = React.useState<string | null>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);

  const quantize = React.useCallback(
    (v: number) => {
      const clamped = Math.min(max, Math.max(min, v));
      return Number(clamped.toFixed(dp));
    },
    [min, max, dp]
  );

  const commitValue = React.useCallback(
    (raw: number) => {
      const q = quantize(raw);
      if (q !== value) onChange(q);
    },
    [quantize, value, onChange]
  );

  const bumpRef = React.useRef<(dir: number, mult: number) => void>(() => {});
  React.useEffect(() => {
    bumpRef.current = (dir, mult) => {
      commitValue(value + step * dir * mult);
    };
  }, [commitValue, value, step]);

  // Колесо меняет значение ТОЛЬКО пока фокус зажат внутри инпута.
  // Обычный проезд курсора над полем не перехватывает скролл панели.
  React.useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (disabled) return;
      if (document.activeElement !== el) return; // не в фокусе — скролл свободен
      e.preventDefault();
      const mult = e.shiftKey ? 10 : e.altKey ? 0.1 : 1;
      bumpRef.current(e.deltaY < 0 ? 1 : -1, mult);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [disabled]);

  const commitDraft = () => {
    if (draft === null) return;
    const parsed = parseFloat(draft.replace(',', '.'));
    if (Number.isFinite(parsed)) commitValue(parsed);
    setDraft(null);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    const mult = e.shiftKey ? 10 : e.altKey ? 0.1 : 1;
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!disabled) bumpRef.current(1, mult);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!disabled) bumpRef.current(-1, mult);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      commitDraft();
    } else if (e.key === 'Escape') {
      setDraft(null);
    }
  };

  const display = draft ?? value.toFixed(dp);

  const handleTip =
    'Ручка значения: колесо мыши или перетаскивание вверх/вниз меняет число. Shift ×10, Alt ×0.1. Обычный скролл панели больше не задевает поле.';

  const handle = (
    <WheelHandle
      disabled={disabled}
      title={handleTip}
      onWheelDelta={(dir, mult) => bumpRef.current(dir, mult)}
      onDragDelta={(px, mult) => {
        // ~6px перетаскивания = один шаг
        const units = px / 6;
        const whole = Math.trunc(units);
        if (whole !== 0) bumpRef.current(Math.sign(whole), Math.abs(units) * mult);
      }}
    />
  );

  const input = (
    <Input
      ref={inputRef}
      type="text"
      inputMode="decimal"
      value={display}
      disabled={disabled}
      onFocus={(e) => e.target.select()}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commitDraft}
      onKeyDown={onKeyDown}
      aria-label={label}
      className={cn(
        'h-8 border-zinc-700 bg-zinc-900 px-2 font-mono text-sm tabular-nums text-zinc-100',
        compact && 'h-7 w-16 shrink-0 px-1.5 text-xs'
      )}
    />
  );

  const slider = (
    <Slider
      value={[Math.min(max, Math.max(min, value))]}
      min={min}
      max={max}
      step={step}
      disabled={disabled}
      onValueChange={(v) => commitValue(v[0])}
      className={cn(SLIDER_CLASS, compact ? 'min-w-0 flex-1' : '-mt-1')}
    />
  );

  const labelRow = (
    <div className="flex shrink-0 items-center gap-1">
      <span className={cn('text-xs', compact ? 'text-zinc-400' : 'font-medium text-zinc-300')}>
        {label}
      </span>
      {tip ? <InfoTip text={tip} /> : null}
      {unit && !compact ? (
        <span className="ml-auto font-mono text-[10px] text-zinc-500">{unit}</span>
      ) : null}
    </div>
  );

  if (compact) {
    return (
      <div className={cn('flex items-center gap-1.5', disabled && 'opacity-50', className)}>
        {labelRow}
        {input}
        {handle}
        {slider}
      </div>
    );
  }

  return (
    <div className={cn('space-y-1', disabled && 'opacity-50', className)}>
      {labelRow}
      <div className="flex items-center gap-1.5">
        {input}
        {handle}
      </div>
      {slider}
    </div>
  );
}
