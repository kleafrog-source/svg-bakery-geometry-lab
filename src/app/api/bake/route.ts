import { NextRequest, NextResponse } from 'next/server';
import {
  bakeConfigSchema,
  estimateSvgBytes,
  MAX_SVG_BYTES,
  WARN_SVG_BYTES,
  type BakeConfig,
} from '@/lib/baker/config';
import { buildPythonScript } from '@/lib/baker/pythonScript';
import { detectPython, runPythonBake } from '@/lib/baker/runner';
import type { BakeResponse } from '@/lib/baker/api';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** GET: probe local Python availability for the UI. */
export async function GET() {
  const { bin, version } = await detectPython();
  return NextResponse.json({
    execution: { available: bin !== null, version: bin ? version : undefined },
  });
}

/** POST: generate the Python baker and optionally run it locally. */
export async function POST(req: NextRequest) {
  let body: { config?: unknown; run?: boolean } | null = null;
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
  const cfg = parsed.data as BakeConfig;

  const estimate = estimateSvgBytes(cfg);
  if (estimate > MAX_SVG_BYTES) {
    return NextResponse.json(
      {
        error: `оценочный размер SVG (~${(estimate / 1024 / 1024).toFixed(1)} МБ) превышает лимит ${(
          MAX_SVG_BYTES / 1024 / 1024
        ).toFixed(0)} МБ. Уменьшите размерность, число ключевых кадров или отключите вершины.`,
      },
      { status: 422 }
    );
  }

  if (body.run === false) {
    const pythonSource = buildPythonScript(cfg);
    const res: BakeResponse = {
      pythonSource,
      executed: false,
      execution: { available: true },
    };
    return NextResponse.json(res);
  }

  const { bin, version } = await detectPython();
  if (!bin) {
    const res: BakeResponse = {
      pythonSource: buildPythonScript(cfg),
      executed: false,
      execution: {
        available: false,
        error:
          'Python не найден на сервере. Скачайте скрипт и запустите локально: python3 baker.py',
      },
    };
    return NextResponse.json(res);
  }

  const run = await runPythonBake(cfg);
  if (!run.ok || run.svg === null || run.report === null) {
    return NextResponse.json(
      {
        pythonSource: run.pythonSource,
        executed: false,
        execution: { available: true, version, error: run.error ?? 'The baker did not return an SVG and validation report.' },
      } satisfies BakeResponse,
      { status: 200 }
    );
  }

  const res: BakeResponse & { estimate: number; sizeWarning: boolean } = {
    pythonSource: run.pythonSource,
    executed: true,
    execution: { available: true, version },
    svg: run.svg,
    staticSvg: run.staticSvg,
    report: run.report,
    estimate,
    sizeWarning: estimate > WARN_SVG_BYTES,
  };
  return NextResponse.json(res);
}
