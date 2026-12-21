'use client';

// Small form primitives for the bakery panels, built on shadcn/ui.
import * as React from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Slider } from '@/components/ui/slider';
import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/utils';
import { InfoTip } from './InfoTip';

export function LabelRow({
  label,
  tip,
  className,
}: {
  label: string;
  tip?: string;
  className?: string;
}) {
  return (
    <div className={cn('flex items-center gap-1', className)}>
      <span className="text-xs font-medium text-zinc-300">{label}</span>
      {tip ? <InfoTip text={tip} /> : null}
    </div>
  );
}

export function TipSwitchRow({
  label,
  tip,
  checked,
  onChange,
  disabled,
}: {
  label: string;
  tip?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <div className={cn('flex items-center justify-between gap-3 py-1.5', disabled && 'opacity-50')}>
      <div className="flex min-w-0 items-center gap-1">
        <span className="truncate text-xs font-medium text-zinc-300">{label}</span>
        {tip ? <InfoTip text={tip} /> : null}
      </div>
      <Switch checked={checked} onCheckedChange={onChange} disabled={disabled} />
    </div>
  );
}

export function Field({
  label,
  hint,
  children,
  className,
  htmlFor,
}: {
  label: string;
  hint?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  htmlFor?: string;
}) {
  return (
    <div className={cn('space-y-1.5', className)}>
      <Label htmlFor={htmlFor} className="text-xs font-medium text-zinc-300">
        {label}
      </Label>
      {children}
      {hint ? <p className="text-[11px] leading-snug text-zinc-500">{hint}</p> : null}
    </div>
  );
}

export function NumberInput({
  value,
  onChange,
  min,
  max,
  step,
  id,
  className,
  disabled,
}: {
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  step?: number;
  id?: string;
  className?: string;
  disabled?: boolean;
}) {
  return (
    <Input
      id={id}
      type="number"
      inputMode="decimal"
      value={Number.isFinite(value) ? value : ''}
      min={min}
      max={max}
      step={step}
      disabled={disabled}
      onChange={(e) => {
        const v = parseFloat(e.target.value);
        if (!Number.isNaN(v)) onChange(v);
        else if (e.target.value === '') onChange(min ?? 0);
      }}
      className={cn('h-8 bg-zinc-900 border-zinc-700 text-sm', className)}
    />
  );
}

export function TextInput({
  value,
  onChange,
  placeholder,
  id,
  className,
  maxLength,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  id?: string;
  className?: string;
  maxLength?: number;
}) {
  return (
    <Input
      id={id}
      type="text"
      value={value}
      placeholder={placeholder}
      maxLength={maxLength}
      onChange={(e) => onChange(e.target.value)}
      className={cn('h-8 bg-zinc-900 border-zinc-700 text-sm', className)}
    />
  );
}

export function ColorInput({
  value,
  onChange,
  id,
  disabled,
}: {
  value: string;
  onChange: (v: string) => void;
  id?: string;
  disabled?: boolean;
}) {
  return (
    <div className="flex items-center gap-2">
      <input
        id={id}
        type="color"
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value.toUpperCase())}
        className="h-8 w-10 shrink-0 cursor-pointer rounded border border-zinc-700 bg-zinc-900 p-0.5 disabled:opacity-40"
        aria-label="цвет"
      />
      <Input
        type="text"
        value={value}
        disabled={disabled}
        onChange={(e) => {
          const v = e.target.value;
          if (/^#[0-9a-fA-F]{0,6}$/.test(v)) onChange(v.toUpperCase());
        }}
        className="h-8 w-24 font-mono text-xs bg-zinc-900 border-zinc-700"
      />
    </div>
  );
}

export function SliderRow({
  label,
  value,
  onChange,
  min,
  max,
  step,
  format,
  disabled,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  min: number;
  max: number;
  step: number;
  format?: (v: number) => string;
  disabled?: boolean;
}) {
  return (
    <div className={cn('space-y-1.5', disabled && 'opacity-50')}>
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-zinc-300">{label}</span>
        <span className="font-mono text-xs text-zinc-400">
          {format ? format(value) : value}
        </span>
      </div>
      <Slider
        value={[value]}
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        onValueChange={(vals) => onChange(vals[0])}
        className="py-1"
      />
    </div>
  );
}

export function SwitchRow({
  label,
  checked,
  onChange,
  hint,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  hint?: string;
}) {
  return (
    <div className="flex items-center justify-between gap-3 py-0.5">
      <div className="min-w-0">
        <span className="text-xs font-medium text-zinc-300">{label}</span>
        {hint ? <p className="text-[11px] leading-snug text-zinc-500">{hint}</p> : null}
      </div>
      <Switch checked={checked} onCheckedChange={onChange} />
    </div>
  );
}

export function Chip({
  active,
  onClick,
  children,
  title,
  className,
}: {
  active?: boolean;
  onClick: () => void;
  children: React.ReactNode;
  title?: string;
  className?: string;
}) {
  return (
    <button
      type="button"
      title={title}
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        'rounded-md px-2.5 py-1 text-xs font-medium transition-colors border',
        active
          ? 'bg-amber-400 text-zinc-950 border-amber-400'
          : 'bg-zinc-800/70 text-zinc-400 border-zinc-700 hover:border-zinc-500 hover:text-zinc-200',
        className
      )}
    >
      {children}
    </button>
  );
}
