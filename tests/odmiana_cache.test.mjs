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

  assert.equal(env.sent.length, 1, 'next queued odmien waits for pacing interval after first completes');
  env.clock.advance(1100);
  assert.equal(env.sent.length, 2, 'next queued odmien starts after pacing interval');
  assert.equal(env.sent[1].command, 'odmien drugi opis bazy');
  assert.equal(env.clock.activeCount(), 2, 'active request timer and pacing gate timer');

  // Finish second without keywords line; next game line must pass through untouched
  const secondLines = blockLines(FORMS_A, { keywordsLine: false }).slice(0, 7); // header + 6 cases
  for (const text of secondLines) assert.equal(learner.handleLine(makeLine(text)), null);
  assert.equal(cache.has('drugi opis bazy'), true);
  const gameLine = makeLine('Alabaster mowi: zwykla kwestia');
  assert.equal(learner.handleLine(gameLine), gameLine, 'game line immediately after cases passes untouched');
  assert.equal(env.clock.activeCount(), 1, 'only pacing gate timer remains after cases committed');
  env.clock.advance(1100);
  assert.equal(env.clock.activeCount(), 0, 'pacing gate clears once idle');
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
  assert.equal(env.clock.activeCount(), 1, 'active timeout timer cleared on abort; only pacing gate timer remains');

  for (const text of lines.slice(2)) {
    const l = makeLine(text);
    assert.equal(learner.handleLine(l), l, 'after abort subsequent lines all pass through');
  }
  learner.destroy();
  assert.equal(env.clock.activeCount(), 0, 'destroy clears pacing timer and any retry timers');
});

test('timeout clears active timeout timer, stores nothing and schedules at most one paced retry per session budget', async () => {
  const { createOdmianaCache, createOdmianaLearner } = await getCacheMod();
  const env = makeLearnerEnv();
  const cache = createOdmianaCache(100);
  const learner = createOdmianaLearner({ ...env, cache, timeoutMs: 3000, minSendIntervalMs: 1100 });
  learner.enqueueDescriptions(['przemilczany opis']);
  assert.equal(env.sent.length, 1);
  env.clock.advance(3000);
  assert.equal(env.sent.length, 2, 'one bounded retry sent on timeout');
  assert.equal(cache.size, 0);

  env.clock.advance(3000);
  env.clock.advance(10000);
  assert.equal(env.sent.length, 2, 'failed query not retried beyond maxAttempts');
  assert.equal(env.clock.activeCount(), 0, 'all timers cleaned after budget exhausted');
  learner.destroy();
});

test('server rejection for own background odmien is hidden and moves to next item; manual Odmien untouched when idle', async () => {
  const { createOdmianaCache, createOdmianaLearner } = await getCacheMod();
  const env = makeLearnerEnv();
  const cache = createOdmianaCache(100);
  const learner = createOdmianaLearner({ ...env, cache });
  learner.enqueueDescriptions(['pierwszy zly cel', 'drugi dobry cel']);
  assert.equal(learner.handleLine(makeLine('Odmien <kto/co>?')), null);
  assert.equal(env.sent.length, 1, 'next item paced after rejection');
  env.clock.advance(1100);
  assert.equal(env.sent.length, 2);
  assert.equal(env.sent[1].command, 'odmien drugi dobry cel');
  learner.destroy();
  assert.equal(env.clock.activeCount(), 0, 'destroy cleans retry and pacing timers');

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

test('learner sends lowercase odmien queries even for capitalized descriptions (live server rejects uppercase)', async () => {
  const { createOdmianaCache, createOdmianaLearner } = await getCacheMod();
  const env = makeLearnerEnv();
  const cache = createOdmianaCache(100);
  const learner = createOdmianaLearner({ ...env, cache, minSendIntervalMs: 1100 });
  learner.enqueueDescriptions(['WielkaPostac', 'Brodaty Bystrooki Mezczyzna']);
  assert.equal(env.sent.length, 1);
  assert.equal(env.sent[0].command, 'odmien wielkapostac', 'first query lowercased on wire');
  learner.destroy();

  const env2 = makeLearnerEnv();
  const learner2 = createOdmianaLearner({ ...env2, cache: createOdmianaCache(100), minSendIntervalMs: 1100 });
  learner2.enqueueDescriptions(['Brodaty Bystrooki Mezczyzna']);
  assert.equal(env2.sent[0].command, 'odmien brodaty bystrooki mezczyzna');
  learner2.destroy();
});

test('learner paces next background odmien send by minSendIntervalMs from previous send even on fast completion', async () => {
  const { createOdmianaCache, createOdmianaLearner } = await getCacheMod();
  const env = makeLearnerEnv();
  const cache = createOdmianaCache(100);
  const learner = createOdmianaLearner({ ...env, cache, minSendIntervalMs: 1100 });
  learner.enqueueDescriptions(['pierwszy opis', 'drugi opis']);
  assert.equal(env.sent.length, 1);
  for (const text of blockLines(FORMS_A)) learner.handleLine(makeLine(text));
  assert.equal(env.sent.length, 1, 'next query NOT sent synchronously on last line of previous reply');
  env.clock.advance(1099);
  assert.equal(env.sent.length, 1, 'still held until full pacing interval');
  env.clock.advance(1);
  assert.equal(env.sent.length, 2, 'second query sent once interval elapsed');
  assert.equal(env.sent[1].command, 'odmien drugi opis');
  learner.destroy();
  env.clock.advance(10000);
});

test('learner retries transient non-protocol reply once with pacing instead of permanent session ban', async () => {
  const { createOdmianaCache, createOdmianaLearner } = await getCacheMod();
  const env = makeLearnerEnv();
  const cache = createOdmianaCache(100);
  const learner = createOdmianaLearner({ ...env, cache, timeoutMs: 3000, minSendIntervalMs: 1100 });
  learner.enqueueDescriptions(['fraza testowa']);
  assert.equal(env.sent.length, 1);
  const serverLine = makeLine('Slucham?');
  const out = learner.handleLine(serverLine);
  assert.equal(out, serverLine, 'generic line is never swallowed');
  assert.equal(env.sent.length, 1, 'retry paced, not immediate');
  env.clock.advance(1100);
  assert.equal(env.sent.length, 2, 'one bounded retry is sent after pacing interval');
  assert.equal(env.sent[1].command, 'odmien fraza testowa');
  for (const text of blockLines(FORMS_A)) learner.handleLine(makeLine(text));
  assert.equal(cache.has('fraza testowa'), true, 'retry learned phrase into cache');
  learner.destroy();
});

test('learner caps total attempts at default 2 on repeated timeouts and clears all timers afterwards', async () => {
  const { createOdmianaCache, createOdmianaLearner } = await getCacheMod();
  const env = makeLearnerEnv();
  const cache = createOdmianaCache(100);
  const learner = createOdmianaLearner({ ...env, cache, timeoutMs: 3000, minSendIntervalMs: 1100 });
  learner.enqueueDescriptions(['cicha fraza']);
  assert.equal(env.sent.length, 1);
  env.clock.advance(3000);
  assert.equal(env.sent.length, 2, 'single retry sent after timeout (interval already elapsed)');
  env.clock.advance(3000);
  assert.equal(cache.size, 0);
  env.clock.advance(30000);
  assert.equal(env.sent.length, 2, 'no further attempts after default maxAttempts=2');
  assert.equal(env.clock.activeCount(), 0, 'no leftover timers after final failure');
  learner.enqueueDescriptions(['cicha fraza']);
  env.clock.advance(10000);
  assert.equal(env.sent.length, 2, 'session attempt cap respected on re-enqueue');
  learner.destroy();
});

test('learner failure puts retry at back of queue so untried items go first and sends are paced', async () => {
  const { createOdmianaCache, createOdmianaLearner } = await getCacheMod();
  const env = makeLearnerEnv();
  const cache = createOdmianaCache(100);
  const learner = createOdmianaLearner({ ...env, cache, timeoutMs: 3000, minSendIntervalMs: 1100, maxAttempts: 2 });
  learner.enqueueDescriptions(['pierwsza fraza', 'druga fraza']);
  assert.equal(env.sent.length, 1);
  env.clock.advance(305);
  assert.equal(learner.handleLine(makeLine('Odmien <kto/co>?')), null);
  assert.equal(env.sent.length, 1, 'next send waits for pace interval');
  env.clock.advance(1100 - 305);
  assert.equal(env.sent.length, 2);
  assert.equal(env.sent[1].command, 'odmien druga fraza', 'untried item goes before failed retry');
  for (const text of blockLines(FORMS_A)) learner.handleLine(makeLine(text));
  env.clock.advance(1100);
  assert.equal(env.sent.length, 3);
  assert.equal(env.sent[2].command, 'odmien pierwsza fraza', 'failed phrase retried after other items');
  learner.destroy();
  env.clock.advance(10000);
});
