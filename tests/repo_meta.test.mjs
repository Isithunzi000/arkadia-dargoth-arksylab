import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function readJson(rel) {
  return JSON.parse(fs.readFileSync(path.join(root, rel), 'utf8'));
}

test('plugin.json has canonical entryPoint, version and dual licenses', () => {
  const manifest = readJson('plugin.json');
  assert.equal(manifest.name, 'ArkSylab');
  assert.equal(manifest.entryPoint, 'index.ts');
  assert.equal(manifest.version, '1.0.0');
  assert.equal(manifest.metadata?.version, '1.0.0');
  assert.equal(manifest.metadata?.name, 'ArkSylab');
  const licenses = manifest.licenses || [];
  assert.ok(licenses.some(l => l.license === 'AGPL-3.0'), 'plugin AGPL-3.0 license entry');
  assert.ok(licenses.some(l => l.license === 'MIT' && /arksylab-js/.test(l.component)), 'bundled library MIT license entry');
});

test('package.json is private ESM with zero runtime dependencies and pinned exact scripts', () => {
  const pkg = readJson('package.json');
  assert.equal(pkg.private, true);
  assert.equal(pkg.type, 'module');
  assert.equal(pkg.version, '1.0.0');
  assert.deepEqual(pkg.dependencies ?? {}, {});
  assert.equal(pkg.scripts.types, 'arkadia-plugin types');
  assert.equal(pkg.scripts.typecheck, 'tsc --noEmit');
  assert.equal(pkg.scripts.test, 'node --test tests/*.test.mjs');
  assert.ok(typeof pkg.scripts.build === 'string' && pkg.scripts.build.length > 0);
  assert.equal(pkg.devDependencies.esbuild, '0.28.2');
  assert.equal(pkg.devDependencies.typescript, '7.1.2');
  assert.equal(pkg.devDependencies['@arkadia/plugin-types'], 'npm:@dargoth-client/plugin-types@1.0.1');
});

test('package-lock.json root devDependencies match package.json', () => {
  const pkg = readJson('package.json');
  const lock = readJson('package-lock.json');
  assert.ok(lock.lockfileVersion >= 3);
  assert.deepEqual(lock.packages[''].devDependencies, pkg.devDependencies);
});

test('tsconfig.json and THIRD-PARTY-NOTICES.md cover compiler settings and MIT notice', () => {
  const ts = readJson('tsconfig.json');
  assert.equal(ts.compilerOptions.strict, true);
  assert.equal(ts.compilerOptions.noEmit, true);
  assert.equal(ts.compilerOptions.allowJs, true);
  assert.equal(ts.compilerOptions.checkJs, false);
  const notice = fs.readFileSync(path.join(root, 'THIRD-PARTY-NOTICES.md'), 'utf8');
  assert.match(notice, /arksylab-js/);
  assert.match(notice, /MIT License/);
  assert.match(notice, /Copyright \(c\) 2026 Isithunzi\b/);
});

test('build script bundles a single ESM file importable in Node with consistent version', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'arksylab-e1-build-'));
  const outFile = path.join(tmp, 'bundle.mjs');
  try {
    execFileSync(process.execPath, [path.join(root, 'scripts/build.js')], {
      cwd: root,
      env: { ...process.env, ARKSYLAB_BUILD_OUT: outFile },
      stdio: 'pipe',
    });
    const text = fs.readFileSync(outFile, 'utf8');
    assert.ok(text.length > 100);
    const mod = await import(pathToFileURL(outFile).href);
    assert.equal(mod.PLUGIN_VERSION, '1.0.0');
    const info = await mod.init({});
    assert.equal(info.name, 'ArkSylab');
    assert.equal(info.version, mod.PLUGIN_VERSION);
    assert.equal(info.version, readJson('plugin.json').version);
    assert.equal(mod.stableId, 'arksylab');
    assert.equal(info.version, '1.0.0');
    await mod.destroy();
    await mod.destroy();
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('CI workflow has read permissions, Node 20/22/24 matrix and explicit npm run types before typecheck', () => {
  const ci = fs.readFileSync(path.join(root, '.github/workflows/tests.yml'), 'utf8');
  assert.match(ci, /permissions:\s*\n\s+contents:\s*read/);
  for (const v of ['20', '22', '24']) {
    assert.ok(ci.includes(v), `matrix includes Node ${v}`);
  }
  const iCi = ci.indexOf('npm ci');
  const iTypes = ci.indexOf('npm run types');
  const iTypecheck = ci.indexOf('npm run typecheck');
  const iTest = ci.indexOf('npm test');
  assert.ok(iCi !== -1 && iTypes > iCi && iTypecheck > iTypes && iTest > iTypecheck,
    `step order invalid: ci=${iCi}, types=${iTypes}, typecheck=${iTypecheck}, test=${iTest}`);
});

test('no Python bytecode caches (__pycache__ or .pyc) in repository tree', () => {
  const hits = [];
  const walk = dir => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (e.name === 'node_modules' || e.name === '.git' || e.name === 'dist') continue;
      const full = path.join(dir, e.name);
      if (e.isDirectory()) {
        if (e.name === '__pycache__') hits.push(path.relative(root, full));
        else walk(full);
      } else if (e.name.endsWith('.pyc')) {
        hits.push(path.relative(root, full));
      }
    }
  };
  walk(root);
  assert.deepEqual(hits, []);
});
