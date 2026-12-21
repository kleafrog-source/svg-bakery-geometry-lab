import { NextRequest, NextResponse } from 'next/server';
import { bakeConfigSchema, type BakeConfig } from '@/lib/baker/config';
import {
  deleteGalleryItem,
  getGalleryItem,
  renameGalleryItem,
  updateGalleryItem,
} from '@/lib/gallery/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** GET: один элемент галереи (лениво запекает animation.svg;
 *  ?configOnly=1 пропускает запекание для быстрого открытия настроек). */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  const { id } = await params;
  const configOnly = new URL(req.url).searchParams.get('configOnly') === '1';
  const item = await getGalleryItem(id, { configOnly });
  if (!item) {
    return NextResponse.json({ error: 'элемент галереи не найден' }, { status: 404 });
  }
  return NextResponse.json(item);
}

/** PUT: обновить конфиг (и опционально имя) элемента. */
export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  const { id } = await params;
  let body: { config?: unknown; name?: string | null } | null = null;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid JSON body' }, { status: 400 });
  }
  if (!body || typeof body !== 'object' || body.config === undefined) {
    return NextResponse.json({ error: 'missing config' }, { status: 400 });
  }
  const parsed = bakeConfigSchema.safeParse(body.config);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: 'invalid config',
        issues: parsed.error.issues.map((i) => ({
          path: i.path.join('.'),
          message: i.message,
        })),
      },
      { status: 400 }
    );
  }
  const name =
    typeof body.name === 'string' && body.name.trim().length > 0 ? body.name.trim() : null;
  const result = await updateGalleryItem(id, parsed.data as BakeConfig, name);
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }
  return NextResponse.json({ ok: true, item: result.item });
}

/** PATCH: переименовать элемент. */
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  const { id } = await params;
  let body: { name?: unknown } | null = null;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid JSON body' }, { status: 400 });
  }
  if (!body || typeof body !== 'object' || typeof body.name !== 'string' || !body.name.trim()) {
    return NextResponse.json({ error: 'missing name' }, { status: 400 });
  }
  const result = await renameGalleryItem(id, body.name);
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }
  return NextResponse.json({ ok: true, item: result.item });
}

/** DELETE: удалить элемент из галереи. */
export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  const { id } = await params;
  const result = await deleteGalleryItem(id);
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
