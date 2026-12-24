import { test } from 'node:test';
import assert from 'node:assert/strict';
let stateP, modP, engP;
const getState = () => (stateP ??= import('../src/state.ts'));
const getMod = () => (modP ??= import('../src/dialectAuto.ts'));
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

function makeEnv(initialRace = undefined, initialStore = new Map(), profileOverride = undefined) {
  const store = initialStore;
  const printed = [];
  const requests = [];
  const listeners = new Map();
  const clock = makeClock();
  const api = {
    storage: { character: { get: (k, d) => (store.has(k) ? store.get(k) : d), set: (k, v) => store.set(k, v), remove: k => store.delete(k) } },
    character: { onChange() { return () => {}; } },
    output: { print: t => printed.push(t) },
    events: {
      on(ev, fn) { if (!listeners.has(ev)) listeners.set(ev, new Set()); listeners.get(ev).add(fn); },
      off(ev, fn) { listeners.get(ev)?.delete(fn); },
    },
  };
  const bridge = { request(pkg) { requests.push(pkg); return true; } };
  const getMirrorRace = () => initialRace;
  const deps = { api, bridge, clock, getMirrorRace, ...(profileOverride ? { profile: profileOverride } : {}) };
  return {
    api, bridge, clock, printed, requests, store, deps, getMirrorRace,
    emit(ev, payload) { for (const fn of [...(listeners.get(ev) || [])]) fn(payload); },
    listenerCount: ev => (listeners.get(ev)?.size ?? 0),
  };
}

test('auto dialect start with known mirror race prints dialect.set once and ignores same race later', async () => {
  const eng = await getEng();
  const sm = await getState();
  const m = await getMod();
  const env = makeEnv('elf');
  const st = sm.createCharacterState({ api: env.api, deriveKeyFn: () => new Uint8Array(32) });
  const ctrl = m.createDialectAutoController({ ...env.deps, state: st });
  ctrl.start();
  assert.equal(st.dialectId, 1);
  assert.equal(st.dialectMode, 'auto');
  assert.equal(env.requests.length, 0);
  assert.equal(env.clock.activeCount(), 0);
  assert.deepEqual(env.printed, [eng.engine.translate('dialect.set', { dialect: 'elf' }, 'pl')]);

  env.emit('gmcp.char.info', { race: 'elf' });
  assert.equal(env.printed.length, 1, 'same dialectId without armed timer is silent');
  ctrl.destroy();
  st.dispose();
});

test('start without mirror prints nothing immediately, resolves within timer window with dialect.set including human 0 to 0', async () => {
  const eng = await getEng();
  const sm = await getState();
  const m = await getMod();
  for (const [race, wantId, wantName] of [['polelf', 4, 'polelf'], ['czlowiek', 0, 'czlowiek']]) {
    const env = makeEnv(undefined);
    const st = sm.createCharacterState({ api: env.api, deriveKeyFn: () => new Uint8Array(32) });
    const ctrl = m.createDialectAutoController({ ...env.deps, state: st });
    ctrl.start();
    assert.deepEqual(env.requests, ['char.info']);
    assert.equal(env.clock.activeCount(), 1);
    assert.equal(env.printed.length, 0, 'no pending notice while timer is armed');

    env.emit('gmcp.char.info', { race });
    assert.equal(st.dialectId, wantId);
    assert.equal(st.race, race);
    assert.equal(env.clock.activeCount(), 0, 'timeout timer cleared after reply');
    assert.deepEqual(env.printed, [eng.engine.translate('dialect.set', { dialect: wantName }, 'pl')]);

    env.clock.advance(10000);
    assert.equal(env.printed.length, 1, 'no later duplicate after resolved timer');
    ctrl.destroy();
    st.dispose();
  }
});

test('timeout fallback prints dialect.fallback on every failed manual attempt and late race only when dialectId changes', async () => {
  const eng = await getEng();
  const sm = await getState();
  const m = await getMod();
  const fb = eng.engine.translate('dialect.fallback', { dialect: 'czlowiek' }, 'pl');
  const env = makeEnv(undefined);
  const st = sm.createCharacterState({ api: env.api, deriveKeyFn: () => new Uint8Array(32) });
  const ctrl = m.createDialectAutoController({ ...env.deps, state: st, timeoutMs: 3000 });
  ctrl.start();
  env.clock.advance(2999);
  assert.equal(env.printed.length, 0);
  env.clock.advance(1);
  assert.equal(st.dialectId, 0);
  assert.equal(st.dialectName, 'czlowiek');
  assert.equal(env.clock.activeCount(), 0);
  assert.deepEqual(env.printed, [fb]);

  env.clock.advance(10000);
  assert.deepEqual(env.printed, [fb], 'one-shot timeout never repeats without a new attempt');

  const second = ctrl.requestAuto();
  assert.equal(second.dialectId, 0);
  assert.equal(second.pending, undefined, 'requestAuto never returns pending flag');
  assert.equal(env.printed.length, 1, 'manual retry is silent until it fails or resolves');
  assert.equal(env.clock.activeCount(), 1);
  env.clock.advance(3000);
  assert.deepEqual(env.printed, [fb, fb], 'second failed attempt prints fallback again (no fallbackWarned suppression)');

  env.emit('gmcp.char.info', { race: 'nieznana_rasa_testowa' });
  assert.equal(env.printed.length, 2, 'unknown race without timer stays silent');

  env.emit('gmcp.char.info', { race: 'czlowiek' });
  assert.equal(env.printed.length, 2, 'late human race 0 to 0 without timer does not spam');

  env.emit('gmcp.char.info', { race: 'elf' });
  assert.equal(st.dialectId, 1);
  assert.deepEqual(env.printed, [fb, fb, eng.engine.translate('dialect.set', { dialect: 'elf' }, 'pl')], 'late race changing dialectId announces new dialect');

  env.emit('gmcp.char.info', { race: 'elf' });
  assert.equal(env.printed.length, 3, 'repeated same race stays silent');
  ctrl.destroy();
  st.dispose();
});

test('unknown race in GMCP reply with armed timer falls back once and clears timer', async () => {
  const eng = await getEng();
  const sm = await getState();
  const m = await getMod();
  const env = makeEnv(undefined);
  const st = sm.createCharacterState({ api: env.api, deriveKeyFn: () => new Uint8Array(32) });
  const ctrl = m.createDialectAutoController({ ...env.deps, state: st });
  ctrl.start();
  env.emit('gmcp.char.info', null);
  assert.equal(st.dialectId, 0);
  assert.equal(env.clock.activeCount(), 0);
  assert.equal(env.printed.length, 1);
  assert.equal(env.printed[0], eng.engine.translate('dialect.fallback', { dialect: 'czlowiek' }, 'pl'));
  env.emit('gmcp.char.info', { race: 'nieznana_rasa_testowa' });
  assert.equal(env.printed.length, 1);
  ctrl.destroy();
  st.dispose();
});

test('manual selection cancels pending timer and late GMCP race cannot override manual dialect or print fallback', async () => {
  const sm = await getState();
  const m = await getMod();
  const env = makeEnv(undefined);
  const st = sm.createCharacterState({ api: env.api, deriveKeyFn: () => new Uint8Array(32) });
  const ctrl = m.createDialectAutoController({ ...env.deps, state: st });
  ctrl.start();
  st.setDialectManual('elf');
  ctrl.cancelPending();
  assert.equal(env.clock.activeCount(), 0);

  env.emit('gmcp.char.info', { race: 'gnom' });
  env.clock.advance(10000);
  assert.equal(st.dialectId, 1);
  assert.equal(st.dialectMode, 'manual');
  assert.equal(env.printed.length, 0, 'manual mode never prints auto fallback or notices from controller');
  ctrl.destroy();
  st.dispose();
});

test('stored manual mode on start announces current dialect once per P2 and ignores GMCP races', async () => {
  const eng = await getEng();
  const sm = await getState();
  const m = await getMod();
  const store = new Map();
  const env1 = makeEnv(undefined, store);
  const st1 = sm.createCharacterState({ api: env1.api, deriveKeyFn: () => new Uint8Array(32) });
  st1.setDialectManual('elf');
  st1.dispose();

  const env = makeEnv('gnom', store);
  const st = sm.createCharacterState({ api: env.api, deriveKeyFn: () => new Uint8Array(32) });
  const ctrl = m.createDialectAutoController({ ...env.deps, state: st });
  ctrl.start();
  assert.equal(st.dialectMode, 'manual');
  assert.equal(st.dialectId, 1);
  assert.equal(env.requests.length, 0);
  assert.equal(env.clock.activeCount(), 0);
  assert.deepEqual(env.printed, [eng.engine.translate('dialect.set', { dialect: 'elf' }, 'pl')]);

  env.emit('gmcp.char.info', { race: 'gnom' });
  assert.equal(st.dialectId, 1);
  assert.equal(env.printed.length, 1);
  ctrl.destroy();
  st.dispose();
});

test('requestAuto uses mirror or sends fresh request, never returns pending and is silent after destroy', async () => {
  const eng = await getEng();
  const sm = await getState();
  const m = await getMod();
  const env = makeEnv('krasnolud');
  const st = sm.createCharacterState({ api: env.api, deriveKeyFn: () => new Uint8Array(32) });
  const ctrl = m.createDialectAutoController({ ...env.deps, state: st });
  const info = ctrl.requestAuto();
  assert.equal(st.dialectMode, 'auto');
  assert.equal(st.dialectId, 3);
  assert.equal(info.dialectId, 3);
  assert.equal(info.dialectName, 'krasnolud');
  assert.equal(info.pending, undefined);
  assert.deepEqual(env.printed, [eng.engine.translate('dialect.set', { dialect: 'krasnolud' }, 'pl')]);
  assert.equal(env.requests.length, 0);

  ctrl.destroy();
  assert.equal(env.clock.activeCount(), 0);
  assert.equal(env.listenerCount('gmcp.char.info'), 0);
  const afterDestroy = ctrl.requestAuto();
  assert.equal(afterDestroy.dialectId, 3);
  assert.equal(env.printed.length, 1, 'destroyed controller never prints');

  const env2 = makeEnv(undefined);
  const st2 = sm.createCharacterState({ api: env2.api, deriveKeyFn: () => new Uint8Array(32) });
  const ctrl2 = m.createDialectAutoController({ ...env2.deps, state: st2 });
  const info2 = ctrl2.requestAuto();
  assert.equal(info2.dialectId, 0);
  assert.equal(info2.pending, undefined);
  assert.equal(env2.printed.length, 0);
  assert.deepEqual(env2.requests, ['char.info']);
  assert.equal(env2.clock.activeCount(), 1);
  ctrl2.destroy();
  assert.equal(env2.clock.activeCount(), 0);
  assert.equal(env2.listenerCount('gmcp.char.info'), 0);
  st.dispose();
  st2.dispose();
});

test('profile without gmcp charInfoSource falls back once per start or manual request without timers', async () => {
  const eng = await getEng();
  const sm = await getState();
  const m = await getMod();
  const profile = { ...(await getEng()).profile, charInfoSource: { type: 'none' } };
  const env = makeEnv(undefined, new Map(), profile);
  const st = sm.createCharacterState({ api: env.api, deriveKeyFn: () => new Uint8Array(32) });
  const ctrl = m.createDialectAutoController({ ...env.deps, state: st });
  ctrl.start();
  assert.equal(st.dialectId, 0);
  assert.equal(env.clock.activeCount(), 0);
  assert.equal(env.requests.length, 0);
  const fb = eng.engine.translate('dialect.fallback', { dialect: 'czlowiek' }, 'pl');
  assert.deepEqual(env.printed, [fb]);
  ctrl.requestAuto();
  assert.deepEqual(env.printed, [fb, fb], 'manual auto attempt on non-gmcp profile reports fallback again');
  ctrl.destroy();
  st.dispose();
});
