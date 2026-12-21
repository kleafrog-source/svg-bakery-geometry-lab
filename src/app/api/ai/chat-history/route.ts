import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { NextRequest, NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_BODY_BYTES = 2 * 1024 * 1024;
const MAX_TURNS = 2_000;

type SavedTurn = {
  role: 'user' | 'assistant';
  content: string;
  error?: boolean;
  tools?: Array<{ name: string; args: unknown; result: string }>;
};

function isLocalRequest(req: NextRequest): boolean {
  const host = req.headers.get('host')?.split(':')[0] ?? '';
  const remote = req.headers.get('x-real-ip') ?? req.headers.get('x-forwarded-for')?.split(',')[0].trim() ?? '';
  return ['localhost', '127.0.0.1', '::1'].includes(host) &&
    (!remote || remote.startsWith('127.') || remote === '::1');
}

function isTurn(value: unknown): value is SavedTurn {
  if (!value || typeof value !== 'object') return false;
  const turn = value as Record<string, unknown>;
  if ((turn.role !== 'user' && turn.role !== 'assistant') || typeof turn.content !== 'string' || turn.content.length > 200_000) return false;
  if (turn.tools === undefined) return true;
  return Array.isArray(turn.tools) && turn.tools.length <= 64 && turn.tools.every((tool) => {
    if (!tool || typeof tool !== 'object') return false;
    const item = tool as Record<string, unknown>;
    return typeof item.name === 'string' && item.name.length <= 160 && typeof item.result === 'string' && item.result.length <= 200_000;
  });
}

function codeFence(content: string): string {
  const longest = Math.max(0, ...Array.from(content.matchAll(/`+/g), (match) => match[0].length));
  return '`'.repeat(Math.max(3, longest + 1));
}

function toMarkdown(provider: { label: string; model: string }, savedAt: string, turns: SavedTurn[]): string {
  const blocks = turns.map((turn) => {
    const title = turn.role === 'user' ? 'Пользователь' : provider.label;
    const status = turn.error ? ' · ошибка' : '';
    const tools = (turn.tools ?? []).map((tool) => {
      const args = JSON.stringify(tool.args ?? {}, null, 2);
      const argFence = codeFence(args);
      const result = tool.result;
      const resultFence = codeFence(result);
      return `### Инструмент \`${tool.name}\`\n\nАргументы:\n${argFence}json\n${args}\n${argFence}\n\nРезультат:\n${resultFence}text\n${result}\n${resultFence}`;
    });
    return [`## ${title}${status}`, turn.content, ...tools].filter(Boolean).join('\n\n');
  });
  return `# Переписка SVG Bakery\n\n- Сохранено: ${savedAt}\n- Провайдер: ${provider.label}\n- Модель: ${provider.model || 'не указана'}\n- Сообщений: ${turns.length}\n\n${blocks.join('\n\n---\n\n')}\n`;
}

export async function POST(req: NextRequest) {
  if (!isLocalRequest(req)) return NextResponse.json({ ok: false, error: 'local access only' }, { status: 403 });
  const contentLength = Number(req.headers.get('content-length') ?? 0);
  if (contentLength > MAX_BODY_BYTES) return NextResponse.json({ ok: false, error: 'transcript exceeds 2 MB' }, { status: 413 });

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'invalid JSON body' }, { status: 400 });
  }
  if (Buffer.byteLength(JSON.stringify(body), 'utf8') > MAX_BODY_BYTES) {
    return NextResponse.json({ ok: false, error: 'transcript exceeds 2 MB' }, { status: 413 });
  }
  if (!body || typeof body !== 'object') return NextResponse.json({ ok: false, error: 'invalid transcript' }, { status: 400 });

  const input = body as Record<string, unknown>;
  const providerInput = input.provider && typeof input.provider === 'object' ? input.provider as Record<string, unknown> : {};
  const turns = input.turns;
  if (!Array.isArray(turns) || turns.length === 0 || turns.length > MAX_TURNS || !turns.every(isTurn)) {
    return NextResponse.json({ ok: false, error: 'transcript must contain 1–2000 valid turns' }, { status: 400 });
  }

  const provider = {
    label: typeof providerInput.label === 'string' ? providerInput.label.slice(0, 80) : 'AI',
    model: typeof providerInput.model === 'string' ? providerInput.model.slice(0, 120) : '',
  };
  const savedAt = new Date().toISOString();
  const stamp = savedAt.replace(/[:.]/g, '-');
  const filename = `${stamp}-${randomUUID().slice(0, 8)}`;
  const folder = process.env.SVG_BAKERY_CHAT_HISTORY_DIR || join(process.cwd(), 'chat-history');
  const json = JSON.stringify({ savedAt, provider, turns }, null, 2) + '\n';
  const markdown = toMarkdown(provider, savedAt, turns);

  try {
    await mkdir(folder, { recursive: true });
    await Promise.all([
      writeFile(join(folder, `${filename}.json`), json, { encoding: 'utf8', flag: 'wx' }),
      writeFile(join(folder, `${filename}.md`), markdown, { encoding: 'utf8', flag: 'wx' }),
    ]);
    return NextResponse.json({ ok: true, filename: `${filename}.md`, format: ['md', 'json'] }, { status: 201 });
  } catch {
    return NextResponse.json({ ok: false, error: 'could not write transcript to chat-history' }, { status: 500 });
  }
}
