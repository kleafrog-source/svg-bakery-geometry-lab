// Provider healthcheck + model listing for the AI chat bridge. Network errors
// are reported as soft results ({ ok: false, error: 'unreachable' }, HTTP 200)
// so the UI can render a clean "LLM not running" state instead of a 5xx.
import { NextRequest, NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type ProviderKind = 'ollama' | 'hermes' | 'atomic' | 'cactus' | 'custom' | 'builtin';

interface ProviderSpec {
  kind: ProviderKind;
  baseUrl?: string;
  apiKey?: string;
  model?: string;
}

const HEALTH_TIMEOUT_MS = 10_000;
const KINDS: ProviderKind[] = ['ollama', 'hermes', 'atomic', 'cactus', 'custom', 'builtin'];

function timeoutSignal(ms: number): { signal: AbortSignal; clear: () => void } {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  return { signal: controller.signal, clear: () => clearTimeout(timer) };
}

function unreachable(): NextResponse {
  return NextResponse.json({ ok: false, error: 'unreachable' }, { status: 200 });
}

export async function POST(req: NextRequest) {
  let body: { provider?: unknown } | null = null;
  try {
    body = (await req.json()) as { provider?: unknown };
  } catch {
    return NextResponse.json({ ok: false, error: 'invalid JSON body' }, { status: 400 });
  }
  const raw = body?.provider;
  if (
    typeof raw !== 'object' ||
    raw === null ||
    typeof (raw as { kind?: unknown }).kind !== 'string' ||
    !KINDS.includes((raw as { kind: ProviderKind }).kind)
  ) {
    return NextResponse.json(
      {
        ok: false,
        error: 'body must be { provider: { kind: ollama|hermes|atomic|cactus|custom|builtin, baseUrl?, apiKey?, model? } }',
      },
      { status: 400 }
    );
  }
  const provider = raw as ProviderSpec;

  if (provider.kind === 'builtin') {
    return NextResponse.json({
      ok: true,
      models: ['z-ai-builtin'],
      note: 'Встроенный провайдер ZAI доступен всегда — настройка не требуется.',
    });
  }

  if (provider.kind === 'ollama') {
    const base = (provider.baseUrl ?? 'http://localhost:11434').replace(/\/+$/, '');
    const { signal, clear } = timeoutSignal(HEALTH_TIMEOUT_MS);
    try {
      const res = await fetch(`${base}/api/tags`, { signal });
      if (!res.ok) return NextResponse.json({ ok: false, error: `HTTP ${res.status}` }, { status: 200 });
      const data = (await res.json()) as { models?: { name?: string }[] };
      const models = (data.models ?? [])
        .map((m) => m.name ?? '')
        .filter((name) => name.length > 0);
      let version: string | undefined;
      clear();
      try {
        const { signal: vSignal, clear: vClear } = timeoutSignal(HEALTH_TIMEOUT_MS);
        const vRes = await fetch(`${base}/api/version`, { signal: vSignal });
        vClear();
        if (vRes.ok) {
          const vData = (await vRes.json()) as { version?: string };
          version = vData.version;
        }
      } catch {
        // /api/version is optional — ignore failures
      }
      return NextResponse.json({ ok: true, models, version });
    } catch {
      return unreachable();
    } finally {
      clear();
    }
  }

  if (provider.kind === 'cactus') {
    try {
      const base = (provider.baseUrl ?? 'http://127.0.0.1:8877').replace(/\/+$/, '');
      const res = await fetch(`${base}/health`);
      const data = await res.json() as { ok?: boolean; app?: string };
      return NextResponse.json({ ok: data.ok === true && data.app === 'cactus-local-sandbox', models: data.ok ? ['needle3'] : [], error: data.ok ? undefined : 'unexpected Cactus service' });
    } catch { return unreachable(); }
  }
  // hermes / atomic / custom: OpenAI-compatible /v1/models
  if (!provider.baseUrl) {
    return NextResponse.json(
      { ok: false, error: `baseUrl is required for provider kind "${provider.kind}"` },
      { status: 200 }
    );
  }
  const base = provider.baseUrl.replace(/\/+$/, '');
  const modelsPath = base.endsWith('/v1') ? `${base}/models` : `${base}/v1/models`;
  const headers: Record<string, string> = {};
  if (provider.apiKey) headers.Authorization = `Bearer ${provider.apiKey}`;
  const { signal, clear } = timeoutSignal(HEALTH_TIMEOUT_MS);
  try {
    const res = await fetch(modelsPath, { headers, signal });
    if (!res.ok) {
      return NextResponse.json({ ok: false, error: `HTTP ${res.status}` }, { status: 200 });
    }
    const data = (await res.json()) as { data?: { id?: string }[] };
    const models = (data.data ?? [])
      .map((m) => m.id ?? '')
      .filter((id) => id.length > 0);
    return NextResponse.json({ ok: true, models });
  } catch {
    return unreachable();
  } finally {
    clear();
  }
}
