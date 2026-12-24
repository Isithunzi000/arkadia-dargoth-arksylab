import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const vectors = JSON.parse(fs.readFileSync(path.join(root, 'vectors', 'speech-vectors.json'), 'utf8'));
const NO_CONTENT_MSG = 'Brak treści wiadomości — nic nie wysłano.';
const TARGET_REFUSAL_MSG = 'Nie rozpoznano odbiorcy lub brak treści wiadomości — nic nie wysłano.';

let engP, sendP;
const getEng = () => (engP ??= import('../src/engine.ts'));
const getSend = () => (sendP ??= import('../src/send.ts'));

function makeDeps(over = {}) {
  const objects = over.objects ?? [{ num: 101, desc: 'szary dziarski czlowiek', shortcut: '1' }];
  const forms = over.odmiana ?? {};
  const sent = [];
  const printed = [];
  const deps = {
    api: {
      command: { send(command, echo, options) { sent.push({ command, echo, options }); return Promise.resolve(); } },
      output: { print(text) { printed.push(text); } },
      objects: over.objectsThrow
        ? { getObjectsOnLocation() { throw new Error('objects unavailable'); } }
        : { getObjectsOnLocation: () => objects },
    },
    hasPassphrase: () => true,
    getKey: () => new Uint8Array(32).fill(5),
    getDialectId: () => 0,
    getOdmianaForms: over.getOdmianaForms ?? ((k) => forms[k]),
  };
  return { deps, sent, printed };
}

test('rdzen 1.3.0 parseSpeechFrame: wszystkie 65 wspolnych wektorow ramek zwraca dokladny obiekt', async () => {
  const { engine, profile } = await getEng();
  assert.equal(typeof engine.parseSpeechFrame, 'function');
  for (const v of vectors.frames) {
    assert.deepEqual(engine.parseSpeechFrame(profile, v.argsText), v.expected, v.argsText);
  }
});

test('rdzen 1.3.0 matchAdverbPrefix: skrot min. 3 znaki, fraza 2-wyrazowa, token . i granice', async () => {
  const { engine, profile } = await getEng();
  assert.equal(typeof engine.matchAdverbPrefix, 'function');
  assert.deepEqual(engine.matchAdverbPrefix(profile, ['wesolo', 'do']), { consumed: 1, phrase: 'wesolo' });
  assert.deepEqual(engine.matchAdverbPrefix(profile, ['we', 'do']), { consumed: 0, phrase: '' });
  assert.deepEqual(engine.matchAdverbPrefix(profile, ['wes', 'do']), { consumed: 1, phrase: 'wes' });
  assert.deepEqual(engine.matchAdverbPrefix(profile, ['.', 'do']), { consumed: 1, phrase: '.' });
  assert.deepEqual(engine.matchAdverbPrefix(profile, []), { consumed: 0, phrase: '' });
  assert.deepEqual(engine.matchAdverbPrefix(profile, ['zzzznieistniejace', 'do']), { consumed: 0, phrase: '' });
});

test('rdzen 1.3.0 pickTarget: wszystkie 29 wspolnych wektorow adresatow w tym @skrot i odmien', async () => {
  const { engine } = await getEng();
  assert.equal(typeof engine.pickTarget, 'function');
  for (const v of vectors.targets) {
    const got = engine.pickTarget(
      v.text,
      v.preferCase,
      v.allowSingleWordFallback,
      { getObjects: () => v.objects, getOdmianaForms: (k) => (v.odmiana || {})[k] },
      { allowShortcuts: v.allowShortcuts },
    );
    assert.deepEqual(got, v.expected, v.name);
  }
});

test('decideSend to cienki adapter rdzenia 1.3.0 na wszystkich wektorach ramek mowy', async () => {
  const { engine, codec, profile } = await getEng();
  const send = await getSend();
  const baseObjects = [{ num: 101, desc: 'szary dziarski czlowiek', shortcut: '1' }];
  for (const v of vectors.frames) {
    const exp = v.expected;
    const { deps } = makeDeps({ objects: baseObjects });
    const got = send.decideSend(v.argsText, 'open', deps);
    if (exp.mode === 'refuse') {
      assert.deepEqual(got, { kind: 'refuse', message: NO_CONTENT_MSG }, v.argsText);
    } else if (exp.mode === 'unknown_carrier') {
      assert.equal(got.kind, 'refuse', v.argsText);
      assert.ok(got.message.includes(exp.token), v.argsText);
    } else if (exp.mode === 'plain') {
      assert.equal(got.kind, 'game', v.argsText);
      assert.equal(got.carrier, exp.carrier, v.argsText);
      assert.equal(got.adverb, exp.adverb || null, v.argsText);
      assert.equal(got.recipient, null, v.argsText);
      assert.equal(got.text, exp.text, v.argsText);
      assert.equal(codec.decodePayload(got.wire, { defaultDialectId: 0 }).text, exp.text, v.argsText);
    } else {
      const picked = engine.pickTarget(
        exp.text,
        exp.preferCase,
        true,
        { getObjects: () => baseObjects, getOdmianaForms: () => undefined },
        { allowShortcuts: true },
      );
      if ('error' in picked) {
        assert.deepEqual(got, { kind: 'refuse', message: TARGET_REFUSAL_MSG }, v.argsText);
      } else {
        assert.equal(got.kind, 'game', v.argsText);
        assert.equal(got.adverb, exp.adverb || null, v.argsText);
        assert.equal(got.recipient, exp.recipientPrefix + picked.target, v.argsText);
        assert.equal(got.text, picked.content, v.argsText);
        assert.equal(codec.decodePayload(got.wire, { defaultDialectId: 0 }).text, picked.content, v.argsText);
      }
    }
  }
});

test('decideSend wektory adresatow i skroty @ w Dargoth mapowane na ob_num, brak wycieku ;# na drut', async () => {
  const { engine, codec } = await getEng();
  const send = await getSend();
  for (const v of vectors.targets) {
    const { deps } = makeDeps({ objects: v.objects, odmiana: v.odmiana });
    const args = v.preferCase === 'Celownik' ? 'szepnij ' + v.text : 'powiedz do ' + v.text;
    const got = send.decideSend(args, 'open', deps);
    const picked = engine.pickTarget(
      v.text,
      v.preferCase,
      v.allowSingleWordFallback,
      { getObjects: () => v.objects, getOdmianaForms: (k) => (v.odmiana || {})[k] },
      { allowShortcuts: true },
    );
    if ('error' in picked) {
      assert.deepEqual(got, { kind: 'refuse', message: TARGET_REFUSAL_MSG }, v.name);
    } else {
      assert.equal(got.kind, 'game', v.name);
      assert.equal(got.recipient, (v.preferCase === 'Celownik' ? '' : 'do ') + picked.target, v.name);
      assert.equal(got.text, picked.content, v.name);
    }
  }
  const { deps } = makeDeps({ objects: [
    { num: 101, desc: 'szary dziarski czlowiek', shortcut: '1' },
    { num: 102, desc: 'mlody wysoki elf', shortcut: '2' },
  ] });
  assert.equal(send.decideSend('szepnij @2 czesc', 'open', deps).recipient, 'ob_102');
  assert.equal(send.decideSend('powiedz do @2 czesc', 'open', deps).recipient, 'do ob_102');
  const p = send.decideSend('pkrzyknij wes;olo do karczmarza czesc', 'open', deps);
  assert.equal(p.kind, 'game');
  assert.equal(p.adverb, null);
  assert.ok(!/[;#]/.test(p.wire));
  assert.equal(codec.decodePayload(p.wire, { defaultDialectId: 0 }).text, p.text);
});

const ODM_MEZC = [
  'Brodaty bystrooki mezczyzna odmienia sie nastepujaco:',
  '  Mianownik: brodaty bystrooki mezczyzna,',
  ' Dopelniacz: brodatego bystrookiego mezczyzny,',
  '   Celownik: brodatemu bystrookiemu mezczyznie,',
  '    Biernik: brodatego bystrookiego mezczyzne,',
  '  Narzednik: brodatym bystrookim mezczyzna,',
  'Miejscownik: brodatym bystrookim mezczyznie.',
  'Rozpoznawane nazwy: wlasciciel, czlowiek, karczmarz i mezczyzna.',
];

test('pasywnosc odmien 1: zimny cache i parser nie wysylaja zadnych komend do gry ani timerow', async () => {
  const send = await getSend();
  const origSetTimeout = globalThis.setTimeout;
  let timerCalls = 0;
  globalThis.setTimeout = (...a) => { timerCalls++; return origSetTimeout(...a); };
  try {
    const { deps, sent } = makeDeps({ objects: [{ num: 43, desc: 'barczysty duzy karczmarz' }] });
    const d = send.decideSend('szepnij barczystemu duzemu karczmarzowi czesc', 'open', deps);
    assert.equal(d.kind, 'game');
    assert.equal(d.recipient, 'barczystemu duzemu karczmarzowi');
    assert.equal(d.text, 'czesc');
    assert.equal(sent.length, 0, 'decideSend never sends to game');
    assert.equal(timerCalls, 0, 'no timers created');

    const hook = send.createAsAshHook(deps);
    assert.equal(hook('as szepnij nieznany-wyraz'), null);
    assert.equal(sent.length, 0, 'local refusal sends nothing');
  } finally {
    globalThis.setTimeout = origSetTimeout;
  }
});

test('pasywnosc odmien 2: prawdziwy wypis odmien zasila cache bez zwrotu wycinajacego i parser czyta formy z RAM', async () => {
  const send = await getSend();
  const { createOdmianaCache, createOdmianaReader } = await import('../src/odmianaCache.ts');
  const cache = createOdmianaCache(100);
  const reader = createOdmianaReader({ cache });
  for (const line of ODM_MEZC) {
    assert.equal(reader.handleLine(line), undefined);
  }
  const forms = reader.getOdmianaForms('brodaty bystrooki mezczyzna');
  assert.equal(forms.cases.Dopelniacz, 'brodatego bystrookiego mezczyzny');
  assert.ok(forms.keywords.includes('karczmarz'));

  const { deps, sent } = makeDeps({
    objects: [{ num: 42, desc: 'brodaty bystrooki mezczyzna' }],
    getOdmianaForms: (k) => reader.getOdmianaForms(k),
  });
  const d1 = send.decideSend('szepnij brodatemu bystrookiemu mezczyznie czesc', 'open', deps);
  assert.equal(d1.kind, 'game');
  assert.equal(d1.recipient, 'brodatemu bystrookiemu mezczyznie');
  assert.equal(d1.text, 'czesc');
  const d2 = send.decideSend('powiedz do karczmarza tresc', 'open', deps);
  assert.equal(d2.kind, 'game');
  assert.equal(d2.text, 'tresc');
  assert.equal(sent.length, 0);
});

test('pasywnosc odmien 3: cache RAM LRU 100, czyszczenie przy zmianie postaci i destroy', async () => {
  const { createOdmianaCache, createOdmianaReader } = await import('../src/odmianaCache.ts');
  const cache = createOdmianaCache();
  const reader = createOdmianaReader({ cache });
  for (let i = 1; i <= 120; i++) cache.set('k' + i, { cases: { Celownik: 'c' + i }, keywords: [] });
  assert.equal(cache.size, 100);
  assert.equal(cache.has('k20'), false);
  reader.resetForCharacterSwitch();
  assert.equal(cache.size, 0);
  cache.set('x', { cases: { Celownik: 'y' }, keywords: [] });
  reader.destroy();
  assert.equal(cache.size, 0);
});
