'use client';

// SVG Bakery — рабочее пространство конструктора анимированных SMIL SVG.
// Оркестратор: состояние конфигурации, шаговая навигация, выпечка и скачивание,
// полный сброс, локальная галерея и синхронизация с MCP-агентом (серверное
// состояние воркспейса).
import * as React from 'react';
import {
  Bot,
  ChefHat,
  Download,
  FileCode2,
  FilePlus2,
  FlaskConical,
  Images,
  Loader2,
  RefreshCw,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Accordion } from '@/components/ui/accordion';
import { useToast } from '@/hooks/use-toast';
import { PanelShell } from '@/components/bakery/PanelShell';
import { StepNav, type StepDef } from '@/components/bakery/StepNav';
import { SectionItem } from '@/components/bakery/Section';
import { ShapeSection } from '@/components/bakery/ShapeSection';
import { RotationSection } from '@/components/bakery/RotationSection';
import { StyleSection } from '@/components/bakery/StyleSection';
import { AnimationSection } from '@/components/bakery/AnimationSection';
import { OptimizationSection } from '@/components/bakery/OptimizationSection';
import { BakingSection } from '@/components/bakery/BakingSection';
import { Viewport } from '@/components/bakery/Viewport';
import { ResultStrip } from '@/components/bakery/ResultStrip';
import { GalleryPanel } from '@/components/bakery/GalleryPanel';
import { AiPanel } from '@/components/bakery/AiPanel';
import { formatBytes } from '@/components/bakery/format';
import {
  bakeConfigSchema,
  cleanDefaults,
  effectiveDimension,
  estimateSvgBytes,
  MAX_SVG_BYTES,
  PRESETS,
  shapeTitle,
  shapeVertexEdgeCounts,
  STYLE_PRESETS,
  WARN_SVG_BYTES,
  type AccessConfig,
  type BakeConfig,
  type GeometryConfig,
  type IconConfig,
  type OptimizationConfig,
  type StyleConfig,
  type TimingConfig,
} from '@/lib/baker/config';
import { applyStylePreset } from '@/lib/baker/stylePresets';
import {
  clearShapeCache,
  getShape,
  getShapeDef,
  subsampleEdges,
} from '@/lib/renderer/shapeRegistry';
import type { GalleryListResponse, GalleryMeta } from '@/lib/gallery/types';
import type { BakeExecutionInfo, BakeResponse } from '@/lib/baker/api';
import { cn } from '@/lib/utils';

function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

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

const BAKE_DEBUG_STORAGE_KEY = 'svg-bakery-bake-debug-v1';
const BAKE_DEBUG_MAX_ENTRIES = 80;

interface BakeDebugEntry {
  at: string;
  stage: string;
  run: boolean;
  ok: boolean;
  config: BakeConfig;
  error?: string;
  httpStatus?: number;
  execution?: BakeExecutionInfo;
  report?: BakeResponse['report'];
}

function saveBakeDebugEntry(entry: BakeDebugEntry) {
  try {
    const raw = window.localStorage.getItem(BAKE_DEBUG_STORAGE_KEY);
    const previous = raw ? JSON.parse(raw) as BakeDebugEntry[] : [];
    const entries = Array.isArray(previous) ? previous : [];
    window.localStorage.setItem(BAKE_DEBUG_STORAGE_KEY, JSON.stringify([...entries, entry].slice(-BAKE_DEBUG_MAX_ENTRIES)));
  } catch {
    // Diagnostics must never interrupt a bake or replace its actual error.
  }
}

const GRID_TEMPLATES: Record<string, string> = {
  both: 'lg:grid-cols-[minmax(300px,340px)_minmax(0,1fr)_minmax(320px,380px)]',
  left: 'lg:grid-cols-[3rem_minmax(0,1fr)_minmax(320px,380px)]',
  right: 'lg:grid-cols-[minmax(300px,340px)_minmax(0,1fr)_3rem]',
  none: 'lg:grid-cols-[3rem_minmax(0,1fr)_3rem]',
  leftHalf: 'lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_3rem]',
  leftWide: 'lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_3rem]',
  rightHalf: 'lg:grid-cols-[3rem_minmax(0,1fr)_minmax(0,1fr)]',
  rightWide: 'lg:grid-cols-[3rem_minmax(0,1fr)_minmax(0,2fr)]',
};

const GLOBAL_CSS = `
*::-webkit-scrollbar { width: 6px; height: 6px; }
*::-webkit-scrollbar-track { background: transparent; }
*::-webkit-scrollbar-thumb { background: #3f3f46; border-radius: 999px; }
*::-webkit-scrollbar-thumb:hover { background: #52525b; }
* { scrollbar-width: thin; scrollbar-color: #3f3f46 transparent; }
.chat-composer-scrollbar { scrollbar-width: auto; scrollbar-color: #71717a #18181b; }
.chat-composer-scrollbar::-webkit-scrollbar { width: 10px; }
.chat-composer-scrollbar::-webkit-scrollbar-track { background: #18181b; border-radius: 6px; }
.chat-composer-scrollbar::-webkit-scrollbar-thumb { background: #71717a; border: 2px solid #18181b; border-radius: 6px; }
.chat-composer-scrollbar::-webkit-scrollbar-thumb:hover { background: #a1a1aa; }
@keyframes bakery-flash {
  0% { box-shadow: 0 0 0 0 rgba(251,191,36,0); }
  20% { box-shadow: 0 0 0 3px rgba(251,191,36,0.55); }
  100% { box-shadow: 0 0 0 3px rgba(251,191,36,0); }
}
.bakery-flash { animation: bakery-flash 2.8s ease-out; border-radius: 0.5rem; }
.bakery-checker {
  background-color: #27272a;
  background-image: repeating-conic-gradient(#3f3f46 0% 25%, #27272a 0% 50%);
  background-size: 24px 24px;
}
`;

/** Серверное состояние воркспейса (снимок для синхронизации с агентом). */
interface WorkspaceSnapshotDto {
  config: BakeConfig;
  revision: number;
  updatedAt: string;
  origin: 'init' | 'ui' | 'agent';
}

export default function BakeryPage() {
  const [config, setConfig] = React.useState<BakeConfig>(() => clone(PRESETS[0].config));
  const [result, setResult] = React.useState<BakeResponse | null>(null);
  const [baking, setBaking] = React.useState(false);
  const [generating, setGenerating] = React.useState(false);
  const [execution, setExecution] = React.useState<BakeExecutionInfo | null>(null);
  const [previewMode, setPreviewMode] = React.useState<'live' | 'baked'>('live');
  const [refreshKey, setRefreshKey] = React.useState(0);
  const [activeStep, setActiveStep] = React.useState<string>('shape');
  const [leftCollapsed, setLeftCollapsed] = React.useState(false);
  const [rightCollapsed, setRightCollapsed] = React.useState(false);
  const [sidebarLayout, setSidebarLayout] = React.useState<'dual' | 'leftHalf' | 'leftWide' | 'rightHalf' | 'rightWide'>('dual');
  const [leftOpen, setLeftOpen] = React.useState<string[]>([
    'section-shape',
    'section-rotation',
  ]);
  const [rightOpen, setRightOpen] = React.useState<string[]>([
    'section-style',
    'section-animation',
    'section-optimization',
    'section-baking',
  ]);
  const [activeBakePresetId, setActiveBakePresetId] = React.useState<string | null>(
    PRESETS[0].id
  );
  const [lastPresetId, setLastPresetId] = React.useState<string | null>(null);
  const [pendingFocus, setPendingFocus] = React.useState<string | null>(null);

  // Галерея и AI-агент.
  const [galleryOpen, setGalleryOpen] = React.useState(false);
  const [galleryList, setGalleryList] = React.useState<GalleryListResponse | null>(null);
  const [galleryLoading, setGalleryLoading] = React.useState(false);
  const [gallerySaving, setGallerySaving] = React.useState(false);
  const [openGalleryId, setOpenGalleryId] = React.useState<string | null>(null);
  const [openGalleryName, setOpenGalleryName] = React.useState<string | null>(null);
  const [connectionOpen, setConnectionOpen] = React.useState(false);
  const [agentPending, setAgentPending] = React.useState(false);

  const { toast } = useToast();

  const seenRevisionRef = React.useRef<number>(0);
  const pushTimerRef = React.useRef<number | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    fetch('/api/bake')
      .then((r) => r.json())
      .then((data: { execution: BakeExecutionInfo }) => {
        if (!cancelled) setExecution(data.execution);
      })
      .catch(() => {
        if (!cancelled) setExecution({ available: false });
      });
    // Начальное состояние воркспейса: если агент уже менял конфигурацию до
    // открытия страницы — применяем её как стартовую.
    fetch('/api/workspace')
      .then((r) => r.json())
      .then((snap: WorkspaceSnapshotDto) => {
        if (cancelled) return;
        seenRevisionRef.current = snap.revision;
        if (snap.origin === 'agent' && snap.revision > 0) {
          const parsed = bakeConfigSchema.safeParse(snap.config);
          if (!parsed.success) return;
          setConfig(parsed.data as BakeConfig);
          setActiveBakePresetId(null);
          toast({
            title: 'Применена конфигурация агента',
            description: 'Воркспейс был изменён через MCP до загрузки страницы.',
          });
        }
      })
      .catch(() => {
        // сервер недоступен — работаем автономно
      });
    return () => {
      cancelled = true;
    };
  }, []);

  /** Пушим конфигурацию UI на сервер (debounce), чтобы MCP-агент видел актуал. */
  React.useEffect(() => {
    if (pushTimerRef.current !== null) {
      window.clearTimeout(pushTimerRef.current);
    }
    pushTimerRef.current = window.setTimeout(() => {
      saveBakeDebugEntry({ at: new Date().toISOString(), stage: 'config-snapshot', run: false, ok: true, config: clone(config) });
      fetch('/api/workspace', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ config }),
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((snap: WorkspaceSnapshotDto | null) => {
          if (snap) seenRevisionRef.current = Math.max(seenRevisionRef.current, snap.revision);
        })
        .catch(() => {
          // не критично
        });
    }, 900);
    return () => {
      if (pushTimerRef.current !== null) {
        window.clearTimeout(pushTimerRef.current);
      }
    };
  }, [config]);

  React.useEffect(() => {
    const onError = (event: ErrorEvent) => {
      const location = event.filename ? ` (${event.filename}:${event.lineno}:${event.colno})` : '';
      saveBakeDebugEntry({
        at: new Date().toISOString(),
        stage: 'client-error',
        run: false,
        ok: false,
        config: clone(config),
        error: `${event.message || 'Client-side error'}${location}`.slice(0, 4_000),
      });
    };
    const onUnhandledRejection = (event: PromiseRejectionEvent) => {
      const reason = event.reason instanceof Error ? `${event.reason.name}: ${event.reason.message}` : String(event.reason);
      saveBakeDebugEntry({
        at: new Date().toISOString(),
        stage: 'client-unhandled-rejection',
        run: false,
        ok: false,
        config: clone(config),
        error: reason.slice(0, 4_000),
      });
    };

    window.addEventListener('error', onError);
    window.addEventListener('unhandledrejection', onUnhandledRejection);
    return () => {
      window.removeEventListener('error', onError);
      window.removeEventListener('unhandledrejection', onUnhandledRejection);
    };
  }, [config]);

  /** Опрос воркспейса: если конфигурацию поменял агент — предлагаем применить. */
  React.useEffect(() => {
    const timer = window.setInterval(() => {
      fetch('/api/workspace')
        .then((r) => (r.ok ? r.json() : null))
        .then((snap: WorkspaceSnapshotDto | null) => {
          if (!snap) return;
          if (snap.revision > seenRevisionRef.current) {
            if (snap.origin === 'agent') {
              setAgentPending(true);
            } else {
              seenRevisionRef.current = snap.revision;
            }
          }
        })
        .catch(() => {
          // сеть мигнула — пропускаем такт
        });
    }, 6000);
    return () => window.clearInterval(timer);
  }, []);

  const dim = effectiveDimension(config.geometry.shape, config.geometry.dimension);
  const title = shapeTitle(config.geometry.shape, config.geometry.dimension);
  const estimate = React.useMemo(() => estimateSvgBytes(config), [config]);
  const tooBig = estimate > MAX_SVG_BYTES;
  const warnSize = estimate > WARN_SVG_BYTES;

  const counts = React.useMemo(
    () =>
      shapeVertexEdgeCounts(
        config.geometry.shape,
        config.geometry.dimension,
        config.geometry.params,
        config.geometry.orbital
      ),
    [config.geometry.shape, config.geometry.dimension, config.geometry.params, config.geometry.orbital]
  );

  const lodEdges = React.useMemo(() => {
    try {
      const shape = getShape(
        config.geometry.shape,
        config.geometry.dimension,
        config.geometry.params,
        config.geometry.orbital
      );
      return subsampleEdges(shape.connections, config.optimization.edgePercent).length;
    } catch {
      return 0;
    }
  }, [config.geometry, config.optimization.edgePercent]);

  const baseName = config.filename.replace(/\.(svg|py)$/, '');

  const patchGeometry = (patch: Partial<GeometryConfig>) => {
    const geometry: GeometryConfig = { ...config.geometry, ...patch };
    const effDim = effectiveDimension(geometry.shape, geometry.dimension);
    const valid = geometry.rotations.filter(
      ([a, b]) => a < effDim && b < effDim && a !== b
    );
    if (valid.length !== geometry.rotations.length) {
      toast({
        title: 'Плоскости вращения скорректированы',
        description: `Для размерности ${effDim} оставлены только подходящие плоскости.`,
      });
    }
    const seen = new Set<string>();
    const rotations = valid.filter(([a, b]) => {
      const key = `${a}-${b}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    setConfig((prev) => ({
      ...prev,
      geometry: { ...prev.geometry, ...patch, rotations },
    }));
    setActiveBakePresetId(null);
  };

  const patchIcon = (patch: Partial<IconConfig>) => {
    setConfig((prev) => {
      const icon = { ...prev.icon, ...patch };
      if (patch.width !== undefined && patch.centerX === undefined) {
        icon.centerX = Math.round(patch.width / 2);
      }
      if (patch.height !== undefined && patch.centerY === undefined) {
        icon.centerY = Math.round(patch.height / 2);
      }
      return { ...prev, icon };
    });
    setActiveBakePresetId(null);
  };
  const patchTiming = (patch: Partial<TimingConfig>) => {
    setConfig((prev) => ({ ...prev, timing: { ...prev.timing, ...patch } }));
    setActiveBakePresetId(null);
  };
  const patchOptimization = (patch: Partial<OptimizationConfig>) => {
    setConfig((prev) => ({ ...prev, optimization: { ...prev.optimization, ...patch } }));
    setActiveBakePresetId(null);
  };
  const patchStyle = (patch: Partial<StyleConfig>) => {
    setConfig((prev) => ({ ...prev, style: { ...prev.style, ...patch } }));
    setActiveBakePresetId(null);
    setLastPresetId(null);
  };
  const patchAccess = (patch: Partial<AccessConfig>) => {
    setConfig((prev) => ({ ...prev, access: { ...prev.access, ...patch } }));
    setActiveBakePresetId(null);
  };
  const patchFilename = (v: string) => {
    const clean = v.replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 64);
    setConfig((prev) => ({ ...prev, filename: clean }));
    setActiveBakePresetId(null);
  };

  const selectShape = (id: string) => {
    const def = getShapeDef(id);
    if (!def) return;
    const [dmin, dmax] = def.dimRange;
    const dimension = Math.max(dmin, Math.min(dmax, config.geometry.dimension));
    const params = (def.params ?? []).map((p) => p.default);
    patchGeometry({ shape: id, dimension, params });
    if (id === 'magnetic-orbital') {
      setConfig((prev) => ({
        ...prev,
        access: {
          ...prev.access,
          title: 'Magnetic orbital — geometric analogy',
          desc: 'A deterministic 3D graph based on spherical harmonics Y_lm. Not a physical simulation of magnetic tomography or quantum orbitals.',
        },
      }));
    }
  };

  const applyBakePreset = (id: string) => {
    const preset = PRESETS.find((p) => p.id === id);
    if (!preset) return;
    setConfig(clone(preset.config));
    setActiveBakePresetId(id);
    setLastPresetId(null);
    setResult(null);
    toast({ title: 'Пресет применён', description: preset.name });
  };

  const applyStylePresetById = (id: string) => {
    const preset = STYLE_PRESETS.find((p) => p.id === id);
    if (!preset) return;
    const applied = applyStylePreset(preset);
    setConfig((prev) => ({
      ...prev,
      style: {
        ...prev.style,
        background: { ...prev.style.background, ...applied.background },
        edge: { ...applied.edge },
        vertices: { ...applied.vertices },
        perDim: { ...prev.style.perDim, slots: applied.perDim.slots },
      },
    }));
    setActiveBakePresetId(null);
    setLastPresetId(id);
    toast({ title: 'Пресет стиля применён', description: preset.name });
  };

  // ------------------------- сброс и создание новой сцены -------------------------

  /** Полный сброс всех 5 секций к чистым базовым значениям. */
  const resetAll = (opts: { unbindGallery: boolean }) => {
    const clean = cleanDefaults();
    setConfig(clean);
    setActiveBakePresetId(null);
    setLastPresetId(null);
    setResult(null);
    setPreviewMode('live');
    if (opts.unbindGallery) {
      setOpenGalleryId(null);
      setOpenGalleryName(null);
    }
    toast({
      title: opts.unbindGallery ? 'Создана новая сцена' : 'Все настройки сброшены',
      description:
        'Прозрачности линий и вершин = 1, непрозрачность фона = 1, скругление фона = 0; все секции — базовые значения.',
    });
  };

  // ----------------------------- галерея ---------------------------------------

  const refreshGallery = React.useCallback(async () => {
    setGalleryLoading(true);
    try {
      const res = await fetch('/api/gallery');
      const data = (await res.json()) as GalleryListResponse;
      setGalleryList(data);
    } catch {
      toast({
        title: 'Галерея недоступна',
        description: 'Не удалось получить список элементов.',
        variant: 'destructive',
      });
    } finally {
      setGalleryLoading(false);
    }
  }, []);

  const openGalleryPanel = async () => {
    setGalleryOpen(true);
    await refreshGallery();
  };

  const loadGalleryItem = async (id: string) => {
    try {
      const res = await fetch(`/api/gallery/${encodeURIComponent(id)}?configOnly=1`);
      if (!res.ok) {
        const data = (await res.json()) as { error?: string };
        toast({
          title: 'Элемент не найден',
          description: data.error ?? `HTTP ${res.status}`,
          variant: 'destructive',
        });
        return;
      }
      const item = (await res.json()) as { meta: GalleryMeta; config: BakeConfig };
      const parsed = bakeConfigSchema.safeParse(item.config);
      if (!parsed.success) {
        toast({
          title: 'Настройки элемента повреждены',
          description: 'settings.json не прошёл валидацию.',
          variant: 'destructive',
        });
        return;
      }
      setConfig(parsed.data as BakeConfig);
      setActiveBakePresetId(null);
      setLastPresetId(null);
      setResult(null);
      setOpenGalleryId(item.meta.id);
      setOpenGalleryName(item.meta.name);
      toast({
        title: 'Элемент галереи применён',
        description: `${item.meta.name} — настройки загружены в конструктор.`,
      });
    } catch (err) {
      toast({
        title: 'Сетевая ошибка',
        description: err instanceof Error ? err.message : String(err),
        variant: 'destructive',
      });
    }
  };

  const saveToGallery = async (name: string | null) => {
    setGallerySaving(true);
    try {
      const res = await fetch('/api/gallery', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ config, name }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        item?: GalleryMeta;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        toast({
          title: res.status === 403 ? 'Сохранение заблокировано песочницей' : 'Ошибка сохранения',
          description: data.error ?? `HTTP ${res.status}`,
          variant: 'destructive',
        });
        return;
      }
      if (data.item) {
        setOpenGalleryId(data.item.id);
        setOpenGalleryName(data.item.name);
      }
      await refreshGallery();
      toast({
        title: 'Сохранено в галерею',
        description: data.item
          ? `${data.item.name} → ./gallery/${data.item.id}/ (settings.json, baker.py, animation.svg, preview.svg)`
          : 'Элемент создан.',
      });
    } catch (err) {
      toast({
        title: 'Сетевая ошибка',
        description: err instanceof Error ? err.message : String(err),
        variant: 'destructive',
      });
    } finally {
      setGallerySaving(false);
    }
  };

  const saveChangesToGallery = async () => {
    if (!openGalleryId) return;
    setGallerySaving(true);
    try {
      const res = await fetch(`/api/gallery/${encodeURIComponent(openGalleryId)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ config }),
      });
      const data = (await res.json()) as { ok?: boolean; item?: GalleryMeta; error?: string };
      if (!res.ok || !data.ok) {
        toast({
          title: 'Не удалось перезаписать',
          description: data.error ?? `HTTP ${res.status}`,
          variant: 'destructive',
        });
        return;
      }
      if (data.item) setOpenGalleryName(data.item.name);
      await refreshGallery();
      toast({ title: 'Изменения сохранены', description: 'Элемент галереи перезаписан.' });
    } catch (err) {
      toast({
        title: 'Сетевая ошибка',
        description: err instanceof Error ? err.message : String(err),
        variant: 'destructive',
      });
    } finally {
      setGallerySaving(false);
    }
  };

  const renameGalleryItem = async (id: string, name: string) => {
    try {
      const res = await fetch(`/api/gallery/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name }),
      });
      const data = (await res.json()) as { ok?: boolean; item?: GalleryMeta; error?: string };
      if (!res.ok || !data.ok) {
        toast({
          title: 'Переименование не удалось',
          description: data.error ?? `HTTP ${res.status}`,
          variant: 'destructive',
        });
        return;
      }
      if (id === openGalleryId && data.item) setOpenGalleryName(data.item.name);
      await refreshGallery();
      toast({ title: 'Переименовано', description: name });
    } catch (err) {
      toast({
        title: 'Сетевая ошибка',
        description: err instanceof Error ? err.message : String(err),
        variant: 'destructive',
      });
    }
  };

  const deleteGalleryItem = async (id: string) => {
    try {
      const res = await fetch(`/api/gallery/${encodeURIComponent(id)}`, { method: 'DELETE' });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok) {
        toast({
          title: 'Удаление не удалось',
          description: data.error ?? `HTTP ${res.status}`,
          variant: 'destructive',
        });
        return;
      }
      if (id === openGalleryId) {
        setOpenGalleryId(null);
        setOpenGalleryName(null);
      }
      await refreshGallery();
      toast({ title: 'Элемент удалён', description: 'Папка удалена с диска.' });
    } catch (err) {
      toast({
        title: 'Сетевая ошибка',
        description: err instanceof Error ? err.message : String(err),
        variant: 'destructive',
      });
    }
  };

  // --------------------------- синхронизация с агентом --------------------------

  const syncWorkspaceForAgent = async (): Promise<boolean> => {
    const parsed = bakeConfigSchema.safeParse(config);
    if (!parsed.success) {
      toast({ title: 'Конфигурация некорректна', description: 'Сцена не отправлена модели.', variant: 'destructive' });
      return false;
    }
    try {
      const res = await fetch('/api/workspace', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ config: parsed.data }),
      });
      if (!res.ok) {
        toast({ title: 'Не удалось подготовить сцену', description: `Сервер воркспейса ответил HTTP ${res.status}. Запрос модели не отправлен.`, variant: 'destructive' });
        return false;
      }
      const snap = (await res.json()) as WorkspaceSnapshotDto;
      seenRevisionRef.current = Math.max(seenRevisionRef.current, snap.revision);
      setAgentPending(false);
      return true;
    } catch {
      toast({ title: 'Сервер недоступен', description: 'Сцена не синхронизирована, запрос модели не отправлен.', variant: 'destructive' });
      return false;
    }
  };

  const applyAgentState = async (quiet = false) => {
    try {
      const res = await fetch('/api/workspace');
      const snap = (await res.json()) as WorkspaceSnapshotDto;
      const parsed = bakeConfigSchema.safeParse(snap.config);
      if (!parsed.success) {
        toast({
          title: 'Конфигурация агента некорректна',
          description: 'Изменения не применены.',
          variant: 'destructive',
        });
        return;
      }
      setConfig(parsed.data as BakeConfig);
      clearShapeCache();
      setRefreshKey((key) => key + 1);
      setActiveBakePresetId(null);
      setResult(null);
      seenRevisionRef.current = snap.revision;
      setAgentPending(false);
      if (!quiet) toast({
        title: 'Состояние агента применено',
        description: 'Конфигурация воркспейса синхронизирована с MCP.',
      });
    } catch {
      toast({
        title: 'Сервер недоступен',
        description: 'Не удалось получить состояние агента.',
        variant: 'destructive',
      });
    }
  };

  // -------------------------------- выпечка ------------------------------------

  const runBake = async (run: boolean) => {
    const snapshot = clone(config);
    const generatedName = (config.access.title || shapeTitle(config.geometry.shape, config.geometry.dimension))
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48)
      .replace(/-+$/g, '') || 'svg-bakery-export';
    if (!snapshot.filename.trim()) snapshot.filename = `${generatedName}.svg`;
    if (snapshot.filename !== config.filename) setConfig((prev) => ({ ...prev, filename: snapshot.filename }));
    const startedAt = new Date().toISOString();
    let debugStage = 'client-validation';
    let debugStatus: number | undefined;
    const parsed = bakeConfigSchema.safeParse(snapshot);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      saveBakeDebugEntry({ at: startedAt, stage: debugStage, run, ok: false, config: snapshot, error: `${issue.path.join('.') || 'config'}: ${issue.message}` });
      toast({
        title: 'Конфигурация некорректна',
        description: `${issue.path.join('.') || 'config'}: ${issue.message}`,
        variant: 'destructive',
      });
      return;
    }
    if (run && tooBig) {
      saveBakeDebugEntry({ at: startedAt, stage: 'size-limit', run, ok: false, config: snapshot, error: `Estimated SVG size ${(estimate / 1024 / 1024).toFixed(1)} MB exceeds limit.` });
      toast({
        title: 'Слишком большой SVG',
        description: `Оценка ~${(estimate / 1024 / 1024).toFixed(1)} МБ превышает лимит ${
          MAX_SVG_BYTES / 1024 / 1024
        } МБ. Уменьшите размерность или число ключевых кадров.`,
        variant: 'destructive',
      });
      return;
    }
    const setter = run ? setBaking : setGenerating;
    setter(true);
    try {
      debugStage = 'workspace-sync';
      // Синхронизируем серверное состояние воркспейса перед выпечкой,
      // чтобы MCP-агент видел именно то, что запекаем.
      await fetch('/api/workspace', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ config: snapshot }),
      }).catch(() => undefined);

      debugStage = 'bake-request';
      const res = await fetch('/api/bake', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ config: snapshot, run }),
      });
      debugStatus = res.status;
      debugStage = 'bake-response';
      const data = (await res.json()) as BakeResponse & {
        issues?: { path: string; message: string }[];
      };
      saveBakeDebugEntry({ at: startedAt, stage: debugStage, run, ok: res.ok && (!run || Boolean(data.executed && data.report?.ok)), config: snapshot, ...(data.error || data.execution?.error ? { error: data.error ?? data.execution?.error } : {}), httpStatus: res.status, ...(data.execution ? { execution: data.execution } : {}), ...(data.report ? { report: data.report } : {}) });
      if (!res.ok) {
        toast({
          title: 'Ошибка',
          description: data.error ?? `HTTP ${res.status}`,
          variant: 'destructive',
        });
        if (data.pythonSource) setResult(data);
        return;
      }
      setResult(data);
      if (run) {
        if (data.executed && data.report?.ok) {
          toast({
            title: 'SVG испечён',
            description: `${data.report.frames} кадров, ${formatBytes(
              data.report.svg_bytes
            )}. Топология и петля проверены.`,
          });
        } else if (data.executed && data.report && !data.report.ok) {
          toast({
            title: 'Бейкер сообщил о проблеме',
            description: data.report.warnings.join('; ') || 'проверьте отчёт',
            variant: 'destructive',
          });
        } else {
          toast({
            title: 'Локальный запуск не выполнен',
            description: data.execution?.error ?? 'Python недоступен на сервере.',
            variant: 'destructive',
          });
        }
      } else {
        toast({ title: 'Python-скрипт сгенерирован', description: 'Доступен для скачивания (.py).' });
      }
    } catch (err) {
      saveBakeDebugEntry({ at: startedAt, stage: debugStage, run, ok: false, config: snapshot, error: `${err instanceof Error ? err.name + ': ' : ''}${err instanceof Error ? err.message : String(err)}`, ...(debugStatus ? { httpStatus: debugStatus } : {}) });
      toast({
        title: 'Сетевая ошибка',
        description: err instanceof Error ? err.message : String(err),
        variant: 'destructive',
      });
    } finally {
      setter(false);
    }
  };

  const downloadSvg = () => {
    if (!result?.svg) {
      toast({
        title: 'SVG ещё не испечён',
        description: 'Сначала нажмите «Испечь SVG».',
        variant: 'destructive',
      });
      return;
    }
    downloadText(config.filename, result.svg, 'image/svg+xml');
    toast({ title: 'Файл сохранён', description: config.filename });
  };

  const downloadBakeDiagnostics = async () => {
    try {
      const entries = JSON.parse(window.localStorage.getItem(BAKE_DEBUG_STORAGE_KEY) ?? '[]') as BakeDebugEntry[];
      const payload = {
        schemaVersion: 1,
        exportedAt: new Date().toISOString(),
        note: 'Local SVG Bakery configuration and bake diagnostics. Provider credentials and chat content are excluded.',
        entries,
      };
      const response = await fetch('/api/diagnostics', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const saved = await response.json() as { ok?: boolean; filename?: string; error?: string; entries?: number };
      if (!response.ok || !saved.ok || !saved.filename) throw new Error(saved.error ?? `HTTP ${response.status}`);
      toast({ title: 'Диагностика сохранена', description: `${saved.entries} записей · local-diagnostics/${saved.filename}` });
    } catch (err) {
      toast({ title: 'Не удалось сохранить диагностику', description: err instanceof Error ? err.message : String(err), variant: 'destructive' });
    }
  };

  const downloadPython = async () => {
    if (generating) return;
    setGenerating(true);
    try {
      let source = result?.pythonSource;
      if (!source) {
        const parsed = bakeConfigSchema.safeParse(config);
        if (!parsed.success) {
          const issue = parsed.error.issues[0];
          toast({
            title: 'Конфигурация некорректна',
            description: `${issue.path.join('.') || 'config'}: ${issue.message}`,
            variant: 'destructive',
          });
          return;
        }
        const res = await fetch('/api/bake', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ config, run: false }),
        });
        const data = (await res.json()) as BakeResponse;
        if (!res.ok) {
          toast({
            title: 'Ошибка',
            description: data.error ?? `HTTP ${res.status}`,
            variant: 'destructive',
          });
          return;
        }
        source = data.pythonSource;
        setResult(data);
      }
      downloadText(`${baseName}.py`, source, 'text/x-python');
      toast({ title: 'Файл сохранён', description: `${baseName}.py` });
    } catch (err) {
      toast({
        title: 'Сетевая ошибка',
        description: err instanceof Error ? err.message : String(err),
        variant: 'destructive',
      });
    } finally {
      setGenerating(false);
    }
  };

  const refreshPreview = () => {
    clearShapeCache();
    setRefreshKey((k) => k + 1);
    toast({ title: 'Предпросмотр обновлён', description: 'Кэш геометрии сброшен.' });
  };

  const focusStep = (step: StepDef) => {
    setActiveStep(step.id);
    setSidebarLayout('dual');
    setLeftCollapsed(false);
    setRightCollapsed(false);
    step.sectionIds.forEach((sid) => {
      if (step.sidebar === 'left') {
        setLeftOpen((prev) => (prev.includes(sid) ? prev : [...prev, sid]));
      } else {
        setRightOpen((prev) => (prev.includes(sid) ? prev : [...prev, sid]));
      }
    });
    if (step.id === 'ai-chat' || step.id === 'ai-tools') window.dispatchEvent(new CustomEvent('svg-bakery-focus', { detail: step.id }));
    if (step.id === 'ai-pipelines') window.dispatchEvent(new CustomEvent('svg-bakery-focus', { detail: step.id }));
    setPendingFocus(step.sectionIds[0]);
  };

  const selectSidebarWidth = (side: 'left' | 'right', mode: 'default' | 'half' | 'wide') => {
    if (mode === 'default') {
      setSidebarLayout('dual');
      setLeftCollapsed(false);
      setRightCollapsed(false);
      return;
    }
    const layout = `${side}${mode === 'half' ? 'Half' : 'Wide'}` as 'leftHalf' | 'leftWide' | 'rightHalf' | 'rightWide';
    setSidebarLayout(layout);
    setLeftCollapsed(side === 'right');
    setRightCollapsed(side === 'left');
  };

  const toggleSidebarCollapsed = (side: 'left' | 'right', collapsed: boolean) => {
    setSidebarLayout('dual');
    if (side === 'left') setLeftCollapsed(collapsed);
    else setRightCollapsed(collapsed);
  };

  React.useEffect(() => {
    if (!pendingFocus) return;
    const timer = window.setTimeout(() => {
      const el = document.getElementById(pendingFocus);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        el.classList.add('bakery-flash');
      window.setTimeout(() => el.classList.remove('bakery-flash'), 2800);
      }
      setPendingFocus(null);
    }, 80);
    return () => window.clearTimeout(timer);
  }, [pendingFocus]);

  const gridKey = sidebarLayout !== 'dual'
    ? sidebarLayout
    : leftCollapsed && rightCollapsed ? 'none' : leftCollapsed ? 'left' : rightCollapsed ? 'right' : 'both';

  return (
    <div className="flex min-h-screen flex-col bg-zinc-950 text-zinc-100 lg:h-dvh lg:overflow-hidden">
      <style dangerouslySetInnerHTML={{ __html: GLOBAL_CSS }} />

      <header className="sticky top-0 z-40 shrink-0 border-b border-zinc-800/80 bg-zinc-950/95 backdrop-blur">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-3 py-2 lg:grid lg:grid-cols-[minmax(200px,1fr)_auto_minmax(200px,1fr)] lg:items-center lg:px-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <FlaskConical className="h-5 w-5 shrink-0 text-amber-400" aria-hidden />
            <h1 className="shrink-0 text-sm font-semibold tracking-tight">SVG Bakery</h1>
            <span className="hidden min-w-0 truncate text-xs text-zinc-500 sm:inline">
              {title} · {dim}D
            </span>
            {execution ? (
              <span
                className={cn(
                  'shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-medium whitespace-nowrap',
                  execution.available
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-400'
                    : 'border-amber-500/40 bg-amber-500/10 text-amber-400'
                )}
                title={
                  execution.available
                    ? 'Сервер может запускать сгенерированный Python-бейкер'
                    : 'Python на сервере не найден — скрипт можно только скачать и запустить локально'
                }
              >
                {execution.available
                  ? `${execution.version ?? 'Python'} доступен`
                  : 'Python недоступен'}
              </span>
            ) : null}
            {openGalleryName ? (
              <span
                className="hidden max-w-52 items-center gap-1 truncate rounded-full border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-[10px] text-amber-300 md:inline-flex"
                title={`Открыт элемент галереи: ${openGalleryName}. «Сохранить изменения» перезапишет его.`}
              >
                Галерея: <span className="truncate">{openGalleryName}</span>
                <button
                  type="button"
                  onClick={() => {
                    setOpenGalleryId(null);
                    setOpenGalleryName(null);
                    toast({
                      title: 'Элемент галереи отвязан',
                      description: 'Настройки в конструкторе не изменились.',
                    });
                  }}
                  title="Отвязать элемент галереи"
                  aria-label="Отвязать элемент галереи"
                  className="ml-0.5 shrink-0 rounded-full p-0.5 hover:bg-amber-400/20"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ) : null}
          </div>

          <StepNav active={activeStep} onSelect={focusStep} />

          <div className="flex flex-wrap items-center gap-2 lg:justify-end">
            <Button
              variant="outline"
              size="sm"
              className="h-8 border-zinc-700 bg-zinc-900/60 text-xs text-zinc-300 hover:border-zinc-500"
              onClick={refreshPreview}
              title="Сбросить кэш геометрии и перерисовать превью"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Обновить предпросмотр</span>
            </Button>
            <Button
              data-testid="bake-button"
              size="sm"
              className="h-8 bg-amber-400 text-xs font-semibold text-zinc-950 hover:bg-amber-300"
              disabled={baking || tooBig}
              onClick={() => runBake(true)}
              title={
                tooBig
                  ? 'Оценка размера превышает лимит — выпечка отключена'
                  : 'Сгенерировать Python-бейкер и запустить его на сервере'
              }
            >
              {baking ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <ChefHat className="h-3.5 w-3.5" />
              )}
              {baking ? 'Печём…' : 'Испечь SVG'}
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-8 border-zinc-700 bg-zinc-900/60 text-xs text-zinc-300 hover:border-zinc-500"
              onClick={downloadSvg}
              disabled={!result?.svg}
              title="Скачать запечённый SMIL-SVG"
            >
              <Download className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Скачать .svg</span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-8 border-zinc-700 bg-zinc-900/60 text-xs text-zinc-300 hover:border-zinc-500"
              onClick={downloadPython}
              disabled={generating}
              title="Скачать Python-бейкер (стандартная библиотека 3.8+)"
            >
              {generating ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <FileCode2 className="h-3.5 w-3.5" />
              )}
              <span className="hidden sm:inline">Скачать .py</span>
            </Button>
            <span className="mx-1 hidden h-5 w-px bg-zinc-800 lg:block" aria-hidden />
            <Button
              variant="outline"
              size="sm"
              className="h-8 border-zinc-700 bg-zinc-900/60 text-xs text-zinc-300 hover:border-zinc-500"
              onClick={() => void openGalleryPanel()}
              title="Локальная галерея сохранённых сцен (50 стартовых вариаций)"
            >
              <Images className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Галерея</span>
              {galleryList?.items.length ? (
                <span className="hidden font-mono text-[10px] text-zinc-500 lg:inline">
                  {galleryList.items.length}
                </span>
              ) : null}
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-8 border-zinc-700 bg-zinc-900/60 text-xs text-zinc-300 hover:border-zinc-500"
              onClick={downloadBakeDiagnostics}
              title="Скачать последние снимки настроек и результаты выпечки без ключей AI"
            >
              <FileCode2 className="h-3.5 w-3.5" />
              <span className="hidden lg:inline">Диагностика</span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              className={cn(
                'h-8 border-zinc-700 bg-zinc-900/60 text-xs text-zinc-300 hover:border-zinc-500',
                agentPending && 'border-amber-400/60 text-amber-300'
              )}
              onClick={() => setConnectionOpen(true)}
              title="Настройки подключений локальных AI-провайдеров"
            >
              <Bot className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">AI &amp; MCP</span>
              {agentPending ? (
                <span className="rounded-full bg-amber-400 px-1.5 text-[9px] font-semibold text-zinc-950">
                  !
                </span>
              ) : null}
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-8 border-zinc-700 bg-zinc-900/60 text-xs text-zinc-300 hover:border-zinc-500"
              onClick={() => resetAll({ unbindGallery: false })}
              title="Сбросить все 5 секций к базовым значениям (прозрачности = 1, скругление фона = 0)"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Сбросить всё</span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-8 border-zinc-700 bg-zinc-900/60 text-xs text-zinc-300 hover:border-zinc-500"
              onClick={() => resetAll({ unbindGallery: true })}
              title="Сбросить сессию и отвязать открытый элемент галереи (новая сцена с нуля)"
            >
              <FilePlus2 className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Создать новый</span>
            </Button>
            {agentPending ? (
              <Button
                size="sm"
                className="h-8 gap-1.5 bg-amber-400 text-xs font-semibold text-zinc-950 hover:bg-amber-300"
                onClick={() => void applyAgentState()}
                title="Агент изменил конфигурацию через MCP — применить её в конструкторе"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Обновить от агента</span>
              </Button>
            ) : null}
          </div>
        </div>
      </header>

      <div className={cn('grid min-h-0 flex-1 grid-cols-1', GRID_TEMPLATES[gridKey])}>
        <aside className="order-2 min-h-0 min-w-0 lg:order-1">
          <PanelShell
            title="Сцена и AI"
            side="left"
            collapsed={leftCollapsed}
            onToggleCollapsed={(collapsed) => toggleSidebarCollapsed('left', collapsed)}
            widthMode={sidebarLayout === 'leftHalf' ? 'half' : sidebarLayout === 'leftWide' ? 'wide' : 'default'}
            onSelectWidthMode={(mode) => selectSidebarWidth('left', mode)}
          >
            <Accordion type="multiple" value={leftOpen} onValueChange={setLeftOpen}>
              <SectionItem
                id="section-shape"
                title="Фигура"
                tone="amber"
                tip="Каталог фигур единого реестра (1D–10D): те же генераторы использует Python-бейкер, поэтому превью и файл согласованы. Счётчики вершин/рёбер вычисляются тем же кодом."
              >
                <ShapeSection
                  geometry={config.geometry}
                  onSelectShape={selectShape}
                  onChange={patchGeometry}
                />
              </SectionItem>
              <SectionItem
                id="section-rotation"
                title="Вращение/Проекция"
                tone="cyan"
                tip="Выбранные плоскости вращаются с одной общей угловой скоростью — один угол t на все матрицы. Петля анимации — один полный оборот 2π."
              >
                <RotationSection
                  geometry={config.geometry}
                  onChange={patchGeometry}
                  onApplyPreset={applyBakePreset}
                  activePresetId={activeBakePresetId}
                />
              </SectionItem>
              <SectionItem id="section-needle" title="AI · Чат и команды" tone={activeStep === 'ai-tools' ? 'blue' : 'sky'} forceMount tip="Выберите AI-провайдера, чтобы читать состояние сцены и управлять ею через инструменты Bakery. Ответы и результаты остаются в истории чата.">
                <AiPanel placement="left" connectionOpen={connectionOpen} onConnectionOpenChange={setConnectionOpen} onApplyAgentState={applyAgentState} onSyncWorkspace={syncWorkspaceForAgent} onRefreshGallery={refreshGallery} agentPending={agentPending} />
              </SectionItem>
            </Accordion>
          </PanelShell>
        </aside>

        <main className="order-1 flex min-h-0 min-w-0 flex-col gap-3 p-3 lg:order-2">
          <Viewport
            geometry={config.geometry}
            style={config.style}
            timing={config.timing}
            optimization={config.optimization}
            mode={previewMode}
            bakedSvg={result?.svg ?? null}
            refreshKey={refreshKey}
            estimateBytes={estimate}
            onModeChange={setPreviewMode}
          />
          <ResultStrip result={result} config={config} />
        </main>

        <aside className="order-3 min-h-0 min-w-0">
          <PanelShell
            title="Настройки и пайплайны"
            side="right"
            collapsed={rightCollapsed}
            onToggleCollapsed={(collapsed) => toggleSidebarCollapsed('right', collapsed)}
            widthMode={sidebarLayout === 'rightHalf' ? 'half' : sidebarLayout === 'rightWide' ? 'wide' : 'default'}
            onSelectWidthMode={(mode) => selectSidebarWidth('right', mode)}
          >
            <Accordion type="multiple" value={rightOpen} onValueChange={setRightOpen}>
              <SectionItem
                id="section-style"
                title="Стиль"
                tone="violet"
                tip="Внешний вид иконки: линии, вершины и фон. Прозрачность фона доступна в сплошном режиме; прозрачность линий сохраняется в SVG-атрибутах."
              >
                <StyleSection
                  style={config.style}
                  onChange={patchStyle}
                  dim={dim}
                  maxVertexIndex={counts.vertices}
                  lastPresetId={lastPresetId}
                  onApplyPreset={applyStylePresetById}
                />
              </SectionItem>
              <SectionItem
                id="section-animation"
                title="Анимация"
                tone="emerald"
                tip="Тайминги SMIL: длительность цикла, число ключевых кадров и сглаживание сегментов keySplines. Скорость — только для живого превью."
              >
                <AnimationSection timing={config.timing} onChange={patchTiming} />
              </SectionItem>
              <SectionItem
                id="section-optimization"
                title="Оптимизация"
                tone="emerald"
                tip="Рычаги размера файла: точность координат, прореживание рёбер (LOD), автоскрытие вершин и минификация разметки."
              >
                <OptimizationSection
                  optimization={config.optimization}
                  onChange={patchOptimization}
                  edgesAfterLod={lodEdges}
                  edgesTotal={counts.edges}
                />
              </SectionItem>
              <SectionItem
                id="section-baking"
                title="Бейкинг"
                tone="orange"
                tip="Параметры выходного SVG: viewBox, подгонка масштаба, имя файла и метаданные доступности."
              >
                <BakingSection
                  icon={config.icon}
                  access={config.access}
                  filename={config.filename}
                  onIconChange={patchIcon}
                  onAccessChange={patchAccess}
                  onFilenameChange={patchFilename}
                />
              </SectionItem>
              <SectionItem id="section-pipelines" title="AI · Пайплайны" tone="fuchsia" tip="Составляйте, редактируйте и сохраняйте последовательности действий для выбранного AI-провайдера.">
                <AiPanel placement="right" onApplyAgentState={applyAgentState} onSyncWorkspace={syncWorkspaceForAgent} onRefreshGallery={refreshGallery} agentPending={agentPending} />
              </SectionItem>
            </Accordion>
          </PanelShell>
        </aside>
      </div>

      <GalleryPanel
        open={galleryOpen}
        onOpenChange={setGalleryOpen}
        list={galleryList}
        loading={galleryLoading}
        boundId={openGalleryId}
        boundName={openGalleryName}
        saving={gallerySaving}
        onLoadItem={(id) => void loadGalleryItem(id)}
        onSaveNew={(name) => void saveToGallery(name)}
        onSaveChanges={() => void saveChangesToGallery()}
        onCreateNew={() => {
          resetAll({ unbindGallery: true });
          setGalleryOpen(false);
        }}
        onRename={(id, name) => void renameGalleryItem(id, name)}
        onDelete={(id) => void deleteGalleryItem(id)}
        onRefresh={() => void refreshGallery()}
      />

      <footer className="mt-auto shrink-0 border-t border-zinc-800/80 bg-zinc-950 px-3">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 py-1.5 text-[11px] text-zinc-500 lg:h-8 lg:flex-nowrap lg:items-center lg:py-0">
          <span className="min-w-0 truncate">
            {title} · {dim}D · {counts.vertices} верш. · {lodEdges}/{counts.edges} рёб.
            {openGalleryName ? ` · галерея: ${openGalleryName}` : ''}
          </span>
          <span
            className={cn(
              'font-mono',
              tooBig ? 'text-red-400' : warnSize ? 'text-amber-400' : 'text-zinc-500'
            )}
          >
            ~{formatBytes(estimate)}
            {tooBig ? ' — превышает лимит' : warnSize ? ' — большой файл' : ''}
          </span>
          <span className="lg:ml-auto whitespace-nowrap">
            SMIL · без JS в файле · Python 3.8+ stdlib
            {galleryList ? (galleryList.mode === 'fs' ? ' · галерея: ./gallery/' : ' · галерея: песочница') : ''}
          </span>
        </div>
      </footer>
    </div>
  );
}
