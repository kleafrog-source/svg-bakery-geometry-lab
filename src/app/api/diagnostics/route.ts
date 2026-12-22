import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';
import { NextRequest, NextResponse } from 'next/server';
import { bakeConfigSchema } from '@/lib/baker/config';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_BODY_BYTES = 4 * 1024 * 1024;
const MAX_ENTRIES = 80;

function isLocalRequest(req: NextRequest): boolean {
  const host = req.headers.get('host')?.split(':')[0] ?? '';
  const remote = req.headers.get('x-real-ip') ?? req.headers.get('x-forwarded-for')?.split(',')[0].trim() ?? '';
  return ['localhost', '127.0.0.1', '::1'].includes(host) &&
    (!remote || remote.startsWith('127.') || remote === '::1');
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

export async function POST(req: NextRequest) {
  if (!isLocalRequest(req)) return NextResponse.json({ ok: false, error: 'local access only' }, { status: 403 });
  const contentLength = Number(req.headers.get('content-length') ?? 0);
  if (contentLength > MAX_BODY_BYTES) return NextResponse.json({ ok: false, error: 'diagnostics exceed 4 MB' }, { status: 413 });

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'invalid JSON body' }, { status: 400 });
  }
  if (Buffer.byteLength(JSON.stringify(body), 'utf8') > MAX_BODY_BYTES) {
    return NextResponse.json({ ok: false, error: 'diagnostics exceed 4 MB' }, { status: 413 });
  }
  if (!isRecord(body) || body.schemaVersion !== 1 || !Array.isArray(body.entries) || body.entries.length > MAX_ENTRIES) {
    return NextResponse.json({ ok: false, error: 'invalid diagnostics payload' }, { status: 400 });
  }

  const entries = body.entries;
  const invalidEntry = entries.some((value) => {
    if (!isRecord(value) || typeof value.at !== 'string' || typeof value.stage !== 'string' ||
      typeof value.run !== 'boolean' || typeof value.ok !== 'boolean') return true;
    return !bakeConfigSchema.safeParse(value.config).success;
  });
  if (invalidEntry) return NextResponse.json({ ok: false, error: 'diagnostics contain an invalid entry' }, { status: 400 });

  const savedAt = new Date().toISOString();
  const filename = `svg-bakery-diagnostics-${savedAt.replace(/[:.]/g, '-')}-${randomUUID().slice(0, 8)}.json`;
  const cwd = process.cwd();
  const standaloneParent = dirname(cwd);
  const projectRoot = basename(cwd) === 'standalone' && basename(standaloneParent).startsWith('.next')
    ? resolve(cwd, '..', '..')
    : cwd;
  const folder = process.env.SVG_BAKERY_DIAGNOSTICS_DIR || join(projectRoot, 'local-diagnostics');
  const payload = { ...body, exportedAt: savedAt };

  try {
    await mkdir(folder, { recursive: true });
    await writeFile(join(folder, filename), `${JSON.stringify(payload, null, 2)}\n`, { encoding: 'utf8', flag: 'wx' });
    return NextResponse.json({ ok: true, filename, entries: entries.length }, { status: 201 });
  } catch {
    return NextResponse.json({ ok: false, error: 'could not write diagnostics to local-diagnostics' }, { status: 500 });
  }
}
