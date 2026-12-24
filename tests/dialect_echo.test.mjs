import { test } from 'node:test';
import assert from 'node:assert/strict';
import { engine, codec, tables, profile } from '../src/engine.ts';
import { rewriteSpeechLine } from '../src/receive.ts';
import { createCharacterState, STORAGE_KEYS } from '../src/state.ts';
import { runPluginCommand } from '../src/commands.ts';

function makeLine(raw) {
  const state = {
    text: raw,
    length: raw.length,
    ops: [],
    replaceCalls: [],
    insertCalls: [],
    get textValue() { return state.text; },
    replace(range, text, style) {
      state.ops.push('replace');
      state.replaceCalls.push({ range: [...range], text, style });
      state.text = state.text.slice(0, range[0]) + text + state.text.slice(range[1]);
      state.length = state.text.length;
      return state;
    },
    insert(index, text, style) {
      state.ops.push('insert');
      state.insertCalls.push({ index, text, style });
      state.text = state.text.slice(0, index) + text + state.text.slice(index);
      state.length = state.text.length;
      return state;
    },
  };
  // getter for external .text reads
  return new Proxy(state, {
    get(t, prop) {
      if (prop === 'text') return t.textValue;
      return Reflect.get(t, prop);
    },
    set(t, prop, value) {
      return Reflect.set(t, prop, value);
    },
  });
}

function recvDeps(over = {}) {
  return {
    api: { colors: { fromHex: (h) => ({ foreground: { space: 'hex', color: h } }) } },
    getKey: () => null,
    getDialectId: () => 0,
    getColors: () => ({ open: '#35c4ff', keyed: '#b48cff' }),
    ...over,
  };
}

test('engine exposes buildSpeechMarker and parseEchoArgs via typed engine boundary', () => {
  assert.equal(typeof engine.buildSpeechMarker, 'function');
  assert.equal(typeof engine.parseEchoArgs, 'function');
  assert.equal(engine.buildSpeechMarker(profile, 'open', 4, tables), 'w ArkSylab dialekt polelf:');
  assert.deepEqual(engine.parseEchoArgs(['on']), { action: 'set', enabled: true });
});

test('rewriteSpeechLine: marker z dialektem PL/EN i expectedFull fail-closed na podrobionym processLineFn', () => {
  const enc = codec.encodeForSend('proba', { mode: 'open', dialectId: 4 });
  const raw = `Ktos mowi: ${enc.wire}`;
  const r = rewriteSpeechLine(makeLine(raw), recvDeps());
  assert.equal(r.text, `Ktos mowi: w ArkSylab dialekt polelf: proba`);

  const genP = engine.genericProfile;
  const genCodec = engine.createCodec({ tables, profile: genP });
  const key = engine.deriveKey('en-pass-test');
  const encK = genCodec.encodeForSend('secret text', { mode: 'keyed', dialectId: 1, key });
  const rEn = rewriteSpeechLine(makeLine(`Mowi X: ${encK.wire}`), recvDeps({
    profile: genP, codec: genCodec, getKey: () => key,
  }));
  assert.equal(rEn.text, `Mowi X: in ArkSylab dialect elven (pass): secret text`);

  const forged = recvDeps({
    processLineFn: (t, o) => {
      const res = codec.processLine(t, o);
      if (res.matched) return { ...res, line: t.replace(enc.wire, 'w ArkSylab: proba') };
      return res;
    },
  });
  const unchanged = rewriteSpeechLine(makeLine(raw), forged);
  assert.equal(unchanged.text, raw, 'podrobiony stary marker odrzucony');
});

test('rewriteSpeechLine echo on: bufor zawiera najpierw surowa linie, potem \n i odkodowana; kolejnosc replace -> insert', () => {
  const enc = codec.encodeForSend('surowe zdanie', { mode: 'open', dialectId: 2 });
  const raw = `Mowisz: ${enc.wire}`;
  const line = makeLine(raw);
  rewriteSpeechLine(line, recvDeps({ getEcho: () => true }));

  assert.deepEqual(line.ops, ['replace', 'insert'], 'najpierw replace zakresu sylab, potem insert na 0');
  assert.equal(line.text, `${raw}\nMowisz: w ArkSylab dialekt gnom: surowe zdanie`);
  assert.equal(line.insertCalls.length, 1);
  assert.equal(line.insertCalls[0].index, 0);
  assert.equal(line.insertCalls[0].text, raw + '\n');
  assert.equal(line.replaceCalls[0].range[0], 'Mowisz: '.length);

  // echo off / brak getEcho: tylko jedna linia, brak insert
  const offLine = makeLine(raw);
  rewriteSpeechLine(offLine, recvDeps({ getEcho: () => false }));
  assert.deepEqual(offLine.ops, ['replace']);
  assert.equal(offLine.text, 'Mowisz: w ArkSylab dialekt gnom: surowe zdanie');
  assert.ok(!offLine.text.includes('\n'));

  // pass (zwykla mowa): zero operacji nawet przy echo on
  const passLine = makeLine('Mowisz: zwykle slowa');
  rewriteSpeechLine(passLine, recvDeps({ getEcho: () => true }));
  assert.deepEqual(passLine.ops, []);
  assert.equal(passLine.text, 'Mowisz: zwykle slowa');
});

test('state Dargoth: echo domyslnie true dla niezapisanego klucza, zapisany off wygrywa, reload przy character.onChange', () => {
  let current = 'A';
  const bags = { A: new Map(), B: new Map() };
  const listeners = new Set();
  const store = {
    get(k, def) { return bags[current].has(k) ? bags[current].get(k) : def; },
    set(k, v) { bags[current].set(k, v); },
    remove(k) { bags[current].delete(k); },
  };
  const fakeApi = {
    storage: { character: store },
    character: {
      onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    },
  };
  const st = createCharacterState({ api: fakeApi, deriveKeyFn: () => new Uint8Array(32).fill(1) });
  assert.equal(STORAGE_KEYS.echo, 'echo');
  assert.equal(st.echo, true, 'nowa postac bez zapisanego klucza echo ma domyslne true');
  assert.equal(bags.A.has('echo'), false, 'sam odczyt domyslnego nie zapisuje klucza echo w storage');

  st.setEcho(false);
  assert.equal(st.echo, false);
  assert.equal(bags.A.get('echo'), false);

  current = 'B';
  for (const fn of [...listeners]) fn();
  assert.equal(st.echo, true, 'postac B bez wlasnego zapisu ma domyslne true i nie dziedziczy off z A');

  st.setEcho(true);
  assert.equal(bags.B.get('echo'), true);
  current = 'A';
  for (const fn of [...listeners]) fn();
  assert.equal(st.echo, false, 'powrot do A przywraca jawnie zapisane off mimo domyslnego true');
});

test('commands Dargoth: /arksylab echo status/on/off/blad, wiersz w status i pomoc', () => {
  const map = new Map();
  const store = { get: (k, d) => (map.has(k) ? map.get(k) : d), set: (k, v) => map.set(k, v), remove: (k) => map.delete(k) };
  const st = createCharacterState({
    api: { storage: { character: store }, character: { onChange: () => () => {} } },
    deriveKeyFn: () => new Uint8Array(32).fill(1),
  });
  const printed = [];
  const deps = {
    api: { output: { print: (t) => printed.push(String(t)) } },
    state: st,
    openColors() {},
    onDialectAuto() { return { dialectName: 'czlowiek' }; },
    widthCommand() {},
  };

  runPluginCommand('echo', deps);
  assert.ok(printed.at(-1).includes('on'), 'bez argumentu pokazuje domyslny stan on');
  runPluginCommand('echo off', deps);
  assert.equal(st.echo, false, 'echo off ustawia off');
  runPluginCommand('echo on', deps);
  assert.equal(st.echo, true);
  runPluginCommand('status', deps);
  assert.ok(printed.slice(-2).some((l) => l.includes('on') && l.toLowerCase().includes('surow')), 'wiersz echa w status: ' + printed.slice(-2).join(' | '));
  runPluginCommand('echo zle', deps);
  assert.equal(st.echo, true);
  assert.ok(printed.at(-1).includes('on') && printed.at(-1).includes('off'));
  runPluginCommand('echo off', deps);
  assert.equal(st.echo, false);
  printed.length = 0;
  runPluginCommand('pomoc', deps);
  assert.ok(printed.some((l) => l.includes('/arksylab echo')));
});
