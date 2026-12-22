import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildSync } from 'esbuild';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outFile = path.resolve(process.env.ARKSYLAB_BUILD_OUT || path.join(root, 'dist', 'plugin.js'));

fs.mkdirSync(path.dirname(outFile), { recursive: true });
buildSync({
  entryPoints: [path.join(root, 'index.ts')],
  outfile: outFile,
  bundle: true,
  format: 'esm',
  target: 'es2020',
  platform: 'browser',
  write: true,
  logLevel: 'info',
});
