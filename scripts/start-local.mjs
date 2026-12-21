import { spawn } from 'node:child_process';
const dist = process.env.SVG_BAKERY_NEXT_DIST_DIR || '.next';
const child = spawn(process.execPath, [`${dist}/standalone/server.js`], {
  stdio: 'inherit',
  env: { ...process.env, NODE_ENV: 'production', HOSTNAME: '127.0.0.1', PORT: process.env.PORT || '41731' },
});
child.on('exit', (code) => process.exit(code ?? 0));
