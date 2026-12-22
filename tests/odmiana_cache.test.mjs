import { test } from 'node:test';
import assert from 'node:assert/strict';
let cacheP, sendP, engP;
const getCacheMod = () => (cacheP ??= import('../src/odmianaCache.ts'));
const getSend = () => (sendP ??= import('../src/send.ts'));
const getEng = () => (engP ??= import('../src/engine.ts'));

function makeClock() {
  let nextId = 1, now = 0;
  const timers = new Map();
  return {
    setTimeout(fn, ms) { const id = nextId++; timers.set(id, { fn, due: now + ms }); return id; },
    clearTimeout(id) { timers.delete(id); },
    advance(ms) {
      const target = now + ms;
      for (let g = 0; g < 1000; g++) {
        const due = [...timers.entries()].filter(([, t]) => t.due <= target).sort((a, b) => a[1].due - b[1].due || a[0] - b[0]);
        if (!due.length) break;
        const [id, t] = due[0];
        timers.delete(id);
        now = t.due;
        t.fn();
      }
      now = target;
    },
    activeCount: () => timers.size,
  };
}

function makeLine(text) {
  return { text, length: text.length, replace() { return this; } };
}

function makeLearnerEnv() {
  const sent = [];
  const clock = makeClock();
  const api = {
    command: {
      send(command, echo, options) {
        sent.push({ command, echo, options });
        return Promise.resolve();
      },
    },
  };
  return { api, sent, clock };
}

function blockLines(values, { keywordsLine = true, nameInMianownik = null } = {}) {
  const caseNames = ['Mianownik', 'Dopelniacz', 'Celownik', 'Biernik', 'Narzednik', 'Miejscownik'];
  const lines = ['Syntetyczny opis bazy odmienia sie nastepujaco:'];
  caseNames.forEach((cn, i) => {
    const val = (cn === 'Mianownik' && nameInMianownik) ? nameInMianownik : values[i];
    const punct = i < 5 ? ',' : '.';
    const indent = ' '.repeat((i * 2) % 5);
    lines.push(`${indent}${cn}: ${val}${punct}`);
  });
  if (keywordsLine) lines.push('Rozpoznawane nazwy: karczmarz, wlasciciel, mezczyzna i Alabaster.');
  return lines;
}

const FORMS_A = [
  'szary dziarski czlowiek', 'szarego dziarskiego czlowieka', 'szaremu dziarskiemu czlowiekowi',
  'szarego dziarskiego czlowieka', 'szarym dziarskim czlowiekiem', 'szarym dziarskim czlowieku',
];

test('LRU cache keeps exactly last 100 distinct normalized keys and refreshes on hit', async () => {
  const { createOdmianaCache } = await getCacheMod();
  const cache = createOdmianaCache(100);
  for (let i = 0; i < 105; i++) cache.set(`Klucz-${i}`, { cases: { Mianownik: `v${i}` }, keywords: [] });
  assert.equal(cache.size, 100);
  for (let i = 0; i < 5; i++) assert.equal(cache.has(`klucz-${i}`), false, `oldest ${i} evicted`);
  assert.equal(cache.has('klucz-5'), true);
  assert.equal(cache.has('klucz-104'), true);

  cache.get('  KLUCZ-5  ');
  for (let i = 105; i < 110; i++) cache.set(`klucz-${i}`, { cases: {}, keywords: [] });
  assert.equal(cache.size, 100);
  assert.equal(cache.has('klucz-5'), true, 'recently read key survived eviction');
  assert.equal(cache.has('klucz-6'), false, 'next oldest evicted after touch');

  cache.clear();
  assert.equal(cache.size, 0);
});

test('silent background learner sends one odmien at a time with echo false, hides ONLY its own lines and keys cache by query', async () => {
  const { createOdmianaCache, createOdmianaLearner } = await getCacheMod();
  const env = makeLearnerEnv();
  const cache = createOdmianaCache(100);
  const learner = createOdmianaLearner({ ...env, cache });
  const outputs = [];

  learner.enqueueDescriptions(['opis pierwszy npc syntetyczny', 'drugi opis bazy']);
  assert.equal(env.sent.length, 1, 'only first request sent at a time');
  assert.equal(env.sent[0].command, 'odmien opis pierwszy npc syntetyczny');
  assert.equal(env.sent[0].echo, false);
  assert.deepEqual(env.sent[0].options, { preserveCase: true });

  for (const text of blockLines(FORMS_A, { nameInMianownik: 'Alabaster' })) {
    const l = makeLine(text);
    const out = learner.handleLine(l);
    if (out !== null) outputs.push(out);
  }
  assert.deepEqual(outputs, [], 'all own block lines including Rozpoznawane nazwy hidden');
  const entry = cache.get('opis pierwszy npc syntetyczny');
  assert.ok(entry, 'cache keyed by query phrase, not returned Mianownik');
  assert.equal(entry.cases.Celownik, FORMS_A[2]);
  assert.equal(entry.cases.Mianownik, 'Alabaster');
  assert.deepEqual(entry.keywords, ['karczmarz', 'wlasciciel', 'mezczyzna', 'Alabaster']);
  assert.equal(cache.get('alabaster'), undefined, 'Mianownik name not used as cache key');

  assert.equal(env.sent.length, 2, 'next queued odmien starts after first completes');
  assert.equal(env.sent[1].command, 'odmien drugi opis bazy');
  assert.equal(env.clock.activeCount(), 1, 'single timer for current active request');

  // Finish second without keywords line; next game line must pass through untouched
  const secondLines = blockLines(FORMS_A, { keywordsLine: false }).slice(0, 7); // header + 6 cases
  for (const text of secondLines) assert.equal(learner.handleLine(makeLine(text)), null);
  assert.equal(cache.has('drugi opis bazy'), true);
  const gameLine = makeLine('Alabaster mowi: zwykla kwestia');
  assert.equal(learner.handleLine(gameLine), gameLine, 'game line immediately after cases passes untouched');
  assert.equal(env.clock.activeCount(), 0);
  assert.equal(env.sent.length, 2);
  learner.destroy();
});

test('manual odmien by player when learner idle is NEVER gagged or cached', async () => {
  const { createOdmianaCache, createOdmianaLearner } = await getCacheMod();
  const env = makeLearnerEnv();
  const cache = createOdmianaCache(100);
  const learner = createOdmianaLearner({ ...env, cache });
  for (const text of blockLines(FORMS_A)) {
    const l = makeLine(text);
    assert.equal(learner.handleLine(l), l, `manual line untouched: ${text}`);
  }
  assert.equal(cache.size, 0);
  assert.equal(env.sent.length, 0);
  learner.destroy();
});

test('unexpected line inside own block aborts gating immediately and passes line through without caching incomplete block', async () => {
  const { createOdmianaCache, createOdmianaLearner } = await getCacheMod();
  const env = makeLearnerEnv();
  const cache = createOdmianaCache(100);
  const learner = createOdmianaLearner({ ...env, cache });
  learner.enqueueDescriptions(['przerwany opis postaci']);

  const lines = blockLines(FORMS_A);
  assert.equal(learner.handleLine(makeLine(lines[0])), null, 'own header hidden');
  assert.equal(learner.handleLine(makeLine(lines[1])), null, 'own Mianownik hidden');

  const intruder = makeLine('Ktos wszedl na sale i wita sie.');
  assert.equal(learner.handleLine(intruder), intruder, 'foreign line during block never gagged');
  assert.equal(cache.size, 0, 'incomplete block not stored');
  assert.equal(env.clock.activeCount(), 0, 'timer cleared on abort');

  for (const text of lines.slice(2)) {
    const l = makeLine(text);
    assert.equal(learner.handleLine(l), l, 'after abort subsequent lines all pass through');
  }
  learner.destroy();
});

test('timeout clears active, stores nothing and never re-sends same failed query automatically', async () => {
  const { createOdmianaCache, createOdmianaLearner } = await getCacheMod();
  const env = makeLearnerEnv();
  const cache = createOdmianaCache(100);
  const learner = createOdmianaLearner({ ...env, cache, timeoutMs: 3000 });
  learner.enqueueDescriptions(['przemilczany opis']);
  assert.equal(env.sent.length, 1);
  env.clock.advance(3000);
  assert.equal(env.clock.activeCount(), 0);
  assert.equal(cache.size, 0);

  learner.enqueueDescriptions(['przemilczany opis']);
  assert.equal(env.sent.length, 1, 'already attempted query not spammed again');
  learner.destroy();
});

test('server rejection for own background odmien is hidden and moves to next item; manual Odmien untouched when idle', async () => {
  const { createOdmianaCache, createOdmianaLearner } = await getCacheMod();
  const env = makeLearnerEnv();
  const cache = createOdmianaCache(100);
  const learner = createOdmianaLearner({ ...env, cache });
  learner.enqueueDescriptions(['pierwszy zly cel', 'drugi dobry cel']);
  assert.equal(learner.handleLine(makeLine('Odmien <kto/co>?')), null);
  assert.equal(env.sent.length, 2);
  assert.equal(env.sent[1].command, 'odmien drugi dobry cel');
  learner.destroy();

  const manual = makeLine('Odmien <kto/co>?');
  const l2 = createOdmianaLearner({ ...env, cache });
  assert.equal(l2.handleLine(manual), manual, 'manual Odmien error untouched when idle');
  l2.destroy();
});

test('learned multi-word Celownik in RAM cache drives send.ts multi-word szepnij target boundary', async () => {
  const { createOdmianaCache, createOdmianaLearner } = await getCacheMod();
  const { createAsAshHook } = await getSend();
  const eng = await getEng();
  const env = makeLearnerEnv();
  const cache = createOdmianaCache(100);
  const learner = createOdmianaLearner({ ...env, cache });
  learner.enqueueDescriptions(['szary dziarski czlowiek']);
  for (const text of blockLines(FORMS_A)) learner.handleLine(makeLine(text));

  const sentGame = [];
  const api = {
    command: { send(cmd, echo, options) { sentGame.push({ cmd, echo, options }); return Promise.resolve(); } },
    output: { print() {} },
    objects: { getObjectsOnLocation: () => [{ num: 55, desc: 'szary dziarski czlowiek', shortcut: '3' }] },
  };
  const hook = createAsAshHook({
    api,
    getKey: () => null,
    hasPassphrase: () => false,
    getDialectId: () => 0,
    getOdmianaForms: key => cache.get(key),
  });
  hook('as szepnij szaremu dziarskiemu czlowiekowi zakodowana wiadomosc');
  assert.equal(sentGame.length, 1);
  assert.ok(sentGame[0].cmd.startsWith('szepnij szaremu dziarskiemu czlowiekowi '), sentGame[0].cmd.slice(0, 60));
  const wire = sentGame[0].cmd.slice('szepnij szaremu dziarskiemu czlowiekowi '.length);
  assert.equal(eng.codec.decodePayload(wire, { defaultDialectId: 0 }).text, 'zakodowana wiadomosc');
  learner.destroy();
});
