'use client';

// Панель «Галерея»: сетка карточек с статичными превью, сохранение,
// обновление, переименование и удаление элементов. Модальные подтверждения —
// для перезаписи и удаления. В режиме песочницы — бейдж «только локально».
import * as React from 'react';
import {
  AlertTriangle,
  Check,
  FilePlus2,
  HardDrive,
  Loader2,
  Pencil,
  RefreshCw,
  Save,
  Trash2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { cn } from '@/lib/utils';
import type { GalleryListResponse, GalleryMeta } from '@/lib/gallery/types';
import { STYLE_PRESETS } from '@/lib/baker/stylePresets';

interface GalleryPanelProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  list: GalleryListResponse | null;
  loading: boolean;
  boundId: string | null;
  boundName: string | null;
  saving: boolean;
  onLoadItem: (id: string) => void;
  onSaveNew: (name: string | null) => void;
  onSaveChanges: () => void;
  onCreateNew: () => void;
  onRename: (id: string, name: string) => void;
  onDelete: (id: string) => void;
  onRefresh: () => void;
}

function presetLabel(presetId: string | null): string {
  const preset = STYLE_PRESETS.find((p) => p.id === presetId);
  return preset ? preset.name : 'Custom';
}

export function GalleryPanel({
  open,
  onOpenChange,
  list,
  loading,
  boundId,
  boundName,
  saving,
  onLoadItem,
  onSaveNew,
  onSaveChanges,
  onCreateNew,
  onRename,
  onDelete,
  onRefresh,
}: GalleryPanelProps) {
  const [saveName, setSaveName] = React.useState('');
  const [overwriteConfirm, setOverwriteConfirm] = React.useState(false);
  const [deleteTarget, setDeleteTarget] = React.useState<GalleryMeta | null>(null);
  const [renameTarget, setRenameTarget] = React.useState<GalleryMeta | null>(null);
  const [renameValue, setRenameValue] = React.useState('');

  const sandbox = list?.mode === 'sandbox';
  const items = list?.items ?? [];
  const boundItem = items.find((i) => i.id === boundId) ?? null;

  const cardList = (
    <div
      className="grid gap-3 pr-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
      role="list"
      aria-label="элементы галереи"
    >
      {items.map((item) => {
        const bound = item.id === boundId;
        return (
          <div
            key={item.id}
            role="listitem"
            className={cn(
              'group flex flex-col overflow-hidden rounded-lg border bg-zinc-900/80 transition-colors',
              bound
                ? 'border-amber-400/70 ring-1 ring-amber-400/40'
                : 'border-zinc-800 hover:border-zinc-600'
            )}
          >
            <button
              type="button"
              className="relative block w-full cursor-pointer text-left"
              onClick={() => onLoadItem(item.id)}
              title={`Открыть «${item.name}» в конструкторе`}
            >
              <div className="bakery-checker flex aspect-square items-center justify-center overflow-hidden">
                <img
                  src={`/api/gallery/${encodeURIComponent(item.id)}/preview`}
                  alt={`Превью: ${item.name}`}
                  loading="lazy"
                  className="h-full w-full object-contain"
                />
              </div>
              <span className="absolute left-1.5 top-1.5 rounded bg-black/70 px-1.5 py-0.5 font-mono text-[10px] text-amber-300 backdrop-blur">
                {item.badges.dimension}D
              </span>
              {bound ? (
                <span className="absolute right-1.5 top-1.5 rounded bg-amber-400 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-950">
                  открыт
                </span>
              ) : null}
            </button>
            <div className="flex min-h-[5.5rem] flex-1 flex-col gap-1.5 p-2.5">
              <p className="line-clamp-2 text-xs font-medium leading-snug text-zinc-200" title={item.name}>
                {item.name}
              </p>
              <div className="flex flex-wrap gap-1">
                <Badge
                  variant="outline"
                  className="border-zinc-700 px-1.5 py-0 text-[10px] text-zinc-400"
                >
                  {item.badges.shapeTitle}
                </Badge>
                <Badge
                  variant="outline"
                  className="border-zinc-700 px-1.5 py-0 text-[10px] text-zinc-400"
                >
                  {presetLabel(item.badges.stylePreset)}
                </Badge>
                <Badge
                  variant="outline"
                  className="border-zinc-700 px-1.5 py-0 font-mono text-[10px] text-zinc-400"
                >
                  {item.badges.keyframes}f·{item.badges.durationSeconds}s
                </Badge>
              </div>
              <div className="mt-auto flex items-center justify-end gap-1 pt-1 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-6 w-6 p-0 text-zinc-400 hover:text-zinc-100"
                  title="Переименовать элемент"
                  onClick={() => {
                    setRenameTarget(item);
                    setRenameValue(item.name);
                  }}
                >
                  <Pencil className="h-3 w-3" />
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-6 w-6 p-0 text-zinc-400 hover:text-red-400"
                  title="Удалить элемент"
                  onClick={() => setDeleteTarget(item)}
                >
                  <Trash2 className="h-3 w-3" />
                </Button>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="flex max-h-[92vh] w-[min(1180px,96vw)] max-w-none flex-col gap-3 border-zinc-800 bg-zinc-950 p-4 sm:p-5">
          <DialogHeader className="shrink-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <DialogTitle className="flex items-center gap-2 text-base">
                <HardDrive className="h-4 w-4 text-amber-400" aria-hidden />
                Галерея сцен
              </DialogTitle>
              {sandbox ? (
                <Badge
                  variant="outline"
                  title={list?.sandboxNotice}
                  className="cursor-help border-amber-500/40 bg-amber-500/10 text-[10px] text-amber-400"
                >
                  <AlertTriangle className="mr-1 h-3 w-3" aria-hidden />
                  Доступно только при локальном запуске
                </Badge>
              ) : (
                <Badge
                  variant="outline"
                  className="border-emerald-500/40 bg-emerald-500/10 text-[10px] text-emerald-400"
                >
                  <HardDrive className="mr-1 h-3 w-3" aria-hidden />
                  ./gallery/ · файловое хранилище
                </Badge>
              )}
              <span className="font-mono text-[10px] text-zinc-500">
                {items.length} эл.
              </span>
              <Button
                variant="ghost"
                size="sm"
                className="ml-auto h-7 gap-1.5 px-2 text-xs text-zinc-400"
                onClick={onRefresh}
                disabled={loading}
                title="Обновить список галереи"
              >
                {loading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="h-3.5 w-3.5" />
                )}
                Обновить
              </Button>
            </div>
            <DialogDescription className="text-xs text-zinc-500">
              {sandbox
                ? 'Песочница Z.ai блокирует запись на диск: сохранение новых элементов недоступно, 50 стартовых вариаций работают в памяти. При локальном запуске каждый элемент — папка ./gallery/&lt;id&gt;/ c settings.json, baker.py, animation.svg и preview.svg.'
                : 'Каждый элемент — отдельная папка ./gallery/<id>/ c settings.json, baker.py, animation.svg и preview.svg. Клик по карточке применяет все настройки в конструкторе.'}
            </DialogDescription>
          </DialogHeader>

          <div className="flex shrink-0 flex-wrap items-center gap-2 rounded-lg border border-zinc-800 bg-zinc-900/60 p-2.5">
            <Input
              value={saveName}
              onChange={(e) => setSaveName(e.target.value)}
              placeholder="Имя (пусто = автогенерация: 4D Tesseract · Cyber Neon · 24f 12s)"
              className="h-8 w-full max-w-xs border-zinc-700 bg-zinc-900 text-xs"
              maxLength={120}
              aria-label="имя нового элемента галереи"
            />
            <Button
              size="sm"
              className="h-8 gap-1.5 bg-amber-400 text-xs font-semibold text-zinc-950 hover:bg-amber-300"
              onClick={() => onSaveNew(saveName.trim() || null)}
              disabled={saving}
              title={
                sandbox
                  ? 'В песочнице физическое сохранение на диск заблокировано'
                  : 'Создать новый элемент галереи (папка с 4 файлами)'
              }
            >
              {saving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              Сохранить в галерею
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-8 gap-1.5 border-zinc-700 bg-zinc-900/60 text-xs"
              onClick={() => setOverwriteConfirm(true)}
              disabled={!boundItem || saving}
              title={
                boundItem
                  ? `Перезаписать «${boundItem.name}» текущими настройками`
                  : 'Активна, только когда открыт существующий элемент галереи'
              }
            >
              <Check className="h-3.5 w-3.5" />
              Сохранить изменения
              {boundName ? (
                <span className="max-w-32 truncate text-[10px] text-zinc-500">{boundName}</span>
              ) : null}
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="ml-auto h-8 gap-1.5 border-zinc-700 bg-zinc-900/60 text-xs"
              onClick={onCreateNew}
              title="Сбросить настройки в дефолт (opacity=1, glow=off) и отвязать элемент галереи"
            >
              <FilePlus2 className="h-3.5 w-3.5" />
              Создать новый (Reset)
            </Button>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto pr-1">
            {loading && items.length === 0 ? (
              <div className="flex h-40 items-center justify-center text-sm text-zinc-500">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Загрузка галереи…
              </div>
            ) : items.length === 0 ? (
              <div className="flex h-40 items-center justify-center rounded-lg border border-dashed border-zinc-800 text-sm text-zinc-500">
                Галерея пуста
              </div>
            ) : (
              cardList
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Подтверждение перезаписи */}
      <AlertDialog open={overwriteConfirm} onOpenChange={setOverwriteConfirm}>
        <AlertDialogContent className="border-zinc-800 bg-zinc-950">
          <AlertDialogHeader>
            <AlertDialogTitle>Перезаписать элемент галереи?</AlertDialogTitle>
            <AlertDialogDescription>
              Текущие настройки конструктора заменят содержимое элемента
              «{boundItem?.name ?? boundName}» (settings.json, baker.py, preview.svg и
              animation.svg будут перезаписаны). Действие нельзя отменить.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="border-zinc-700 bg-zinc-900 text-xs">
              Отмена
            </AlertDialogCancel>
            <AlertDialogAction
              className="bg-amber-400 text-xs font-semibold text-zinc-950 hover:bg-amber-300"
              onClick={() => onSaveChanges()}
            >
              Перезаписать
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Подтверждение удаления */}
      <AlertDialog open={!!deleteTarget} onOpenChange={(v) => !v && setDeleteTarget(null)}>
        <AlertDialogContent className="border-zinc-800 bg-zinc-950">
          <AlertDialogHeader>
            <AlertDialogTitle>Удалить элемент галереи?</AlertDialogTitle>
            <AlertDialogDescription>
              Элемент «{deleteTarget?.name}» и его папка на диске будут удалены
              безвозвратно (settings.json, baker.py, animation.svg, preview.svg).
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="border-zinc-700 bg-zinc-900 text-xs">
              Отмена
            </AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-600 text-xs font-semibold text-white hover:bg-red-500"
              onClick={() => {
                if (deleteTarget) onDelete(deleteTarget.id);
                setDeleteTarget(null);
              }}
            >
              Удалить
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Переименование */}
      <Dialog open={!!renameTarget} onOpenChange={(v) => !v && setRenameTarget(null)}>
        <DialogContent className="max-w-sm border-zinc-800 bg-zinc-950">
          <DialogHeader>
            <DialogTitle className="text-sm">Переименовать элемент</DialogTitle>
            <DialogDescription className="text-xs">
              Имя обновляется в settings.json и в списке галереи.
            </DialogDescription>
          </DialogHeader>
          <Input
            value={renameValue}
            onChange={(e) => setRenameValue(e.target.value)}
            maxLength={120}
            className="h-8 border-zinc-700 bg-zinc-900 text-xs"
            aria-label="новое имя элемента"
            autoFocus
          />
          <div className="flex justify-end gap-2">
            <Button
              variant="outline"
              size="sm"
              className="h-8 border-zinc-700 bg-zinc-900/60 text-xs"
              onClick={() => setRenameTarget(null)}
            >
              Отмена
            </Button>
            <Button
              size="sm"
              className="h-8 bg-amber-400 text-xs font-semibold text-zinc-950 hover:bg-amber-300"
              disabled={!renameValue.trim()}
              onClick={() => {
                if (renameTarget && renameValue.trim()) {
                  onRename(renameTarget.id, renameValue.trim());
                }
                setRenameTarget(null);
              }}
            >
              Переименовать
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
