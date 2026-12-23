import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let engP, recvP;
const getEng = () => (engP ??= import('../src/engine.ts'));
const getRecv = () => (recvP ??= import('../src/receive.ts'));

function makeBufferLine(fullText, splitAt) {
  const cut = splitAt ?? 0;
  const segments = [
    { text: fullText.slice(0, cut), style: { color: 'orig-prefix' } },
    { text: fullText.slice(cut), style: { color: 'orig-payload' } },
  ].filter(s => s.text.length > 0 || cut === 0);
  const state = {
    replaceCalls: [],
    get text() { return segments.map(s => s.text).join(''); },
    get length() { return state.text.length; },
    replace(range, text, style) {
      state.replaceCalls.push({ range: [...range], text, style });
      const [start, end] = range;
      let pos = 0;
      const next = [];
      let inserted = false;
      for (const seg of segments) {
        const s0 = pos, s1 = pos + seg.text.length;
        pos = s1;
        if (s1 <= start || s0 >= end) {
          next.push({ ...seg });
        } else {
          if (s0 < start) next.push({ text: seg.text.slice(0, start - s0), style: seg.style });
          if (!inserted) {
            next.push({ text, style });
            inserted = true;
          }
          if (s1 > end) next.push({ text: seg.text.slice(end - s0), style: seg.style });
        }
      }
      if (!inserted) next.push({ text, style });
      segments.splice(0, segments.length, ...next.filter(s => s.text.length > 0));
      return state;
    },
    insert(index, insText) {
      const textNow = state.text;
      state.insertCalls = state.insertCalls || [];
      state.insertCalls.push({ index, text: insText });
      const nextFull = textNow.slice(0, index) + insText + textNow.slice(index);
      segments.splice(0, segments.length, { text: nextFull, style: { color: 'orig-prefix' } });
      return state;
    },
  };
  return state;
}

function makeDeps(eng, overrides = {}) {
  const fromHexCalls = [];
  const replaceOriginColors = overrides.colors || { open: '#35c4ff', keyed: '#b48cff' };
  const api = {
    colors: {
      fromHex(hex) {
        fromHexCalls.push(hex);
        return { foreground: { space: 'hex', color: hex } };
      },
    },
    triggers: {
      register: overrides.register || (() => ({ tag: 'arksylab' })),
    },
  };
  const deps = {
    api,
    getKey: overrides.getKey || (() => null),
    getDialectId: overrides.getDialectId || (() => 0),
    getColors: overrides.getColors || (() => ({ ...replaceOriginColors })),
  };
  return { api, deps, fromHexCalls };
}

test('registerSpeechTrigger registers exact LINE_PATTERN and plugin tag', async () => {
  const eng = await getEng();
  const recv = await getRecv();
  let captured = null;
  const api = {
    colors: { fromHex: h => ({ foreground: { space: 'hex', color: h } }) },
    triggers: {
      register(pattern, cb, tag) {
        captured = { pattern, cb, tag };
        return { id: 'tr-1' };
      },
    },
  };
  const handle = recv.registerSpeechTrigger(api, {
    getKey: () => null, getDialectId: () => 0, getColors: () => ({ open: '#35c4ff', keyed: '#b48cff' }),
  });
  assert.equal(captured.pattern, eng.engine.LINE_PATTERN);
  assert.equal(captured.tag, 'arksylab');
  assert.equal(typeof captured.cb, 'function');
  assert.deepEqual(handle, { id: 'tr-1' });
});

test('open speech line replaces only payload range with marker + text and open color', async () => {
  const eng = await getEng();
  const recv = await getRecv();
  const { deps, fromHexCalls } = makeDeps(eng);
  const enc = eng.codec.encodeForSend('Czesc Alabaster wielkie litery', { mode: 'open', dialectId: 0 });
  const prefix = 'Alabaster mowi: ';
  const line = makeBufferLine(prefix + enc.wire, prefix.length);
  const beforePrefix = line.text.slice(0, prefix.length);

  const out = recv.rewriteSpeechLine(line, deps);
  assert.equal(out, line);
  assert.equal(out.text.slice(0, beforePrefix.length), prefix);
  assert.equal(line.replaceCalls.length, 1);
  const call = line.replaceCalls[0];
  assert.deepEqual(call.range, [prefix.length, prefix.length + enc.wire.length]);
  assert.equal(call.text, `w ArkSylab dialekt czlowiek: Czesc Alabaster wielkie litery`);
  assert.deepEqual(call.style, { foreground: { space: 'hex', color: '#35c4ff' } });
  assert.deepEqual(fromHexCalls, ['#35c4ff']);
  assert.equal(out.text, `Alabaster mowi: w ArkSylab dialekt czlowiek: Czesc Alabaster wielkie litery`);
});

test('prefix with target phrase and space before colon preserved byte-for-byte, type ignored', async () => {
  const eng = await getEng();
  const recv = await getRecv();
  const customColors = { open: '#101010', keyed: '#abcdef' };
  const { deps } = makeDeps(eng, { getColors: () => ({ ...customColors }) });
  const enc = eng.codec.encodeForSend('tajemnicza tresc', { mode: 'open', dialectId: 3 });
  for (const type of ['other', 'combat.avatar', undefined]) {
    const prefix = 'Mowisz do czarodzieja o dlugiej nazwie  : ';
    const line = makeBufferLine(prefix + enc.wire, prefix.length);
    const cb = recv.createSpeechTriggerCallback(deps);
    const out = cb(line, ['ignored'], type);
    assert.equal(out, line);
    assert.equal(out.text, `${prefix}w ArkSylab dialekt krasnolud: tajemnicza tresc`);
  }
});

test('autocorrect capitalization and trailing dot decode cleanly', async () => {
  const eng = await getEng();
  const recv = await getRecv();
  const { deps } = makeDeps(eng);
  const enc = eng.codec.encodeForSend('wiadomosc z autokorekta', { mode: 'open', dialectId: 2 });
  const first = enc.wire[0].toUpperCase() + enc.wire.slice(1) + '.';
  const line = makeBufferLine(`X mowi: ${first}`, 5);
  recv.rewriteSpeechLine(line, deps);
  assert.equal(line.text, 'X mowi: w ArkSylab dialekt gnom: wiadomosc z autokorekta');
});

test('keyed speech decodes only with matching key and uses keyed marker and color; open still decodes with key set', async () => {
  const eng = await getEng();
  const recv = await getRecv();
  const key = new Uint8Array(32).fill(9);
  const wrongKey = new Uint8Array(32).fill(3);
  const colors = { open: '#35c4ff', keyed: '#b48cff' };

  const encK = eng.codec.encodeForSend('tajna wiadomosc kluczowa', { mode: 'keyed', dialectId: 1, key });
  // without passphrase -> untouched
  const noKey = makeDeps(eng, { getKey: () => null, getColors: () => colors });
  const l1 = makeBufferLine(`Alabaster szepcze: ${encK.wire}`, 20);
  assert.equal(recv.rewriteSpeechLine(l1, noKey.deps), l1);
  assert.equal(l1.replaceCalls.length, 0);
  assert.deepEqual(noKey.fromHexCalls, []);

  // wrong passphrase -> untouched
  const badKey = makeDeps(eng, { getKey: () => wrongKey, getColors: () => colors });
  const l2 = makeBufferLine(`Alabaster szepcze: ${encK.wire}`, 20);
  assert.equal(recv.rewriteSpeechLine(l2, badKey.deps), l2);
  assert.equal(l2.replaceCalls.length, 0);

  // matching passphrase -> decoded
  const goodKey = makeDeps(eng, { getKey: () => key, getColors: () => colors });
  const l3 = makeBufferLine(`Alabaster szepcze: ${encK.wire}`, 20);
  recv.rewriteSpeechLine(l3, goodKey.deps);
  assert.equal(l3.text, 'Alabaster szepcze: w ArkSylab dialekt elf (haslo): tajna wiadomosc kluczowa');
  assert.deepEqual(goodKey.fromHexCalls, ['#b48cff']);

  // open frame while player key is present -> still decoded (decodeFrame ignores key for open)
  const encO = eng.codec.encodeForSend('jawna mimo klucza', { mode: 'open', dialectId: 1 });
  const l4 = makeBufferLine(`X mowi: ${encO.wire}`, 7);
  recv.rewriteSpeechLine(l4, goodKey.deps);
  assert.equal(l4.text, 'X mowi: w ArkSylab dialekt elf: jawna mimo klucza');
});

test('payload leading adverb token skipped by library scan is replaced cleanly within payload span', async () => {
  const eng = await getEng();
  const recv = await getRecv();
  const { deps } = makeDeps(eng);
  const enc = eng.codec.encodeForSend('po przyslowku w srodku', { mode: 'open', dialectId: 0 });
  const line = makeBufferLine(`Alabaster mowi: wesolo ${enc.wire}`, 16);
  const prefix = 'Alabaster mowi: ';
  recv.rewriteSpeechLine(line, deps);
  assert.equal(line.text, `${prefix}w ArkSylab dialekt czlowiek: po przyslowku w srodku`);
  assert.equal(line.replaceCalls[0].range[0], prefix.length);
});

test('untrusted decoded HTML payload is inserted only as plain text and no HTML sinks in source', async () => {
  const eng = await getEng();
  const recv = await getRecv();
  const { deps } = makeDeps(eng);
  const evil = '<img src=x onerror=alert(1)> <script>bad()</script> " \'';
  const enc = eng.codec.encodeForSend(evil, { mode: 'open', dialectId: 0 });
  const prefix = 'X mowi: ';
  const line = makeBufferLine(prefix + enc.wire, prefix.length);
  recv.rewriteSpeechLine(line, deps);
  assert.equal(line.text, `${prefix}w ArkSylab dialekt czlowiek: ${evil}`);

  const src = fs.readFileSync(path.join(root, 'src/receive.ts'), 'utf8');
  for (const forbidden of ['innerHTML', 'outerHTML', 'insertAdjacentHTML', 'eval(']) {
    assert.ok(!src.includes(forbidden), `forbidden sink in receive.ts: ${forbidden}`);
  }
});

test('non-matching and random lines return exact same reference, never null and never call fromHex', async () => {
  const eng = await getEng();
  const recv = await getRecv();
  const { deps, fromHexCalls } = makeDeps(eng);
  const samples = [
    '', 'Alabaster wchodzi na sale.', 'Szepnij komu co?', 'Do kogo chcesz sie odezwac?',
    'Odmien <kto/co>?', 'Mianownik: alabaster', 'Zjednoczone Królestwo — dziwne znaki ąęłżźć',
  ];
  let seed = 1234567;
  const rnd = () => (seed = (seed * 1103515245 + 12345) >>> 0) / 2 ** 32;
  for (let i = 0; i < 500; i++) {
    samples.push(Array.from({ length: 8 }, () => 'abcdefghijklmopqrstuwxyz ')[Math.floor(rnd() * 1)].slice(0, 4) + Math.floor(rnd() * 1e9).toString(36) + ' mowi: ' + rnd().toString(36));
  }
  for (const s of samples) {
    const line = makeBufferLine(s, 0);
    const out = recv.rewriteSpeechLine(line, deps);
    assert.equal(out, line, `identity for: ${s}`);
    assert.notEqual(out, null);
    assert.equal(line.replaceCalls.length, 0, `no replace for: ${s}`);
  }
  assert.deepEqual(fromHexCalls, []);
});

test('inconsistent processLine output falls back to untouched line', async () => {
  const eng = await getEng();
  const recv = await getRecv();
  const { deps } = makeDeps(eng);
  const line = makeBufferLine('X mowi: jakakolwiek tresc', 7);
  const hostileDeps = {
    ...deps,
    processLineFn: () => ({ matched: true, line: 'INNY PREFIKS: w ArkSylab: podmienione', mode: 'open', content: 'podmienione' }),
  };
  assert.equal(recv.rewriteSpeechLine(line, hostileDeps), line);
  assert.equal(line.replaceCalls.length, 0);
});
