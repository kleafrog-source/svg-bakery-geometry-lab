import { NextRequest, NextResponse } from 'next/server';
import { addUserGalleryNote, getGalleryNotes } from '@/lib/gallery/store';

export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, context: Context) {
  const { id } = await context.params;
  const result = getGalleryNotes(id);
  return NextResponse.json(result, { status: result.ok ? 200 : 404 });
}

export async function POST(req: NextRequest, context: Context) {
  const { id } = await context.params;
  const body = await req.json().catch(() => ({}));
  const result = addUserGalleryNote(id, body.note, body.expectedRevision);
  const status = result.conflict ? 409 : result.ok ? 200 : result.error === 'элемент галереи не найден' ? 404 : 400;
  return NextResponse.json(result, { status });
}
