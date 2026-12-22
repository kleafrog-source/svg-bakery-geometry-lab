'use client';

import * as React from 'react';
import { ArrowDown, ArrowUp, Bot, Check, Loader2, Play, Plus, Save, Send, Wrench } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { CACTUS_PROMPTS, containsCyrillic } from '@/lib/mcp/cactusEnglish';

export type ProviderKind = 'ollama' | 'hermes' | 'atomic' | 'cactus' | 'custom' | 'builtin';
export interface ProviderConfig { kind: ProviderKind; baseUrl: string; model: string; apiKey: string }

export const PROVIDER_DEFAULTS: Record<ProviderKind, ProviderConfig> = {
  ollama: { kind: 'ollama', baseUrl: 'http://localhost:11434', model: '', apiKey: '' },
  hermes: { kind: 'hermes', baseUrl: 'http://localhost:8787', model: '', apiKey: '' },
  atomic: { kind: 'atomic', baseUrl: 'http://127.0.0.1:1337', model: '', apiKey: '' },
  cactus: { kind: 'cactus', baseUrl: 'http://127.0.0.1:8877', model: 'needle3', apiKey: '' },
  custom: { kind: 'custom', baseUrl: 'http://localhost:8000', model: '', apiKey: '' },
  builtin: { kind: 'builtin', baseUrl: '', model: 'z-ai-builtin', apiKey: '' },
};

function providerDisplayName(kind: ProviderKind): string {
  return PROVIDER_INFO[kind].label;
}

type ToolDef = { name: string; description: string; inputSchema: Record<string, unknown> };
type ResourceDef = { uri: string; name: string; description: string; mimeType?: string };
type ToolCall = { name: string; args: unknown; result: string };
type ChatTurn = { role: 'user' | 'assistant'; content: string; tools?: ToolCall[]; error?: boolean };
type PipelineStep = { id: string; title: string; tool: string; prompt: string };
type PipelinePreset = { id: string; name: string; description: string; steps: PipelineStep[]; builtin?: boolean };

interface AiPanelProps {
  placement: 'left' | 'right';
  connectionOpen?: boolean;
  onConnectionOpenChange?: (open: boolean) => void;
  onApplyAgentState: (quiet?: boolean) => Promise<void>;
  onSyncWorkspace: () => Promise<boolean>;
  onRefreshGallery: () => Promise<void>;
  agentPending: boolean;
}

const PROVIDER_INFO: Record<ProviderKind, { label: string; hint: string; fields: ('baseUrl' | 'apiKey' | 'model')[] }> = {
  ollama: { label: 'Local Ollama', hint: 'Локальный Ollama API.', fields: ['baseUrl', 'model'] },
  hermes: { label: 'Hermes Agent', hint: 'Отдельный локальный Hermes Agent endpoint.', fields: ['baseUrl', 'model', 'apiKey'] },
  atomic: { label: 'Atomic Chat', hint: 'Локальный API Atomic Chat.', fields: ['baseUrl', 'model', 'apiKey'] },
  cactus: { label: 'Cactus Needle', hint: 'Needle 2/3 через локальный Cactus runtime; доступен полный MCP Bakery.', fields: ['baseUrl', 'model'] },
  custom: { label: 'Custom Endpoint', hint: 'OpenAI-compatible endpoint.', fields: ['baseUrl', 'model', 'apiKey'] },
  builtin: { label: 'Демо', hint: 'Встроенный демо-провайдер.', fields: [] },
};

const ACTIVE_PROVIDER_STORAGE_KEY = 'svg-bakery-ai-provider';
const PROVIDER_CONFIGS_STORAGE_KEY = 'svg-bakery-ai-providers-v1';

function isProviderKind(value: unknown): value is ProviderKind {
  return typeof value === 'string' && value in PROVIDER_DEFAULTS;
}

function normalizeProviderConfig(kind: ProviderKind, value?: Partial<ProviderConfig>): ProviderConfig {
  const config = { ...PROVIDER_DEFAULTS[kind], ...value, kind };
  return kind === 'cactus'
    ? { ...config, baseUrl: 'http://127.0.0.1:8877', model: 'needle3' }
    : config;
}

function loadStoredProviderConfigs(): Partial<Record<ProviderKind, ProviderConfig>> {
  try {
    const raw = window.localStorage.getItem(PROVIDER_CONFIGS_STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const configs: Partial<Record<ProviderKind, ProviderConfig>> = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (!isProviderKind(key) || !value || typeof value !== 'object') continue;
      configs[key] = normalizeProviderConfig(key, value as Partial<ProviderConfig>);
    }
    return configs;
  } catch { /* storage is optional */ }
  return {};
}

function persistProviderConfig(provider: ProviderConfig) {
  try {
    const configs = loadStoredProviderConfigs();
    configs[provider.kind] = { ...provider };
    window.localStorage.setItem(PROVIDER_CONFIGS_STORAGE_KEY, JSON.stringify(configs));
    window.localStorage.setItem(ACTIVE_PROVIDER_STORAGE_KEY, JSON.stringify(provider));
  } catch { /* storage is optional */ }
}

function loadProviderConfig(kind: ProviderKind): ProviderConfig {
  return normalizeProviderConfig(kind, loadStoredProviderConfigs()[kind]);
}

function loadStoredProvider(): ProviderConfig {
  try {
    const raw = window.localStorage.getItem(ACTIVE_PROVIDER_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<ProviderConfig>;
      if (isProviderKind(parsed.kind)) {
        const savedConfigs = loadStoredProviderConfigs();
        return normalizeProviderConfig(parsed.kind, savedConfigs[parsed.kind] ?? parsed);
      }
    }
  } catch { /* storage is optional */ }
  return { ...PROVIDER_DEFAULTS.cactus };
}

function newId() { return globalThis.crypto?.randomUUID?.() ?? `step-${Date.now()}-${Math.random().toString(16).slice(2)}`; }

function shortContext(tool: string, result: string): string {
  try {
    const parsed = JSON.parse(result) as Record<string, unknown>;
    if (tool === 'get_workspace_state') {
      const catalog = Array.isArray(parsed.shapeCatalog) ? parsed.shapeCatalog as Record<string, unknown>[] : [];
      const styles = Array.isArray(parsed.stylePresets) ? parsed.stylePresets as Record<string, unknown>[] : [];
      const sections = parsed.sections as Record<string, unknown> | undefined;
      return JSON.stringify({
        current: parsed.workspace,
        figure: (sections?.figure as Record<string, unknown> | undefined),
        rotation: (sections?.rotationProjection as Record<string, unknown> | undefined),
        timing: (sections?.animationOptimization as Record<string, unknown> | undefined),
        validShapes: catalog.map((item) => [item.id, item.dimRange, Array.isArray(item.params) ? (item.params as Record<string, unknown>[]).map((p) => [p.key, p.min, p.max, p.default]) : []]),
        stylePresets: styles.map(({ id, name }) => ({ id, name })),
      }).slice(0, 2600);
    }
  } catch { /* compact the raw tool output below */ }
  return `${tool}: ${result}`.slice(0, 2200);
}

export function AiPanel({ placement, connectionOpen = false, onConnectionOpenChange, onApplyAgentState, onSyncWorkspace, onRefreshGallery, agentPending }: AiPanelProps) {
  const [provider, setProvider] = React.useState<ProviderConfig>(loadStoredProvider);
  const [health, setHealth] = React.useState<{ ok: boolean; models: string[]; error?: string } | null>(null);
  const [checking, setChecking] = React.useState(false);
  const [view, setView] = React.useState<'chat' | 'tools' | 'pipelines'>(placement === 'right' ? 'pipelines' : 'chat');
  const [tools, setTools] = React.useState<ToolDef[]>([]);
  const [resources, setResources] = React.useState<ResourceDef[]>([]);
  const [toolFilter, setToolFilter] = React.useState('');
  const [turns, setTurns] = React.useState<ChatTurn[]>([]);
  const [turnsHydrated, setTurnsHydrated] = React.useState(false);
  const [input, setInput] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [presets, setPresets] = React.useState<PipelinePreset[]>([]);
  const [selectedId, setSelectedId] = React.useState('needle-experiment-save');
  const [draft, setDraft] = React.useState<PipelinePreset | null>(null);
  const [pipelineMessage, setPipelineMessage] = React.useState('');
  const [pipelineProgress, setPipelineProgress] = React.useState('');
  const [failedStep, setFailedStep] = React.useState<number | null>(null);
  const [pipelineLog, setPipelineLog] = React.useState<string[]>([]);
  const [saving, setSaving] = React.useState(false);
  const [savingTranscript, setSavingTranscript] = React.useState(false);
  const [transcriptStatus, setTranscriptStatus] = React.useState('');
  const inputRef = React.useRef<HTMLTextAreaElement>(null);

  React.useEffect(() => {
    if (placement !== 'left') return;
    try {
      const stored = window.localStorage.getItem('svg-bakery-chat-turns-v1');
      const parsed: unknown = stored ? JSON.parse(stored) : [];
      if (Array.isArray(parsed)) {
        const valid = parsed.filter((turn): turn is ChatTurn => Boolean(turn && typeof turn === 'object' && ((turn as ChatTurn).role === 'user' || (turn as ChatTurn).role === 'assistant') && typeof (turn as ChatTurn).content === 'string'));
        setTurns(valid.slice(-2000));
      }
    } catch { /* local transcript recovery is best-effort */ }
    setTurnsHydrated(true);
  }, [placement]);

  React.useEffect(() => {
    if (placement !== 'left' || !turnsHydrated) return;
    try {
      if (turns.length) window.localStorage.setItem('svg-bakery-chat-turns-v1', JSON.stringify(turns));
      else window.localStorage.removeItem('svg-bakery-chat-turns-v1');
    } catch { /* the visible chat remains available if browser storage is full */ }
  }, [placement, turns, turnsHydrated]);

  React.useEffect(() => {
    persistProviderConfig(provider);
    window.dispatchEvent(new CustomEvent('svg-bakery-provider-change', { detail: provider }));
  }, [provider]);

  React.useEffect(() => {
    const syncProvider = (event: Event) => {
      const incoming = (event as CustomEvent<ProviderConfig>).detail;
      if (incoming && JSON.stringify(incoming) !== JSON.stringify(provider)) setProvider(incoming);
    };
    window.addEventListener('svg-bakery-provider-change', syncProvider);
    return () => window.removeEventListener('svg-bakery-provider-change', syncProvider);
  }, [provider]);

  React.useEffect(() => {
    let cancelled = false;
    void fetch('/api/mcp', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }) })
      .then((res) => res.json())
      .then((data: { result?: { tools?: ToolDef[] } }) => { if (!cancelled) setTools(data.result?.tools ?? []); })
      .catch(() => { if (!cancelled) setTools([]); });
    void fetch('/api/mcp', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'resources/list' }) })
      .then((res) => res.json())
      .then((data: { result?: { resources?: ResourceDef[] } }) => { if (!cancelled) setResources(data.result?.resources ?? []); })
      .catch(() => { if (!cancelled) setResources([]); });
    void fetch('/api/ai/pipelines')
      .then((res) => res.json())
      .then((data: { presets?: PipelinePreset[] }) => {
        if (!cancelled) {
          const items = data.presets ?? [];
          setPresets(items);
          if (!items.some((p) => p.id === selectedId) && items.length) setSelectedId(items[0].id);
        }
      })
      .catch(() => { if (!cancelled) setPipelineMessage('Не удалось загрузить список пайплайнов.'); });
    return () => { cancelled = true; };
  }, []);

  React.useEffect(() => {
    if (placement !== 'left') return;
    const receivePipelineTurn = (event: Event) => {
      const turn = (event as CustomEvent<ChatTurn>).detail;
      if (turn) setTurns((prev) => [...prev, turn]);
    };
    window.addEventListener('svg-bakery-pipeline-turn', receivePipelineTurn);
    return () => window.removeEventListener('svg-bakery-pipeline-turn', receivePipelineTurn);
  }, [placement]);

  React.useEffect(() => {
    const selectAiView = (event: Event) => {
      const id = (event as CustomEvent<string>).detail;
      if (id === 'ai-chat') setView('chat');
      if (id === 'ai-tools') setView('tools');
      if (id === 'ai-pipelines') setView('pipelines');
    };
    window.addEventListener('svg-bakery-focus', selectAiView);
    return () => window.removeEventListener('svg-bakery-focus', selectAiView);
  }, []);

  const patchProvider = (patch: Partial<ProviderConfig>) => {
    setProvider((prev) => ({ ...prev, ...patch }));
    setHealth(null);
  };

  const runHealthcheck = async () => {
    setChecking(true);
    try {
      const res = await fetch('/api/ai/health', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ provider }) });
      const data = await res.json() as { ok: boolean; models?: string[]; error?: string };
      setHealth({ ok: data.ok, models: data.models ?? [], error: data.error });
      if (data.ok && data.models?.length && !provider.model && provider.kind !== 'builtin') patchProvider({ model: data.models[0] });
    } catch (err) {
      setHealth({ ok: false, models: [], error: err instanceof Error ? err.message : String(err) });
    } finally { setChecking(false); }
  };

  const runRequest = async (text: string, expectedTool?: string) => {
    const res = await fetch('/api/ai/chat', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ provider, messages: [{ role: 'user', content: text }], ...(expectedTool ? { expectedTool } : {}) }),
    });
    return await res.json() as { ok: boolean; reply?: string; error?: string; executed?: ToolCall[]; reasoning?: string };
  };

  const sendMessage = async () => {
    const text = input.trim();
    if (!text || busy) return;
    setInput('');
    setTranscriptStatus('');
    setTurns((prev) => [...prev, { role: 'user', content: text }]);
    setBusy(true);
    try {
      if (!(await onSyncWorkspace())) throw new Error('Не удалось синхронизировать текущую сцену перед запросом. Запрос модели не отправлен.');
      const data = await runRequest(text);
      setTurns((prev) => [...prev, { role: 'assistant', content: data.ok ? (data.reply ?? '') : (data.error ?? 'Ошибка запроса к провайдеру'), tools: data.executed, error: !data.ok }]);
      if (data.executed?.some((t) => t.name.startsWith('configure_') || t.name === 'gallery_load')) await onApplyAgentState(true);
      if (data.executed?.some((t) => t.name === 'gallery_save' || t.name === 'gallery_update' || t.name === 'gallery_rename' || t.name === 'gallery_delete')) await onRefreshGallery();
    } catch (err) {
      setTurns((prev) => [...prev, { role: 'assistant', content: err instanceof Error ? err.message : String(err), error: true }]);
    } finally { setBusy(false); }
  };

  const appendToolPrompt = (tool: ToolDef) => {
    const prompt = provider.kind === 'cactus' ? (CACTUS_PROMPTS[tool.name] ?? ('Call ' + tool.name + ' using valid parameters.')) : tool.name === 'get_workspace_state'
      ? 'Прочитай и покажи полное состояние SVG Bakery.'
      : tool.name === 'gallery_list'
        ? 'Покажи список элементов галереи (только чтение).'
        : `Вызови инструмент ${tool.name}. Выбери подходящие параметры для текущей сцены согласно его схеме: ${JSON.stringify(tool.inputSchema)}.`;
    setInput(prompt);
    setView('chat');
    requestAnimationFrame(() => inputRef.current?.focus());
  };

  const selectedPreset = presets.find((p) => p.id === selectedId) ?? presets[0];
  const activePipeline = draft ?? selectedPreset ?? null;

  const saveTranscript = async () => {
    if (savingTranscript || turns.length === 0) return;
    setSavingTranscript(true);
    setTranscriptStatus('');
    try {
      const response = await fetch('/api/ai/chat-history', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider: { kind: provider.kind, label: assistantName, model: provider.model }, turns }),
      });
      const data = await response.json() as { ok?: boolean; filename?: string; error?: string };
      if (!response.ok || !data.ok || !data.filename) throw new Error(data.error ?? 'Не удалось сохранить переписку.');
      setTranscriptStatus(`Сохранено: chat-history/${data.filename}`);
    } catch (error) {
      setTranscriptStatus(error instanceof Error ? error.message : 'Не удалось сохранить переписку.');
    } finally {
      setSavingTranscript(false);
    }
  };

  const beginCopy = () => {
    if (!selectedPreset) return;
    setDraft({ ...structuredClone(selectedPreset), id: selectedPreset.builtin ? '' : selectedPreset.id, name: selectedPreset.builtin ? `${selectedPreset.name} — копия` : selectedPreset.name, builtin: false });
    setPipelineMessage('');
  };

  const beginNew = () => {
    setDraft({ id: '', name: 'Новый пайплайн', description: '', steps: [{ id: newId(), title: 'Шаг 1', tool: tools[0]?.name ?? 'get_workspace_state', prompt: 'Прочитай состояние Bakery.' }] });
    setPipelineMessage('');
  };

  const saveDraft = async () => {
    if (!draft || saving) return;
    setSaving(true);
    setPipelineMessage('');
    try {
      const res = await fetch('/api/ai/pipelines', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...draft, id: draft.id || undefined }) });
      const data = await res.json() as { ok: boolean; preset?: PipelinePreset; error?: string };
      if (!res.ok || !data.preset) throw new Error(data.error ?? `HTTP ${res.status}`);
      const refreshed = await fetch('/api/ai/pipelines').then((r) => r.json()) as { presets?: PipelinePreset[] };
      setPresets(refreshed.presets ?? []);
      setSelectedId(data.preset.id);
      setDraft(null);
      setPipelineMessage(`Сохранено на диске: pipeline-presets.json · ${data.preset.name}`);
    } catch (err) { setPipelineMessage(err instanceof Error ? err.message : String(err)); }
    finally { setSaving(false); }
  };

  const updateStep = (index: number, patch: Partial<PipelineStep>) => setDraft((prev) => prev ? { ...prev, steps: prev.steps.map((s, i) => i === index ? { ...s, ...patch } : s) } : prev);

  const runPipeline = async () => {
    const pipeline = activePipeline;
    if (!pipeline || busy) return;
    setTranscriptStatus('');
    setBusy(true);
    setPipelineMessage('');
    setFailedStep(null);
    setPipelineLog([]);
    let previous = '';
    const runId = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    try {
      if (!(await onSyncWorkspace())) {
        setPipelineMessage('Не удалось синхронизировать текущую сцену. Пайплайн не запущен.');
        return;
      }
      for (let i = 0; i < pipeline.steps.length; i++) {
        const step = pipeline.steps[i];
        const cactusStepTitle = provider.kind === 'cactus' ? step.tool.replaceAll('_', ' ') : step.title;
        const cactusPipelineName = provider.kind === 'cactus' ? (pipeline.id === 'needle-review-bake' ? 'Review and bake' : pipeline.id === 'needle-experiment-save' ? 'Full scene experiment' : 'Custom pipeline') : pipeline.name;
        setPipelineProgress(`${i + 1}/${pipeline.steps.length} · ${cactusStepTitle}`);
        let prompt: string;
        if (provider.kind === 'cactus') {
          if (pipeline.builtin) {
            prompt = step.tool === 'gallery_save'
              ? 'Save the current scene as a new gallery item named Needle experiment ' + runId + '. Do not overwrite any existing item.'
              : (CACTUS_PROMPTS[step.tool] ?? 'Use the selected tool with valid parameters.');
          } else if (containsCyrillic(step.prompt)) {
            setFailedStep(i);
            setPipelineMessage('Custom Cactus step prompts must be written in English. Nothing was sent to Needle.');
            setPipelineLog((prev) => [...prev, `Step ${i + 1}/${pipeline.steps.length} · blocked: custom prompt contains Cyrillic text.`]);
            return;
          } else {
            prompt = step.prompt.replaceAll('{{runId}}', runId);
          }
        } else {
          prompt = step.prompt.replaceAll('{{runId}}', runId);
        }
        if (previous && provider.kind !== 'cactus') prompt += `\n\nКонтекст предыдущих шагов этого pipeline (актуальные данные Bakery):\n${previous.slice(0, 4500)}`;
        const userTurn: ChatTurn = { role: 'user', content: `[${cactusPipelineName} · ${cactusStepTitle}] ${prompt}` };
        setTurns((prev) => [...prev, userTurn]);
        window.dispatchEvent(new CustomEvent('svg-bakery-pipeline-turn', { detail: userTurn }));
        let data: Awaited<ReturnType<typeof runRequest>>;
        try { data = await runRequest(prompt, step.tool); }
        catch (err) { data = { ok: false, error: err instanceof Error ? err.message : String(err) }; }
        const assistantTurn: ChatTurn = { role: 'assistant', content: data.ok ? (data.reply ?? '') : (data.error ?? (provider.kind === 'cactus' ? 'Step failed.' : 'Шаг не выполнен')), tools: data.executed, error: !data.ok };
        setTurns((prev) => [...prev, assistantTurn]);
        window.dispatchEvent(new CustomEvent('svg-bakery-pipeline-turn', { detail: assistantTurn }));
        const called = data.executed?.find((item) => item.name === step.tool);
        if (!data.ok || !called) {
          setFailedStep(i);
          setPipelineMessage(provider.kind === 'cactus' ? `Stopped at step ${i + 1}: ${data.error ?? `Needle did not call ${step.tool}`}` : `Остановлено на шаге ${i + 1}: ${data.error ?? `Needle не вызвал ${step.tool}`}`);
          setPipelineLog((prev) => [...prev, `${provider.kind === 'cactus' ? 'Step' : 'Шаг'} ${i + 1}/${pipeline.steps.length} · ${provider.kind === 'cactus' ? 'error' : 'ошибка'}: ${data.error ?? (provider.kind === 'cactus' ? 'tool did not complete' : 'инструмент не выполнен')}`]);
          return;
        }
        previous = shortContext(step.tool, called.result);
        if (step.tool.startsWith('configure_') || step.tool === 'gallery_load') {
          await onApplyAgentState(true);
          setPipelineLog((prev) => [...prev, `${provider.kind === 'cactus' ? 'Step' : 'Шаг'} ${i + 1}/${pipeline.steps.length} · ${cactusStepTitle}: ${provider.kind === 'cactus' ? 'scene updated in preview.' : 'сцена обновлена в предпросмотре.'}`]);
        } else {
          setPipelineLog((prev) => [...prev, `${provider.kind === 'cactus' ? 'Step' : 'Шаг'} ${i + 1}/${pipeline.steps.length} · ${cactusStepTitle}: ${provider.kind === 'cactus' ? 'completed.' : 'выполнено.'}`]);
        }
        if (['gallery_save', 'gallery_update', 'gallery_rename', 'gallery_delete'].includes(step.tool)) await onRefreshGallery();
      }
      setPipelineMessage(provider.kind === 'cactus' ? 'Pipeline completed. Results are available in chat and the step log.' : 'Пайплайн завершён. Результаты доступны в чате и журнале шагов.');
    } finally { setBusy(false); setPipelineProgress(''); }
  };

  const shownTools = tools.filter((tool) => `${tool.name} ${tool.description}`.toLowerCase().includes(toolFilter.toLowerCase()));
  const assistantName = providerDisplayName(provider.kind);

  return (
    <>
    <section className="flex h-[min(58vh,48rem)] min-h-[24rem] flex-col overflow-hidden rounded-lg border border-zinc-800 bg-zinc-950" aria-label={placement === 'left' ? `Чат и команды ${assistantName}` : `Пайплайны ${assistantName}`}>
      <header className="flex shrink-0 flex-wrap items-center gap-2 border-b border-zinc-800 px-3 py-2">
        <Bot className="h-4 w-4 text-amber-400" aria-hidden />
        <h2 className="text-xs font-semibold text-zinc-200">{placement === 'left' ? `${assistantName} · SVG Bakery` : `${assistantName} · Пайплайны`}</h2>
        <Badge variant="outline" className="border-zinc-700 text-[10px] text-zinc-400">{tools.length} инструментов</Badge>
        {placement === 'left' ? <Button variant="outline" size="sm" className="ml-auto h-6 gap-1 border-zinc-700 px-2 text-[10px]" onClick={() => void saveTranscript()} disabled={savingTranscript || turns.length === 0} title="Сохранить переписку в папку chat-history" aria-label="Сохранить переписку">
          {savingTranscript ? <Loader2 className="h-3 w-3 animate-spin" /> : <Save className="h-3 w-3" />}
          <span className="hidden sm:inline">{savingTranscript ? 'Сохраняю…' : 'Сохранить диалог'}</span>
        </Button> : null}
        {pipelineProgress ? <span className="text-[10px] text-amber-300" role="status">{pipelineProgress}</span> : null}
        {agentPending ? <Button size="sm" className="ml-auto h-6 bg-amber-400 px-2 text-[10px] text-zinc-950" onClick={() => void onApplyAgentState()}>Применить изменения</Button> : null}
      </header>
      {placement === 'left' && transcriptStatus ? <p className="shrink-0 truncate border-b border-zinc-800 px-3 py-1 text-[10px] text-zinc-400" role="status" title={transcriptStatus}>{transcriptStatus}</p> : null}

      {placement === 'left' ? <nav className="flex shrink-0 gap-1 border-b border-zinc-800 px-2 py-1" aria-label={`Разделы ${assistantName}`}>
        {([['chat', 'Чат'], ['tools', 'Команды']] as const).map(([id, label]) => (
          <Button key={id} variant={view === id ? 'secondary' : 'ghost'} size="sm" className="h-7 px-2 text-[11px]" onClick={() => setView(id)}>{label}</Button>
        ))}
        <Button variant="ghost" size="sm" className="h-7 px-2 text-[11px] text-sky-300" onClick={() => onConnectionOpenChange?.(true)}>Подключение</Button>
      </nav> : null}

      <div className="min-h-0 flex-1 overflow-hidden">
        {view === 'chat' ? (
          <div className="h-full space-y-2 overflow-y-auto px-3 py-2" aria-live="polite">
            {turns.length === 0 ? <p className="py-5 text-center text-xs text-zinc-500">Выберите команду или пайплайн либо задайте задачу {assistantName}. Ответы и результаты инструментов показываются здесь; изменения сцены применяются к превью.</p> : null}
            {turns.map((turn, i) => <article key={i} className={cn('max-w-[96%] rounded-md border px-2.5 py-2 text-xs', turn.role === 'user' ? 'ml-auto border-amber-500/20 bg-amber-400/10 text-amber-100' : turn.error ? 'border-red-500/30 bg-red-500/10 text-red-300' : 'mr-auto border-zinc-800 bg-zinc-900 text-zinc-200')}>
              <span className="mb-1 block text-[9px] font-semibold uppercase tracking-wide text-zinc-500">{turn.role === 'user' ? 'Вы' : assistantName}</span>
              <p className="whitespace-pre-wrap break-words">{turn.content}</p>
              {turn.tools?.map((tool, j) => <details key={j} className="mt-1.5 rounded border border-zinc-700/60 bg-zinc-950/70 px-2 py-1">
                <summary className="flex cursor-pointer items-center gap-1.5 font-mono text-[10px] text-zinc-300"><Wrench className="h-3 w-3 text-amber-400" />{tool.name}</summary>
                <pre className="mt-1 max-h-36 overflow-auto whitespace-pre-wrap break-all text-[10px] leading-relaxed text-zinc-400">{provider.kind === 'cactus' ? 'Arguments' : 'Аргументы'}: {JSON.stringify(tool.args)}{'\n'}{provider.kind === 'cactus' ? 'Result' : 'Результат'}: {tool.result}</pre>
              </details>)}
            </article>)}
            {busy ? <p className="flex items-center gap-2 py-1 text-[11px] text-zinc-500" role="status"><Loader2 className="h-3.5 w-3.5 animate-spin" /> {provider.kind === 'cactus' ? 'Needle is working…' : `${assistantName} выполняет запрос…`}</p> : null}
          </div>
        ) : null}

        {view === 'tools' ? <div className="flex h-full flex-col gap-2 p-2">
          <div className="flex items-center gap-2"><Input value={toolFilter} onChange={(e) => setToolFilter(e.target.value)} placeholder="Фильтр команд" className="h-7 border-zinc-700 bg-zinc-900 text-xs" aria-label="Фильтр команд" /><span className="shrink-0 text-[10px] text-zinc-500">{shownTools.length} / {tools.length}</span></div>
          <div className="shrink-0 rounded border border-zinc-800 bg-zinc-900/50 p-2 text-[10px] text-zinc-500"><b className="text-zinc-300">MCP пути</b><p className="mt-1 font-mono">POST /api/mcp · JSON-RPC 2.0</p><p className="font-mono">GET /api/mcp · описание сервера</p><p className="font-mono">GET /api/mcp?compact=1 · краткий каталог</p><p className="font-mono">GET /api/mcp?manifest=1 · конфигурация клиента</p><p className="mt-1">Ресурсы: {resources.map((r) => r.uri).join(' · ') || 'загрузка…'}</p><p className="font-mono">GET /api/ai/health · /api/ai/chat · /api/ai/pipelines</p></div>
          <div className="min-h-0 flex-1 space-y-1 overflow-y-auto pr-1">
            {shownTools.map((tool) => <article key={tool.name} className="rounded border border-zinc-800 bg-zinc-900/60 px-2 py-1.5">
              <div className="flex items-center gap-2"><Button variant="ghost" size="sm" className="h-6 min-w-0 justify-start gap-1.5 px-1 font-mono text-[11px] text-amber-200" onClick={() => appendToolPrompt(tool)} title="Подставить запрос в строку чата"><Plus className="h-3 w-3 shrink-0" />{tool.name}</Button><span className="ml-auto shrink-0 font-mono text-[9px] text-zinc-600">POST /api/mcp</span></div>
              <p className="pl-1 text-[10px] leading-snug text-zinc-500">{tool.description.split('\n[workspace now:')[0]}</p>
              <details className="pl-1"><summary className="cursor-pointer text-[10px] text-zinc-500">Параметры</summary><pre className="mt-1 max-h-28 overflow-auto whitespace-pre-wrap break-all text-[9px] text-zinc-500">{JSON.stringify(tool.inputSchema, null, 2)}</pre></details>
            </article>)}
          </div>
        </div> : null}

        {view === 'pipelines' ? <div className="flex h-full flex-col gap-2 overflow-y-auto p-2">
          <div className="flex flex-wrap items-center gap-2">
            <Select value={selectedId} onValueChange={(v) => { setSelectedId(v); setDraft(null); setPipelineMessage(''); }}>
              <SelectTrigger className="h-8 min-w-48 flex-1 border-zinc-700 bg-zinc-900 text-xs"><SelectValue placeholder="Выберите пайплайн" /></SelectTrigger>
              <SelectContent className="border-zinc-700 bg-zinc-900">{presets.map((p) => <SelectItem key={p.id} value={p.id} className="text-xs">{p.name}{p.builtin ? ' · встроенный' : ' · сохранённый'}</SelectItem>)}</SelectContent>
            </Select>
            <Button variant="outline" size="sm" className="h-8 gap-1 border-zinc-700 text-[10px]" onClick={beginCopy} disabled={!selectedPreset}><Plus className="h-3 w-3" />Изменить шаги</Button>
            <Button variant="outline" size="sm" className="h-8 gap-1 border-zinc-700 text-[10px]" onClick={beginNew}><Plus className="h-3 w-3" />Новый</Button>
            <Button size="sm" className="h-8 gap-1 bg-amber-400 text-[10px] text-zinc-950 hover:bg-amber-300" onClick={() => void runPipeline()} disabled={busy || !activePipeline?.steps.length}><Play className="h-3 w-3" />Запустить</Button>
          </div>
          {activePipeline ? <p className="text-[10px] leading-snug text-zinc-500">{activePipeline.description || 'Пользовательский пайплайн.'} · {activePipeline.steps.length} шагов</p> : <p className="text-xs text-zinc-500">Загрузка пресетов…</p>}
          {draft ? <div className="flex min-h-0 flex-1 flex-col gap-2 rounded border border-amber-500/30 bg-zinc-900/40 p-2">
            <div className="flex gap-2"><Input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} className="h-7 border-zinc-700 bg-zinc-900 text-xs" aria-label="Имя пайплайна" /><Button size="sm" className="h-7 gap-1 bg-amber-400 px-2 text-[10px] text-zinc-950" onClick={() => void saveDraft()} disabled={saving}><Save className="h-3 w-3" />Сохранить на диске</Button></div>
            <Input value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} placeholder="Краткое описание" className="h-7 border-zinc-700 bg-zinc-900 text-xs" aria-label="Описание пайплайна" />
            <div className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">{draft.steps.map((step, index) => <div key={step.id} className={cn('space-y-1 rounded border bg-zinc-950/70 p-2', failedStep === index ? 'border-red-500/60' : 'border-zinc-800')}>
              <div className="flex gap-2"><Input value={step.title} onChange={(e) => updateStep(index, { title: e.target.value })} className="h-7 flex-1 border-zinc-700 bg-zinc-900 text-[10px]" aria-label={`Название шага ${index + 1}`} /><select value={step.tool} onChange={(e) => updateStep(index, { tool: e.target.value })} className="h-7 max-w-56 rounded border border-zinc-700 bg-zinc-900 px-2 font-mono text-[10px] text-zinc-300" aria-label={`Инструмент шага ${index + 1}`}>{tools.map((tool) => <option key={tool.name} value={tool.name}>{tool.name}</option>)}</select><Button variant="ghost" size="sm" className="h-7 w-7 px-1 text-zinc-400" onClick={() => setDraft((prev) => { if (!prev || index === 0) return prev; const steps = [...prev.steps]; [steps[index - 1], steps[index]] = [steps[index], steps[index - 1]]; return { ...prev, steps }; })} disabled={index === 0} aria-label={`Переместить шаг ${index + 1} выше`}><ArrowUp className="h-3 w-3" /></Button><Button variant="ghost" size="sm" className="h-7 w-7 px-1 text-zinc-400" onClick={() => setDraft((prev) => { if (!prev || index === prev.steps.length - 1) return prev; const steps = [...prev.steps]; [steps[index + 1], steps[index]] = [steps[index], steps[index + 1]]; return { ...prev, steps }; })} disabled={index === draft.steps.length - 1} aria-label={`Переместить шаг ${index + 1} ниже`}><ArrowDown className="h-3 w-3" /></Button><Button variant="ghost" size="sm" className="h-7 px-2 text-[10px] text-zinc-400" onClick={() => setDraft((prev) => prev ? { ...prev, steps: prev.steps.filter((_, i) => i !== index) } : prev)} disabled={draft.steps.length === 1} aria-label={`Удалить шаг ${index + 1}`}>×</Button></div>
              <Textarea value={step.prompt} onChange={(e) => updateStep(index, { prompt: e.target.value })} rows={2} className="min-h-14 resize-y border-zinc-700 bg-zinc-900 text-[10px] leading-snug" aria-label={`Инструкция шага ${index + 1}`} />
            </div>)}</div>
            <div className="flex gap-2"><Button variant="outline" size="sm" className="h-7 gap-1 border-zinc-700 text-[10px]" onClick={() => setDraft((prev) => prev ? { ...prev, steps: [...prev.steps, { id: newId(), title: `Шаг ${prev.steps.length + 1}`, tool: tools[0]?.name ?? 'get_workspace_state', prompt: 'Прочитай состояние Bakery.' }] } : prev)} disabled={draft.steps.length >= 24}><Plus className="h-3 w-3" />Добавить шаг</Button><Button variant="ghost" size="sm" className="h-7 text-[10px] text-zinc-400" onClick={() => setDraft(null)}>Отмена</Button></div>
          </div> : activePipeline ? <ol className="min-h-0 flex-1 space-y-1 overflow-y-auto pr-1">{activePipeline.steps.map((step, index) => <li key={step.id} className="flex items-center gap-2 rounded border border-zinc-800 bg-zinc-900/50 px-2 py-1.5 text-[10px]"><span className="w-5 shrink-0 text-right font-mono text-zinc-600">{index + 1}.</span><span className="min-w-0 flex-1 truncate text-zinc-300">{step.title}</span><code className="shrink-0 text-amber-300/80">{step.tool}</code></li>)}</ol> : null}
          {pipelineMessage ? <div className="shrink-0 space-y-1 rounded border border-zinc-800 bg-zinc-900/70 p-2" role="status"><p className={cn('text-[10px]', failedStep !== null ? 'text-red-300' : 'text-amber-200')}>{pipelineMessage}</p>{failedStep !== null ? <Button variant="outline" size="sm" className="h-7 border-red-500/40 text-[10px] text-red-200" onClick={beginCopy}>Исправить шаги этого пресета</Button> : null}</div> : null}
          {pipelineLog.length ? <ol className="max-h-28 shrink-0 space-y-1 overflow-y-auto rounded border border-zinc-800 bg-zinc-900/50 p-2 text-[10px] text-zinc-400">{pipelineLog.map((line, i) => <li key={i}>{line}</li>)}</ol> : null}
          <p className="shrink-0 text-[9px] text-zinc-600">Сохранённые пресеты лежат в pipeline-presets.json рядом с Bakery. Экспериментальный пресет добавляет новый элемент галереи и не перезаписывает существующие.</p>
        </div> : null}
      </div>

      {view === 'chat' || view === 'tools' ? <form className="flex shrink-0 items-end gap-2 border-t border-zinc-800 p-2" onSubmit={(e) => { e.preventDefault(); void sendMessage(); }}>
        <Textarea ref={inputRef} rows={1} value={input} onChange={(e) => setInput(e.target.value)} placeholder={`Сообщение ${assistantName}…`} className="chat-composer-scrollbar min-h-8 max-h-80 min-w-0 flex-1 resize-none overflow-y-auto border-zinc-700 bg-zinc-900 px-2 py-1.5 text-xs leading-4" aria-label={`Сообщение ${assistantName}`} />
        <Button type="submit" size="sm" className="h-8 w-9 shrink-0 bg-amber-400 p-0 text-zinc-950 hover:bg-amber-300" disabled={busy || !input.trim()} aria-label="Отправить">{busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}</Button>
      </form> : null}
    </section>
    <Dialog open={connectionOpen} onOpenChange={(value) => onConnectionOpenChange?.(value)}>
      <DialogContent className="max-w-3xl border-zinc-800 bg-zinc-950 text-zinc-100">
        <DialogHeader>
          <DialogTitle>Подключение AI-провайдера</DialogTitle>
          <DialogDescription>Настройки хранятся локально в браузере этой Bakery.</DialogDescription>
        </DialogHeader>
        <Tabs value={provider.kind} onValueChange={(value) => {
          if (!isProviderKind(value)) return;
          persistProviderConfig(provider);
          setProvider(loadProviderConfig(value));
          setHealth(null);
        }}>
          <TabsList className="h-auto w-full flex-wrap justify-start bg-zinc-900 p-1">{(Object.keys(PROVIDER_INFO) as ProviderKind[]).map((kind) => <TabsTrigger key={kind} value={kind} className="h-7 whitespace-nowrap px-2 text-[10px]">{PROVIDER_INFO[kind].label}</TabsTrigger>)}</TabsList>
          <TabsContent value={provider.kind} className="mt-3 space-y-3">
            <p className="text-xs text-zinc-400">{PROVIDER_INFO[provider.kind].hint}</p>
            <div className="flex flex-wrap items-end gap-3">{PROVIDER_INFO[provider.kind].fields.map((field) => <div key={field} className="min-w-48 flex-1 space-y-1"><Label className="text-xs text-zinc-400">{{ baseUrl: 'Base URL', model: 'Модель', apiKey: 'API key' }[field]}</Label><Input value={provider[field]} onChange={(e) => patchProvider({ [field]: e.target.value })} type={field === 'apiKey' ? 'password' : 'text'} className="h-9 border-zinc-700 bg-zinc-900 font-mono text-xs" /></div>)}<Button variant="outline" size="sm" className="h-9 gap-1 border-zinc-700 text-xs" onClick={() => void runHealthcheck()} disabled={checking}>{checking ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}Проверить</Button></div>
            {health ? <p className={cn('text-xs', health.ok ? 'text-emerald-400' : 'text-red-400')}>{health.ok ? `Доступен · ${health.models.join(', ') || provider.model || 'health OK'}` : health.error}</p> : null}
            {provider.kind === 'cactus' ? <p className="text-xs text-zinc-500">Cactus sandbox: http://127.0.0.1:8877 · модель Needle 3. Внешние провайдеры Bakery не вызывает автоматически.</p> : null}
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
    </>
  );
}
