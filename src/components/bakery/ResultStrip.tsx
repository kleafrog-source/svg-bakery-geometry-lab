'use client';

// Компактная полоса результата под вьюпортом: чипы отчёта бейкера
// и инлайн-запечённый SMIL-SVG (анимируется прямо в DOM).
import * as React from 'react';
import { AlertTriangle, CheckCircle2, Download, FileCode2, XCircle } from 'lucide-react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import type { BakeResponse } from '@/lib/baker/api';
import type { BakeConfig } from '@/lib/baker/config';
import { formatBytes } from './format';
import { cn } from '@/lib/utils';

function downloadText(filename: string, text: string, mime: string) {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

const chipClass = 'rounded border px-1.5 py-0.5 font-mono text-[10px] leading-4';

export function ResultStrip({ result, config }: { result: BakeResponse | null; config: BakeConfig }) {
  if (!result) {
    return (
      <div className="rounded-lg border border-dashed border-zinc-800 bg-zinc-900/30 px-4 py-2.5 text-center text-xs text-zinc-600">
        Результат выпечки появится здесь: отчёт проверки и запечённый SMIL-SVG.
      </div>
    );
  }

  const base = config.filename.replace(/\.svg$/, '');
  const { report, svg, staticSvg } = result;

  if (!result.executed || !report || !svg) {
    return (
      <div className="flex items-start gap-2 rounded-lg border border-zinc-800 bg-zinc-900/40 px-3 py-2 text-xs">
        <FileCode2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-zinc-400" />
        <div className="min-w-0 flex-1">
          <p className="text-zinc-300">Python-скрипт сгенерирован, SVG не испечён.</p>
          {result.execution?.error ? (
            <p className="mt-0.5 leading-snug text-amber-400/90">{result.execution.error}</p>
          ) : null}
        </div>
        <button
          type="button"
          title={`Скачать ${base}.py`}
          aria-label={`Скачать ${base}.py`}
          onClick={() => downloadText(`${base}.py`, result.pythonSource, 'text/x-python')}
          className="shrink-0 rounded-md border border-zinc-700 p-1 text-zinc-400 transition-colors hover:text-zinc-100"
        >
          <Download className="h-3.5 w-3.5" />
        </button>
      </div>
    );
  }

  const chordPct = (
    (report.max_chord_error_px / Math.min(config.icon.width, config.icon.height)) *
    100
  ).toFixed(2);

  return (
    <div className="space-y-2 rounded-lg border border-zinc-800 bg-zinc-900/40 p-2.5">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className={cn(chipClass, 'border-zinc-700 bg-zinc-900 text-zinc-300')}>
          {report.frames} кадров · K={report.keyframes}
        </span>
        <span className={cn(chipClass, 'border-zinc-700 bg-zinc-900 text-zinc-300')}>
          {formatBytes(report.svg_bytes)}
        </span>
        {report.topology_ok ? (
          <span
            className={cn(chipClass, 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300')}
            title="Пути SVG замкнуты и корректны"
          >
            <CheckCircle2 className="mr-1 inline h-3 w-3" />
            топология
          </span>
        ) : (
          <span className={cn(chipClass, 'border-red-500/40 bg-red-500/10 text-red-300')}>
            <XCircle className="mr-1 inline h-3 w-3" />
            топология
          </span>
        )}
        {report.loop_ok ? (
          <span
            className={cn(chipClass, 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300')}
            title="Последний кадр совпадает с первым — петля без скачка"
          >
            <CheckCircle2 className="mr-1 inline h-3 w-3" />
            петля
          </span>
        ) : (
          <span className={cn(chipClass, 'border-red-500/40 bg-red-500/10 text-red-300')}>
            <XCircle className="mr-1 inline h-3 w-3" />
            петля
          </span>
        )}
        <span className={cn(chipClass, 'border-zinc-700 bg-zinc-900 text-zinc-400')}>
          хорда ≤ {report.max_chord_error_px.toFixed(1)}px ({chordPct}%)
        </span>
        {report.warnings.length > 0 ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <span
                className={cn(
                  chipClass,
                  'cursor-help border-amber-500/40 bg-amber-500/10 text-amber-300'
                )}
              >
                <AlertTriangle className="mr-1 inline h-3 w-3" />
                предупреждений: {report.warnings.length}
              </span>
            </TooltipTrigger>
            <TooltipContent
              side="top"
              className="max-w-[340px] text-left font-normal leading-relaxed"
            >
              <ul className="list-disc space-y-1 pl-3">
                {report.warnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </TooltipContent>
          </Tooltip>
        ) : (
          <span className={cn(chipClass, 'border-zinc-700 bg-zinc-900 text-zinc-500')}>
            без предупреждений
          </span>
        )}
        {staticSvg ? (
          <button
            type="button"
            onClick={() => downloadText(`${base}-static.svg`, staticSvg, 'image/svg+xml')}
            title={`Скачать ${base}-static.svg`}
            className={cn(chipClass, 'border-zinc-700 bg-zinc-900 text-zinc-300 hover:border-zinc-500')}
          >
            <Download className="mr-1 inline h-3 w-3" />
            -static.svg
          </button>
        ) : null}
      </div>

      <div
        className={cn(
          'flex max-h-44 items-center justify-center overflow-hidden rounded border border-zinc-800 p-1.5',
          config.style.background.mode === 'transparent' ? 'bakery-checker' : 'bg-zinc-950'
        )}
      >
        <div
          className="flex items-center justify-center [&>svg]:h-auto [&>svg]:max-h-40 [&>svg]:max-w-full [&>svg]:w-auto"
          dangerouslySetInnerHTML={{ __html: svg }}
        />
      </div>
    </div>
  );
}
