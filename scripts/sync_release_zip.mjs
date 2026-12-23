#!/usr/bin/env node
// Buduje paczki wydania w katalogu tymczasowym i synchronizuje katalog releases/
// w repozytorium z paczka katalogowa arksylab_X_Y_Z.zip (2 pliki: bundel index.ts + plugin.json).
// Paczka dla gracza zostaje na GitHub Release i Pages jako arksylab.zip — tego skrypt nie rusza.
// Idempotentne: usuniety jest tylko nieaktualny arksylab_*.zip w releases/, plik docelowy zapisywany atomowo.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'plugin.json'), 'utf8'));
const version = manifest.version;
if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error(`invalid semver: ${version}`);

const zipName = `arksylab_${version.replace(/\./g, '_')}.zip`;
const releasesDir = path.join(root, 'releases');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'arksylab-sync-rel-'));
try {
  execFileSync(process.execPath, [path.join(root, 'scripts/build_release.mjs')], {
    cwd: root,
    env: { ...process.env, ARKSYLAB_DIST_DIR: tmp },
    stdio: 'inherit',
    timeout: 120000,
  });
  const src = path.join(tmp, zipName);
  if (!fs.existsSync(src)) throw new Error(`build did not produce expected catalog zip: ${src}`);

  fs.mkdirSync(releasesDir, { recursive: true });
  for (const name of fs.readdirSync(releasesDir).sort()) {
    if (name.startsWith('arksylab_') && name.endsWith('.zip') && name !== zipName) {
      fs.rmSync(path.join(releasesDir, name));
    }
  }
  const dest = path.join(releasesDir, zipName);
  const tmpDest = path.join(releasesDir, `.${zipName}.tmp-${process.pid}`);
  try {
    fs.copyFileSync(src, tmpDest);
    fs.renameSync(tmpDest, dest);
    fs.chmodSync(dest, 0o644);
  } finally {
    if (fs.existsSync(tmpDest)) fs.rmSync(tmpDest, { force: true });
  }

  const bytes = fs.readFileSync(dest);
  const digest = crypto.createHash('sha256').update(bytes).digest('hex');
  console.log(JSON.stringify({ file: `releases/${zipName}`, bytes: bytes.length, sha256: digest }));
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
