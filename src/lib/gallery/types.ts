// Контракты локальной Галереи SVG Bakery: типы, общие для API-роутов,
// MCP-инструментов и UI.
import type { BakeConfig } from '@/lib/baker/config';

export interface GalleryBadges {
  /** Эффективная размерность фигуры (1..10). */
  dimension: number;
  /** Человекочитаемое имя фигуры для этой размерности. */
  shapeTitle: string;
  /** id применённого пресета стиля (или null, если стиль кастомный). */
  stylePreset: string | null;
  /** Количество ключевых кадров K (в SVG — K+1 кадров). */
  keyframes: number;
  /** Длительность цикла, сек. */
  durationSeconds: number;
}

export interface GalleryMeta {
  /** Стабильный id элемента (равен имени папки на диске). */
  id: string;
  /** Отображаемое имя (автогенерируется, если поле имени было пустым). */
  name: string;
  badges: GalleryBadges;
  createdAt: string;
  updatedAt: string;
  /** Number of persisted notes; omitted only by older remote clients. */
  notesCount?: number;
}

export interface GalleryNoteEntry {
  id: string;
  createdAt: string;
  kind: 'creation' | 'update' | 'user';
  author: 'agent' | 'user';
  summary: string;
  userRequest?: string;
  implementation?: string;
  missingCapability?: string;
  improvementSuggestion?: string;
}

export type GalleryAgentNoteInput = Pick<GalleryNoteEntry, 'summary' | 'userRequest' | 'implementation'> & Partial<Pick<GalleryNoteEntry, 'missingCapability' | 'improvementSuggestion'>>;
export type GalleryAgentUpdateNoteInput = Pick<GalleryNoteEntry, 'summary'> & Partial<Pick<GalleryNoteEntry, 'userRequest' | 'implementation' | 'missingCapability' | 'improvementSuggestion'>>;
export interface GalleryNotesDocument {
  revision: number;
  entries: GalleryNoteEntry[];
}
export interface GalleryItem {
  meta: GalleryMeta;
  /** Полный снимок настроек — содержимое settings.json. */
  config: BakeConfig;
  /** Воспроизводимый Python-бейкер сцены — содержимое baker.py. */
  bakerPy: string;
  /** Автономный SMIL SVG (запекается лениво, если ещё нет). */
  animationSvg: string | null;
  /** Нефатальная ошибка ленивого запекания (SVG недоступен). */
  bakeError?: string;
  /** Статичный первый кадр для карточки галереи — preview.svg. */
  previewSvg: string;
}

export interface GalleryListResponse {
  /** 'fs' — локальный запуск с файловым хранилищем ./gallery/;
   *  'sandbox' — изолированная песочница, физическая запись заблокирована. */
  mode: 'fs' | 'sandbox';
  /** Пояснение для UI-бейджа при режиме sandbox. */
  sandboxNotice?: string;
  items: GalleryMeta[];
}

export interface GallerySaveRequest {
  config: BakeConfig;
  /** Имя элемента; null/пусто => автогенерация по параметрам. */
  name?: string | null;
}

export interface GalleryMutationResult {
  ok: boolean;
  item?: GalleryMeta;
  error?: string;
  conflict?: boolean;
}

export interface GalleryNotesResult {
  ok: boolean;
  itemId?: string;
  notes?: GalleryNotesDocument;
  error?: string;
  conflict?: boolean;
}
