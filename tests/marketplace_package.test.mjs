import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sha256 = b => crypto.createHash('sha256').update(b).digest('hex');
const PV_RX = /const\s+PLUGIN_VERSION\s*=\s*"([^"]+)"/g;

function runReleaseBuild(dir) {
  execFileSync(process.execPath, [path.join(root, 'scripts/build_release.mjs')], {
    cwd: root,
    env: { ...process.env, ARKSYLAB_DIST_DIR: dir },
    stdio: 'pipe',
    timeout: 120000,
  });
}

function listZipNames(zipPath) {
  const code = 'import sys, zipfile\nwith zipfile.ZipFile(sys.argv[1]) as z:\n    print("\\n".join(z.namelist()))\n';
  return execFileSync('python3', ['-c', code, zipPath], { encoding: 'utf8' }).trim().split('\n').filter(Boolean).sort();
}

function readZipEntry(zipPath, entry) {
  const code = 'import sys, zipfile\nwith zipfile.ZipFile(sys.argv[1]) as z:\n    sys.stdout.buffer.write(z.read(sys.argv[2]))\n';
  return execFileSync('python3', ['-c', code, zipPath, entry], { maxBuffer: 20 * 1024 * 1024 });
}

function makeProbeApi() {
  const calls = [];
  function mkApi(p) {
    const t = function () {};
    return new Proxy(t, {
      get(_t, prop) {
        if (prop === 'then' || typeof prop === 'symbol') return undefined;
        return mkApi([...p, String(prop)]);
      },
      set() { return true; },
      apply(_t, _this, args) {
        calls.push({ path: p.join('.'), args });
        return mkApi([...p, '()']);
      },
    });
  }
  globalThis.window = globalThis.window || {};
  return { api: mkApi([]), calls };
}

test('marketplace zip has exact underscore name, bundled index.ts and 2-entry deterministic layout', async () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'plugin.json'), 'utf8'));
  const ver = manifest.version;
  const expectedZipName = `arksylab_${ver.replace(/\./g, '_')}.zip`;
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'arksylab-mkt-'));
  try {
    const d1 = path.join(tmp, 'one');
    const d2 = path.join(tmp, 'two');
    runReleaseBuild(d1);
    runReleaseBuild(d2);
    const z1 = path.join(d1, expectedZipName);
    const z2 = path.join(d2, expectedZipName);
    assert.ok(fs.existsSync(z1), `marketplace zip built: ${expectedZipName}`);
    assert.equal(sha256(fs.readFileSync(z1)), sha256(fs.readFileSync(z2)), 'marketplace zip deterministic');
    assert.deepEqual(listZipNames(z1), ['index.ts', 'plugin.json'], 'only index.ts and plugin.json at zip root');

    const tsText = readZipEntry(z1, 'index.ts').toString('utf8');
    const found = [...tsText.matchAll(PV_RX)];
    assert.equal(found.length, 1, `exactly one const PLUGIN_VERSION="..." in bundle, found ${found.length}`);
    assert.equal(found[0][1], ver);
    assert.ok(!/\bfrom\s+['"]\.{1,2}\//.test(tsText), 'bundled index.ts has zero relative imports');

    const pj = JSON.parse(readZipEntry(z1, 'plugin.json').toString('utf8'));
    assert.equal(pj.entryPoint, 'index.ts');
    assert.equal(pj.version, ver);
    assert.equal(pj.metadata?.version, ver);
    assert.deepEqual(pj.folders, [], 'folders empty for self-contained bundle');
    assert.ok(typeof pj.metadata?.description === 'string' && pj.metadata.description.includes('/arksylab'));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('bundled zip index.ts imports cleanly and init returns PluginInfo with name, version, author, description', async () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'plugin.json'), 'utf8'));
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'arksylab-mkt-imp-'));
  try {
    runReleaseBuild(tmp);
    const zipPath = path.join(tmp, `arksylab_${manifest.version.replace(/\./g, '_')}.zip`);
    const entryPath = path.join(tmp, 'index.ts');
    fs.writeFileSync(entryPath, readZipEntry(zipPath, 'index.ts'));
    const mod = await import(pathToFileURL(entryPath).href);
    assert.equal(typeof mod.init, 'function');
    assert.equal(mod.PLUGIN_VERSION, manifest.version);
    assert.equal(mod.stableId, 'arksylab');
    const { api } = makeProbeApi();
    const info = await mod.init(api);
    assert.equal(info.name, 'ArkSylab');
    assert.equal(info.version, manifest.version);
    assert.equal(info.author, 'Isithunzi000');
    assert.ok(typeof info.description === 'string' && info.description.length > 20, 'PluginInfo has real description');
    assert.equal(info.description, manifest.metadata?.description ?? info.description);
    if (typeof mod.destroy === 'function') await mod.destroy();
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('pages index builder writes publish-compatible index.json and pages.yml runs it', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'arksylab-pages-idx-'));
  try {
    fs.writeFileSync(path.join(tmp, 'arksylab.js'), 'export const ok = 1;\n');
    fs.writeFileSync(path.join(tmp, 'arksylab.zip'), 'zip-bytes');
    execFileSync(process.execPath, [path.join(root, 'scripts/build_pages_index.mjs'), tmp], { stdio: 'pipe', timeout: 60000 });
    const idx = JSON.parse(fs.readFileSync(path.join(tmp, 'index.json'), 'utf8'));
    assert.ok(Array.isArray(idx.plugins) && idx.plugins.length === 1);
    const e = idx.plugins[0];
    assert.equal(e.name, 'arksylab');
    const m = JSON.parse(fs.readFileSync(path.join(root, 'plugin.json'), 'utf8'));
    assert.equal(e.zip, `arksylab_${m.version.replace(/\./g, '_')}.zip`);
    assert.match(e.zip, /^arksylab_\d+_\d+_\d+\.zip$/);
    assert.equal(e.file, 'arksylab.js');
    assert.equal(typeof e.kb, 'string');

    const yml = fs.readFileSync(path.join(root, '.github/workflows/pages.yml'), 'utf8');
    assert.ok(yml.includes('build_pages_index.mjs'), 'pages.yml runs index builder');
    assert.ok(yml.includes('scripts/build_pages_index.mjs'), 'pages.yml watches index builder path');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
