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
  assert.equal(manifest.version, '1.0.13');
  assert.equal(manifest.metadata?.version, '1.0.13');
  assert.equal(manifest.metadata?.name, 'ArkSylab');
  const licenses = manifest.licenses || [];
  assert.ok(licenses.some(l => l.license === 'AGPL-3.0'), 'plugin AGPL-3.0 license entry');
  assert.ok(licenses.some(l => l.license === 'MIT' && /arksylab-js/.test(l.component)), 'bundled library MIT license entry');
});

test('package.json is private ESM with zero runtime dependencies and pinned exact scripts', () => {
  const pkg = readJson('package.json');
  assert.equal(pkg.private, true);
  assert.equal(pkg.type, 'module');
  assert.equal(pkg.version, '1.0.13');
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
    assert.equal(mod.PLUGIN_VERSION, '1.0.13');
    assert.equal(typeof mod.init, 'function');
    assert.equal(typeof mod.destroy, 'function');
    assert.equal(mod.PLUGIN_VERSION, readJson('plugin.json').version);
    assert.equal(mod.stableId, 'arksylab');
    await mod.destroy();
    await mod.destroy();
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('CI workflow has read permissions, single Node 24 leg and explicit npm run types before typecheck', () => {
  const ci = fs.readFileSync(path.join(root, '.github/workflows/tests.yml'), 'utf8');
  assert.match(ci, /permissions:\s*\n\s+contents:\s*read/);
  assert.match(ci, /node-version:\s*\['24\.x'\]/);
  assert.ok(!ci.includes('20.x') && !ci.includes('22.x'), 'CI must not run obsolete Node 20/22 legs');
  const iCi = ci.indexOf('npm ci');
  const iTypes = ci.indexOf('npm run types');
  const iVendor = ci.indexOf('vendor_library.py --verify-only');
  const iTypecheck = ci.indexOf('npm run typecheck');
  const iTest = ci.indexOf('npm test');
  assert.ok(iCi !== -1 && iTypes > iCi && iVendor > iTypes && iTypecheck > iVendor && iTest > iTypecheck,
    `step order invalid: ci=${iCi}, types=${iTypes}, vendor=${iVendor}, typecheck=${iTypecheck}, test=${iTest}`);
});

test('GitHub Pages workflow publishes root arksylab.js with Node 24 and workflow deployment', () => {
  const yml = fs.readFileSync(path.join(root, '.github/workflows/pages.yml'), 'utf8');
  assert.match(yml, /node-version:\s*['"]?24/);
  assert.ok(!yml.includes('20') || !/node-version:.*20/.test(yml), 'no obsolete Node 20 in Pages workflow');
  assert.ok(!/node-version:.*22/.test(yml), 'no obsolete Node 22 in Pages workflow');
  assert.ok(yml.includes('pages: write') && yml.includes('id-token: write'), 'Pages OIDC permissions present');
  assert.ok(yml.includes('actions/upload-pages-artifact@v3') && yml.includes('actions/deploy-pages@v4'), 'Pages artifact and deploy actions');
  assert.ok(yml.includes('pages-dist/arksylab.js'), 'builds root-level arksylab.js for Pages');
  assert.ok(!yml.includes('arkadia-package-publish'), 'Pages workflow never touches marketplace');
});
