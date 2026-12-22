'use client';

// Секция аккордеона с тултипом: подсказка показывается и при наведении
// на весь заголовок, и на отдельную иконку i.
import { Info } from 'lucide-react';
import { AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

export function SectionItem({
  id,
  title,
  tip,
  tone = 'zinc',
  forceMount = false,
  children,
}: {
  id: string;
  title: string;
  tip: string;
  tone?: 'zinc' | 'amber' | 'cyan' | 'violet' | 'emerald' | 'orange' | 'sky' | 'blue' | 'fuchsia';
  forceMount?: boolean;
  children: React.ReactNode;
}) {
  const tones = {
    zinc: 'border-zinc-800/60 bg-transparent text-zinc-400',
    amber: 'border-amber-500/25 bg-amber-500/[0.035] text-amber-200/80',
    cyan: 'border-cyan-500/25 bg-cyan-500/[0.035] text-cyan-200/80',
    violet: 'border-violet-500/25 bg-violet-500/[0.035] text-violet-200/80',
    emerald: 'border-emerald-500/25 bg-emerald-500/[0.035] text-emerald-200/80',
    orange: 'border-orange-500/25 bg-orange-500/[0.035] text-orange-200/80',
    sky: 'border-sky-500/25 bg-sky-500/[0.035] text-sky-200/80',
    blue: 'border-blue-500/25 bg-blue-500/[0.035] text-blue-200/80',
    fuchsia: 'border-fuchsia-500/25 bg-fuchsia-500/[0.035] text-fuchsia-200/80',
  };
  return (
    <AccordionItem id={id} value={id} className={`border-b border-l-2 last:border-b-0 ${tones[tone]}`}>
      <Tooltip delayDuration={250}>
        <TooltipTrigger asChild>
          <AccordionTrigger className={`py-2.5 text-xs font-semibold uppercase tracking-wide transition-colors hover:text-zinc-100 hover:no-underline [&>svg]:h-3.5 [&>svg]:w-3.5 [&>svg]:text-zinc-500 ${tones[tone].split(' ').at(-1)}`}>
            <span className="flex items-center gap-1.5">
              {title}
              <Info className="h-3 w-3 text-zinc-600" aria-hidden />
            </span>
          </AccordionTrigger>
        </TooltipTrigger>
        <TooltipContent
          side="right"
          className="max-w-[280px] text-left font-normal leading-relaxed shadow-xl"
        >
          {tip}
        </TooltipContent>
      </Tooltip>
      <AccordionContent
        forceMount={forceMount ? true : undefined}
        className="pb-3 text-xs"
        containerClassName={forceMount ? 'data-[state=closed]:hidden' : undefined}
      >
        {children}
      </AccordionContent>
    </AccordionItem>
  );
}
