# SVG Geometry Bakery

A local workspace for creating animated SVG studies from geometric forms. Explore higher dimensional shapes, configure projections and animation, preview changes, bake standalone SMIL SVG, and save work in a local gallery. The built-in MCP endpoint exposes workspace tools to compatible local AI clients.

## Features

- 2D–10D shape catalog, including regular polytopes, prisms, duoprisms, and parameterized forms
- Projection, rotation, style, animation, optimization, and baking controls
- Live preview and standalone SVG baking with topology and animation checks
- Persistent local gallery and editable AI pipelines
- Local AI provider connections and an MCP endpoint at `/api/mcp`

## Requirements

- [Bun](https://bun.sh/) for dependency installation and scripts
- Node.js runtime supported by the installed Next.js version (Bun can launch the app scripts)
- Python 3 for the SVG baking runner

## Run locally

```powershell
bun install --frozen-lockfile
bun run build
$env:HOSTNAME = '127.0.0.1'
$env:PORT = '41731'
bun run start
```

Open <http://127.0.0.1:41731/>. The app binds to loopback by default and does not use port 3000. Stop it with `Ctrl+C` in the server terminal.

For development, run `bun run dev`; it uses the same loopback address and port.

## Local data and optional settings

Gallery, chat history, pipeline presets, and provider credentials are intended for local use. Provider credentials are stored in the browser's local storage. Do not commit `.env` files, local databases, generated output, or user data.

Optional environment variables:

| Variable | Purpose |
| --- | --- |
| `HOSTNAME` | Bind address; defaults to `127.0.0.1` |
| `PORT` | HTTP port; defaults to `41731` |
| `SVG_BAKERY_NEXT_DIST_DIR` | Select a separate Next.js build directory |
| `SVG_BAKERY_GALLERY_FS=1` | Enable filesystem-backed gallery storage |
| `SVG_BAKERY_GALLERY_DIR` | Gallery directory when filesystem storage is enabled |
| `SVG_BAKERY_CHAT_HISTORY_DIR` | Chat export directory |
| `SVG_BAKERY_PIPELINE_PRESETS` | Pipeline preset JSON file |

The MCP endpoint is available at `http://127.0.0.1:41731/api/mcp` when the app is running. Keep it on loopback; tools may read or change the current workspace.

## Checks

```powershell
bun run lint
bun run build
```

The Python baking runner uses the Python standard library. The repository also contains `scripts/verify-svg.py` for structural checks on baked SVG files.
