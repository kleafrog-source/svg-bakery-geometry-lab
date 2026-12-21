import { NextRequest, NextResponse } from 'next/server';
import { listNeedlePipelines, saveNeedlePipeline } from '@/lib/ai/pipeline-presets';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function isLocalRequest(req: NextRequest): boolean {
  const host = req.headers.get('host')?.split(':')[0] ?? '';
  const remote = req.headers.get('x-real-ip') ?? req.headers.get('x-forwarded-for')?.split(',')[0].trim() ?? '';
  return ['localhost', '127.0.0.1', '::1'].includes(host) &&
    (!remote || remote.startsWith('127.') || remote === '::1');
}

export async function GET(req: NextRequest) {
  if (!isLocalRequest(req)) return NextResponse.json({ error: 'local access only' }, { status: 403 });
  return NextResponse.json({ presets: listNeedlePipelines() }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(req: NextRequest) {
  if (!isLocalRequest(req)) return NextResponse.json({ error: 'local access only' }, { status: 403 });
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'invalid JSON body' }, { status: 400 });
  }
  const preset = saveNeedlePipeline(body);
  if (!preset) return NextResponse.json({ ok: false, error: 'invalid preset; check name and 1–24 valid tool steps' }, { status: 400 });
  return NextResponse.json({ ok: true, preset }, { status: 201 });
}
