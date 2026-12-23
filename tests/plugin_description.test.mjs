import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const EXPECTED_DESCRIPTION = 'Sylabowy kamuflaż mowy w kliencie Dargoth: tryb otwarty i z hasłem (alias /arksylab pomoc)';
const EXPECTED_VERSION = '1.0.9';

function makeProbeApi() {
  const mkApi = () => {
    const t = function () {};
    return new Proxy(t, {
      get(_t, prop) {
        if (prop === 'then' || typeof prop === 'symbol') return undefined;
        return mkApi();
      },
      set() { return true; },
      apply() { return mkApi(); },
    });
  };
  globalThis.client = { sendGmcp() {} };
  return mkApi();
}

const readJson = (rel) => JSON.parse(fs.readFileSync(path.join(root, rel), 'utf8'));

test('opis wtyczki wskazuje alias /arksylab pomoc i jest identyczny w plugin.json i PluginInfo z init', async () => {
  const manifest = readJson('plugin.json');
  assert.equal(manifest.metadata.description, EXPECTED_DESCRIPTION);
  assert.ok(!manifest.metadata.description.includes('(alias /arksylab)'));

  const mod = await import('../index.ts');
  assert.equal(mod.PLUGIN_VERSION, EXPECTED_VERSION);
  const info = await mod.init(makeProbeApi());
  assert.equal(info.description, EXPECTED_DESCRIPTION);
  assert.equal(info.description, manifest.metadata.description);
  assert.equal(info.version, EXPECTED_VERSION);
  await mod.destroy();
});

test('wersja 1.0.9 jest spojna w manifestach, lockfile, README i notatkach technicznych', () => {
  assert.equal(readJson('plugin.json').version, EXPECTED_VERSION);
  assert.equal(readJson('plugin.json').metadata.version, EXPECTED_VERSION);
  assert.equal(readJson('package.json').version, EXPECTED_VERSION);
  assert.equal(readJson('package-lock.json').version, EXPECTED_VERSION);
  assert.equal(readJson('package-lock.json').packages[''].version, EXPECTED_VERSION);

  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
  assert.ok(readme.includes(`Wersja: **${EXPECTED_VERSION}**.`), 'README podaje wersje ' + EXPECTED_VERSION);
  assert.ok(readme.includes(`arksylab-dargoth-${EXPECTED_VERSION}.zip`), 'README linkuje zip wersji ' + EXPECTED_VERSION);
  assert.ok(readme.includes('/arksylab pomoc'), 'README wskazuje komende pomocy');

  const notes = fs.readFileSync(path.join(root, 'docs', 'NOTATKI-TECHNICZNE.md'), 'utf8');
  assert.ok(notes.includes(EXPECTED_VERSION), 'notatki techniczne wspominaja wersje ' + EXPECTED_VERSION);
  assert.ok(!notes.includes('(144 testy w `1.0.5`)'), 'notatki nie trzymaja starej liczby testow 1.0.5');
});

test('paczka wydania zawiera poprawiony opis w plugin.json i w kodzie bundla', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'arksylab-desc-rel-'));
  try {
    execFileSync(process.execPath, [path.join(root, 'scripts/build_release.mjs')], {
      cwd: root,
      env: { ...process.env, ARKSYLAB_DIST_DIR: path.join(tmp, 'dist') },
      stdio: 'pipe',
      timeout: 120000,
    });
    const base = path.join(tmp, 'dist', `arksylab-dargoth-${EXPECTED_VERSION}`);
    const out = execFileSync('python3', ['-c',
      'import sys, zipfile, json\n' +
      'z1 = zipfile.ZipFile(sys.argv[1]); z2 = zipfile.ZipFile(sys.argv[2])\n' +
      'pj1 = json.loads(z1.read("plugin.json").decode("utf-8"))\n' +
      'pj2 = json.loads(z2.read("plugin.json").decode("utf-8"))\n' +
      'js = open(sys.argv[3], "rb").read().decode("utf-8")\n' +
      'print(json.dumps({"p1": pj1["metadata"]["description"], "p2": pj2["metadata"]["description"], "v1": pj1["version"]}))\n',
      base + '.zip', path.join(tmp, 'dist', `arksylab_${EXPECTED_VERSION.replace(/\./g, '_')}.zip`),
      base + '.js', EXPECTED_DESCRIPTION], { encoding: 'utf8', timeout: 60000 });
    const res = JSON.parse(out);
    assert.equal(res.p1, EXPECTED_DESCRIPTION);
    assert.equal(res.p2, EXPECTED_DESCRIPTION);
    assert.equal(res.v1, EXPECTED_VERSION);

    const isolatedMjs = path.join(tmp, 'url-bundle.mjs');
    fs.copyFileSync(base + '.js', isolatedMjs);
    const bmod = await import(pathToFileURL(isolatedMjs).href);
    assert.equal(bmod.PLUGIN_VERSION, EXPECTED_VERSION);
    const info = await bmod.init(makeProbeApi());
    assert.equal(info.description, EXPECTED_DESCRIPTION);
    assert.equal(info.version, EXPECTED_VERSION);
    await bmod.destroy();
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
