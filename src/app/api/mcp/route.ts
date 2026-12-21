// HTTP surface of the SVG Bakery MCP server: JSON-RPC 2.0 over POST
// (CORS-open for external MCP clients), descriptor/manifest on GET and the
// compact tool catalog for context-limited models on GET ?compact=1.
import { NextRequest, NextResponse } from 'next/server';
import { handleJsonRpc, isNotification } from '@/lib/mcp/server';
import { listToolDefs } from '@/lib/mcp/tools';
import { compactToolCatalog } from '@/lib/mcp/compact';
import { cactusEnglishToolDefs } from '@/lib/mcp/cactusEnglish';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': 'http://127.0.0.1:41731',
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

/** POST: one JSON-RPC 2.0 request (or notification -> 202 empty). */
export async function POST(req: NextRequest) {
  const host = req.headers.get('host')?.split(':')[0] ?? '';
  const remote = req.headers.get('x-real-ip') ?? req.headers.get('x-forwarded-for')?.split(',')[0].trim() ?? '';
  if (!['localhost', '127.0.0.1', '::1'].includes(host) || (remote && !remote.startsWith('127.') && remote !== '::1')) return NextResponse.json({ error: 'local access only' }, { status: 403 });
  const text = await req.text();
  let parsed: unknown = null;
  let parseOk = true;
  try {
    parsed = JSON.parse(text);
  } catch {
    parseOk = false;
  }
  if (parseOk && isNotification(parsed)) {
    // notifications (no id, e.g. "notifications/initialized") get no response
    return new NextResponse(null, { status: 202, headers: CORS_HEADERS });
  }
  const response = await handleJsonRpc(parseOk ? parsed : text);
  return NextResponse.json(response, { headers: CORS_HEADERS });
}

/** OPTIONS: CORS preflight for external MCP clients. */
export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

/** GET: server descriptor, MCP client manifest (?manifest=1) or compact catalog (?compact=1). */
export async function GET(req: NextRequest) {
  const url = new URL(req.url);

  if (url.searchParams.get('compact') === '1') {
    return new NextResponse(compactToolCatalog(), {
      status: 200,
      headers: { ...CORS_HEADERS, 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }

  if (url.searchParams.get('cactus') === '1') {
    return NextResponse.json({ tools: cactusEnglishToolDefs(listToolDefs()) }, { headers: CORS_HEADERS });
  }

  const mcpClientConfig = {
    mcpServers: {
      'svg-bakery': {
        url: 'http://127.0.0.1:41731/api/mcp',
        transport: 'http',
      },
    },
  };
  if (url.searchParams.get('manifest') === '1') {
    return NextResponse.json(mcpClientConfig, { headers: CORS_HEADERS });
  }

  const tools = listToolDefs();
  return NextResponse.json(
    {
      serverInfo: { name: 'svg-bakery-mcp', version: '1.0.0' },
      protocol: '2024-11-05',
      transports: ['http-post (JSON-RPC 2.0)'],
      endpoint: '/api/mcp',
      toolCount: tools.length,
      tools: tools.map((t) => t.name),
      mcpClientConfig,
      compactCatalogPath: '/api/mcp?compact=1',
    },
    { headers: CORS_HEADERS }
  );
}
