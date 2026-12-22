import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let engP;
const getEng = () => (engP ??= import('../src/engine.ts'));

function readReadme() {
  return fs.readFileSync(path.join(root, 'README.md'), 'utf8');
}

test('README documents version, every bilingual subcommand name and every carrier', async () => {
  const eng = await getEng();
  const readme = readReadme();
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'plugin.json'), 'utf8'));
  assert.ok(readme.includes(manifest.version), `README states current version ${manifest.version}`);

  const allSubcommands = new Set([
    ...Object.values(eng.engine.COMMAND_NAMES.pl),
    ...Object.values(eng.engine.COMMAND_NAMES.en),
  ]);
  for (const sub of allSubcommands) {
    assert.ok(readme.includes(sub), `README documents subcommand: ${sub}`);
  }
  for (const carrier of eng.profile.carrierCommands) {
    assert.ok(readme.includes(carrier), `README documents carrier: ${carrier}`);
  }
  assert.ok(readme.includes('/arksylab') && readme.includes('as ') && readme.includes('ash '));
});

test('README explains exact target cases, RAM cache, silent odmien and ZIP import behavior', () => {
  const readme = readReadme();
  for (const term of ['Celownik', 'Dopełniacz', 'ob_', '100', 'odmien', 'plugin.json', 'ZIP']) {
    assert.ok(readme.includes(term), `README missing required explanation term: ${term}`);
  }
  assert.ok(/histori/i.test(readme), 'mentions local command history behavior');
  assert.ok(/nowy wpis|nowym ID|nowy identyfikator/i.test(readme), 'explains re-import ZIP creates new editor entry');
});

test('README contains mandatory security warnings and zero marketplace or private claims', () => {
  const readme = readReadme();
  const lower = readme.toLowerCase();
  assert.ok(/jawn/i.test(readme), 'warns open mode is plaintext/camouflage');
  assert.ok(lower.includes('lokaln') && (lower.includes('przeglądark') || lower.includes('storage')), 'warns passphrase stored in local client storage');
  assert.ok(lower.includes('pfs') || lower.includes('perfect forward'), 'mentions lack of PFS');
  assert.ok(!lower.includes('marketplace'), 'README must not advertise or discuss marketplace distribution');
  assert.ok(!lower.includes('arkadia-package-publish'));
});

test('README reflects verified live installation constraints, menu ellipsis and semicolon hook order', () => {
  const readme = readReadme();
  assert.ok(readme.includes('⋯'), 'README names the real menu symbol ⋯');
  assert.ok(!readme.includes('⋮'), 'README does not claim wrong vertical ellipsis menu symbol');
  assert.ok(readme.includes('application/octet-stream'), 'README documents non-JS MIME of GitHub release asset URL');
  assert.ok(readme.includes('Access-Control-Allow-Origin'), 'README states CORS header required for ESM URL install');
  assert.ok(/przed (?:podziałem|dzieleniem)/.test(readme), 'README explains command hooks run before semicolon splitting');
});

test('README explains unified targeted refusal message and non-targeted missing-content message', () => {
  const readme = readReadme();
  assert.ok(readme.includes('Nie rozpoznano odbiorcy lub brak treści wiadomości — nic nie wysłano.'), 'README quotes exact unified targeted refusal text');
  assert.ok(readme.includes('Brak treści wiadomości — nic nie wysłano.'), 'README quotes non-targeted missing-content text');
  assert.ok(/jeden wspólny komunikat/.test(readme) && /bez odbiorcy/.test(readme), 'README explains unified targeted message vs non-targeted carriers');
});
