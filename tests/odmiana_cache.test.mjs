import { test } from 'node:test';
import assert from 'node:assert/strict';

let cacheP;
const getCacheMod = () => (cacheP ??= import('../src/odmianaCache.ts'));

const NAMES = ['Mianownik', 'Dopelniacz', 'Celownik', 'Biernik', 'Narzednik', 'Miejscownik'];

function makeBlock({ header = 'Szary karczmarz', mianownik = 'szary karczmarz', keywords = 'karczmarz, barman i stary znajomy', withKeywords = true } = {}) {
  const vals = [mianownik, 'szarego karczmarza', 'szaremu karczmarzowi', 'szarego karczmarza', 'szarym karczmarzem', 'szarym karczmarzu'];
  const lines = [`${header} odmienia sie nastepujaco:`, ''];
  NAMES.forEach((cn, i) => {
    const val = cn === 'Mianownik' ? mianownik : vals[i];
    lines.push(`  ${cn}: ${val}${i < 5 ? ',' : '.'}`);
  });
  lines.push('');
  if (withKeywords) lines.push(`Rozpoznawane nazwy: ${keywords}.`);
  return lines;
}

async function makeReader(over = {}) {
  const m = await getCacheMod();
  assert.equal(typeof m.createOdmianaReader, 'function', 'eksport createOdmianaReader istnieje (pasywny czytnik)');
  const cache = m.createOdmianaCache(over.capacity || 100);
  const sentCalls = [];
  const reader = m.createOdmianaReader({
    cache,
    sendQuiet: (cmd) => { sentCalls.push(cmd); return true; },
    api: { command: { send: (cmd) => { sentCalls.push(cmd); } } },
  });
  return { m, cache, reader, sentCalls };
}

test('pasywny czytnik: pelna odpowiedz z pustymi liniami zapisuje przypadki i slowa kluczowe pod wszystkimi kluczami i niczego nie chowa', async () => {
  const { reader, sentCalls } = await makeReader();
  for (const line of makeBlock()) {
    const r = reader.handleLine(line);
    assert.equal(r, undefined, 'czytnik nie zwraca dyrektyw maskowania');
  }
  assert.equal(sentCalls.length, 0, 'zero wyslanych komend odmien');

  const byHeader = reader.getOdmianaForms('Szary Karczmarz');
  assert.ok(byHeader, 'wpis dostepny po frazie z naglowka (case-insensitive)');
  assert.equal(byHeader.cases.Celownik, 'szaremu karczmarzowi');
  assert.equal(byHeader.cases.Miejscownik, 'szarym karczmarzu');
  assert.equal(byHeader.keywords.length, 3);
  assert.deepEqual(Array.from(byHeader.keywords), ['karczmarz', 'barman', 'stary znajomy']);

  assert.equal(reader.getOdmianaForms('karczmarz').cases.Mianownik, 'szary karczmarz');
  assert.equal(reader.getOdmianaForms('barman').cases.Celownik, 'szaremu karczmarzowi');
  assert.equal(reader.getOdmianaForms('stary znajomy').cases.Celownik, 'szaremu karczmarzowi');
  assert.equal(typeof reader.enqueueDescriptions, 'undefined', 'brak kolejki nadawczej');
});

test('pasywny czytnik: bez naglowka sam przypadki nie tworza wpisu i dzialaja tylko po HEADER_RE', async () => {
  const { reader } = await makeReader();
  for (const l of makeBlock().slice(2)) reader.handleLine(l);
  assert.equal(reader.getOdmianaForms('szary karczmarz'), undefined);

  // Blok bez linii keywords nadal zapisuje 6 przypadkow po 6. przypadku
  reader.handleLine('Kowal odmienia sie nastepujaco:');
  NAMES.forEach((cn, i) => reader.handleLine(`${cn}: wariant ${i}${i < 5 ? ',' : '.'}`));
  assert.equal(reader.getOdmianaForms('kowal').cases.Narzednik, 'wariant 4');
});

test('pasywny czytnik: zla kolejnosc przypadkow lub obca niepusta linia w srodku porzuca czesciowe dane, zachowujac wczesniejsze poprawne wpisy', async () => {
  const { reader } = await makeReader();
  for (const l of makeBlock({ header: 'Pierwszy opis', mianownik: 'pierwszy opis' })) reader.handleLine(l);
  assert.ok(reader.getOdmianaForms('pierwszy opis'));

  // Zla kolejnosc (pominiecie Dopelniacza)
  reader.handleLine('Drugi opis odmienia sie nastepujaco:');
  reader.handleLine('Mianownik: drugi opis,');
  reader.handleLine('Celownik: drugiemu opisowi,');
  reader.handleLine('Dopelniacz: drugiego opisu,');
  reader.handleLine('Biernik: drugi opis,');
  reader.handleLine('Narzednik: drugim opisem,');
  reader.handleLine('Miejscownik: drugim opisie.');
  assert.equal(reader.getOdmianaForms('drugi opis'), undefined, 'niepoprawna kolejnosc nie daje wpisu');

  // Obca niepusta linia w trakcie przypadkow
  reader.handleLine('Trzeci opis odmienia sie nastepujaco:');
  reader.handleLine('Mianownik: trzeci opis,');
  reader.handleLine('Obca wypowiedz w pokoju przerywajaca blok');
  for (const l of makeBlock({ header: 'x' }).slice(3)) reader.handleLine(l);
  assert.equal(reader.getOdmianaForms('trzeci opis'), undefined, 'przerwany blok nie daje czesciowego wpisu');

  assert.ok(reader.getOdmianaForms('pierwszy opis'), 'wczesniejszy poprawny wpis pozostaje w cache');
});

test('pasywny czytnik: linia Rozpoznawane nazwy poza bezposrednim oknem po bloku nie dopisuje sie do cudzego wpisu', async () => {
  const { reader } = await makeReader();
  reader.handleLine('Rozpoznawane nazwy: samotny klucz.');
  assert.equal(reader.getOdmianaForms('samotny klucz'), undefined);

  const lines = makeBlock({ keywords: 'pierwotny klucz' });
  for (const l of lines.slice(0, -1)) reader.handleLine(l); // caly blok bez keywords
  // Obca niepusta linia miedzy 6. przypadkiem a keywords zamyka okno keywords
  reader.handleLine('Ktos tu wszedl na chwile');
  reader.handleLine('Rozpoznawane nazwy: spozniony klucz.');
  const entry = reader.getOdmianaForms('szary karczmarz');
  assert.ok(entry);
  assert.equal(entry.keywords.length, 0);
  assert.equal(reader.getOdmianaForms('spozniony klucz'), undefined);
});

test('pasywny czytnik: resetForCharacterSwitch i destroy czyszcza cache oraz stan i sa bezpieczne przy powtorkach', async () => {
  const { reader, cache } = await makeReader();
  for (const l of makeBlock()) reader.handleLine(l);
  assert.ok(cache.size > 0);

  reader.resetForCharacterSwitch();
  assert.equal(cache.size, 0);
  assert.equal(reader.getOdmianaForms('szary karczmarz'), undefined);

  // Nowy blok w trakcie przed zniszczeniem nie przetrwa destroy
  reader.handleLine('Nowy opis odmienia sie nastepujaco:');
  reader.destroy();
  reader.destroy();
  for (const l of makeBlock()) reader.handleLine(l);
  assert.equal(cache.size, 0);
  assert.equal(reader.getOdmianaForms('szary karczmarz'), undefined);
});

test('cache LRU i ODMIEN_TRIGGER_PATTERN zachowuja podstawowe kontrakty', async () => {
  const m = await getCacheMod();
  const c = m.createOdmianaCache(2);
  const e = { cases: { Mianownik: 'a' }, keywords: [] };
  c.set('jeden', e); c.set('dwa', e); c.set('trzy', e);
  assert.equal(c.size, 2);
  assert.equal(c.get('jeden'), undefined);
  assert.ok(c.get('trzy'));
  assert.ok(m.ODMIEN_TRIGGER_PATTERN.test('Ktos odmienia sie nastepujaco:'));
  assert.ok(m.ODMIEN_TRIGGER_PATTERN.test('  Mianownik: ktos,'));
  assert.ok(m.ODMIEN_TRIGGER_PATTERN.test('Rozpoznawane nazwy: a, b.'));
  assert.equal(m.ODMIEN_TRIGGER_PATTERN.test('Zwykla linia gry bez dopasowania'), false);
});
