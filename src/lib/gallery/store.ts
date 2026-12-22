// Локальное хранилище галереи SVG Bakery.
//
// Два режима:
//  * 'fs'     — локальный запуск: каждый элемент — папка в ./gallery/<id>/
//               с settings.json (имя + конфиг), baker.py, preview.svg и
//               лениво запекаемым animation.svg (кэшируется на диск).
//  * 'sandbox'— песочница Z.ai: запись на диск заблокирована, коллекция
//               живёт в памяти процесса; сохранение новых элементов
//               запрещено (UI показывает бейдж с пояснением).
//
// Стартовые 50 вариаций сидируются автоматически при первом listGallery().
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'fs';
import { join } from 'path';
import {
  bakeConfigSchema,
  type BakeConfig,
  effectiveDimension,
  shapeTitle,
} from '@/lib/baker/config';
import { buildPythonScript } from '@/lib/baker/pythonScript';
import { runPythonBake } from '@/lib/baker/runner';
import { STYLE_PRESETS, applyStylePreset } from '@/lib/baker/stylePresets';
import { renderPreviewSvg } from '@/lib/gallery/preview';
import { buildSeedVariations } from '@/lib/gallery/seed';
import type {
  GalleryAgentNoteInput,
  GalleryAgentUpdateNoteInput,
  GalleryItem,
  GalleryNoteEntry,
  GalleryNotesDocument,
  GalleryNotesResult,
  GalleryListResponse,
  GalleryMeta,
  GalleryMutationResult,
} from '@/lib/gallery/types';

const SANDBOX_NOTICE =
  'Файловое хранилище доступно только при локальном запуске (./gallery/). В песочнице Z.ai запись на диск заблокирована.';
const SANDBOX_SAVE_ERROR =
  'Сохранение в галерею доступно только при локальном запуске — песочница блокирует запись на диск.';
const NOT_FOUND_ERROR = 'элемент галереи не найден';

/** Песочница: детерминированный id сид-элемента (индекс + слаг имени). */
function seedSlug(name: string): string {
  // Отбрасываем хвост «{keyframes}f {duration}s», чтобы id был стабильным
  // при пересборке сидов с другими таймингами.
  return slugify(name).replace(/-\d+f-\d+s$/, '');
}

// ------------------------------ режимы и пути ------------------------------

export function isSandboxed(): boolean {
  const override = process.env.SVG_BAKERY_GALLERY_FS;
  if (override === '1') return false;
  if (override === '0') return true;
  try {
    const caddyPath = join(process.cwd(), 'Caddyfile');
    if (existsSync(caddyPath)) {
      const text = readFileSync(caddyPath, 'utf-8');
      if (text.includes('XTransformPort')) return true;
    }
  } catch {
    // чтение Caddyfile не критично — проверяем остальные признаки
  }
  return existsSync('/home/z/.zscripts');
}

export function galleryDir(): string {
  return process.env.SVG_BAKERY_GALLERY_DIR ?? join(process.cwd(), 'gallery');
}

// ------------------------------ имя и пресет -------------------------------

/**
 * Автоимяние элемента: «4D Tesseract · Cyber Neon · 24f 12s».
 */
export function autoGalleryName(config: BakeConfig): string {
  const dim = effectiveDimension(config.geometry.shape, config.geometry.dimension);
  const title = shapeTitle(config.geometry.shape, config.geometry.dimension);
  const presetId = detectStylePreset(config);
  const preset = presetId ? STYLE_PRESETS.find((p) => p.id === presetId) : undefined;
  const presetName = preset ? preset.name : 'Custom';
  return `${dim}D ${title} · ${presetName} · ${config.timing.keyframes}f ${config.timing.durationSeconds}s`;
}

/**
 * Определяет, какой пресет стиля применён к конфигу: сравнивает ключевые
 * поля style с значениями applyStylePreset(preset) (цвета/прозрачности/ширины
 * линий и вершин, фон, первый per-dim слот).
 */
export function detectStylePreset(config: BakeConfig): string | null {
  for (const preset of STYLE_PRESETS) {
    const applied = applyStylePreset(preset);
    const slotsMatch =
      preset.perDimSlots === undefined ||
      config.style.perDim.slots[0]?.color === preset.perDimSlots[0].color;
    if (
      config.style.background.mode === applied.background.mode &&
      config.style.background.color === applied.background.color &&
      config.style.background.opacity === applied.background.opacity &&
      config.style.edge.color === applied.edge.color &&
      config.style.edge.opacity === applied.edge.opacity &&
      config.style.edge.width === applied.edge.width &&
      config.style.vertices.color === applied.vertices.color &&
      config.style.vertices.opacity === applied.vertices.opacity &&
      config.style.vertices.width === applied.vertices.width &&
      slotsMatch
    ) {
      return preset.id;
    }
  }
  return null;
}

// ------------------------------ общие утилиты -------------------------------

function slugify(text: string): string {
  const slug = text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/g, '');
  return slug || 'item';
}

function buildMeta(
  id: string,
  name: string,
  config: BakeConfig,
  createdAt: string,
  updatedAt: string,
  notesCount = 0
): GalleryMeta {
  return {
    id,
    name,
    badges: {
      dimension: effectiveDimension(config.geometry.shape, config.geometry.dimension),
      shapeTitle: shapeTitle(config.geometry.shape, config.geometry.dimension),
      stylePreset: detectStylePreset(config),
      keyframes: config.timing.keyframes,
      durationSeconds: config.timing.durationSeconds,
    },
    createdAt,
    updatedAt,
    notesCount,
  };
}

function validateConfig(config: BakeConfig): { ok: true; config: BakeConfig } | { ok: false; error: string } {
  const parsed = bakeConfigSchema.safeParse(config);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const where = issue ? issue.path.join('.') || 'config' : 'config';
    const message = issue ? issue.message : 'конфигурация не прошла валидацию';
    return { ok: false, error: `недопустимая конфигурация (${where}): ${message}` };
  }
  return { ok: true, config: parsed.data as BakeConfig };
}

function nowIso(): string {
  return new Date().toISOString();
}

/** Запекает SVG для конфига; возвращает svg или ошибку. */
async function bakeAnimation(config: BakeConfig): Promise<{ svg: string | null; error?: string }> {
  const run = await runPythonBake(config);
  if (run.ok && run.svg) return { svg: run.svg };
  return { svg: null, error: run.error ?? 'бейкер не смог создать SVG' };
}

// ------------------------------ FS-хранилище --------------------------------

interface FsSettings {
  name: string;
  createdAt: string;
  updatedAt: string;
  config: BakeConfig;
  notes?: GalleryNotesDocument;
}

interface FsEntry {
  id: string;
  meta: GalleryMeta;
  config: BakeConfig;
  settings: FsSettings;
}

/** В dev-режиме HMR пересоздаёт модули — держим состояние в globalThis. */
function globalRef<T>(key: string, init: () => T): T {
  const g = globalThis as Record<string, unknown> & { [k: string]: unknown };
  if (!(key in g)) g[key] = init();
  return g[key] as T;
}

const fsSeededRef = globalRef<{ seeded: boolean }>('svgBakeryFsSeeded', () => ({ seeded: false }));

function readFsEntry(id: string): FsEntry | null {
  const dir = join(galleryDir(), id);
  try {
    const raw = readFileSync(join(dir, 'settings.json'), 'utf-8');
    const settings = JSON.parse(raw) as Partial<FsSettings>;
    if (!settings || typeof settings !== 'object' || !settings.config) return null;
    const parsed = bakeConfigSchema.safeParse(settings.config);
    if (!parsed.success) return null;
    const config = parsed.data as BakeConfig;
    const createdAt = typeof settings.createdAt === 'string' ? settings.createdAt : nowIso();
    const updatedAt = typeof settings.updatedAt === 'string' ? settings.updatedAt : createdAt;
    const name =
      typeof settings.name === 'string' && settings.name.trim() ? settings.name : autoGalleryName(config);
    const notes = settings.notes && Array.isArray(settings.notes.entries) ? settings.notes as GalleryNotesDocument : { revision: 0, entries: [] };
    return { id, meta: buildMeta(id, name, config, createdAt, updatedAt, notes.entries.length), config, settings: { name, createdAt, updatedAt, config, notes } };
  } catch {
    return null;
  }
}

function listFsEntries(): FsEntry[] {
  const dir = galleryDir();
  if (!existsSync(dir)) return [];
  const out: FsEntry[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const item = readFsEntry(entry.name);
    if (item) out.push(item);
  }
  return out;
}

/** id = слаг имени (≤40 символов); при коллизии — 4 hex-суффикс. */
function allocateFsId(name: string): string {
  const base = slugify(name);
  for (let attempt = 0; attempt < 16; attempt++) {
    const candidate =
      attempt === 0 ? base : `${base}-${Math.floor(Math.random() * 0x10000).toString(16).padStart(4, '0')}`;
    if (!existsSync(join(galleryDir(), candidate))) return candidate;
  }
  throw new Error('не удалось выделить уникальный id элемента галереи');
}

function writeFsItem(
  id: string,
  config: BakeConfig,
  name: string,
  createdAt: string,
  updatedAt: string,
  notes: GalleryNotesDocument = { revision: 0, entries: [] }
): void {
  const dir = join(galleryDir(), id);
  mkdirSync(dir, { recursive: true });
  const settings: FsSettings = { name, createdAt, updatedAt, config, notes };
  writeFileSync(join(dir, 'settings.json'), JSON.stringify(settings, null, 2) + '\n', 'utf-8');
  writeFileSync(join(dir, 'baker.py'), buildPythonScript(config), 'utf-8');
  writeFileSync(join(dir, 'preview.svg'), renderPreviewSvg(config), 'utf-8');
}

function removeAnimationSvg(id: string): void {
  try {
    rmSync(join(galleryDir(), id, 'animation.svg'), { force: true });
  } catch {
    // отсутствие файла не является ошибкой
  }
}

function writeAnimationSvg(id: string, svg: string): void {
  try {
    writeFileSync(join(galleryDir(), id, 'animation.svg'), svg, 'utf-8');
  } catch {
    // кэш на диск не критичен: при следующем запросе перепечём
  }
}

/** Первичное засеивание пустой ./gallery/ (без animation.svg — лениво). */
function seedFsGallery(): void {
  const variations = buildSeedVariations();
  const now = Date.now();
  variations.forEach((variation, i) => {
    const name = autoGalleryName(variation.config);
    const id = allocateFsId(name);
    const createdAt = new Date(now - (variations.length - i) * 1000).toISOString();
    writeFsItem(id, variation.config, name, createdAt, createdAt);
  });
}

function sortMeta(items: GalleryMeta[]): GalleryMeta[] {
  return items.sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
}

// ------------------------------ песочница -----------------------------------

interface SandboxRecord {
  meta: GalleryMeta;
  config: BakeConfig;
  notes: GalleryNotesDocument;
  bakerPy: string;
  animationSvg: string | null;
  bakeError?: string;
  bakedAt?: string;
}

const sandboxStore = globalRef<Map<string, SandboxRecord>>('svgBakerySandboxStore', () => new Map<string, SandboxRecord>());
const sandboxSeededRef = globalRef<{ seeded: boolean }>('svgBakerySandboxSeeded', () => ({ seeded: false }));

function sandboxEnsure(): Map<string, SandboxRecord> {
  if (sandboxSeededRef.seeded) return sandboxStore;
  sandboxSeededRef.seeded = true;
  const store = sandboxStore;
  const variations = buildSeedVariations();
  const now = Date.now();
  variations.forEach((variation, i) => {
    const name = autoGalleryName(variation.config);
    const id = `${String(i).padStart(2, '0')}-${seedSlug(name)}`;
    const createdAt = new Date(now - (variations.length - i) * 1000).toISOString();
    store.set(id, {
      meta: buildMeta(id, name, variation.config, createdAt, createdAt),
      config: variation.config,
      notes: { revision: 0, entries: [] },
      bakerPy: buildPythonScript(variation.config),
      animationSvg: null,
    });
  });
  return store;
}

function sandboxList(): GalleryListResponse {
  const store = sandboxEnsure();
  const items = sortMeta(Array.from(store.values()).map((r) => r.meta));
  return { mode: 'sandbox', sandboxNotice: SANDBOX_NOTICE, items };
}

async function sandboxGetItem(
  id: string,
  opts: { configOnly?: boolean } = {}
): Promise<GalleryItem | null> {
  const store = sandboxEnsure();
  const record = store.get(id);
  if (!record) return null;
  if (record.animationSvg === null && record.bakeError === undefined && !opts.configOnly) {
    const baked = await bakeAnimation(record.config);
    if (baked.svg) {
      record.animationSvg = baked.svg;
      record.bakedAt = nowIso();
    } else {
      record.bakeError = baked.error;
    }
  }
  return {
    meta: record.meta,
    config: record.config,
    bakerPy: record.bakerPy,
    animationSvg: record.animationSvg,
    ...(record.bakeError ? { bakeError: record.bakeError } : {}),
    previewSvg: renderPreviewSvg(record.config),
  };
}

const NOTE_FIELD_LIMITS = {
  summary: 1200,
  userRequest: 5000,
  implementation: 5000,
  missingCapability: 3000,
  improvementSuggestion: 3000,
} as const;

type NoteTextFields = Pick<GalleryAgentNoteInput, 'summary'> & Partial<Omit<GalleryAgentNoteInput, 'summary'>>;

function validateNoteFields(input: unknown, required: readonly (keyof typeof NOTE_FIELD_LIMITS)[]): { ok: true; fields: NoteTextFields } | { ok: false; error: string } {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return { ok: false, error: 'note must be an object' };
  const source = input as Record<string, unknown>;
  const fields: Record<string, string> = {};
  for (const [key, limit] of Object.entries(NOTE_FIELD_LIMITS) as [keyof typeof NOTE_FIELD_LIMITS, number][]) {
    const value = source[key];
    if (value === undefined || value === null || value === '') {
      if (required.includes(key)) return { ok: false, error: `${key} is required` };
      continue;
    }
    if (typeof value !== 'string') return { ok: false, error: `${key} must be a string` };
    const trimmed = value.trim();
    if (required.includes(key) && !trimmed) return { ok: false, error: `${key} is required` };
    if (trimmed.length > limit) return { ok: false, error: `${key} must be at most ${limit} characters` };
    if (trimmed) fields[key] = trimmed;
  }
  return { ok: true, fields: fields as NoteTextFields };
}

function makeNoteEntry(kind: GalleryNoteEntry['kind'], author: GalleryNoteEntry['author'], fields: NoteTextFields): GalleryNoteEntry {
  return {
    id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`,
    createdAt: nowIso(),
    kind,
    author,
    ...fields,
  };
}

function writeNotesForFsItem(entry: FsEntry, notes: GalleryNotesDocument): void {
  const dir = join(galleryDir(), entry.id);
  const target = join(dir, 'settings.json');
  const temp = join(dir, `settings.${Date.now()}.${Math.random().toString(36).slice(2, 8)}.tmp`);
  const settings = { ...entry.settings, notes };
  writeFileSync(temp, JSON.stringify(settings, null, 2) + '\n', { encoding: 'utf8', flag: 'wx' });
  try {
    renameSync(temp, target);
  } catch (error) {
    try { rmSync(temp, { force: true }); } catch { /* temp cleanup is best effort */ }
    throw error;
  }
}

function currentNotes(id: string): GalleryNotesResult {
  if (isSandboxed()) {
    const record = sandboxEnsure().get(id);
    if (!record) return { ok: false, itemId: id, error: NOT_FOUND_ERROR };
    return { ok: true, itemId: id, notes: record.notes ?? { revision: 0, entries: [] } };
  }
  const entry = readFsEntry(id);
  if (!entry) return { ok: false, itemId: id, error: NOT_FOUND_ERROR };
  return { ok: true, itemId: id, notes: entry.settings.notes ?? { revision: 0, entries: [] } };
}

function writeNotes(id: string, next: GalleryNotesDocument, expectedRevision: number): GalleryNotesResult {
  const current = currentNotes(id);
  if (!current.ok || !current.notes) return current;
  if (current.notes.revision !== expectedRevision) {
    return { ok: false, itemId: id, notes: current.notes, conflict: true, error: 'gallery notes changed; reload before saving' };
  }
  if (isSandboxed()) {
    const record = sandboxEnsure().get(id);
    if (!record) return { ok: false, itemId: id, error: NOT_FOUND_ERROR };
    record.notes = next;
  } else {
    const entry = readFsEntry(id);
    if (!entry) return { ok: false, itemId: id, error: NOT_FOUND_ERROR };
    writeNotesForFsItem(entry, next);
  }
  return { ok: true, itemId: id, notes: next };
}

function appendNote(id: string, kind: GalleryNoteEntry['kind'], author: GalleryNoteEntry['author'], fields: NoteTextFields, expectedRevision?: number): GalleryNotesResult {
  const current = currentNotes(id);
  if (!current.ok || !current.notes) return current;
  if (expectedRevision !== undefined && current.notes.revision !== expectedRevision) {
    return { ok: false, itemId: id, notes: current.notes, conflict: true, error: 'gallery notes changed; reload before saving' };
  }
  const next = { revision: current.notes.revision + 1, entries: [...current.notes.entries, makeNoteEntry(kind, author, fields)] };
  return writeNotes(id, next, current.notes.revision);
}
// ------------------------------ публичное API -------------------------------

export async function listGallery(): Promise<GalleryListResponse> {
  if (isSandboxed()) return sandboxList();
  const dir = galleryDir();
  if (!fsSeededRef.seeded) {
    fsSeededRef.seeded = true;
    const hasEntries = existsSync(dir)
      ? readdirSync(dir, { withFileTypes: true }).some((e) => e.isDirectory())
      : false;
    if (!hasEntries) {
      mkdirSync(dir, { recursive: true });
      seedFsGallery();
    }
  }
  const items = sortMeta(listFsEntries().map((e) => e.meta));
  return { mode: 'fs', items };
}

/**
 * Возвращает элемент галереи. `opts.configOnly` пропускает ленивое
 * запекание animation.svg (для быстрого открытия настроек в конструкторе);
 * полный вызов запекает и кэширует SVG при первом обращении.
 */
export function getGalleryNotes(id: string): GalleryNotesResult {
  return currentNotes(id);
}

export function addUserGalleryNote(id: string, input: unknown, expectedRevision: number): GalleryNotesResult {
  const validated = validateNoteFields(input, ['summary']);
  if (!validated.ok) return { ok: false, itemId: id, error: validated.error };
  if (!Number.isInteger(expectedRevision) || expectedRevision < 0) return { ok: false, itemId: id, error: 'expectedRevision is required' };
  return appendNote(id, 'user', 'user', validated.fields, expectedRevision);
}

export function editGalleryNote(id: string, noteId: string, input: unknown, expectedRevision: number): GalleryNotesResult {
  const validated = validateNoteFields(input, ['summary']);
  if (!validated.ok) return { ok: false, itemId: id, error: validated.error };
  const current = currentNotes(id);
  if (!current.ok || !current.notes) return current;
  if (current.notes.revision !== expectedRevision) return { ok: false, itemId: id, notes: current.notes, conflict: true, error: 'gallery notes changed; reload before saving' };
  if (!current.notes.entries.some((entry) => entry.id === noteId)) return { ok: false, itemId: id, error: 'note not found' };
  const source = input as Record<string, unknown>;
  const clearable = ['userRequest', 'implementation', 'missingCapability', 'improvementSuggestion'] as const;
  const fields: Partial<GalleryNoteEntry> = { ...validated.fields };
  for (const key of clearable) {
    if (typeof source[key] === 'string' && !source[key].trim()) fields[key] = undefined;
  }
  const entries = current.notes.entries.map((entry) => entry.id === noteId ? { ...entry, ...fields } : entry);
  return writeNotes(id, { revision: current.notes.revision + 1, entries }, expectedRevision);
}

export function deleteGalleryNote(id: string, noteId: string, expectedRevision: number): GalleryNotesResult {
  const current = currentNotes(id);
  if (!current.ok || !current.notes) return current;
  if (!Number.isInteger(expectedRevision) || current.notes.revision !== expectedRevision) return { ok: false, itemId: id, notes: current.notes, conflict: true, error: 'gallery notes changed; reload before saving' };
  const entries = current.notes.entries.filter((entry) => entry.id !== noteId);
  if (entries.length === current.notes.entries.length) return { ok: false, itemId: id, error: 'note not found' };
  return writeNotes(id, { revision: current.notes.revision + 1, entries }, expectedRevision);
}
export async function getGalleryItem(
  id: string,
  opts: { configOnly?: boolean } = {}
): Promise<GalleryItem | null> {
  if (isSandboxed()) return sandboxGetItem(id, opts);
  const entry = readFsEntry(id);
  if (!entry) return null;
  const dir = join(galleryDir(), id);
  let animationSvg: string | null = null;
  try {
    const cached = readFileSync(join(dir, 'animation.svg'), 'utf-8');
    if (cached.length > 0) animationSvg = cached;
  } catch {
    animationSvg = null;
  }
  let bakeError: string | undefined;
  if (animationSvg === null && !opts.configOnly) {
    const baked = await bakeAnimation(entry.config);
    if (baked.svg) {
      animationSvg = baked.svg;
      writeAnimationSvg(id, baked.svg);
    } else {
      bakeError = baked.error;
    }
  }
  let bakerPy: string;
  try {
    bakerPy = readFileSync(join(dir, 'baker.py'), 'utf-8');
  } catch {
    bakerPy = buildPythonScript(entry.config);
  }
  let previewSvg: string;
  try {
    previewSvg = readFileSync(join(dir, 'preview.svg'), 'utf-8');
  } catch {
    previewSvg = renderPreviewSvg(entry.config);
  }
  return {
    meta: entry.meta,
    config: entry.config,
    bakerPy,
    animationSvg,
    ...(bakeError ? { bakeError } : {}),
    previewSvg,
  };
}

export async function saveGalleryItem(
  config: BakeConfig,
  name: string | null,
  note?: GalleryAgentNoteInput
): Promise<GalleryMutationResult> {
  const validated = validateConfig(config);
  if (!validated.ok) return { ok: false, error: validated.error };
  const validatedNote = note === undefined ? undefined : validateNoteFields(note, ['summary', 'userRequest', 'implementation']);
  if (validatedNote && !validatedNote.ok) return { ok: false, error: validatedNote.error };
  const cfg = validated.config;
  if (isSandboxed()) return { ok: false, error: SANDBOX_SAVE_ERROR };
  const effectiveName = name && name.trim() ? name.trim() : autoGalleryName(cfg);
  const id = allocateFsId(effectiveName);
  const createdAt = nowIso();
  const notes: GalleryNotesDocument = validatedNote && validatedNote.ok
    ? { revision: 1, entries: [makeNoteEntry('creation', 'agent', validatedNote.fields)] }
    : { revision: 0, entries: [] };
  writeFsItem(id, cfg, effectiveName, createdAt, createdAt, notes);
  const baked = await bakeAnimation(cfg);
  if (baked.svg) writeAnimationSvg(id, baked.svg);
  return { ok: true, item: buildMeta(id, effectiveName, cfg, createdAt, createdAt) };
}

export async function updateGalleryItem(
  id: string,
  config: BakeConfig,
  name?: string | null,
  note?: GalleryAgentUpdateNoteInput,
  expectedNotesRevision?: number
): Promise<GalleryMutationResult> {
  const validated = validateConfig(config);
  if (!validated.ok) return { ok: false, error: validated.error };
  const validatedNote = note === undefined ? undefined : validateNoteFields(note, ['summary']);
  if (validatedNote && !validatedNote.ok) return { ok: false, error: validatedNote.error };
  if (note && (!Number.isInteger(expectedNotesRevision) || expectedNotesRevision! < 0)) {
    return { ok: false, error: 'expectedNotesRevision is required for an agent note' };
  }
  const cfg = validated.config;
  if (isSandboxed()) {
    const store = sandboxEnsure();
    const record = store.get(id);
    if (!record) return { ok: false, error: NOT_FOUND_ERROR };
    if (note && record.notes.revision !== expectedNotesRevision) return { ok: false, conflict: true, error: 'gallery notes changed; reload before saving' };
    const newName = name && name.trim() ? name.trim() : record.meta.name;
    record.config = cfg;
    record.bakerPy = buildPythonScript(cfg);
    record.animationSvg = null;
    record.bakeError = undefined;
    record.bakedAt = undefined;
    if (note && validatedNote?.ok) record.notes = { revision: record.notes.revision + 1, entries: [...record.notes.entries, makeNoteEntry('update', 'agent', validatedNote.fields)] };
    record.meta = buildMeta(id, newName, cfg, record.meta.createdAt, nowIso());
    return { ok: true, item: record.meta };
  }
  const entry = readFsEntry(id);
  if (!entry) return { ok: false, error: NOT_FOUND_ERROR };
  const currentNotes = entry.settings.notes ?? { revision: 0, entries: [] };
  if (note && currentNotes.revision !== expectedNotesRevision) return { ok: false, conflict: true, error: 'gallery notes changed; reload before saving' };
  const newName = name && name.trim() ? name.trim() : entry.settings.name;
  const updatedAt = nowIso();
  const nextNotes = note && validatedNote?.ok
    ? { revision: currentNotes.revision + 1, entries: [...currentNotes.entries, makeNoteEntry('update', 'agent', validatedNote.fields)] }
    : currentNotes;
  writeFsItem(id, cfg, newName, entry.settings.createdAt, updatedAt, nextNotes);
  removeAnimationSvg(id);
  const baked = await bakeAnimation(cfg);
  if (baked.svg) writeAnimationSvg(id, baked.svg);
  return { ok: true, item: buildMeta(id, newName, cfg, entry.settings.createdAt, updatedAt) };
}

export async function renameGalleryItem(id: string, name: string): Promise<GalleryMutationResult> {
  const trimmed = name.trim();
  if (!trimmed) return { ok: false, error: 'имя элемента не может быть пустым' };
  if (isSandboxed()) {
    const store = sandboxEnsure();
    const record = store.get(id);
    if (!record) return { ok: false, error: NOT_FOUND_ERROR };
    record.meta = { ...record.meta, name: trimmed, updatedAt: nowIso() };
    return { ok: true, item: record.meta };
  }
  const entry = readFsEntry(id);
  if (!entry) return { ok: false, error: NOT_FOUND_ERROR };
  const updatedAt = nowIso();
  writeFsItem(entry.id, entry.config, trimmed, entry.settings.createdAt, updatedAt, entry.settings.notes);
  return { ok: true, item: buildMeta(entry.id, trimmed, entry.config, entry.settings.createdAt, updatedAt) };
}

export async function deleteGalleryItem(id: string): Promise<GalleryMutationResult> {
  if (isSandboxed()) {
    const store = sandboxEnsure();
    if (!store.delete(id)) return { ok: false, error: NOT_FOUND_ERROR };
    return { ok: true };
  }
  const dir = join(galleryDir(), id);
  if (!existsSync(dir)) return { ok: false, error: NOT_FOUND_ERROR };
  try {
    rmSync(dir, { recursive: true, force: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { ok: false, error: 'не удалось удалить элемент: ' + message };
  }
  return { ok: true };
}
