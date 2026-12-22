// Серверное состояние воркспейса SVG Bakery: единая точка истины для
// MCP-агентов и UI. Модульный синглтон в памяти Next.js-сервера.
//
// - UI пушит конфигурацию (origin 'ui') при выпечке/сохранении;
// - MCP-инструменты мутируют её (origin 'agent');
// - UI опрашивает GET /api/workspace и применяет изменения агента.
import { cleanDefaults, DEFAULT_CONFIG, type BakeConfig } from '@/lib/baker/config';

export type WorkspaceOrigin = 'init' | 'ui' | 'agent';

export interface WorkspaceSnapshot {
  config: BakeConfig;
  /** Ревизия растёт на каждое изменение (UI или агент). */
  revision: number;
  updatedAt: string;
  origin: WorkspaceOrigin;
}

function cloneConfig<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

/**
 * Состояние воркспейса держим в globalThis: в dev-режиме HMR пересоздаёт
 * модули, а маршруты /api/mcp, /api/workspace, /api/ai/chat обязаны видеть
 * ОДНО и то же состояние (иначе агент и UI разойдутся).
 */
const state = globalRef<WorkspaceSnapshot>('svgBakeryWorkspace', () => ({
  config: cloneConfig(DEFAULT_CONFIG),
  revision: 0,
  updatedAt: new Date().toISOString(),
  origin: 'init' as WorkspaceOrigin,
}));

function globalRef<T>(key: string, init: () => T): T {
  const g = globalThis as Record<string, unknown> & { [k: string]: unknown };
  if (!(key in g)) g[key] = init();
  return g[key] as T;
}

export function getWorkspace(): WorkspaceSnapshot {
  return state;
}

export function setWorkspaceConfig(config: BakeConfig, origin: WorkspaceOrigin): WorkspaceSnapshot {
  state.config = cloneConfig(config);
  state.revision = state.revision + 1;
  state.updatedAt = new Date().toISOString();
  state.origin = origin;
  return state;
}

/** Мутирует текущую конфигурацию атомарно (для MCP-инструментов). */
export function mutateWorkspaceConfig(
  mutator: (draft: BakeConfig) => BakeConfig,
  origin: WorkspaceOrigin = 'agent'
): WorkspaceSnapshot {
  return setWorkspaceConfig(mutator(state.config), origin);
}

/** Сбрасывает воркспейс к чистым базовым значениям (прозрачности = 1, скругление фона = 0). */
export function resetWorkspace(origin: WorkspaceOrigin = 'agent'): WorkspaceSnapshot {
  return setWorkspaceConfig(cleanDefaults(), origin);
}
