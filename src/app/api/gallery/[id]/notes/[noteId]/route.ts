import { NextRequest, NextResponse } from 'next/server';
import { deleteGalleryNote, editGalleryNote } from '@/lib/gallery/store';

export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ id: string; noteId: string }> };

export async function PUT(req: NextRequest, context: Context) {
  const { id, noteId } = await context.params;
  const body = await req.json().catch(() => ({}));
  const result = editGalleryNote(id, noteId, body.note, body.expectedRevision);
  const status = result.conflict ? 409 : result.ok ? 200 : result.error === 'элемент галереи не найден' ? 404 : 400;
  return NextResponse.json(result, { status });
}

export async function DELETE(req: NextRequest, context: Context) {
  const { id, noteId } = await context.params;
  const revision = Number(req.nextUrl.searchParams.get('expectedRevision'));
  const result = deleteGalleryNote(id, noteId, revision);
  const status = result.conflict ? 409 : result.ok ? 200 : result.error === 'элемент галереи не найден' ? 404 : 400;
  return NextResponse.json(result, { status });
}