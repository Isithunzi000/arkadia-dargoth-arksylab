import path from 'node:path';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { buildSync } from 'esbuild';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const distDir = path.resolve(process.env.ARKSYLAB_DIST_DIR || path.join(root, 'dist'));
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'plugin.json'), 'utf8'));
const baseName = `arksylab-dargoth-${manifest.version}`;

fs.mkdirSync(distDir, { recursive: true });
const jsOut = path.join(distDir, `${baseName}.js`);
const zipOut = path.join(distDir, `${baseName}.zip`);

buildSync({
  entryPoints: [path.join(root, 'index.ts')],
  outfile: jsOut,
  bundle: true,
  format: 'esm',
  target: 'es2020',
  platform: 'browser',
  write: true,
  logLevel: 'warning',
});

execFileSync('python3', [path.join(root, 'scripts/build_zip.py'), '--root', root, '--out', zipOut], {
  stdio: 'inherit',
  timeout: 60000,
});
