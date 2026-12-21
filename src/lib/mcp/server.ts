// MCP server core for SVG Bakery: a JSON-RPC 2.0 dispatcher (protocol
// 2024-11-05) over the 14 bakery tools plus workspace/shapes/gallery
// resources. Transport-agnostic — the HTTP surface lives in
// src/app/api/mcp/route.ts.
import { buildShapeCatalog, callTool, listToolDefs } from '@/lib/mcp/tools';
import { getWorkspace } from '@/lib/workspace/store';
import { listGallery } from '@/lib/gallery/store';

export interface JsonRpcErrorShape {
  code: number;
  message: string;
  data?: unknown;
}

export interface JsonRpcResponse {
  jsonrpc: '2.0';
  id: number | string | null;
  result?: unknown;
  error?: JsonRpcErrorShape;
}

const PROTOCOL_VERSION = '2024-11-05';
const SERVER_INFO = { name: 'svg-bakery-mcp', version: '1.0.0' } as const;

const SERVER_INSTRUCTIONS =
  'SVG Bakery — конструктор анимированных SMIL SVG из n-мерных фигур (1D–10D). ' +
  'Инструменты управляют единым серверным воркспейсом: сначала get_workspace_state, затем ' +
  'configure_shape / configure_rotation_projection / configure_style / configure_animation_optimization, ' +
  'estimate_animation_metrics для оценки размера, bake_svg для запекания автономного SMIL SVG через ' +
  'Python-бейкер, gallery_* для галереи. UI видит изменения агента через GET /api/workspace.';

/** True when the (already parsed) JSON-RPC request is a notification (no id). */
export function isNotification(body: unknown): boolean {
  return (
    typeof body === 'object' &&
    body !== null &&
    !Array.isArray(body) &&
    !('id' in (body as Record<string, unknown>))
  );
}

function rpcError(id: number | string | null, code: number, message: string, data?: unknown): JsonRpcResponse {
  const error: JsonRpcErrorShape = { code, message };
  if (data !== undefined) error.data = data;
  return { jsonrpc: '2.0', id, error };
}

async function readResource(uri: string): Promise<string | null> {
  switch (uri) {
    case 'bakery://workspace':
      return JSON.stringify(getWorkspace(), null, 2);
    case 'bakery://shapes':
      return JSON.stringify(buildShapeCatalog(), null, 2);
    case 'bakery://gallery':
      return JSON.stringify(await listGallery(), null, 2);
    default:
      return null;
  }
}

const RESOURCES: {
  uri: string;
  name: string;
  description: string;
  mimeType: string;
}[] = [
  {
    uri: 'bakery://workspace',
    name: 'Workspace',
    description: 'Current workspace snapshot: full BakeConfig, revision, updatedAt, origin.',
    mimeType: 'application/json',
  },
  {
    uri: 'bakery://shapes',
    name: 'Shape catalog',
    description: 'All shapes 1D-10D: dimRange, param specs, vertex/edge counts, human names.',
    mimeType: 'application/json',
  },
  {
    uri: 'bakery://gallery',
    name: 'Gallery',
    description: 'Gallery listing: mode (fs|sandbox) and item metadata.',
    mimeType: 'application/json',
  },
];

/**
 * Handles one JSON-RPC 2.0 request (object or raw JSON string).
 * Notifications (no id) return { id: null } markers — the transport layer
 * skips responding to them. Never throws: parse/validation/execution errors
 * map to the standard -32700/-32600/-32602/-32601/-32603 codes.
 */
export async function handleJsonRpc(body: unknown): Promise<JsonRpcResponse> {
  let req: unknown = body;
  if (typeof req === 'string') {
    try {
      req = JSON.parse(req);
    } catch {
      return rpcError(null, -32700, 'Parse error: body is not valid JSON');
    }
  }
  if (typeof req !== 'object' || req === null || Array.isArray(req)) {
    return rpcError(null, -32600, 'Invalid Request: expected a JSON-RPC 2.0 object');
  }
  const msg = req as Record<string, unknown>;

  // Notification (no id, e.g. notifications/initialized): nothing to answer.
  if (!('id' in msg)) {
    return { jsonrpc: '2.0', id: null };
  }
  const id = (typeof msg.id === 'number' || typeof msg.id === 'string' || msg.id === null)
    ? msg.id
    : null;

  if (typeof msg.method !== 'string' || msg.method.length === 0) {
    return rpcError(id, -32600, 'Invalid Request: missing or non-string "method"');
  }
  const params: Record<string, unknown> =
    typeof msg.params === 'object' && msg.params !== null && !Array.isArray(msg.params)
      ? (msg.params as Record<string, unknown>)
      : {};

  try {
    switch (msg.method) {
      case 'initialize':
        return {
          jsonrpc: '2.0',
          id,
          result: {
            protocolVersion: PROTOCOL_VERSION,
            capabilities: {
              tools: { listChanged: false },
              resources: { listChanged: false },
            },
            serverInfo: SERVER_INFO,
            instructions: SERVER_INSTRUCTIONS,
          },
        };

      case 'tools/list':
        return {
          jsonrpc: '2.0',
          id,
          result: { tools: listToolDefs() },
        };

      case 'tools/call': {
        const name = params.name;
        if (typeof name !== 'string') {
          return rpcError(id, -32602, 'Invalid params: tools/call requires { name: string, arguments?: object }');
        }
        if (!listToolDefs().some((t) => t.name === name)) {
          return rpcError(id, -32602, `Unknown tool: ${name}`);
        }
        const args =
          typeof params.arguments === 'object' && params.arguments !== null && !Array.isArray(params.arguments)
            ? (params.arguments as Record<string, unknown>)
            : {};
        const res = await callTool(name, args);
        const result: Record<string, unknown> = {
          toolName: name,
          content: res.content,
        };
        if (res.isError) result.isError = true;
        return { jsonrpc: '2.0', id, result };
      }

      case 'resources/list':
        return { jsonrpc: '2.0', id, result: { resources: RESOURCES } };

      case 'resources/read': {
        const uri = params.uri;
        if (typeof uri !== 'string') {
          return rpcError(id, -32602, 'Invalid params: resources/read requires { uri: string }');
        }
        const text = await readResource(uri);
        if (text === null) {
          return rpcError(id, -32602, `Unknown resource uri: ${uri}`);
        }
        return {
          jsonrpc: '2.0',
          id,
          result: {
            contents: [{ uri, mimeType: 'application/json', text }],
          },
        };
      }

      case 'prompts/list':
        return { jsonrpc: '2.0', id, result: { prompts: [] } };

      case 'ping':
        return { jsonrpc: '2.0', id, result: {} };

      default:
        return rpcError(id, -32601, `Method not found: ${msg.method}`);
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return rpcError(id, -32603, 'Internal error: ' + message);
  }
}
