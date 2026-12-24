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

function h2Headings(readme) {
  return readme.split('\n').filter(l => l.startsWith('## ')).map(l => l.slice(3).trim());
}

test('README has no version number, documents Polish subcommand names only and every carrier', async () => {
  const eng = await getEng();
  const readme = readReadme();
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'plugin.json'), 'utf8'));
  assert.ok(!readme.includes(manifest.version), `README must not state version ${manifest.version}`);
  assert.ok(!readme.includes('Wersja:'), 'README must not contain Wersja: line');

  const plNames = new Set(Object.values(eng.engine.COMMAND_NAMES.pl));
  const enNames = new Set(Object.values(eng.engine.COMMAND_NAMES.en));
  for (const sub of plNames) {
    assert.ok(readme.includes(sub), `README documents Polish subcommand: ${sub}`);
  }
  const enOnly = [...enNames].filter((n) => !plNames.has(n));
  for (const sub of enOnly) {
    const rx = new RegExp(`\\b${sub}\\b`, 'i');
    assert.ok(!rx.test(readme), `README must not document English subcommand: ${sub}`);
  }
  for (const carrier of eng.profile.carrierCommands) {
    assert.ok(readme.includes(carrier), `README documents carrier: ${carrier}`);
  }
});

test('README install gives direct latest zip link and real Pages js url, briefly', () => {
  const readme = readReadme();
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'plugin.json'), 'utf8'));
  const zipUrl = 'https://github.com/Isithunzi000/arkadia-dargoth-arksylab/releases/latest/download/arksylab.zip';
  const jsUrl = 'https://isithunzi000.github.io/arkadia-dargoth-arksylab/arksylab.js';
  assert.ok(readme.includes(zipUrl), 'README links latest zip directly');
  assert.ok(!readme.includes('releases/latest/download/arksylab-dargoth-'), 'README nie linkuje paczek z wersja w nazwie');
  assert.ok(readme.includes(jsUrl), 'README gives real hosted js URL');
  const iInst = readme.indexOf('## Instalacja');
  const iNext = readme.indexOf('\n## ', iInst + 3);
  const section = readme.slice(iInst, iNext === -1 ? readme.length : iNext);
  assert.ok(section.length < 1500, `Install section must be short like ArkSzept (<1500 chars), got ${section.length}`);
});

test('README has concise player-facing structure ending with License section', () => {
  const readme = readReadme();
  const h2 = h2Headings(readme);
  const iInstall = h2.indexOf('Instalacja');
  const iUsage = h2.findIndex(x => /Wysyłka|Użycie/.test(x));
  const iWarn = h2.findIndex(x => /Ostrzeżenia|Uwagi/.test(x));
  const iLic = h2.findIndex(x => /^Licencj/.test(x));
  assert.ok(iInstall >= 0 && iUsage > iInstall && iWarn > iUsage && iLic > iWarn, `unexpected section order: ${JSON.stringify(h2)}`);
  assert.equal(iLic, h2.length - 1, 'License must be the last section of README');
  assert.ok(readme.trim().length < 8000, `README should stay concise (<8000 chars), got ${readme.trim().length}`);
});

test('README is free of technical jargon and test-lab recommendations', () => {
  const readme = readReadme();
  for (const term of [
    'LINE_PATTERN', 'commandHooks', 'localStorage', 'Access-Control-Allow-Origin', 'application/octet-stream',
    'ChaCha20', 'scrypt', 'GMCP', 'UTF-8', 'stateKey', 'innerHTML', 'plugin_data', 'import()',
  ]) {
    assert.ok(!readme.includes(term), `README should not use technical jargon: ${term}`);
  }
  assert.ok(!/\bRAM\b|\bCORS\b|\bMIME\b|\bESM\b|\bPFS\b|\bhook/i.test(readme), 'README should avoid acronyms/hook jargon');
  for (const phrase of [/zalecan/i, /sprawdzon[ey] na żywo/i, /zmierzone na żywo/i, /testowan[oy] na/i, /(w|na) teście na żywo/i]) {
    assert.ok(!phrase.test(readme), `README must not contain lab recommendation phrasing: ${phrase}`);
  }
});

test('README documents installation methods including Dargoth plugin catalog neutrally', () => {
  const readme = readReadme();
  assert.ok(readme.includes('Importuj ZIP'), 'README documents ZIP import');
  assert.ok(readme.includes('Z adresu URL'), 'README documents URL method');
  assert.ok(/wklej/i.test(readme) && readme.includes('.js'), 'README documents pasting or importing .js code');
  const lower = readme.toLowerCase();
  assert.ok(!lower.includes('marketplace') && !lower.includes('arkadia-package-publish'), 'no internal marketplace/publish tooling references');
  assert.ok(readme.includes('Katalog'), 'README offers installation from the Dargoth plugin catalog (ArkSylab is published)');
});

test('README contains plain security warnings and exact refusal messages', () => {
  const readme = readReadme();
  assert.ok(/kamufla/i.test(readme), 'explains open mode is camouflage not encryption');
  assert.ok(/lokaln/i.test(readme) && /histori/i.test(readme), 'warns passphrase stored locally and command history');
  assert.ok(/podszy/i.test(readme) || /tożsamości/i.test(readme), 'warns no sender verification / spoofing');
  assert.ok(/przechwycon/i.test(readme), 'warns compromise exposes previously captured frames');
  assert.ok(readme.includes('Nie rozpoznano odbiorcy lub brak treści wiadomości — nic nie wysłano.'), 'quotes targeted refusal text');
  assert.ok(readme.includes('Brak treści wiadomości — nic nie wysłano.'), 'quotes non-targeted missing-content text');
});

test('README explains target cases, adverb rule, semicolon warning and width behavior simply', () => {
  const readme = readReadme();
  assert.ok(/celownik/i.test(readme) && /dopełniacz/i.test(readme), 'explains dative and genitive for targets');
  assert.ok(readme.includes('ob_') && readme.includes('@'), 'documents object shortcuts');
  assert.ok(readme.includes('ppowiedz') && readme.includes('pkrzyknij'), 'documents adverb carriers');
  assert.ok(readme.includes('`powiedz`') && readme.includes('`"'), 'documents plain and quote carriers');
  assert.ok(readme.includes(';') && /nie łącz/i.test(readme), 'warns against joining as/ash commands with semicolon');
  assert.ok(readme.includes('opcje szerokosc 0') && readme.includes('szerokosc reset'), 'explains width auto 0 and reset');
  for (const race of ['czlowiek', 'elf', 'polelf', 'ogr', 'gnom', 'krasnolud', 'halfling', 'mutant']) {
    assert.ok(readme.includes(race), `README lists dialect race name: ${race}`);
  }
});
