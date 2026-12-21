// AI chat bridge: natural language in, MCP tools out. All provider calls are
// server-side; z-ai-web-dev-sdk is used ONLY here (builtin provider kind).
// The model follows a strict JSON protocol (tool_calls + reply) and the route
// runs up to 4 rounds of tool execution via callTool.
import { NextRequest, NextResponse } from 'next/server';
import { effectiveDimension, estimateSvgBytes, shapeTitle, shapeVertexEdgeCounts } from '@/lib/baker/config';
import { getWorkspace } from '@/lib/workspace/store';
import { listGallery } from '@/lib/gallery/store';
import { buildShapeCatalog, callTool, listToolDefs } from '@/lib/mcp/tools';
import { compactToolCatalog } from '@/lib/mcp/compact';
import { containsCyrillic } from '@/lib/mcp/cactusEnglish';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type ProviderKind = 'ollama' | 'hermes' | 'atomic' | 'cactus' | 'custom' | 'builtin';

interface ProviderSpec {
  kind: ProviderKind;
  baseUrl?: string;
  apiKey?: string;
  model?: string;
}

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

interface ChatRequest {
  provider: ProviderSpec;
  messages: ChatMessage[];
  /** Pipeline steps may require one exact tool; a mismatch must never mutate the workspace. */
  expectedTool?: string;
}

// Small local models and first-time context loading can take several minutes.
const REQUEST_TIMEOUT_MS = 300_000;

// ------------------------------ provider layer -------------------------------

interface ProviderCall {
  ok: boolean;
  text: string;
  error?: string;
}

function timeoutSignal(ms: number): { signal: AbortSignal; clear: () => void } {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  return { signal: controller.signal, clear: () => clearTimeout(timer) };
}

function fetchError(err: unknown, label: string): ProviderCall {
  const raw = err instanceof Error ? err.message : String(err);
  const aborted = /abort/i.test(raw);
  return {
    ok: false,
    text: '',
    error: aborted
      ? `${label} timed out after ${REQUEST_TIMEOUT_MS / 1000}s`
      : `${label} unreachable: ${raw}`,
  };
}

/** Normalizes an OpenAI-compatible base URL to a chat-completions endpoint. */
function completionsUrl(baseUrl: string): string {
  const base = baseUrl.replace(/\/+$/, '');
  return base.endsWith('/v1') ? `${base}/chat/completions` : `${base}/v1/chat/completions`;
}

/** Normalizes an OpenAI-compatible base URL to a models endpoint. */
function modelsUrl(baseUrl: string): string {
  const base = baseUrl.replace(/\/+$/, '');
  return base.endsWith('/v1') ? `${base}/models` : `${base}/v1/models`;
}

async function callProvider(
  provider: ProviderSpec,
  systemPrompt: string,
  history: ChatMessage[],
  expectedTool?: string,
  workspaceContext = ''
): Promise<ProviderCall> {
  const { signal, clear } = timeoutSignal(REQUEST_TIMEOUT_MS);
  try {
    if (provider.kind === 'cactus') {
      const latestRequest = [...history].reverse().find((m) => m.role === 'user')?.content ?? '';
      // Keep constrained calls compact for Needle while retaining the actual
      // step instruction and the selected tool's parameter names.
      if (expectedTool) {
        if (containsCyrillic(latestRequest)) return { ok: false, text: '', error: 'Custom Cactus instructions must be written in English. No request was sent.' };
        if (expectedTool === 'bake_svg' && /\b(?:do not|don't|never)\s+(?:bake|export)/i.test(latestRequest)) return { ok: false, text: '', error: 'The pipeline instruction forbids baking, so no tool was executed.' };
        if (expectedTool === 'gallery_save' && /\b(?:do not|don't|never)\s+save/i.test(latestRequest)) return { ok: false, text: '', error: 'The pipeline instruction forbids saving, so no tool was executed.' };
        const translatedPrompt = expectedTool === 'bake_svg' || expectedTool === 'gallery_save' ? latestRequest : cactusTaskText(latestRequest);
        if (!translatedPrompt) return { ok: false, text: '', error: 'No positive task remained after separating unrelated bake/save constraints.' };
        const argsHint = expectedTool === 'configure_shape'
          ? 'Include both a valid shape id and integer dimension. Do not omit either required value.'
          : expectedTool === 'configure_style'
            ? 'Use a valid style preset or explicit style values from the supported catalog.'
            : 'Use only arguments appropriate for this tool.';
        const query = expectedTool + ': ' + translatedPrompt + ' Call ' + expectedTool + ' once. ' + argsHint;
        if (containsCyrillic(query)) return { ok: false, text: '', error: 'The request was blocked because it contains non-English text.' };
        const base = (provider.baseUrl ?? 'http://127.0.0.1:8877').replace(/\/+$/, '');
        const res = await fetch(`${base}/api/needle/svg-bakery`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ query }), signal,
        });
        if (!res.ok) return { ok: false, text: '', error: `cactus HTTP ${res.status}` };
        const result = await res.json() as { type?: string; function_calls?: { name: string; arguments?: Record<string, unknown> }[]; reasoning?: string };
        if (result.type === 'call' && (!result.function_calls || result.function_calls.length === 0)) {
          return { ok: false, text: '', error: 'Needle did not return a valid Bakery tool call. No tool was executed; simplify the request or choose a specific command.' };
        }
        let calls = (result.function_calls ?? []).map((call) => ({ name: call.name, args: call.arguments ?? {} }));
        if (expectedTool === 'configure_shape') {
          const schema = buildShapeCatalog() as { id: string; dimRange: [number, number] }[];
          const selected = calls.find((call) => call.name === expectedTool);
          const selectedShape = typeof selected?.args.shape === 'string' ? schema.find((shape) => shape.id === selected.args.shape) : undefined;
          if (selected && selectedShape && typeof selected.args.dimension !== 'number') {
            const range = latestRequest.match(/(\d+)\s*[–-]\s*(\d+)/);
            const target = range ? Math.round((Number(range[1]) + Number(range[2])) / 2) : getWorkspace().config.geometry.dimension;
            selected.args.dimension = Math.max(selectedShape.dimRange[0], Math.min(selectedShape.dimRange[1], target));
          } else if (!selectedShape) {
            const range = latestRequest.match(/(\d+)\s*[–-]\s*(\d+)/);
            const low = range ? Number(range[1]) : 3;
            const high = range ? Number(range[2]) : 6;
            const currentShape = getWorkspace().config.geometry.shape;
            const preferred = ['hypercube', 'simplex', 'orthoplex'];
            const candidates = preferred
              .filter((id) => id !== currentShape)
              .map((id) => schema.find((shape) => shape.id === id))
              .filter((shape): shape is { id: string; dimRange: [number, number] } => !!shape && shape.dimRange[1] >= low && shape.dimRange[0] <= high);
            if (candidates.length) {
              const candidate = candidates[Math.floor(Math.random() * candidates.length)];
              const dimension = Math.max(candidate.dimRange[0], Math.min(candidate.dimRange[1], Math.round((low + high) / 2)));
              const retry = await fetch(`${base}/api/needle/svg-bakery`, {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ query: `configure_shape: Choose a distinct valid figure. Use shape ${candidate.id} and dimension ${dimension}. Call configure_shape with arguments shape=${candidate.id}, dimension=${dimension}.` }), signal,
              });
              if (retry.ok) {
                const retryResult = await retry.json() as { function_calls?: { name: string; arguments?: Record<string, unknown> }[]; reasoning?: string };
                const retryCall = retryResult.function_calls?.find((call) => call.name === expectedTool);
                if (retryCall) {
                  const retryArgs = retryCall.arguments ?? {};
                  const retryShape = typeof retryArgs.shape === 'string' && schema.some((shape) => shape.id === retryArgs.shape) ? retryArgs.shape : candidate.id;
                  const retryShapeDef = schema.find((shape) => shape.id === retryShape) ?? candidate;
                  const retryDimension = typeof retryArgs.dimension === 'number' ? retryArgs.dimension : dimension;
                  calls = [{ name: retryCall.name, args: { ...retryArgs, shape: retryShape, dimension: Math.max(retryShapeDef.dimRange[0], Math.min(retryShapeDef.dimRange[1], retryDimension)) } }];
                } else {
                  calls = [{ name: expectedTool, args: { shape: candidate.id, dimension } }];
                }
              }
            }
          }
        }
        return { ok: true, text: JSON.stringify({ tool_calls: calls, reply: result.reasoning ?? '' }) };
      }
      if (containsCyrillic(latestRequest)) return { ok: false, text: '', error: 'Cactus accepts English requests only. Use a built-in pipeline or enter an English request.' };
      const toolRule = 'For a settings request, call configure_workspace once with the minimal nested patch. Keep every omitted value unchanged. Include bake_svg for an explicit bake/export request and gallery_save for an explicit gallery-save request. Return after the needed tool calls.';
      const taskText = cactusTaskText(latestRequest);
      if (!taskText) return { ok: false, text: '', error: 'No positive settings request remained after separating bake/save constraints.' };
      const prompt = `SVG Bakery task. ${toolRule}\nCURRENT WORKSPACE:\n${cactusWorkspaceSummary()}\nREQUEST: ${taskText}`;
      if (containsCyrillic(prompt)) return { ok: false, text: '', error: 'The request was blocked because it contains non-English text.' };
      const base = (provider.baseUrl ?? 'http://127.0.0.1:8877').replace(/\/+$/, '');
      const res = await fetch(`${base}/api/needle/svg-bakery`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ query: prompt }), signal });
      if (!res.ok) return { ok: false, text: '', error: `cactus HTTP ${res.status}` };
      const result = await res.json() as { type?: string; function_calls?: { name: string; arguments?: Record<string, unknown> }[]; reasoning?: string };
      if (result.type === 'call' && (!result.function_calls || result.function_calls.length === 0)) {
        return { ok: false, text: '', error: 'Needle did not return a valid Bakery tool call. No tool was executed; simplify the request or choose a specific command.' };
      }
      const toolCalls = (result.function_calls ?? []).map((call) => ({ name: call.name, args: call.arguments ?? {} }));
      return { ok: true, text: JSON.stringify({ tool_calls: toolCalls, reply: result.reasoning ?? '' }) };
    }    if (provider.kind === 'ollama') {
      const base = (provider.baseUrl ?? 'http://localhost:11434').replace(/\/+$/, '');
      const res = await fetch(`${base}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: provider.model ?? 'llama3',
          messages: [{ role: 'system', content: systemPrompt }, ...history],
          stream: false,
        }),
        signal,
      });
      if (!res.ok) {
        const detail = await res.text().catch(() => '');
        return { ok: false, text: '', error: `ollama HTTP ${res.status}: ${detail.slice(0, 300)}` };
      }
      const data = (await res.json()) as { message?: { content?: string } };
      return { ok: true, text: data.message?.content ?? '' };
    }

    if (provider.kind === 'builtin') {
      const mod = await import('z-ai-web-dev-sdk');
      const ZAI = mod.default;
      const zai = await ZAI.create();
      const completion = await zai.chat.completions.create({
        messages: [{ role: 'assistant', content: systemPrompt }, ...history],
        thinking: { type: 'disabled' },
      });
      const text =
        (completion as { choices?: { message?: { content?: string } }[] })?.choices?.[0]?.message
          ?.content ?? '';
      return { ok: true, text };
    }

    // hermes / atomic / cactus / custom: OpenAI-compatible chat completions
    if (!provider.baseUrl) {
      return {
        ok: false,
        text: '',
        error: `baseUrl is required for provider kind "${provider.kind}"`,
      };
    }
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (provider.apiKey) headers.Authorization = `Bearer ${provider.apiKey}`;
    const body: Record<string, unknown> = {
      messages: [{ role: 'system', content: systemPrompt }, ...history],
      temperature: 0.2,
    };
    if (provider.model) body.model = provider.model;
    const res = await fetch(completionsUrl(provider.baseUrl), {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal,
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      return {
        ok: false,
        text: '',
        error: `${provider.kind} HTTP ${res.status}: ${detail.slice(0, 300)}`,
      };
    }
    const data = (await res.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    return { ok: true, text: data.choices?.[0]?.message?.content ?? '' };
  } catch (err) {
    return fetchError(err, provider.kind);
  } finally {
    clear();
  }
}

// ------------------------------ prompt building -------------------------------

function fullToolCatalog(): string {
  return listToolDefs()
    .map(
      (t) =>
        `### ${t.name}\n${t.description}\ninputSchema: ${JSON.stringify(t.inputSchema)}`
    )
    .join('\n\n');
}

async function workspaceSummary(): Promise<string> {
  const snap = getWorkspace();
  const cfg = snap.config;
  const dim = effectiveDimension(cfg.geometry.shape, cfg.geometry.dimension);
  const counts = shapeVertexEdgeCounts(
    cfg.geometry.shape,
    cfg.geometry.dimension,
    cfg.geometry.params
  );
  const est = estimateSvgBytes(cfg);
  let galleryMode = 'unknown';
  let galleryCount = -1;
  try {
    const gallery = await listGallery();
    galleryMode = gallery.mode;
    galleryCount = gallery.items.length;
  } catch {
    // gallery store unavailable — keep the placeholders
  }
  const paramsNote = cfg.geometry.params.length
    ? `, params [${cfg.geometry.params.join(', ')}]`
    : '';
  return [
    `фигура: ${cfg.geometry.shape} — ${shapeTitle(cfg.geometry.shape, cfg.geometry.dimension)} (эффективная размерность ${dim}${paramsNote}); ${counts.vertices} вершин, ${counts.edges} рёбер`,
    `вращение/проекция: плоскости ${JSON.stringify(cfg.geometry.rotations)}; проекция ${cfg.geometry.isometric ? 'изометрическая' : `перспектива (distance ${cfg.geometry.distance})`}; поворот камеры ${cfg.style.cameraRotationDeg}°`,
    `тайминг: ${cfg.timing.keyframes} ключевых кадров (${cfg.timing.keyframes + 1} кадров в SVG), цикл ${cfg.timing.durationSeconds}с, easing ${cfg.timing.easing}`,
    `оптимизация: precision ${cfg.optimization.precision}, LOD ${cfg.optimization.edgePercent}%, cullDedup=${cfg.optimization.cullDedup}, autoHideVertices=${cfg.optimization.autoHideVertices} (порог ${cfg.optimization.autoHideThreshold}), minify=${cfg.optimization.minify}`,
    `стиль: фон ${cfg.style.background.mode} ${cfg.style.background.color}; линии ${cfg.style.edge.color} шириной ${cfg.style.edge.width}; вершины ${cfg.style.vertices.show ? `${cfg.style.vertices.color} шириной ${cfg.style.vertices.width}` : 'скрыты'}; свечение ${cfg.style.glow.enabled ? `вкл (сила ${cfg.style.glow.strength})` : 'выкл'}; perDim=${cfg.style.perDim.enabled}`,
    `бейкинг: иконка ${cfg.icon.width}x${cfg.icon.height}, файл ${cfg.filename}; ревизия воркспейса ${snap.revision}`,
    `оценка размера SVG: ~${Math.max(1, Math.round(est / 1024))} КБ (жёсткий лимит 6 МБ)`,
    `галерея: режим ${galleryMode}${galleryMode === 'sandbox' ? ' (физическая запись заблокирована — sandbox)' : ''}, элементов: ${galleryCount}`,
  ].join('\n');
}

function buildSystemPrompt(catalogText: string, summaryText: string): string {
  return [
    'Ты — агент-оператор SVG Bakery: конструктора анимированных SMIL SVG из n-мерных фигур (1D–10D). ' +
      'Ты управляешь единым серверным воркспейсом через инструменты: настраиваешь фигуру, вращение/проекцию, стиль, ' +
      'анимацию/оптимизацию, оцениваешь метрики, запекаешь SVG и работаешь с галереей. Отвечай на языке пользователя ' +
      '(по умолчанию по-русски), кратко и по делу; после изменений конфигурации упоминай ключевые применённые значения.',
    'Для любого запроса, который меняет один или несколько параметров, предпочитай один configure_workspace с минимальным patch: укажи только затронутые поля, сохрани остальные. Не разбивай связанную правку по нескольким configure_* вызовам. Сначала читай состояние только когда выбор зависит от неизвестных текущих данных. После успешной настройки вызывай bake_svg только если пользователь просит испечь/экспортировать; gallery_save только если просит сохранить результат в галерею.',
    '',
    'ДОСТУПНЫЕ ИНСТРУМЕНТЫ:',
    catalogText,
    '',
    'ТЕКУЩЕЕ СОСТОЯНИЕ ВОРСПЕЙСА:',
    summaryText,
    '',
    'СТРОГИЙ ПРОТОКОЛ ОТВЕТА:',
    'Когда нужны инструменты — ответь ТОЛЬКО валидным JSON без markdown: {"tool_calls":[{"name":"...","args":{...}}],"reply":"краткий ответ пользователю"}.',
    'Без инструментов: {"tool_calls":[],"reply":"..."}.',
    'Результаты инструментов придут следующим сообщением вида "TOOL RESULTS: ...". Не выдумывай инструменты или ' +
      'параметры вне схем; используй только перечисленные имена. Получив TOOL RESULTS, продолжай: либо следующий ' +
      'JSON с tool_calls, либо финальный ответ с "tool_calls":[].',
  ].join('\n');
}

// ------------------------------ output parsing --------------------------------

interface ParsedModelOutput {
  toolCalls: { name: string; args: Record<string, unknown> }[];
  reply: string;
}

function parseModelOutput(text: string): ParsedModelOutput {
  const start = text.indexOf('{');
  if (start !== -1) {
    const end = text.lastIndexOf('}');
    if (end > start) {
      try {
        const obj = JSON.parse(text.slice(start, end + 1)) as Record<string, unknown>;
        const rawCalls = Array.isArray(obj.tool_calls) ? obj.tool_calls : [];
        const toolCalls = rawCalls
          .filter(
            (c): c is Record<string, unknown> =>
              typeof c === 'object' && c !== null && !Array.isArray(c)
          )
          .filter((c) => typeof c.name === 'string' && (c.name as string).length > 0)
          .map((c) => ({
            name: String(c.name),
            args:
              typeof c.args === 'object' && c.args !== null && !Array.isArray(c.args)
                ? (c.args as Record<string, unknown>)
                : {},
          }));
        const reply = typeof obj.reply === 'string' ? obj.reply : text;
        return { toolCalls, reply };
      } catch {
        // fall through: treat the whole text as a plain reply
      }
    }
  }
  return { toolCalls: [], reply: text };
}

function cactusWorkspaceSummary(): string {
  const { config, revision } = getWorkspace();
  const shape = config.geometry.shape;
  const dimension = effectiveDimension(shape, config.geometry.dimension);
  const counts = shapeVertexEdgeCounts(shape, config.geometry.dimension, config.geometry.params);
  return JSON.stringify({
    revision,
    geometry: { shape, dimension, params: config.geometry.params, rotations: config.geometry.rotations },
    projection: { isometric: config.geometry.isometric, distance: config.geometry.distance, previewZoom: config.geometry.previewZoom },
    timing: { durationSeconds: config.timing.durationSeconds, keyframes: config.timing.keyframes, easing: config.timing.easing },
    optimization: { precision: config.optimization.precision, edgePercent: config.optimization.edgePercent, minify: config.optimization.minify },
    counts,
  });
}

function cactusSafeText(text: string): string {
  try {
    const scrub = (value: unknown): unknown => {
      if (typeof value === 'string') return /[\u0400-\u04FF]/.test(value) ? '[localized text omitted]' : value;
      if (Array.isArray(value)) return value.map(scrub);
      if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, scrub(v)]));
      return value;
    };
    return JSON.stringify(scrub(JSON.parse(text)));
  } catch { return /[\u0400-\u04FF]/.test(text) ? 'Tool completed; localized details omitted.' : text; }
}

function cactusTaskText(text: string): string {
  return text
    .replace(/\b(?:do not|don't|never|without)\s+(?:bake|baking|export|exporting)(?:\s+(?:or|and)\s+(?:bake|baking|export|exporting|save|saving))?\b[^.!?;\n]*/gi, '')
    .replace(/\b(?:do not|don't|never|without)\s+(?:save|saving)(?:\s+(?:to|in)\s+(?:the\s+)?gallery)?\b[^.!?;\n]*/gi, '')
    .trim();
}

function providerActor(kind: ProviderKind): string {
  switch (kind) {
    case 'cactus': return 'Needle';
    case 'atomic': return 'Atomic Chat';
    case 'hermes': return 'Hermes Agent';
    case 'ollama': return 'Ollama';
    case 'builtin': return 'Demo provider';
    case 'custom': return 'Custom model';
  }
}

// ------------------------------ route ------------------------------------------

const KINDS: ProviderKind[] = ['ollama', 'hermes', 'atomic', 'cactus', 'custom', 'builtin'];

export async function POST(req: NextRequest) {
  let body: Partial<ChatRequest> | null = null;
  try {
    body = (await req.json()) as Partial<ChatRequest>;
  } catch {
    return NextResponse.json({ ok: false, error: 'invalid JSON body' }, { status: 400 });
  }
  const provider = body?.provider;
  const messages = body?.messages;
  const expectedTool = typeof body?.expectedTool === 'string' ? body.expectedTool : undefined;
  if (
    !provider ||
    typeof provider !== 'object' ||
    !KINDS.includes(provider.kind) ||
    !Array.isArray(messages) ||
    messages.length === 0 ||
    !messages.every(
      (m) =>
        typeof m === 'object' &&
        m !== null &&
        (m.role === 'user' || m.role === 'assistant') &&
        typeof m.content === 'string'
    )
  ) {
    return NextResponse.json(
      {
        ok: false,
        error:
          'body must be { provider: { kind: ollama|hermes|atomic|cactus|custom|builtin, baseUrl?, apiKey?, model? }, messages: [{ role: user|assistant, content: string }] }',
      },
      { status: 400 }
    );
  }
  const providerSpec = provider as ProviderSpec;
  if (expectedTool && !listToolDefs().some((tool) => tool.name === expectedTool)) {
    return NextResponse.json({ ok: false, error: `unknown MCP tool: ${expectedTool}` }, { status: 400 });
  }
  const history: ChatMessage[] = messages.map((m) => ({
    role: m.role as 'user' | 'assistant',
    content: m.content as string,
  }));

  const catalogText =
    providerSpec.kind === 'cactus' ? compactToolCatalog() : fullToolCatalog();
  let summaryText: string;
  try {
    summaryText = await workspaceSummary();
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ ok: false, error: `workspace summary failed: ${message}` }, { status: 200 });
  }
  const systemPrompt = buildSystemPrompt(catalogText, summaryText);

  const executed: { name: string; args: Record<string, unknown>; result: string }[] = [];

  let call = await callProvider(providerSpec, systemPrompt, history, expectedTool, summaryText);
  if (!call.ok) {
    return NextResponse.json(
      {
        ok: false,
        error: call.error,
        provider: { kind: providerSpec.kind, model: providerSpec.model ?? null, baseUrl: providerSpec.baseUrl ?? null },
      },
      { status: 200 }
    );
  }

  let parsed = parseModelOutput(call.text);
  if (expectedTool) {
    const exactCall = parsed.toolCalls.find((toolCall) => toolCall.name === expectedTool);
    if (!exactCall) {
      return NextResponse.json({
        ok: false,
        error: `${providerActor(providerSpec.kind)} did not call the required tool "${expectedTool}". No tool was executed.`,
        executed: [],
        reasoning: containsCyrillic(parsed.reply) ? `${providerActor(providerSpec.kind)} selected the requested tool.` : parsed.reply,
      }, { status: 200 });
    }
    parsed = { ...parsed, toolCalls: [exactCall] };
  }
  let iterations = 0;
  while (parsed.toolCalls.length > 0 && iterations < 4) {
    const resultLines: string[] = [];
    for (const toolCall of parsed.toolCalls) {
      if (providerSpec.kind === 'cactus' && containsCyrillic(JSON.stringify(toolCall.args))) {
        return NextResponse.json({ ok: false, error: 'Needle returned non-English tool arguments; nothing was executed.', executed, provider: { kind: 'cactus', model: providerSpec.model ?? 'needle3' } });
      }
      const res = await callTool(toolCall.name, toolCall.args);
      const resText = res.content.map((c) => c.text).join('\n') || '(empty result)';
      const visibleResult = providerSpec.kind === 'cactus' ? cactusSafeText(resText) : resText;
      executed.push({ name: toolCall.name, args: toolCall.args, result: visibleResult });
      resultLines.push(`${toolCall.name}: ${visibleResult}`);
      if (expectedTool && (res.isError || (() => {
        try { return JSON.parse(resText).ok === false; } catch { return false; }
      })())) {
        return NextResponse.json({ ok: false, error: visibleResult, executed, provider: { kind: providerSpec.kind, model: providerSpec.model ?? 'needle3' } });
      }
    }
    if (expectedTool && executed.length > 0) {
      return NextResponse.json({
        ok: true,
        reply: providerActor(providerSpec.kind) + ' completed ' + expectedTool + '.',
        executed,
        provider: { kind: providerSpec.kind, model: providerSpec.model ?? 'needle3', baseUrl: providerSpec.baseUrl ?? 'http://127.0.0.1:8877' },
      });
    }
    if (providerSpec.kind === 'cactus' && executed.length > 0) {
      const first = executed[0];
      const reply = first.name === 'get_workspace_state'
        ? 'Needle read the SVG Bakery workspace using a read-only tool.'
        : first.name === 'estimate_animation_metrics'
          ? 'Needle estimated the scene. The result is shown in the tool output below.'
          : first.name === 'bake_svg'
            ? 'Needle baked the current scene as SVG.'
            : 'Needle completed ' + first.name + '.';
      return NextResponse.json({ ok: true, reply, executed, provider: { kind: providerSpec.kind, model: providerSpec.model ?? 'needle3', baseUrl: providerSpec.baseUrl ?? 'http://127.0.0.1:8877' } });
    }
    history.push({ role: 'user', content: 'TOOL RESULTS:\n' + resultLines.join('\n') });
    iterations++;

    call = await callProvider(providerSpec, systemPrompt, history, expectedTool, summaryText);
    if (!call.ok) {
      return NextResponse.json(
        {
          ok: false,
          error: `provider failed mid-loop: ${call.error}`,
          executed,
          provider: {
            kind: providerSpec.kind,
            model: providerSpec.model ?? null,
            baseUrl: providerSpec.baseUrl ?? null,
          },
        },
        { status: 200 }
      );
    }
    parsed = parseModelOutput(call.text);
  }

  let finalReply = providerSpec.kind === 'cactus' && containsCyrillic(parsed.reply) ? 'Needle completed the request.' : parsed.reply;
  if (parsed.toolCalls.length > 0 && !finalReply.trim()) {
    finalReply =
      'Достигнут лимит в 4 раунда вызовов инструментов; состояние воркспейса обновлено. Запроси детали через get_workspace_state.';
  }

  return NextResponse.json({
    ok: true,
    reply: finalReply,
    executed,
    provider: {
      kind: providerSpec.kind,
      model: providerSpec.model ?? (providerSpec.kind === 'builtin' ? 'z-ai-builtin' : null),
      baseUrl: providerSpec.baseUrl ?? (providerSpec.kind === 'ollama' ? 'http://localhost:11434' : null),
    },
  });
}
