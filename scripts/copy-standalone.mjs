import { cp, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
const dist = process.env.SVG_BAKERY_NEXT_DIST_DIR || '.next';
const standaloneDist = join(dist, 'standalone', dist);
await mkdir(standaloneDist, { recursive: true });
await cp(join(dist, 'static'), join(standaloneDist, 'static'), { recursive: true });
await cp('public', join(dist, 'standalone', 'public'), { recursive: true });
