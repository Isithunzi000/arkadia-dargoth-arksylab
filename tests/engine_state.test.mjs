import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

let engineModP, stateModP;
const getEngine = () => (engineModP ??= import('../src/engine.ts'));
const getStateMod = () => (stateModP ??= import('../src/state.ts'));

function makeMockApi(initialByChar = {}) {
  const byChar = new Map(Object.entries(initialByChar).map(([k, v]) => [k, new Map(Object.entries(v))]));
  let active = Object.keys(initialByChar)[0] || 'postac-a';
  if (!byChar.has(active)) byChar.set(active, new Map());
  const charListeners = new Set();
  const writes = [];

  const charStore = {
    get(key, def) {
      const m = byChar.get(active);
      return m && m.has(key) ? m.get(key) : def;
    },
    set(key, value) {
      byChar.get(active).set(key, value);
      writes.push({ char: active, key, value });
    },
    remove(key) {
      byChar.get(active).delete(key);
      writes.push({ char: active, key, removed: true });
    },
    keys() {
      return [...byChar.get(active).keys()];
    },
    onChange() {
      return () => {};
    },
  };

  const api = {
    storage: {
      character: charStore,
      global: {
        set() { throw new Error('must not use global storage'); },
      },
    },
    character: {
      getName: () => active,
      onChange(fn) {
        charListeners.add(fn);
        return () => charListeners.delete(fn);
      },
    },
  };

  return {
    api,
    writes,
    byChar,
    listenerCount: () => charListeners.size,
    switchTo(name) {
      if (!byChar.has(name)) byChar.set(name, new Map());
      active = name;
      for (const fn of [...charListeners]) fn(name);
    },
  };
}

function makeFakeDerive() {
  const calls = [];
  const fn = (pass) => {
    calls.push(pass);
    return new Uint8Array(32).fill(pass.length);
  };
  return { calls, fn };
}

const RACE_EXPECT = [
  ['czlowiek', 0, 'human'], ['elf', 1, 'elf'], ['gnom', 2, 'gnome'], ['krasnolud', 3, 'dwarf'],
  ['polelf', 4, 'halfelf'], ['ogr', 5, 'ogre'], ['halfling', 6, 'halfling'], ['mutant', 7, 'mutant'],
];

test('engine.ts typed boundary exposes working library and is the only importer of vendor/', async () => {
  const eng = await getEngine();
  assert.equal(typeof eng.engine.deriveKey, 'function');
  assert.ok(eng.engine.LINE_PATTERN instanceof RegExp);
  const tables = eng.tables || eng.engine.loadDefaultDialects();
  assert.equal(tables.byId.length, 8);
  assert.equal(tables.byKey.get('gnome').id, 2);
  const codec = eng.codec || eng.engine.createCodec({ tables, profile: eng.engine.arkadiaProfile });
  const enc = codec.encodeForSend('Alabaster testuje wiadomosc', { mode: 'open', dialectId: 0, key: null });
  const decoded = codec.processLine(`Alabaster mowi: ${enc.wire}`, { defaultDialectId: 0 });
  assert.equal(decoded.matched, true);
  assert.equal(decoded.content, 'Alabaster testuje wiadomosc');

  const srcDir = path.join(root, 'src');
  assert.ok(fs.existsSync(path.join(root, 'src/engine.ts')));
  const tsFiles = ['index.ts', ...fs.readdirSync(srcDir).filter(f => f.endsWith('.ts')).map(f => `src/${f}`)];
  for (const rel of tsFiles) {
    const text = fs.readFileSync(path.join(root, rel), 'utf8');
    const imports = text.match(/from\s+['"][^'"]+['"]/g) || [];
    for (const imp of imports) {
      if (/vendor\//.test(imp)) assert.equal(rel, 'src/engine.ts', `vendor imported directly outside engine.ts in ${rel}`);
    }
  }
});

test('passphrase derives key only once on demand, caches bytes, and passphrase never leaks into public fields', async () => {
  const { createCharacterState } = await getStateMod();
  const mock = makeMockApi({ ala: { passphrase: 'TajneHaslo321' } });
  const fake = makeFakeDerive();
  const st = createCharacterState({ api: mock.api, deriveKeyFn: fake.fn });
  try {
    assert.equal(st.hasPassphrase, true);
    assert.equal(fake.calls.length, 0, 'deriveKey must not run during init');
    const k1 = st.getKey();
    const k2 = st.getKey();
    assert.equal(k1.length, 32);
    assert.deepEqual(k1, k2);
    assert.equal(fake.calls.length, 1, 'deriveKey called once for cached passphrase');
    assert.deepEqual(fake.calls, ['TajneHaslo321']);

    assert.ok(!JSON.stringify(st).includes('TajneHaslo321'));
    assert.ok(!Object.values(st).some(v => typeof v === 'string' && v.includes('TajneHaslo321')));
    assert.equal(st.passStateLabel, 'ustawione');

    st.setPassphrase('InneHaslo987');
    assert.equal(fake.calls.length, 1, 'passphrase change alone must not re-derive before next use');
    assert.ok(k1.every(b => b === 0), 'old key buffer zeroed on passphrase change');
    const k3 = st.getKey();
    assert.equal(fake.calls.length, 2);
    assert.deepEqual(fake.calls[1], 'InneHaslo987');
    assert.equal(k3.length, 32);

    assert.equal(st.setPassphrase(''), false);
    assert.equal(st.hasPassphrase, true, 'empty passphrase rejected without wiping current');

    st.resetPassphrase();
    assert.equal(st.hasPassphrase, false);
    assert.equal(st.passStateLabel, 'brak');
    assert.equal(st.getKey(), null);
    assert.equal(fake.calls.length, 2, 'no derive for cleared passphrase');
    assert.ok(!mock.byChar.get('ala').has('passphrase'), 'passphrase removed from character storage');
  } finally {
    st.dispose();
  }
});

test('colors defaults, hex validation lowercasing, reset and corrupted storage fallback', async () => {
  const { createCharacterState } = await getStateMod();
  const mock = makeMockApi({ ala: { colors: { open: 'not-a-color', keyed: '#ABCDEF' } } });
  const st = createCharacterState({ api: mock.api, deriveKeyFn: () => new Uint8Array(32) });
  try {
    assert.equal(st.colors.open, '#35c4ff');
    assert.equal(st.colors.keyed, '#abcdef');

    assert.equal(st.setColor('open', '#12B34C'), true);
    assert.equal(st.colors.open, '#12b34c');
    assert.equal(st.setColor('keyed', '#12345'), false);
    assert.equal(st.colors.keyed, '#abcdef');
    assert.equal(st.setColor('bad-scope', '#123456'), false);

    st.resetColors();
    assert.deepEqual(st.colors, { open: '#35c4ff', keyed: '#b48cff' });
  } finally {
    st.dispose();
  }
});

test('all eight GMCP race codes map to exact dialect IDs and manual choice beats auto/race updates', async () => {
  const { createCharacterState } = await getStateMod();
  for (const [race, expectedId, expectedKey] of RACE_EXPECT) {
    const mock = makeMockApi({ ala: {} });
    const st = createCharacterState({ api: mock.api, deriveKeyFn: () => new Uint8Array(32) });
    try {
      const r = st.setDialectManual(race);
      assert.equal(r.ok, true);
      assert.equal(st.dialectId, expectedId, race);
      assert.equal(st.dialectKey, expectedKey, race);
      assert.equal(st.dialectMode, 'manual');
    } finally {
      st.dispose();
    }
  }

  const mock = makeMockApi({ ala: {} });
  const st = createCharacterState({ api: mock.api, deriveKeyFn: () => new Uint8Array(32) });
  try {
    assert.equal(st.dialectMode, 'auto');
    assert.equal(st.setDialectManual('pluto').ok, false);
    assert.equal(st.dialectMode, 'auto');

    st.setDialectRace('gnom');
    assert.equal(st.dialectId, 2);
    st.setDialectManual('elf');
    const afterManual = st.setDialectRace('gnom');
    assert.equal(st.dialectId, 1, 'manual elf must survive GMCP race change to gnom');
    assert.equal(afterManual.dialectId, 1);
    assert.equal(afterManual.fallback, false);

    const autoBack = st.setDialectModeAuto();
    assert.equal(st.dialectId, 2, 'auto resumes using learned gnom race');
    assert.equal(autoBack.fallback, false);

    const fb = st.setDialectRace('nieznana-rasa');
    assert.equal(st.dialectId, 0, 'unknown race in auto falls back to czlowiek id 0');
    assert.equal(fb.fallback, true);
    assert.equal(st.dialectName, 'czlowiek');
  } finally {
    st.dispose();
  }
});

test('character switch reloads per-character passphrase/colors/dialect, wipes old key and does not leak race', async () => {
  const { createCharacterState } = await getStateMod();
  const mock = makeMockApi({
    'postać-a': {
      passphrase: 'HasloA', colors: { open: '#101010', keyed: '#202020' },
      dialect: { mode: 'manual', race: 'elf' },
    },
    'postać-b': {
      passphrase: 'HasloB', colors: { open: '#303030', keyed: '#404040' },
      dialect: { mode: 'auto' },
    },
    'postać-c': {},
  });
  const fake = makeFakeDerive();
  const st = createCharacterState({ api: mock.api, deriveKeyFn: fake.fn });
  try {
    assert.equal(mock.listenerCount(), 1, 'state subscribes once to character changes');
    assert.equal(st.dialectId, 1);
    const keyA = st.getKey();
    assert.equal(fake.calls.length, 1);

    mock.switchTo('postać-b');
    assert.ok(keyA.every(b => b === 0), 'old character key bytes zeroed on switch');
    assert.deepEqual(st.colors, { open: '#303030', keyed: '#404040' });
    assert.equal(st.dialectMode, 'auto');
    assert.equal(st.race, null, 'learned race from previous character not reused');
    const keyB = st.getKey();
    assert.equal(fake.calls[fake.calls.length - 1], 'HasloB');
    assert.equal(keyB.length, 32);

    mock.switchTo('postać-c');
    assert.equal(st.hasPassphrase, false);
    assert.deepEqual(st.colors, { open: '#35c4ff', keyed: '#b48cff' });
    const before = fake.calls.length;
    assert.equal(st.getKey(), null);
    assert.equal(fake.calls.length, before);

    st.dispose();
    assert.equal(mock.listenerCount(), 0, 'dispose unsubscribes character change listener');
    assert.equal(st.hasPassphrase, false, 'dispose clears passphrase from RAM');
    mock.switchTo('postać-a');
    assert.equal(st.hasPassphrase, false, 'no reload after dispose');
    st.dispose();
  } finally {
    st.dispose();
  }
});
