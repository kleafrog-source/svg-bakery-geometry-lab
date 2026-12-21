import { randomUUID } from 'crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'fs';
import { join } from 'path';

export interface NeedlePipelineStep {
  id: string;
  title: string;
  tool: string;
  prompt: string;
}

export interface NeedlePipelinePreset {
  id: string;
  name: string;
  description: string;
  steps: NeedlePipelineStep[];
  builtin?: boolean;
}

export const BUILTIN_NEEDLE_PIPELINES: NeedlePipelinePreset[] = [
  {
    id: 'needle-review-bake',
    name: 'Проверить сцену и испечь',
    description: 'Снять состояние, оценить размер и запечь SVG. Без сохранения в галерею.',
    builtin: true,
    steps: [
      { id: 'state', title: 'Прочитать сцену', tool: 'get_workspace_state', prompt: 'Прочитай полное текущее состояние Bakery и каталог фигур. Не меняй сцену.' },
      { id: 'estimate', title: 'Оценить результат', tool: 'estimate_animation_metrics', prompt: 'Оцени текущую сцену и риски превышения лимита. Не меняй настройки.' },
      { id: 'bake', title: 'Испечь SVG', tool: 'bake_svg', prompt: 'Запеки текущую сцену в SVG и сообщи результат.' },
    ],
  },
  {
    id: 'needle-experiment-save',
    name: 'Эксперимент по всем разделам → галерея',
    description: 'Needle последовательно выбирает фигуру, проекцию, стиль и анимацию, затем оценивает, печёт и сохраняет новый элемент.',
    builtin: true,
    steps: [
      { id: 'state', title: 'Прочитать сцену и каталог', tool: 'get_workspace_state', prompt: 'Прочитай полное состояние сцены, список фигур и стиль-пресеты. Не меняй сцену.' },
      { id: 'shape', title: 'Выбрать новую фигуру', tool: 'configure_shape', prompt: 'По текущему состоянию и каталогу выбери визуально выразительную фигуру с размерностью 3–6. Если возможно, выбери форму или размерность, отличающуюся от текущей. Для параметрической фигуры задай допустимые параметры. Вызови только configure_shape.' },
      { id: 'projection', title: 'Настроить проекцию', tool: 'configure_rotation_projection', prompt: 'Выбери интересующие плоскости вращения, дистанцию проекции и режим изометрии для текущей фигуры. Вызови только configure_rotation_projection.' },
      { id: 'style', title: 'Создать стиль', tool: 'configure_style', prompt: 'По состоянию и пресетам выбери один уместный стиль-пресет и при необходимости настрой цвет линий, вершин и свечение так, чтобы результат отличался от предыдущего. Вызови только configure_style.' },
      { id: 'motion', title: 'Настроить движение и оптимизацию', tool: 'configure_animation_optimization', prompt: 'Подбери длительность, число кадров, сглаживание, точность и LOD для выразительной анимации с разумным размером файла. Вызови только configure_animation_optimization.' },
      { id: 'estimate', title: 'Проверить ограничения', tool: 'estimate_animation_metrics', prompt: 'Оцени размер и сложность настроенной сцены. Не меняй конфигурацию.' },
      { id: 'bake', title: 'Испечь SVG', tool: 'bake_svg', prompt: 'Запеки настроенную сцену в SVG и проверь отчёт топологии и цикла.' },
      { id: 'save', title: 'Сохранить новую работу', tool: 'gallery_save', prompt: 'Сохрани текущую сцену как новый элемент галереи с именем «Needle experiment {{runId}}». Не перезаписывай существующие элементы.' },
    ],
  },
];

const VALID_TOOLS = new Set([
  'get_workspace_state', 'estimate_animation_metrics', 'configure_shape',
  'configure_rotation_projection', 'configure_style', 'configure_animation_optimization',
  'bake_svg', 'gallery_list', 'gallery_load', 'gallery_save', 'gallery_update',
  'gallery_rename', 'gallery_delete',
]);

function storagePath(): string {
  return process.env.SVG_BAKERY_PIPELINE_PRESETS || join(process.cwd(), 'pipeline-presets.json');
}

function readSaved(): NeedlePipelinePreset[] {
  const file = storagePath();
  if (!existsSync(file)) return [];
  try {
    const parsed: unknown = JSON.parse(readFileSync(file, 'utf8'));
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(validatePreset).map((p) => ({ ...p, builtin: false }));
  } catch {
    return [];
  }
}

function validatePreset(value: unknown): value is NeedlePipelinePreset {
  if (!value || typeof value !== 'object') return false;
  const p = value as Partial<NeedlePipelinePreset>;
  return typeof p.id === 'string' && p.id.startsWith('custom-') &&
    typeof p.name === 'string' && p.name.trim().length > 0 && p.name.length <= 100 &&
    typeof p.description === 'string' && p.description.length <= 500 &&
    Array.isArray(p.steps) && p.steps.length > 0 && p.steps.length <= 24 &&
    p.steps.every((s) => !!s && typeof s.id === 'string' && typeof s.title === 'string' &&
      s.title.length <= 100 && typeof s.tool === 'string' && VALID_TOOLS.has(s.tool) &&
      typeof s.prompt === 'string' && s.prompt.trim().length > 0 && s.prompt.length <= 4000);
}

export function listNeedlePipelines(): NeedlePipelinePreset[] {
  return [...BUILTIN_NEEDLE_PIPELINES, ...readSaved()];
}

export function saveNeedlePipeline(input: unknown): NeedlePipelinePreset | null {
  const candidate = input && typeof input === 'object'
    ? { ...(input as Record<string, unknown>), id: (input as Record<string, unknown>).id || `custom-${randomUUID()}` }
    : input;
  if (!validatePreset(candidate)) return null;
  const saved = readSaved();
  const preset = { ...candidate, builtin: false };
  const index = saved.findIndex((item) => item.id === preset.id);
  if (index === -1) saved.push(preset);
  else saved[index] = preset;
  const file = storagePath();
  mkdirSync(join(file, '..'), { recursive: true });
  const temp = `${file}.${randomUUID()}.tmp`;
  writeFileSync(temp, JSON.stringify(saved, null, 2) + '\n', { encoding: 'utf8', flag: 'wx' });
  renameSync(temp, file);
  return preset;
}
