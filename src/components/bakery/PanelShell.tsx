'use client';

// Оболочка боковой панели: заголовок, кнопка сворачивания (desktop),
// внутренний вертикальный скролл. На мобильных панель всегда развёрнута.
import { PanelLeftClose, PanelLeftOpen, PanelRightClose, PanelRightOpen } from 'lucide-react';
import { cn } from '@/lib/utils';

interface PanelShellProps {
  title: string;
  side: 'left' | 'right';
  collapsed: boolean;
  onToggleCollapsed: (collapsed: boolean) => void;
  children: React.ReactNode;
}

export function PanelShell({ title, side, collapsed, onToggleCollapsed, children }: PanelShellProps) {
  const CollapseIcon = side === 'left' ? PanelLeftClose : PanelRightClose;
  const ExpandIcon = side === 'left' ? PanelLeftOpen : PanelRightOpen;
  return (
    <>
      <div
        className={cn(
          'flex h-full min-h-0 flex-col bg-zinc-900/60',
          side === 'left'
            ? 'border-b border-zinc-800/80 lg:border-b-0 lg:border-r'
            : 'border-b border-zinc-800/80 lg:border-b-0 lg:border-l',
          collapsed && 'lg:hidden'
        )}
      >
        <div className="flex h-10 shrink-0 items-center justify-between gap-2 border-b border-zinc-800/80 px-3">
          <span className="truncate text-xs font-semibold uppercase tracking-widest text-zinc-400">
            {title}
          </span>
          <button
            type="button"
            onClick={() => onToggleCollapsed(true)}
            title="Свернуть панель"
            aria-label="Свернуть панель"
            className="hidden text-zinc-500 transition-colors hover:text-zinc-200 lg:inline-flex"
          >
            <CollapseIcon className="h-4 w-4" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
      </div>
      {collapsed ? (
        <div
          className={cn(
            'hidden h-full w-12 flex-col items-center gap-3 py-3 lg:flex',
            side === 'left' ? 'border-zinc-800/80 lg:border-r' : 'border-zinc-800/80 lg:border-l'
          )}
        >
          <button
            type="button"
            onClick={() => onToggleCollapsed(false)}
            title="Развернуть панель"
            aria-label="Развернуть панель"
            className="text-zinc-500 transition-colors hover:text-zinc-200"
          >
            <ExpandIcon className="h-4 w-4" />
          </button>
          <span className="rotate-180 text-[10px] font-semibold uppercase tracking-widest text-zinc-500 [writing-mode:vertical-rl]">
            {title}
          </span>
        </div>
      ) : null}
    </>
  );
}
