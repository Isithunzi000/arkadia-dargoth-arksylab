import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sha256 = buf => crypto.createHash('sha256').update(buf).digest('hex');

function runReleaseBuild(distDir) {
  execFileSync(process.execPath, [path.join(root, 'scripts/build_release.mjs')], {
    cwd: root,
    env: { ...process.env, ARKSYLAB_DIST_DIR: distDir },
    stdio: 'pipe',
    timeout: 120000,
  });
}

function extractZipViaPython(zipPath, destDir) {
  fs.mkdirSync(destDir, { recursive: true });
  const code = [
    'import sys, zipfile',
    'with zipfile.ZipFile(sys.argv[1], "r") as zf:',
    '    print("\\n".join(zf.namelist()))',
    '    zf.extractall(sys.argv[2])',
  ].join('\n');
  const out = execFileSync('python3', ['-c', code, zipPath, destDir], { encoding: 'utf8', timeout: 60000 });
  return out.trim().split('\n').filter(Boolean).sort();
}

test('release build produces byte-reproducible arksylab.zip and self-contained ESM arksylab.js', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'arksylab-rel-'));
  try {
    const d1 = path.join(tmp, 'one');
    const d2 = path.join(tmp, 'two');
    runReleaseBuild(d1);
    runReleaseBuild(d2);
    const manifest = JSON.parse(fs.readFileSync(path.join(root, 'plugin.json'), 'utf8'));
    const zip1 = path.join(d1, 'arksylab.zip');
    const js1 = path.join(d1, 'arksylab.js');
    assert.ok(fs.existsSync(zip1) && fs.existsSync(js1), 'both fixed-name release artifacts exist');
    assert.ok(!fs.existsSync(path.join(d1, `arksylab-dargoth-${manifest.version}.zip`)), 'no versioned dargoth zip in release output');
    assert.equal(sha256(fs.readFileSync(zip1)), sha256(fs.readFileSync(path.join(d2, 'arksylab.zip'))), 'zip sha256 deterministic');
    assert.equal(sha256(fs.readFileSync(js1)), sha256(fs.readFileSync(path.join(d2, 'arksylab.js'))), 'js sha256 deterministic');

    // Import URL-loadable .js in isolated temp dir (outside repo node_modules) -> must have zero external imports
    const isolatedJs = path.join(tmp, 'url-bundle.mjs');
    fs.copyFileSync(js1, isolatedJs);
    const urlMod = await import(pathToFileURL(isolatedJs).href);
    assert.equal(urlMod.PLUGIN_VERSION, manifest.version);
    assert.equal(typeof urlMod.init, 'function');
    assert.equal(typeof urlMod.destroy, 'function');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('zip has flat root plugin.json and exact runtime files, and bundles in simulated pluginImport.worker.ts virtual FS', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'arksylab-zip-'));
  try {
    runReleaseBuild(tmp);
    const manifest = JSON.parse(fs.readFileSync(path.join(root, 'plugin.json'), 'utf8'));
    const zipPath = path.join(tmp, 'arksylab.zip');
    const extractDir = path.join(tmp, 'extracted');
    const names = extractZipViaPython(zipPath, extractDir);

    assert.ok(names.includes('plugin.json'), 'plugin.json at ZIP root (flat, not nested folder)');
    assert.ok(names.includes('index.ts'));
    assert.ok(names.includes('LICENSE'));
    assert.ok(names.includes('THIRD-PARTY-NOTICES.md'));
    assert.equal(names.filter(n => n.startsWith('vendor/') && n.endsWith('.js')).length, 12);
    assert.ok(!names.some(n => n.includes('node_modules') || n.startsWith('.') || n.startsWith('tests/') || n.includes('..')));
    const expectedTs = fs.readdirSync(path.join(root, 'src')).filter(f => f.endsWith('.ts')).sort().map(f => `src/${f}`);
    assert.deepEqual(names.filter(n => n.startsWith('src/')), expectedTs);

    // Exact simulation of src/web/pluginImport.worker.ts bundlePlugin(files, entryPoint)
    const files = {};
    for (const rel of names) {
      if (rel === 'plugin.json') continue;
      const full = path.join(extractDir, rel);
      if (!fs.statSync(full).isFile()) continue;
      const ext = rel.split('.').pop()?.toLowerCase();
      const language = ext === 'ts' || ext === 'tsx' ? 'typescript'
        : ext === 'js' || ext === 'mjs' ? 'javascript'
        : ext === 'json' ? 'json' : 'plaintext';
      files[rel] = { path: rel, content: fs.readFileSync(full, 'utf8'), language };
    }

    const virtualFsPlugin = {
      name: 'virtual-fs',
      setup(b) {
        b.onResolve({ filter: /^\./ }, args => {
          const dir = args.importer ? args.importer.substring(0, args.importer.lastIndexOf('/')) : '';
          let resolved = args.path;
          if (resolved.startsWith('./')) {
            resolved = dir ? `${dir}/${resolved.substring(2)}` : resolved.substring(2);
          } else if (resolved.startsWith('../')) {
            const parts = dir.split('/').filter(p => p);
            const upCount = (resolved.match(/\.\.\//g) || []).length;
            const remainingPath = resolved.replace(/\.\.\//g, '');
            const newParts = parts.slice(0, parts.length - upCount);
            resolved = newParts.length ? `${newParts.join('/')}/${remainingPath}` : remainingPath;
          }
          if (!resolved.endsWith('.ts') && !resolved.endsWith('.js') && !resolved.endsWith('.json')) {
            if (files[`${resolved}.ts`]) resolved = `${resolved}.ts`;
            else if (files[`${resolved}.js`]) resolved = `${resolved}.js`;
            else if (files[`${resolved}.json`]) resolved = `${resolved}.json`;
          }
          return { path: resolved, namespace: 'plugin-vfs' };
        });
        b.onLoad({ filter: /.*/, namespace: 'plugin-vfs' }, args => {
          const file = files[args.path];
          if (!file) return { errors: [{ text: `File not found: ${args.path}`, location: null }] };
          const loader = file.language === 'typescript' ? 'ts' : file.language === 'json' ? 'json' : 'js';
          return { contents: file.content, loader };
        });
        b.onResolve({ filter: /^entry$/ }, () => ({ path: manifest.entryPoint, namespace: 'plugin-vfs' }));
      },
    };

    const result = await build({
      stdin: { contents: `export * from 'entry'`, resolveDir: '/', loader: 'js' },
      bundle: true,
      format: 'esm',
      target: 'es2020',
      write: false,
      plugins: [virtualFsPlugin],
    });
    const compiledPath = path.join(tmp, 'compiled-from-zip.mjs');
    fs.writeFileSync(compiledPath, result.outputFiles[0].text, 'utf8');
    const mod = await import(pathToFileURL(compiledPath).href);
    assert.equal(mod.PLUGIN_VERSION, manifest.version);

    // Execute init/destroy from ZIP-compiled code on minimal mock API and check trigger registration works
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
    const info = await mod.init(mockApi);
    assert.equal(info.version, manifest.version);
    assert.ok(triggers.length >= 1, 'compiled ZIP plugin registered triggers');
    await mod.destroy();
    assert.equal(triggers.length, 0);
    assert.equal(hooks.length, 0);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('pages build publishes fixed arksylab.zip and arksylab.js and index.json references versioned catalog zip', async () => {
  const { execFileSync } = await import('node:child_process');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'arksylab-pages-'));
  try {
    fs.writeFileSync(path.join(tmp, 'arksylab.js'), 'export const x = 1;\n', 'utf8');
    fs.writeFileSync(path.join(tmp, 'arksylab.zip'), 'zip-bytes', 'utf8');
    execFileSync(process.execPath, [path.join(root, 'scripts/build_pages_index.mjs'), tmp], { encoding: 'utf8', timeout: 60000 });
    const idx = JSON.parse(fs.readFileSync(path.join(tmp, 'index.json'), 'utf8'));
    const m = JSON.parse(fs.readFileSync(path.join(root, 'plugin.json'), 'utf8'));
    assert.equal(idx.plugins[0].zip, `arksylab_${m.version.replace(/\./g, '_')}.zip`, 'index.json zip pole wskazuje wersjonowana paczke katalogowa');
    assert.equal(idx.plugins[0].file, 'arksylab.js');
    const wf = fs.readFileSync(path.join(root, '.github/workflows/pages.yml'), 'utf8');
    assert.ok(wf.includes('cp dist/arksylab.js pages-dist/arksylab.js'), 'pages.yml kopiuje dist/arksylab.js');
    assert.ok(wf.includes('cp dist/arksylab.zip pages-dist/arksylab.zip'), 'pages.yml publikuje arksylab.zip na Pages');
    assert.ok(!wf.includes('arksylab-dargoth-'), 'pages.yml nie uzywa starych nazw z suffiksem');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
