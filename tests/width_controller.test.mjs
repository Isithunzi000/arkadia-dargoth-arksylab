import { test } from 'node:test';
import assert from 'node:assert/strict';
let engP, modP;
const getEng = () => (engP ??= import('../src/engine.ts'));
const getMod = () => (modP ??= import('../src/widthController.ts'));

function makeClock() {
  let nextId = 1;
  let now = 0;
  const timers = new Map();
  return {
    setTimeout(fn, ms) {
      const id = nextId++;
      timers.set(id, { fn, due: now + ms });
      return id;
    },
    clearTimeout(id) { timers.delete(id); },
    advance(ms) {
      const target = now + ms;
      for (let guard = 0; guard < 1000; guard++) {
        const due = [...timers.entries()].filter(([, t]) => t.due <= target).sort((a, b) => a[1].due - b[1].due || a[0] - b[0]);
        if (!due.length) break;
        const [id, t] = due[0];
        timers.delete(id);
        now = t.due;
        t.fn();
        if (guard === 999) throw new Error('timer loop runaway');
      }
      now = target;
    },
    activeCount: () => timers.size,
  };
}

function makeEnv(stored = {}, { bridgeOk = true } = {}) {
  const storageMap = new Map(Object.entries(stored));
  const trace = [];
  const printed = [];
  const sent = [];
  const gmcpRequests = [];
  const listeners = new Map();
  const clock = makeClock();

  const api = {
    storage: {
      character: {
        get: (k, def) => (storageMap.has(k) ? structuredClone(storageMap.get(k)) : def),
        set: (k, v) => {
          storageMap.set(k, structuredClone(v));
          trace.push({ op: 'persist', key: k, value: structuredClone(v) });
        },
      },
    },
    command: {
      send(cmd, echo, opts) {
        trace.push({ op: 'send-command', command: cmd });
        sent.push({ cmd, echo, opts });
        return Promise.resolve();
      },
    },
    output: {
      print(text) {
        trace.push({ op: 'print', text });
        printed.push(text);
      },
    },
    events: {
      on(ev, fn) {
        if (!listeners.has(ev)) listeners.set(ev, new Set());
        listeners.get(ev).add(fn);
      },
      off(ev, fn) {
        listeners.get(ev)?.delete(fn);
      },
    },
  };

  const bridge = {
    request(pkg) {
      gmcpRequests.push(pkg);
      trace.push({ op: 'gmcp-request', package: pkg });
      return bridgeOk;
    },
  };

  return {
    api, trace, printed, sent, gmcpRequests, clock, bridge, storageMap,
    listenerCount: ev => (listeners.get(ev)?.size ?? 0),
    emitOptions(payload) {
      for (const fn of [...(listeners.get('gmcp.char.options') || [])]) fn(structuredClone(payload));
    },
  };
}

const countOp = (env, op) => env.trace.filter(e => e.op === op).length;
const lastPrint = env => env.printed[env.printed.length - 1];

test('auto start sets width 0 with persist BEFORE send-command, saves original and clears timers on own echo', async () => {
  const { createWidthController } = await getMod();
  const env = makeEnv();
  const ctrl = createWidthController({ ...env, profile: undefined });
  ctrl.start();
  assert.equal(countOp(env, 'gmcp-request'), 1);
  assert.equal(env.gmcpRequests[0], 'char.options');
  assert.equal(env.clock.activeCount(), 1, 'read timer armed while pendingRead');

  env.emitOptions({ screen_width: 80 });
  const iPersist = env.trace.findIndex(e => e.op === 'persist');
  const iSend = env.trace.findIndex(e => e.op === 'send-command');
  assert.ok(iPersist !== -1 && iSend > iPersist, `persist must precede send-command: persist=${iPersist}, send=${iSend}`);
  assert.deepEqual(env.trace[iPersist].value, { mode: 'auto', originalWidth: 80 });
  assert.equal(env.sent[0].cmd, 'opcje szerokosc 0');
  assert.equal(env.sent[0].echo, false);
  assert.deepEqual(env.sent[0].opts, { preserveCase: true });
  assert.equal(env.clock.activeCount(), 1, 'only pendingInternal timer remains after auto set command');

  const printBeforeEcho = env.printed.length;
  env.emitOptions({ screen_width: 0 });
  assert.equal(ctrl.getState().pendingInternal, null);
  assert.equal(env.clock.activeCount(), 0, 'set timer cleared on own echo confirmation');
  assert.equal(env.printed.length, printBeforeEcho, 'own echo produces no extra notice');
  ctrl.destroy();
});

test('read timeout retries exactly once then reports width.readFailed with wrap warning and never blind-sets', async () => {
  const eng = await getEng();
  const { createWidthController } = await getMod();
  const env = makeEnv();
  const ctrl = createWidthController({ ...env });
  ctrl.start();
  assert.equal(env.gmcpRequests.length, 1);

  env.clock.advance(1999);
  assert.equal(env.gmcpRequests.length, 1);
  env.clock.advance(1);
  assert.equal(env.gmcpRequests.length, 2, 'first timeout triggers one retry GMCP request');
  assert.equal(env.clock.activeCount(), 1);

  env.clock.advance(2000);
  assert.equal(env.gmcpRequests.length, 2, 'no third GMCP request after second timeout');
  assert.equal(env.clock.activeCount(), 0);
  assert.equal(env.sent.length, 0, 'never sends opcje szerokosc when width unknown');
  const expected = eng.engine.translate('width.readFailed', { cmd: '/arksylab', sub: 'szerokosc' }, 'pl') + ' ' +
    eng.engine.translate('width.wrapWarn', {}, 'pl');
  assert.equal(lastPrint(env), expected);
  ctrl.destroy();
});

test('unavailable GMCP bridge fails safely to readFailed through timers without exceptions', async () => {
  const eng = await getEng();
  const { createWidthController } = await getMod();
  const env = makeEnv({}, { bridgeOk: false });
  const ctrl = createWidthController({ ...env });
  ctrl.start();
  assert.doesNotThrow(() => env.clock.advance(4500));
  assert.equal(env.sent.length, 0);
  const expected = eng.engine.translate('width.readFailed', { cmd: '/arksylab', sub: 'szerokosc' }, 'pl') + ' ' +
    eng.engine.translate('width.wrapWarn', {}, 'pl');
  assert.equal(lastPrint(env), expected);
  ctrl.destroy();
});

test('originalWidth is never overwritten by later 0 and durable persist emitted only on change', async () => {
  const { createWidthController } = await getMod();
  const env = makeEnv({ width: { mode: 'auto', originalWidth: 120 } });
  const ctrl = createWidthController({ ...env });
  ctrl.start();
  env.emitOptions({ screen_width: 0 });
  assert.equal(ctrl.getState().originalWidth, 120);
  assert.equal(countOp(env, 'persist'), 0, 'persist skipped when durable fields unchanged');
  assert.equal(env.sent.length, 0, 'already 0 -> no set command');
  assert.ok(lastPrint(env).includes('120') || lastPrint(env).includes('120'));
  ctrl.destroy();
});

test('manual external width change after baseline emits width.external with wrapWarn and is not reverted; repeat value silent', async () => {
  const { createWidthController } = await getMod();
  const env = makeEnv({ width: { mode: 'auto', originalWidth: 100 } });
  const ctrl = createWidthController({ ...env });
  ctrl.start();
  env.emitOptions({ screen_width: 0 });
  const before = env.printed.length;

  env.emitOptions({ screen_width: 150 });
  assert.equal(ctrl.getState().externalOverride, true);
  assert.equal(ctrl.getState().lastKnownWidth, 150);
  assert.equal(env.printed.length, before + 1);
  assert.ok(lastPrint(env).includes('150'));
  assert.ok(lastPrint(env).includes('Ostrze'), 'wrap warning appended for width 150');

  const printsAfterChange = env.printed.length;
  env.emitOptions({ screen_width: 150 });
  assert.equal(env.printed.length, printsAfterChange, 'unchanged GMCP refresh silent');
  assert.equal(countOp(env, 'send-command'), 0, 'auto never reverts manual change');
  ctrl.destroy();
});

test('reset persists off first, restores original command and clears originalWidth; reset without original sends nothing', async () => {
  const { createWidthController } = await getMod();
  const env = makeEnv({ width: { mode: 'auto', originalWidth: 90 } });
  const ctrl = createWidthController({ ...env });
  ctrl.start();
  env.emitOptions({ screen_width: 0 });
  env.trace.length = 0;

  ctrl.command('reset');
  const iPersist = env.trace.findIndex(e => e.op === 'persist');
  const iSend = env.trace.findIndex(e => e.op === 'send-command');
  assert.ok(iPersist === 0 && iSend > iPersist, `reset persist first, then send-command: ${JSON.stringify(env.trace)}`);
  assert.deepEqual(env.trace[iPersist].value, { mode: 'off', originalWidth: null });
  assert.equal(env.sent[env.sent.length - 1].cmd, 'opcje szerokosc 90');
  assert.ok(lastPrint(env).includes('90'));
  assert.equal(ctrl.getState().mode, 'off');

  const printsBeforeOffChange = env.printed.length;
  env.emitOptions({ screen_width: 40 });
  assert.equal(env.printed.length, printsBeforeOffChange, 'off mode does not nag on manual change');
  ctrl.destroy();

  const env2 = makeEnv({ width: { mode: 'auto', originalWidth: null } });
  const ctrl2 = createWidthController({ ...env2 });
  ctrl2.start();
  env2.trace.length = 0;
  const sentBefore = env2.sent.length;
  ctrl2.command('reset');
  assert.equal(env2.sent.length, sentBefore, 'no restore command when originalWidth null');
  assert.ok(lastPrint(env2).startsWith('Brak zapisanego oryginalu szerokosci.'));
  assert.equal(ctrl2.getState().mode, 'off');
  ctrl2.destroy();
});

test('partial char.options without screen_width, array values and non-integers are ignored', async () => {
  const { createWidthController } = await getMod();
  const env = makeEnv();
  const ctrl = createWidthController({ ...env });
  ctrl.start();
  env.emitOptions({ screen_width: 0 });
  env.trace.length = 0;
  env.emitOptions({ autocorrect: 0 });
  env.emitOptions({ screen_width: [0, 40, 60] });
  env.emitOptions({ screen_width: -5 });
  env.emitOptions({ screen_width: 80.5 });
  assert.deepEqual(env.trace, []);
  ctrl.destroy();
});

test('command status renders width.status with params filled and auto re-enables mode', async () => {
  const eng = await getEng();
  const { createWidthController } = await getMod();
  const env = makeEnv();
  const ctrl = createWidthController({ ...env });
  ctrl.start();
  ctrl.command('status');
  assert.ok(lastPrint(env).startsWith('Szerokosc ekranu - tryb:'));
  assert.ok(!/\{[a-zA-Z]+\}/.test(lastPrint(env)));

  ctrl.command('auto');
  assert.equal(ctrl.getState().mode, 'auto');
  assert.ok(eng.engine);
  ctrl.destroy();
});

test('destroy clears all timers, unsubscribes GMCP listener, ignores late events and is idempotent', async () => {
  const { createWidthController } = await getMod();
  const env = makeEnv();
  const ctrl = createWidthController({ ...env });
  ctrl.start();
  env.emitOptions({ screen_width: 80 });
  assert.equal(env.clock.activeCount() > 0, true);
  assert.equal(env.listenerCount('gmcp.char.options'), 1);

  ctrl.destroy();
  assert.equal(env.clock.activeCount(), 0);
  assert.equal(env.listenerCount('gmcp.char.options'), 0);
  const traceLen = env.trace.length;
  assert.doesNotThrow(() => env.emitOptions({ screen_width: 50 }));
  assert.doesNotThrow(() => env.clock.advance(10000));
  assert.doesNotThrow(() => ctrl.command('auto'));
  assert.doesNotThrow(() => ctrl.destroy());
  assert.equal(env.trace.length, traceLen);
});
