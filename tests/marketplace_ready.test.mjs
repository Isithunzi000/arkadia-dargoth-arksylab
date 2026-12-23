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

function readZipNames(zipPath) {
  const out = execFileSync('python3', ['-c',
    'import sys, zipfile\nwith zipfile.ZipFile(sys.argv[1]) as z: print("\\n".join(sorted(z.namelist())))',
    zipPath], { encoding: 'utf8' });
  return out.trim().split('\n').filter(Boolean);
}

function readZipEntryText(zipPath, entry) {
  return execFileSync('python3', ['-c',
    'import sys, zipfile\nwith zipfile.ZipFile(sys.argv[1]) as z: sys.stdout.buffer.write(z.read(sys.argv[2]))',
    zipPath, entry], { encoding: 'utf8', maxBuffer: 20 * 1024 * 1024 });
}

test('marketplace: repo releases/ zawiera dokladnie wersjonowany zip katalogowy zgodny bajtowo ze swiezym buildem', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'plugin.json'), 'utf8'));
  const expectedName = `arksylab_${manifest.version.replace(/\./g, '_')}.zip`;
  const relDir = path.join(root, 'releases');
  assert.ok(fs.existsSync(relDir) && fs.statSync(relDir).isDirectory(), 'brak katalogu releases/ z paczka katalogowa');
  const zips = fs.readdirSync(relDir).filter(n => n.endsWith('.zip')).sort();
  assert.deepEqual(zips, [expectedName], `releases/ powinno miec dokladnie ${expectedName}`);

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'arksylab-mkt-fresh-'));
  try {
    execFileSync(process.execPath, [path.join(root, 'scripts/build_release.mjs')], {
      cwd: root,
      env: { ...process.env, ARKSYLAB_DIST_DIR: tmp },
      stdio: 'pipe',
      timeout: 120000,
    });
    const committedBytes = fs.readFileSync(path.join(relDir, expectedName));
    const freshBytes = fs.readFileSync(path.join(tmp, expectedName));
    assert.equal(sha256(committedBytes), sha256(freshBytes), 'releases/ zip jest nieaktualny — uruchom node scripts/sync_release_zip.mjs');
    // Paczka dla gracza w dist ma stale arksylab.zip, osobno od paczki katalogowej
    assert.ok(fs.existsSync(path.join(tmp, 'arksylab.zip')), 'build nadal tworzy arksylab.zip dla gracza');
    assert.ok(!fs.existsSync(path.join(tmp, `arksylab-dargoth-${manifest.version}.zip`)), 'brak starych nazw z myslnikiem');

    const names = readZipNames(path.join(relDir, expectedName));
    assert.deepEqual(names, ['index.ts', 'plugin.json'], 'paczka katalogowa ma dokladnie 2 wpisy');
    const ts = readZipEntryText(path.join(relDir, expectedName), 'index.ts');
    const pv = ts.match(PV_RX) || [];
    assert.equal(pv.length, 1, 'dokladnie jedno const PLUGIN_VERSION w bundlu');
    assert.equal(ts.match(/const\s+PLUGIN_VERSION\s*=\s*"([^"]+)"/)[1], manifest.version);
    const pj = JSON.parse(readZipEntryText(path.join(relDir, expectedName), 'plugin.json'));
    assert.equal(pj.version, manifest.version);
    assert.equal(pj.metadata.version, manifest.version);
    assert.deepEqual(pj.folders, []);
    assert.equal(pj.entryPoint, 'index.ts');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('marketplace: bundel index.ts z releases/ zip eksportuje zgodny PLUGIN_VERSION i taki sam slad rejestracji jak bundel Pages', async () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'plugin.json'), 'utf8'));
  const zipPath = path.join(root, 'releases', `arksylab_${manifest.version.replace(/\./g, '_')}.zip`);
  assert.ok(fs.existsSync(zipPath), 'brak wersjonowanego zipa w releases/');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'arksylab-mkt-imp-'));
  try {
    execFileSync(process.execPath, [path.join(root, 'scripts/build_release.mjs')], {
      cwd: root,
      env: { ...process.env, ARKSYLAB_DIST_DIR: tmp },
      stdio: 'pipe',
      timeout: 120000,
    });
    const zipMjs = path.join(tmp, 'from-zip.mjs');
    fs.writeFileSync(zipMjs, readZipEntryText(zipPath, 'index.ts'));
    const pagesJs = path.join(tmp, 'arksylab.js');

    const runMod = async (filePath) => {
      const triggers = [];
      const hooks = [];
      const mockApi = {
        storage: { character: { get: (k, d) => d, set() {}, remove() {} } },
        character: { onChange: () => () => {} },
        triggers: {
          register(pattern, cb, tag) { const t = { pattern, cb, tag }; triggers.push(t); return t; },
          removeByTag(tag) { for (let i = triggers.length - 1; i >= 0; i--) if (triggers[i].tag === tag) triggers.splice(i, 1); },
        },
        commandHooks: {
          register(cb, priority) { const h = { id: 'h' + hooks.length, cb, priority }; hooks.push(h); return h.id; },
          unregister(id) { const i = hooks.findIndex(h => h.id === id); if (i >= 0) hooks.splice(i, 1); return true; },
        },
        events: { on() {}, off() {} },
        command: { send: async () => {} },
        output: { print() {} },
        colors: { fromHex: h => ({ foreground: { space: 'hex', color: h } }) },
        objects: { getObjectsOnLocation: () => [] },
        gmcp: { get: () => ({}) },
        ui: {
          registerPersistentPopup: cfg => Promise.resolve({ isOpen: false, open: async () => {}, close: async () => {} }),
          addPopupMenuEntry: () => ({ remove() {} }),
        },
      };
      const mod = await import(pathToFileURL(filePath).href);
      const info = await mod.init(mockApi);
      const trace = { version: mod.PLUGIN_VERSION, info, patterns: triggers.map(t => String(t.pattern)), hooks: hooks.length };
      await mod.destroy();
      return trace;
    };

    const a = await runMod(zipMjs);
    const b = await runMod(pagesJs);
    assert.equal(a.version, manifest.version);
    assert.equal(a.info.version, manifest.version);
    assert.equal(a.info.description, manifest.metadata.description);
    assert.deepEqual(a, b, 'slad init bundla z zip katalogu jest identyczny ze sladem bundla Pages');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('marketplace: index.json na Pages wskazuje wersjonowany zip katalogowy, ale Pages publikuje arksylab.zip dla gracza', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'plugin.json'), 'utf8'));
  const versionedZip = `arksylab_${manifest.version.replace(/\./g, '_')}.zip`;
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'arksylab-pages-idx-'));
  try {
    fs.writeFileSync(path.join(tmp, 'arksylab.js'), 'export const x = 1;\n', 'utf8');
    fs.writeFileSync(path.join(tmp, 'arksylab.zip'), 'player-zip-bytes', 'utf8');
    execFileSync(process.execPath, [path.join(root, 'scripts/build_pages_index.mjs'), tmp], { stdio: 'pipe', timeout: 60000 });
    const idx = JSON.parse(fs.readFileSync(path.join(tmp, 'index.json'), 'utf8'));
    assert.equal(idx.plugins.length, 1);
    assert.equal(idx.plugins[0].name, 'arksylab');
    assert.equal(idx.plugins[0].zip, versionedZip, 'index.json zip to wersjonowana paczka katalogowa jak w arkszept');
    assert.equal(idx.plugins[0].file, 'arksylab.js');

    const yml = fs.readFileSync(path.join(root, '.github/workflows/pages.yml'), 'utf8');
    assert.ok(yml.includes('cp dist/arksylab.zip pages-dist/arksylab.zip'), 'Pages nadal publikuje arksylab.zip dla gracza');
    assert.ok(yml.includes('"releases/*.zip"') || yml.includes('releases/*.zip'), 'pages.yml reaguje na zmiane releases/*.zip jak w arkszept');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
