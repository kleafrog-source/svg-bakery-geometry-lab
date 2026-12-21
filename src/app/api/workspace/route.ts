// Workspace snapshot endpoint: the UI polls GET to pick up agent (MCP)
// changes and pushes full configs via PUT (origin 'ui').
import { NextRequest, NextResponse } from 'next/server';
import { bakeConfigSchema, type BakeConfig } from '@/lib/baker/config';
import { getWorkspace, setWorkspaceConfig } from '@/lib/workspace/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** GET: current workspace snapshot { config, revision, updatedAt, origin }. */
export async function GET() {
  const snap = getWorkspace();
  return NextResponse.json({
    config: snap.config,
    revision: snap.revision,
    updatedAt: snap.updatedAt,
    origin: snap.origin,
  });
}

/** PUT: replace the workspace config ({ config } body, validated by zod). */
export async function PUT(req: NextRequest) {
  let body: { config?: unknown } | null = null;
  try {
    body = (await req.json()) as { config?: unknown };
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
          path: i.path.map(String).join('.'),
          message: i.message,
        })),
      },
      { status: 400 }
    );
  }

  const snap = setWorkspaceConfig(parsed.data as BakeConfig, 'ui');
  return NextResponse.json({
    config: snap.config,
    revision: snap.revision,
    updatedAt: snap.updatedAt,
    origin: snap.origin,
  });
}
