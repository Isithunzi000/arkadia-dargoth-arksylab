import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let engP, sendP;
const getEng = () => (engP ??= import('../src/engine.ts'));
const getSend = () => (sendP ??= import('../src/send.ts'));

const ODM_FORMS = {
  Mianownik: 'szary dziarski czlowiek',
  Dopelniacz: 'szarego dziarskiego czlowieka',
  Celownik: 'szaremu dziarskiemu czlowiekowi',
  Biernik: 'szarego dziarskiego czlowieka',
  Narzednik: 'szarym dziarskim czlowiekiem',
  Miejscownik: 'szarym dziarskim czlowieku',
};

function makeDeps(eng, over = {}) {
  const sent = [];
  const printed = [];
  const objects = over.objects || [
    { num: 101, desc: 'szary dziarski czlowiek', shortcut: '1', __category: 'rest' },
    { num: 102, desc: 'mlody wysoki elf', shortcut: '2', __category: 'rest' },
  ];
  const api = {
    command: {
      send(command, echo, options) {
        sent.push({ command, echo, options });
        return Promise.resolve();
      },
    },
    output: {
      print(text) { printed.push(text); },
    },
    objects: over.objectsThrow
      ? { getObjectsOnLocation() { throw new Error('objects unavailable'); } }
      : { getObjectsOnLocation: () => objects },
  };
  let getKeyCalls = 0;
  const key = over.key || new Uint8Array(32).fill(5);
  const deps = {
    api,
    hasPassphrase: over.hasPassphrase || (() => true),
    getKey: over.getKey || (() => { getKeyCalls++; return key; }),
    getDialectId: over.getDialectId || (() => 0),
    getOdmianaForms: over.getOdmianaForms || ((desc) => desc === 'szary dziarski czlowiek' ? { cases: ODM_FORMS, keywords: ['karczmarz', 'wlasciciel'] } : undefined),
  };
  return { deps, sent, printed, keyCalls: () => getKeyCalls };
}

function decodeTail(eng, fullCommand, prefixText) {
  assert.ok(fullCommand.startsWith(prefixText), `command "${fullCommand.slice(0, 80)}..." should start with "${prefixText}"`);
  const wire = fullCommand.slice(prefixText.length);
  const dec = eng.codec.decodePayload(wire, { defaultDialectId: 0, key: null });
  return { wire, dec };
}

test('hook intercepts only whole as/ash tokens and returns undefined for other commands', async () => {
  const eng = await getEng();
  const send = await getSend();
  const { deps, sent } = makeDeps(eng);
  const hook = send.createAsAshHook(deps);
  for (const c of ['powiedz hej', 'asymetria cos', 'asy test', 'ashley cos', '/arksylab status', 'opcje szerokosc 0']) {
    assert.equal(hook(c), undefined, c);
  }
  assert.equal(sent.length, 0);

  assert.equal(hook('as powiedz probka'), null);
  assert.equal(sent.length, 1);
  assert.equal(hook('ash powiedz probka kluczowa'), null);
  assert.equal(sent.length, 2);
});

test('open powiedz preserves Polish diacritics inside payload, sends clean wire with preserveCase and echo false', async () => {
  const eng = await getEng();
  const send = await getSend();
  const { deps, sent, printed } = makeDeps(eng);
  const hook = send.createAsAshHook(deps);
  const text = 'żółć śźęą i duże ZŁ';
  assert.equal(hook(`as powiedz ${text}`), null);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].echo, false);
  assert.deepEqual(sent[0].options, { preserveCase: true });
  assert.ok(sent[0].command.startsWith('powiedz '), sent[0].command.slice(0, 40));
  assert.ok(!sent[0].command.toLowerCase().startsWith('as '));
  const wire = sent[0].command.slice('powiedz '.length);
  assert.match(wire, /^[a-z ]+$/);
  const dec = eng.codec.decodePayload(wire, { defaultDialectId: 0 });
  assert.ok(dec);
  assert.equal(dec.text, text);
  assert.equal(printed.length, 0);
});

test('szepnij targets: single-word dative passed verbatim, multi-word dative from RAM pool, @shortcut and ob_', async () => {
  const eng = await getEng();
  const send = await getSend();
  const { deps, sent } = makeDeps(eng);
  const hook = send.createAsAshHook(deps);

  hook('as szepnij karczmarzowi probka pierwsza');
  hook('as szepnij andrzejowi probka druga');
  hook('as szepnij szaremu dziarskiemu czlowiekowi trzecia proba');
  hook('as szepnij @1 czwarta proba');
  hook('as szepnij ob_102 piata proba');

  assert.equal(sent.length, 5);
  assert.deepEqual(decodeTail(eng, sent[0].command, 'szepnij karczmarzowi ').dec.text, 'probka pierwsza');
  assert.deepEqual(decodeTail(eng, sent[1].command, 'szepnij andrzejowi ').dec.text, 'probka druga');
  assert.deepEqual(decodeTail(eng, sent[2].command, 'szepnij szaremu dziarskiemu czlowiekowi ').dec.text, 'trzecia proba');
  assert.deepEqual(decodeTail(eng, sent[3].command, 'szepnij ob_101 ').dec.text, 'czwarta proba');
  assert.deepEqual(decodeTail(eng, sent[4].command, 'szepnij ob_102 ').dec.text, 'piata proba');
});

test('szepnij missing content or pool-only match without content refuses locally and sends nothing', async () => {
  const eng = await getEng();
  const send = await getSend();
  const { deps, sent, printed } = makeDeps(eng);
  const hook = send.createAsAshHook(deps);
  assert.equal(hook('as szepnij'), null);
  assert.equal(hook('as szepnij karczmarzowi'), null);
  assert.equal(hook('as szepnij szaremu dziarskiemu czlowiekowi'), null);
  assert.equal(sent.length, 0);
  assert.equal(printed.length, 3);
  for (const p of printed) assert.ok(!/\{[a-zA-Z]+\}/.test(p));
});

test('powiedz do strict pool match, powiedz without do and krzyknij and apostrophe forms', async () => {
  const eng = await getEng();
  const send = await getSend();
  const { deps, sent, printed } = makeDeps(eng);
  const hook = send.createAsAshHook(deps);

  hook("as powiedz do szarego dziarskiego czlowieka tresc powiedzenia");
  hook('as powiedz hej wszystkim');
  hook('as krzyknij uwaga na polnoc');
  hook("as 'sklejony apostrof dziala");
  hook("as ' z odstepem");

  assert.equal(sent.length, 5);
  assert.equal(decodeTail(eng, sent[0].command, 'powiedz do szarego dziarskiego czlowieka ').dec.text, 'tresc powiedzenia');
  assert.equal(decodeTail(eng, sent[1].command, 'powiedz ').dec.text, 'hej wszystkim');
  assert.equal(decodeTail(eng, sent[2].command, 'krzyknij ').dec.text, 'uwaga na polnoc');
  assert.equal(decodeTail(eng, sent[3].command, "' ").dec.text, 'sklejony apostrof dziala');
  assert.equal(decodeTail(eng, sent[4].command, "' ").dec.text, 'z odstepem');

  assert.equal(hook('as powiedz do nieznany-wyraz'), null);
  assert.equal(sent.length, 5, 'powiedz do without content must not send');
  const expected = 'Nie rozpoznano odbiorcy lub brak treści wiadomości — nic nie wysłano.';
  assert.equal(printed[printed.length - 1], expected);
});

test('ppowiedz and double-quote recognize dictionary adverb prefix without or with do', async () => {
  const eng = await getEng();
  const send = await getSend();
  const { deps, sent, printed } = makeDeps(eng);
  const hook = send.createAsAshHook(deps);

  hook('as ppowiedz wesolo do karczmarza czesc z przyslowkiem');
  hook('as ppowiedz do karczmarza bez przyslowka');
  hook('as "wesolo do karczmarza przez cudzyslow');
  hook('as ppowiedz wesolo proba bez do');
  hook('as ppowiedz spokojnie radosnie do karczmarza zly przyslowek');

  assert.equal(sent.length, 5);
  assert.equal(decodeTail(eng, sent[0].command, 'ppowiedz wesolo do karczmarza ').dec.text, 'czesc z przyslowkiem');
  assert.equal(decodeTail(eng, sent[1].command, 'ppowiedz do karczmarza ').dec.text, 'bez przyslowka');
  assert.equal(decodeTail(eng, sent[2].command, '" wesolo do karczmarza ').dec.text, 'przez cudzyslow');
  assert.equal(decodeTail(eng, sent[3].command, 'ppowiedz wesolo ').dec.text, 'proba bez do');
  assert.equal(decodeTail(eng, sent[4].command, 'ppowiedz spokojnie ').dec.text, 'radosnie do karczmarza zly przyslowek');
  assert.equal(printed.length, 0);
});

test('pkrzyknij takes first word as adverb and requires non-empty content', async () => {
  const eng = await getEng();
  const send = await getSend();
  const { deps, sent, printed } = makeDeps(eng);
  const hook = send.createAsAshHook(deps);
  hook('as pkrzyknij wesolo proba jeden');
  assert.equal(sent.length, 1);
  assert.equal(decodeTail(eng, sent[0].command, 'pkrzyknij wesolo ').dec.text, 'proba jeden');

  assert.equal(hook('as pkrzyknij wesolo'), null);
  assert.equal(hook('as pkrzyknij'), null);
  assert.equal(sent.length, 1);
  assert.equal(printed.length, 2);
});

test('limits and passphrase checks refuse with exact catalog messages and never encode or get key on early refusal', async () => {
  const eng = await getEng();
  const send = await getSend();
  const { deps, sent, printed, keyCalls } = makeDeps(eng);
  const hook = send.createAsAshHook(deps);

  hook(`as powiedz ${'a'.repeat(1241)}`);
  assert.equal(sent.length, 1);

  hook(`as powiedz ${'a'.repeat(1242)}`);
  assert.equal(sent.length, 1, '1242 bytes must not be sent');
  assert.equal(printed[0], eng.engine.translate('error.overLimit', { mode: 'jawny', max: 1241, actual: 1242 }, 'pl'));

  hook(`ash powiedz ${'a'.repeat(1215)}`);
  assert.equal(sent.length, 1, '1215 keyed bytes must not be sent');
  assert.equal(printed[1], eng.engine.translate('error.overLimit', { mode: 'haslowy', max: 1214, actual: 1215 }, 'pl'));
  assert.equal(keyCalls(), 0, 'getKey never called on OVER_LIMIT refusal');

  const noPass = makeDeps(eng, { hasPassphrase: () => false });
  const hook2 = send.createAsAshHook(noPass.deps);
  assert.equal(hook2('ash szepnij karczmarzowi tajne'), null);
  assert.equal(noPass.sent.length, 0);
  assert.equal(noPass.printed[0], eng.engine.translate('error.keyedNeedsPassphrase', {}, 'pl'));
  assert.equal(noPass.keyCalls(), 0);
});

test('keyed ash roundtrip decodes with matching key and uses configured dialect and unknown carrier message', async () => {
  const eng = await getEng();
  const send = await getSend();
  const key = new Uint8Array(32).fill(42);
  const { deps, sent, printed } = makeDeps(eng, { getDialectId: () => 3, key });
  const hook = send.createAsAshHook(deps);

  assert.equal(hook('ash szepnij karczmarzowi sekretna wiadomosc z polskimi ąęść'), null);
  assert.equal(sent.length, 1);
  assert.ok(sent[0].command.startsWith('szepnij karczmarzowi '));
  const wire = sent[0].command.slice('szepnij karczmarzowi '.length);
  const dec = eng.codec.decodePayload(wire, { key, defaultDialectId: 3 });
  assert.ok(dec);
  assert.equal(dec.text, 'sekretna wiadomosc z polskimi ąęść');
  assert.equal(dec.dialectId, 3);

  assert.equal(hook('as teleportuj cos tam'), null);
  assert.equal(sent.length, 1);
  assert.equal(printed[0], eng.engine.translate('error.unknownCarrier', { token: 'teleportuj', valid: eng.profile.carrierCommands.join(' ') }, 'pl'));
});

test('objects API throwing does not break plain speech or single-word szepnij', async () => {
  const eng = await getEng();
  const send = await getSend();
  const { deps, sent } = makeDeps(eng, { objectsThrow: true });
  const hook = send.createAsAshHook(deps);
  assert.equal(hook('as powiedz nadal dziala'), null);
  assert.equal(hook('as szepnij karczmarzowi i to dziala'), null);
  assert.equal(sent.length, 2);
  assert.equal(decodeTail(eng, sent[1].command, 'szepnij karczmarzowi ').dec.text, 'i to dziala');
});

test('all targeted refusals use single unified TARGET_REFUSAL_MSG, zero sends, zero key derivations', async () => {
  const eng = await getEng();
  const send = await getSend();
  const { deps, sent, printed, keyCalls } = makeDeps(eng);
  const hook = send.createAsAshHook(deps);
  const cases = [
    'as powiedz do szarego dziarskiego czlowieka',
    'as powiedz do karczmarz',
    "as ' do karczmarz",
    'as szepnij wlasciciel',
    'as szepnij szaremu dziarskiemu czlowiekowi',
    'as ppowiedz do karczmarz',
    'as ppowiedz wesolo do karczmarz',
    'as " do karczmarz',
    'as "wesolo do karczmarz',
    'ash powiedz do karczmarz',
    'ash szepnij wlasciciel',
    'ash ppowiedz wesolo do szarego dziarskiego czlowieka',
    'as powiedz do ob_101',
    'as szepnij @1',
    'as szepnij ob_102',
    'ash powiedz do @2',
    'as powiedz do nieznany-wyraz',
    'ash powiedz do nieznany-inny',
    'as powiedz do',
    'ash ppowiedz do',
    'as szepnij',
  ];
  const expectedMsg = 'Nie rozpoznano odbiorcy lub brak treści wiadomości — nic nie wysłano.';
  for (const c of cases) assert.equal(hook(c), null, c);
  assert.equal(sent.length, 0, 'no command may reach game for refused targeted send');
  assert.equal(printed.length, cases.length);
  for (const p of printed) {
    assert.equal(p, expectedMsg, `expected unified target refusal message, got: ${p}`);
  }
  assert.equal(keyCalls(), 0, 'key must not be derived for locally refused sends');
});

test('non-targeted carriers keep NO_CONTENT_MSG and valid targeted sends stay intact', async () => {
  const eng = await getEng();
  const send = await getSend();
  const { deps, sent, printed } = makeDeps(eng);
  const hook = send.createAsAshHook(deps);

  for (const c of ['as powiedz', 'as krzyknij', 'ash pkrzyknij wesolo']) {
    assert.equal(hook(c), null, c);
  }
  assert.equal(sent.length, 0);
  assert.equal(printed.length, 3);
  for (const p of printed) assert.equal(p, 'Brak treści wiadomości — nic nie wysłano.');

  assert.equal(hook('as powiedz do nieznany-wyraz tresc dla celu'), null);
  assert.equal(hook('as powiedz do szarego dziarskiego czlowieka prawidlowa tresc'), null);
  assert.equal(hook('ash ppowiedz wesolo do karczmarza haslowa tresc'), null);
  assert.equal(sent.length, 3);
  assert.equal(decodeTail(eng, sent[0].command, 'powiedz do nieznany-wyraz ').dec.text, 'tresc dla celu');
  assert.equal(decodeTail(eng, sent[1].command, 'powiedz do szarego dziarskiego czlowieka ').dec.text, 'prawidlowa tresc');
  assert.ok(sent[2].command.startsWith('ppowiedz wesolo do karczmarza '));
});

const TARGET_REFUSAL = 'Nie rozpoznano odbiorcy lub brak treści wiadomości — nic nie wysłano.';
const NO_CONTENT = 'Brak treści wiadomości — nic nie wysłano.';

test('rejects semicolon in fallback recipient for szepnij with zero send and zero key derivation', async () => {
  const eng = await getEng();
  const send = await getSend();
  const { deps, sent, printed, keyCalls } = makeDeps(eng);
  const d = send.decideSend('szepnij karcz;powiedz tresc', 'open', deps);
  assert.deepEqual(d, { kind: 'refuse', message: TARGET_REFUSAL });
  assert.equal(send.createAsAshHook(deps)('as szepnij karcz;powiedz tresc'), null);
  assert.equal(sent.length, 0);
  assert.equal(keyCalls(), 0);
  assert.deepEqual(printed, [TARGET_REFUSAL]);
});

test('rejects semicolon in fallback recipient for powiedz do and quote do', async () => {
  const eng = await getEng();
  const send = await getSend();
  const { deps, sent } = makeDeps(eng);
  for (const args of ['powiedz do karcz;krzyknij tresc', "' do karcz;krzyknij tresc"]) {
    assert.deepEqual(send.decideSend(args, 'open', deps), { kind: 'refuse', message: TARGET_REFUSAL });
  }
  assert.equal(sent.length, 0);
});

test('rejects hash separator in fallback recipient for szepnij and powiedz do', async () => {
  const eng = await getEng();
  const send = await getSend();
  const { deps, sent } = makeDeps(eng);
  for (const args of ['szepnij karcz#taj tresc', 'powiedz do karcz#taj tresc']) {
    assert.deepEqual(send.decideSend(args, 'open', deps), { kind: 'refuse', message: TARGET_REFUSAL });
  }
  assert.equal(sent.length, 0);
});

test('semicolon token outside adverb list becomes plain body, semicolon inside real adverb still refuses', async () => {
  const eng = await getEng();
  const send = await getSend();
  const { deps, sent, keyCalls } = makeDeps(eng);
  for (const mode of ['open', 'keyed']) {
    const d = send.decideSend('ppowiedz wes;olo do karczmarza tresc', mode, deps);
    assert.equal(d.kind, 'game');
    assert.equal(d.adverb, null);
    assert.equal(d.recipient, null);
    assert.equal(d.text, 'wes;olo do karczmarza tresc');
    assert.ok(!/[;#]/.test(d.wire));
  }
  assert.equal(keyCalls(), 1, 'successful keyed plain body derives key once');
  const fresh = makeDeps(eng);
  const prof = { ...eng.profile, adverbs: [...eng.profile.adverbs, 'wes;olo'].sort() };
  const withProf = { ...fresh.deps, profile: prof };
  assert.deepEqual(send.decideSend('ppowiedz wes;olo do karczmarza tresc', 'open', withProf), { kind: 'refuse', message: NO_CONTENT });
  assert.equal(fresh.sent.length, 0);
  assert.equal(fresh.keyCalls(), 0);
  assert.equal(sent.length, 0);
});

test('hash token outside adverb list becomes plain body, hash inside real adverb still refuses', async () => {
  const eng = await getEng();
  const send = await getSend();
  const { deps, sent, keyCalls } = makeDeps(eng);
  for (const args of ['pkrzyknij wes#olo tresc', '"wes#olo do karczmarza tresc']) {
    const d = send.decideSend(args, 'open', deps);
    assert.equal(d.kind, 'game', args);
    assert.equal(d.adverb, null);
    assert.equal(d.recipient, null);
  }
  const prof = { ...eng.profile, adverbs: [...eng.profile.adverbs, 'wes#olo'].sort() };
  const withProf = { ...deps, profile: prof };
  for (const args of ['pkrzyknij wes#olo tresc', '"wes#olo do karczmarza tresc']) {
    assert.deepEqual(send.decideSend(args, 'open', withProf), { kind: 'refuse', message: NO_CONTENT });
  }
  assert.equal(sent.length, 0);
  assert.equal(keyCalls(), 0);
});

test('bare as and ash with empty or whitespace args refuse with NO_CONTENT_MSG instead of unknownCarrier', async () => {
  const eng = await getEng();
  const send = await getSend();
  const { deps } = makeDeps(eng);
  for (const mode of ['open', 'keyed']) {
    for (const args of ['', '   ']) {
      assert.deepEqual(send.decideSend(args, mode, deps), { kind: 'refuse', message: NO_CONTENT });
    }
  }
});

test('hook on bare as and ash prints NO_CONTENT_MSG once per command and sends nothing', async () => {
  const eng = await getEng();
  const send = await getSend();
  const { deps, sent, printed, keyCalls } = makeDeps(eng);
  const hook = send.createAsAshHook(deps);
  for (const c of ['as', 'ash', 'as   ', 'ash\t']) {
    assert.equal(hook(c), null);
  }
  assert.deepEqual(printed, [NO_CONTENT, NO_CONTENT, NO_CONTENT, NO_CONTENT]);
  assert.equal(sent.length, 0);
  assert.equal(keyCalls(), 0);
});

test('separators inside message body remain safe to encode and produce syllable-only wire', async () => {
  const eng = await getEng();
  const send = await getSend();
  const { deps } = makeDeps(eng);
  const body = 'tresc; druga czesc #hasz';
  const d = send.decideSend(`szepnij @1 ${body}`, 'open', deps);
  assert.equal(d.kind, 'game');
  assert.ok(!/[;#]/.test(d.wire));
  assert.equal(decodeTail(eng, d.command, 'szepnij ob_101 ').dec.text, body);
});

test('client-side shortcuts @> and /ref-like names are left for client expandObjectShortcuts', async () => {
  const eng = await getEng();
  const send = await getSend();
  const { deps } = makeDeps(eng);
  for (const [args, prefix, rec] of [
    ['szepnij @> tresc', 'szepnij @> ', '@>'],
    ['powiedz do @tank tresc', 'powiedz do @tank ', 'do @tank'],
  ]) {
    const d = send.decideSend(args, 'open', deps);
    assert.equal(d.kind, 'game');
    assert.equal(d.recipient, rec);
    assert.equal(decodeTail(eng, d.command, prefix).dec.text, 'tresc');
  }
});

test('case-insensitive do in powiedz and quote still targets recipient instead of room speech', async () => {
  const eng = await getEng();
  const send = await getSend();
  const { deps } = makeDeps(eng);
  for (const [args, prefix] of [
    ['powiedz DO karczmarza tresc', 'powiedz do karczmarza '],
    ['powiedz Do karczmarza tresc', 'powiedz do karczmarza '],
    ["' DO karczmarza tresc", "' do karczmarza "],
  ]) {
    const d = send.decideSend(args, 'open', deps);
    assert.equal(d.kind, 'game', args);
    assert.equal(d.recipient, 'do karczmarza');
    assert.equal(decodeTail(eng, d.command, prefix).dec.text, 'tresc');
  }
});

test('do case-insensitivity and lowercase-only adverb prefix match in ppowiedz and quote', async () => {
  const eng = await getEng();
  const send = await getSend();
  const { deps } = makeDeps(eng);
  for (const [args, prefix, adv, rec, body] of [
    ['ppowiedz DO karczmarza tresc', 'ppowiedz do karczmarza ', null, 'do karczmarza', 'tresc'],
    ['ppowiedz wesolo DO karczmarza tresc', 'ppowiedz wesolo do karczmarza ', 'wesolo', 'do karczmarza', 'tresc'],
    ['" wesolo Do karczmarza tresc', '" wesolo do karczmarza ', 'wesolo', 'do karczmarza', 'tresc'],
    ['ppowiedz Wesolo DO karczmarza tresc', 'ppowiedz ', null, null, 'Wesolo DO karczmarza tresc'],
    ['" Wesolo Do karczmarza tresc', '" ', null, null, 'Wesolo Do karczmarza tresc'],
  ]) {
    const d = send.decideSend(args, 'open', deps);
    assert.equal(d.kind, 'game', args);
    assert.equal(d.adverb, adv, args);
    assert.equal(d.recipient, rec, args);
    assert.equal(d.text, body, args);
    assert.equal(decodeTail(eng, d.command, prefix).dec.text, body, args);
  }
});
