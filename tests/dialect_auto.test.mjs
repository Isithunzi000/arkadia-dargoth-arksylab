import { test } from 'node:test';
import assert from 'node:assert/strict';
let stateP, modP;
const getState = () => (stateP ??= import('../src/state.ts'));
const getMod = () => (modP ??= import('../src/dialectAuto.ts'));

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

function makeEnv(initialRace = undefined) {
  const store = new Map();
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
  return {
    api, bridge, clock, printed, requests, getMirrorRace,
    emit(ev, payload) { for (const fn of [...(listeners.get(ev) || [])]) fn(payload); },
    listenerCount: ev => (listeners.get(ev)?.size ?? 0),
  };
}

test('auto dialect uses mirror race immediately without GMCP request, timers or messages', async () => {
  const sm = await getState();
  const m = await getMod();
  const env = makeEnv('elf');
  const st = sm.createCharacterState({ api: env.api, deriveKeyFn: () => new Uint8Array(32) });
  const ctrl = m.createDialectAutoController({ ...env, state: st });
  ctrl.start();
  assert.equal(st.dialectId, 1);
  assert.equal(st.dialectMode, 'auto');
  assert.equal(env.requests.length, 0);
  assert.equal(env.clock.activeCount(), 0);
  assert.equal(env.printed.length, 0);
  ctrl.destroy();
  st.dispose();
});

test('lazy request for missing mirror race resolves on gmcp.char.info and clears timer without notices', async () => {
  const sm = await getState();
  const m = await getMod();
  const env = makeEnv(undefined);
  const st = sm.createCharacterState({ api: env.api, deriveKeyFn: () => new Uint8Array(32) });
  const ctrl = m.createDialectAutoController({ ...env, state: st });
  ctrl.start();
  assert.deepEqual(env.requests, ['char.info']);
  assert.equal(env.clock.activeCount(), 1);

  env.emit('gmcp.char.info', { race: 'polelf' });
  assert.equal(st.dialectId, 4);
  assert.equal(st.race, 'polelf');
  assert.equal(env.clock.activeCount(), 0, 'timeout timer cleared after reply');
  assert.equal(env.printed.length, 0, 'successful background race resolution is silent');

  env.clock.advance(10000);
  assert.equal(env.printed.length, 0);
  ctrl.destroy();
  st.dispose();
});

test('timeout without reply falls back to czlowiek id 0 with exact dialect.fallback once', async () => {
  const eng = await import('../src/engine.ts');
  const sm = await getState();
  const m = await getMod();
  const env = makeEnv(undefined);
  const st = sm.createCharacterState({ api: env.api, deriveKeyFn: () => new Uint8Array(32) });
  const ctrl = m.createDialectAutoController({ ...env, state: st, timeoutMs: 3000 });
  ctrl.start();
  env.clock.advance(2999);
  assert.equal(env.printed.length, 0);
  env.clock.advance(1);
  assert.equal(st.dialectId, 0);
  assert.equal(st.dialectName, 'czlowiek');
  assert.equal(env.clock.activeCount(), 0);
  assert.equal(env.printed.length, 1);
  assert.equal(env.printed[0], eng.engine.translate('dialect.fallback', { dialect: 'czlowiek' }, 'pl'));
  env.clock.advance(10000);
  assert.equal(env.printed.length, 1, 'fallback notice printed only once');
  ctrl.destroy();
  st.dispose();
});

test('unknown race in GMCP reply falls back to czlowiek and clears timer with notice', async () => {
  const eng = await import('../src/engine.ts');
  const sm = await getState();
  const m = await getMod();
  const env = makeEnv(undefined);
  const st = sm.createCharacterState({ api: env.api, deriveKeyFn: () => new Uint8Array(32) });
  const ctrl = m.createDialectAutoController({ ...env, state: st });
  ctrl.start();
  env.emit('gmcp.char.info', { race: 'nieznana_rasa_testowa' });
  assert.equal(st.dialectId, 0);
  assert.equal(env.clock.activeCount(), 0);
  assert.equal(env.printed.length, 1);
  assert.equal(env.printed[0], eng.engine.translate('dialect.fallback', { dialect: 'czlowiek' }, 'pl'));
  ctrl.destroy();
  st.dispose();
});

test('manual selection cancels pending timer and late GMCP race cannot override manual dialect or print fallback', async () => {
  const sm = await getState();
  const m = await getMod();
  const env = makeEnv(undefined);
  const st = sm.createCharacterState({ api: env.api, deriveKeyFn: () => new Uint8Array(32) });
  const ctrl = m.createDialectAutoController({ ...env, state: st });
  ctrl.start();
  st.setDialectManual('elf');
  ctrl.cancelPending();
  assert.equal(env.clock.activeCount(), 0);

  env.emit('gmcp.char.info', { race: 'gnom' });
  env.clock.advance(10000);
  assert.equal(st.dialectId, 1);
  assert.equal(st.dialectMode, 'manual');
  assert.equal(env.printed.length, 0, 'manual mode never prints auto fallback');
  ctrl.destroy();
  st.dispose();
});

test('requestAuto uses mirror when present or sends fresh request when missing, and destroy cleans everything', async () => {
  const sm = await getState();
  const m = await getMod();
  const env = makeEnv('krasnolud');
  const st = sm.createCharacterState({ api: env.api, deriveKeyFn: () => new Uint8Array(32) });
  const ctrl = m.createDialectAutoController({ ...env, state: st });
  const info = ctrl.requestAuto();
  assert.equal(st.dialectMode, 'auto');
  assert.equal(st.dialectId, 3);
  assert.equal(info.dialectId, 3);
  assert.equal(env.requests.length, 0);

  ctrl.destroy();
  assert.equal(env.clock.activeCount(), 0);
  assert.equal(env.listenerCount('gmcp.char.info'), 0);

  const env2 = makeEnv(undefined);
  const st2 = sm.createCharacterState({ api: env2.api, deriveKeyFn: () => new Uint8Array(32) });
  const ctrl2 = m.createDialectAutoController({ ...env2, state: st2 });
  ctrl2.requestAuto();
  assert.deepEqual(env2.requests, ['char.info']);
  assert.equal(env2.clock.activeCount(), 1);
  ctrl2.destroy();
  assert.equal(env2.clock.activeCount(), 0);
  assert.equal(env2.listenerCount('gmcp.char.info'), 0);
  st.dispose();
  st2.dispose();
});
