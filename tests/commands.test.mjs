import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let stateModP, cmdModP, engP;
const getStateMod = () => (stateModP ??= import('../src/state.ts'));
const getCmd = () => (cmdModP ??= import('../src/commands.ts'));
const getEng = () => (engP ??= import('../src/engine.ts'));

function makeEnv() {
  const store = new Map();
  const charListeners = new Set();
  const printed = [];
  const api = {
    storage: {
      character: {
        get: (k, def) => (store.has(k) ? store.get(k) : def),
        set: (k, v) => { store.set(k, v); },
        remove: k => { store.delete(k); },
      },
    },
    character: {
      onChange(fn) { charListeners.add(fn); return () => charListeners.delete(fn); },
    },
    output: {
      print(line) {
        assert.equal(typeof line, 'string');
        assert.ok(!line.includes('\n'), 'print must be called per single line');
        printed.push(line);
      },
    },
  };
  return { api, store, printed };
}

async function setup(overrides = {}) {
  const eng = await getEng();
  const sm = await getStateMod();
  const cm = await getCmd();
  const env = makeEnv();
  const state = sm.createCharacterState({ api: env.api, deriveKeyFn: () => new Uint8Array(32).fill(1) });
  const openCalls = [];
  const widthCalls = [];
  let colorsChangedCalls = 0;
  let dialectAutoCalls = 0;
  const deps = {
    api: env.api,
    state,
    openColors(scope) { openCalls.push(scope); },
    colorsChanged() { colorsChangedCalls++; },
    onDialectAuto() {
      dialectAutoCalls++;
      state.setDialectRace('gnom');
      return state.setDialectModeAuto();
    },
    widthCommand(action) { widthCalls.push(action); },
    ...overrides,
  };
  return { eng, env, state, deps, cm, openCalls, widthCalls, get colorsChangedCalls() { return colorsChangedCalls; }, get dialectAutoCalls() { return dialectAutoCalls; } };
}

function assertCleanOutput(eng, printed, forbiddenStrings = []) {
  for (const line of printed) {
    assert.ok(!/\{[a-zA-Z]+\}/.test(line), `unfilled placeholder in: ${line}`);
    assert.ok(!line.includes('undefined') && !line.includes('NaN'), `bad literal in: ${line}`);
    for (const bad of forbiddenStrings) assert.ok(!line.includes(bad), `secret leaked: ${bad}`);
  }
}

test('command hook matches only /arksylab word and returns null without touching game', async () => {
  const { deps, cm } = await setup();
  const hook = cm.createArkSylabCommandHook(deps);
  assert.equal(hook('powiedz cos'), undefined);
  assert.equal(hook('/arksylabx status'), undefined);
  assert.equal(hook('/arksz status'), undefined);
  assert.equal(hook('/arksylab status'), null);
  assert.equal(hook('  /ARKSYLAB pomoc '), null);
  assert.equal(hook('/arksylab'), null);
});

test('pass/haslo sets passphrase in character storage, never prints it, pass reset clears it', async () => {
  const s = await setup();
  const { cm, deps, env, state, eng } = s;
  const run = args => cm.runPluginCommand(args, deps);

  run('haslo Tajne-Haslo_987');
  assert.equal(state.hasPassphrase, true);
  assert.equal(env.store.get('passphrase'), 'Tajne-Haslo_987');
  assert.equal(env.printed[env.printed.length - 1], eng.engine.translate('pass.set', {}, 'pl'));

  run('pass drugie haslo zlozone');
  assert.equal(env.store.get('passphrase'), 'drugie haslo zlozone');
  run('pass');
  assert.equal(env.store.get('passphrase'), 'drugie haslo zlozone', 'empty pass argument leaves passphrase unchanged');

  run('haslo reset');
  assert.equal(state.hasPassphrase, false);
  assert.equal(env.printed[env.printed.length - 1], eng.engine.translate('pass.reset', {}, 'pl'));
  run('pass noweHasloPoResecie');
  run('pass reset');
  assert.equal(state.hasPassphrase, false);

  assertCleanOutput(eng, env.printed, ['Tajne-Haslo_987', 'drugie haslo zlozone', 'noweHasloPoResecie']);
});

test('dialect/dialekt auto and 8 GMCP nominatives and unknown dialect error', async () => {
  const s = await setup();
  const { cm, deps, env, state, eng } = s;
  const run = args => cm.runPluginCommand(args, deps);

  run('dialekt elf');
  assert.equal(state.dialectMode, 'manual');
  assert.equal(state.dialectId, 1);
  assert.equal(env.printed[env.printed.length - 1], eng.engine.translate('dialect.set', { dialect: 'elf' }, 'pl'));

  run('dialect gnom');
  assert.equal(state.dialectId, 2);
  assert.equal(env.printed[env.printed.length - 1], eng.engine.translate('dialect.set', { dialect: 'gnom' }, 'pl'));

  const beforeAutoLen = env.printed.length;
  run('dialekt auto');
  assert.equal(s.dialectAutoCalls, 1);
  assert.equal(state.dialectMode, 'auto');
  assert.equal(env.printed.length, beforeAutoLen, 'auto branch delegates messages to dialectAuto controller and prints nothing itself');
  run('dialekt');
  run('dialekt auto');
  assert.equal(s.dialectAutoCalls, 3);
  assert.equal(env.printed.length, beforeAutoLen, 'bare /arksylab dialect command also prints nothing itself');

  run('dialekt smok');
  assert.equal(env.printed[env.printed.length - 1], eng.engine.translate('error.unknownDialect', { valid: deps.validDialectsText || 'auto, czlowiek, elf, polelf, ogr, gnom, krasnolud, halfling, mutant' }, 'pl'));
  assertCleanOutput(eng, env.printed);
});

test('colors/kolory list, picker, set lowercase hex, reset and exact error keys and params', async () => {
  const s = await setup();
  const { cm, deps, env, state, eng, openCalls } = s;
  const run = args => cm.runPluginCommand(args, deps);
  const lastPrint = () => env.printed[env.printed.length - 1];

  run('kolory');
  assert.equal(openCalls[0], undefined);
  assert.equal(lastPrint(), eng.engine.translate('colors.list', { open: '#35c4ff', keyed: '#b48cff' }, 'pl'));
  env.printed.length = 0;

  for (const [arg, expectedScope] of [['otwarte', 'open'], ['open', 'open'], ['haslowe', 'keyed'], ['keyed', 'keyed']]) {
    run(`kolory ${arg}`);
    assert.equal(openCalls[openCalls.length - 1], expectedScope);
  }
  assert.equal(env.printed.length, 0, 'picker action only opens window without printing');

  run('kolory otwarte #A1B2C3');
  assert.equal(state.colors.open, '#a1b2c3');
  assert.equal(lastPrint(), eng.engine.translate('colors.set', { which: 'open', color: '#a1b2c3' }, 'pl'));
  assert.equal(s.colorsChangedCalls, 1);

  run('kolory reset');
  assert.deepEqual(state.colors, { open: '#35c4ff', keyed: '#b48cff' });
  assert.equal(lastPrint(), eng.engine.translate('colors.reset', {}, 'pl'));

  run('kolory zlyzakres');
  assert.equal(lastPrint(), eng.engine.translate('error.unknownColorName', { which: 'zlyzakres', valid: 'open, keyed, otwarte, haslowe, reset' }, 'pl'));

  run('colors open #12');
  assert.equal(lastPrint(), eng.engine.translate('error.badColorHex', { color: '#12' }, 'pl'));
  assert.equal(state.colors.open, '#35c4ff');

  assertCleanOutput(eng, env.printed);
});

test('width/szerokosc delegates status/auto/reset and prints width help block on bad argument', async () => {
  const s = await setup();
  const { cm, deps, env, eng, widthCalls } = s;
  cm.runPluginCommand('szerokosc', deps);
  cm.runPluginCommand('width auto', deps);
  cm.runPluginCommand('szerokosc reset', deps);
  assert.deepEqual(widthCalls, ['status', 'auto', 'reset']);
  assert.equal(env.printed.length, 0, 'width command itself prints through width controller callback');

  cm.runPluginCommand('szerokosc blad', deps);
  const expectedLines = eng.engine.buildWidthHelpBlock(eng.profile, 'pl').split('\n');
  assert.deepEqual(env.printed, expectedLines);
  assertCleanOutput(eng, env.printed);
});

test('status line has all 4 params, delegates width status and pomoc prints buildHelp line by line', async () => {
  const s = await setup();
  const { cm, deps, env, state, eng, widthCalls } = s;
  state.setPassphrase('HasloDoTestuStatusu');
  cm.runPluginCommand('status', deps);
  const expectedStatus = eng.engine.translate('status.line', {
    passState: 'ustawione', dialect: state.dialectName, open: state.colors.open, keyed: state.colors.keyed,
  }, 'pl');
  assert.equal(env.printed[0], expectedStatus);
  assert.deepEqual(widthCalls, ['status']);

  env.printed.length = 0;
  cm.runPluginCommand('pomoc', deps);
  assert.deepEqual(env.printed, eng.engine.buildHelp(eng.profile, 'pl').split('\n'));

  env.printed.length = 0;
  cm.runPluginCommand('help', deps);
  assert.deepEqual(env.printed, eng.engine.buildHelp(eng.profile, 'pl').split('\n'));

  cm.runPluginCommand('nieistniejace', deps);
  cm.runPluginCommand('', deps);
  const lastTwo = env.printed.slice(-2);
  assert.deepEqual(lastTwo, [eng.engine.translate('help.short', {}, 'pl'), eng.engine.translate('help.short', {}, 'pl')]);
  assertCleanOutput(eng, env.printed, ['HasloDoTestuStatusu']);
});

test('dialekt auto command adds zero extra lines on top of controller output and never mentions auto label text', async () => {
  const { createDialectAutoController } = await import('../src/dialectAuto.ts');
  const sm = await getStateMod();
  const cm = await getCmd();
  const s = await setup();
  const env = makeEnv();
  const state = sm.createCharacterState({ api: env.api, deriveKeyFn: () => new Uint8Array(32).fill(1) });
  const timers = new Map();
  let nextT = 1;
  const clock = { setTimeout: (fn, ms) => { const id = nextT++; timers.set(id, fn); return id; }, clearTimeout: id => timers.delete(id) };
  let mirrorRace = 'elf';
  const ctrl = createDialectAutoController({
    api: env.api, state, clock,
    getMirrorRace: () => mirrorRace,
    bridge: { request() { return true; } },
  });
  const deps = { ...s.deps, api: env.api, state: { ...s.deps.state, dialectName: state.dialectName, dialectMode: state.dialectMode }, onDialectAuto: () => ctrl.requestAuto() };
  cm.runPluginCommand('dialekt auto', deps);
  assert.deepEqual(env.printed, [s.eng.engine.translate('dialect.set', { dialect: 'elf' }, 'pl')], 'known mirror prints exactly one dialect.set from controller');

  mirrorRace = undefined;
  env.printed.length = 0;
  cm.runPluginCommand('dialekt auto', deps);
  assert.deepEqual(env.printed, [], 'unknown mirror prints no pending notice from command or controller immediately');
  ctrl.destroy();
  state.dispose();
});
