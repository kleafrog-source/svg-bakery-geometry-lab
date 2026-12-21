import { NextRequest, NextResponse } from 'next/server';
import { getGalleryItem } from '@/lib/gallery/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** GET: статичный первый кадр элемента (preview.svg) как image/svg+xml. */
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  const { id } = await params;
  const item = await getGalleryItem(id);
  if (!item || !item.previewSvg) {
    return NextResponse.json({ error: 'элемент галереи не найден' }, { status: 404 });
  }
  return new NextResponse(item.previewSvg, {
    status: 200,
    headers: {
      'Content-Type': 'image/svg+xml; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}
