'use client';

// Маленькая иконка-подсказка: lucide Info в shadcn Tooltip.
// Весь длинный объяснительный текст живёт здесь, а не в потоке интерфейса.
import { Info } from 'lucide-react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

export function InfoTip({ text, className }: { text: string; className?: string }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-label="подсказка"
          className={cn(
            'inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-sm text-zinc-500 transition-colors hover:text-zinc-200 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-zinc-400',
            className
          )}
          onClick={(e) => e.preventDefault()}
        >
          <Info className="h-3 w-3" aria-hidden />
        </button>
      </TooltipTrigger>
      <TooltipContent
        side="top"
        className="max-w-[280px] text-left font-normal leading-relaxed shadow-xl"
      >
        {text}
      </TooltipContent>
    </Tooltip>
  );
}
