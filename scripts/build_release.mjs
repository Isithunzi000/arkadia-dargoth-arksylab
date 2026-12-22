import path from 'node:path';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import os from 'node:os';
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

// Paczka dla katalogu Dargoth (kontrakt publish.py/guard_zip):
// nazwa arksylab_X_Y_Z.zip, tylko zbundlowany index.ts (z const PLUGIN_VERSION = "...") i plugin.json z folders: [].
const mktZipName = `arksylab_${manifest.version.replace(/\./g, '_')}.zip`;
let bundleCode = fs.readFileSync(jsOut, 'utf8');
const varToken = 'var PLUGIN_VERSION = "';
const varHits = bundleCode.split(varToken).length - 1;
if (varHits === 1) {
  bundleCode = bundleCode.replace(varToken, 'const PLUGIN_VERSION = "');
} else {
  const constHits = bundleCode.split('const PLUGIN_VERSION = "').length - 1;
  if (constHits !== 1) {
    throw new Error(`expected exactly one PLUGIN_VERSION declaration in bundle, var=${varHits} const=${constHits}`);
  }
}
const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'arksylab-mkt-'));
try {
  fs.writeFileSync(path.join(stage, 'index.ts'), bundleCode, 'utf8');
  const mktManifest = { ...manifest, folders: [] };
  fs.writeFileSync(path.join(stage, 'plugin.json'), JSON.stringify(mktManifest, null, 2) + '\n', 'utf8');
  execFileSync('python3', [path.join(root, 'scripts/build_zip.py'), '--root', root, '--staging-dir', stage, '--out', path.join(distDir, mktZipName)], {
    stdio: 'inherit',
    timeout: 60000,
  });
} finally {
  fs.rmSync(stage, { recursive: true, force: true });
}
