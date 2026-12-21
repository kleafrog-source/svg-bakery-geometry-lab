import { NextRequest, NextResponse } from 'next/server';
import { bakeConfigSchema, type BakeConfig } from '@/lib/baker/config';
import { isSandboxed, listGallery, saveGalleryItem } from '@/lib/gallery/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** GET: список элементов галереи (или бейдж «песочница»). */
export async function GET() {
  const res = await listGallery();
  return NextResponse.json(res);
}

/** POST: сохранить новый элемент (запекает animation.svg синхронно). */
export async function POST(req: NextRequest) {
  let body: { config?: unknown; name?: string | null } | null = null;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'invalid JSON body' }, { status: 400 });
  }
  if (!body || typeof body !== 'object' || body.config === undefined) {
    return NextResponse.json({ ok: false, error: 'missing config' }, { status: 400 });
  }

  const parsed = bakeConfigSchema.safeParse(body.config);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: 'invalid config',
        issues: parsed.error.issues.map((i) => ({
          path: i.path.join('.'),
          message: i.message,
        })),
      },
      { status: 400 }
    );
  }

  if (isSandboxed()) {
    return NextResponse.json(
      {
        ok: false,
        error:
          'Сохранение в галерею доступно только при локальном запуске — песочница блокирует запись на диск.',
        mode: 'sandbox',
      },
      { status: 403 }
    );
  }

  const name =
    typeof body.name === 'string' && body.name.trim().length > 0 ? body.name.trim() : null;
  const result = await saveGalleryItem(parsed.data as BakeConfig, name);
  if (!result.ok || !result.item) {
    return NextResponse.json(
      { ok: false, error: result.error ?? 'не удалось сохранить элемент' },
      { status: 400 }
    );
  }
  return NextResponse.json({ ok: true, item: result.item }, { status: 201 });
}
