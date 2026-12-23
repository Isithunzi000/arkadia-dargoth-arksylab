import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let engP, modP;
const getEng = () => (engP ??= import('../src/engine.ts'));
const getPlugin = () => (modP ??= import('../index.ts'));

function makeBufferLine(text) {
  return {
    text,
    length: text.length,
    replace(range, replacement) {
      this.text = this.text.slice(0, range[0]) + replacement + this.text.slice(range[1]);
      this.length = this.text.length;
      return this;
    },
    insert(index, insertText) {
      this.text = this.text.slice(0, index) + insertText + this.text.slice(index);
      this.length = this.text.length;
      return this;
    },
  };
}

function makeRichApi() {
  const storeByChar = new Map([['postaćA', new Map()], ['postaćB', new Map()]]);
  let activeChar = 'postaćA';
  const charListeners = new Set();
  const eventListeners = new Map();
  const hooks = new Map();
  const triggers = new Set();
  const popups = [];
  const menus = new Set();
  let nextId = 1;

  const transport = [];
  const printed = [];
  const sentGmcp = [];
  const popupOpenCalls = { count: 0 };

  const api = {
    storage: {
      character: {
        get(key, def) {
          const m = storeByChar.get(activeChar);
          return m && m.has(key) ? m.get(key) : def;
        },
        set(key, val) { storeByChar.get(activeChar).set(key, structuredClone(val)); },
        remove(key) { storeByChar.get(activeChar).delete(key); },
      },
    },
    character: {
      getName: () => activeChar,
      onChange(fn) { charListeners.add(fn); return () => charListeners.delete(fn); },
    },
    commandHooks: {
      register(cb, priority = 0) {
        const id = `hk${nextId++}`;
        hooks.set(id, { cb, priority });
        return id;
      },
      unregister(id) { return hooks.delete(id); },
    },
    triggers: {
      register(pattern, cb, tag) {
        const t = { id: `tr${nextId++}`, pattern, cb, tag };
        triggers.add(t);
        return t;
      },
      removeByTag(tag) {
        for (const t of [...triggers]) if (t.tag === tag) triggers.delete(t);
      },
    },
    events: {
      on(ev, fn, opts) {
        if (!eventListeners.has(ev)) eventListeners.set(ev, new Set());
        const set = eventListeners.get(ev);
        set.add(fn);
        if (opts?.signal) {
          opts.signal.addEventListener('abort', () => set.delete(fn), { once: true });
        }
      },
      off(ev, fn) { eventListeners.get(ev)?.delete(fn); },
    },
    command: {
      send(command, echo, options) {
        runPipeline(command, echo, options);
        return Promise.resolve();
      },
    },
    output: { print(t) { printed.push(String(t)); } },
    colors: { fromHex: h => ({ foreground: { space: 'hex', color: h } }) },
    objects: {
      getObjectsOnLocation: () => [{ num: 201, desc: 'szary dziarski czlowiek', shortcut: '1' }],
    },
    gmcp: { get: () => ({ char: { info: { race: 'gnom' } } }) },
    ui: {
      registerPersistentPopup(cfg) {
        const p = {
          cfg,
          openFlag: false,
          get isOpen() { return this.openFlag; },
          open() { popupOpenCalls.count++; this.openFlag = true; return Promise.resolve(); },
          close() { this.openFlag = false; return Promise.resolve(); },
        };
        popups.push(p);
        return Promise.resolve(p);
      },
      addPopupMenuEntry(label, onSelect) {
        const m = { label, onSelect, removed: false };
        menus.add(m);
        return { remove() { m.removed = true; menus.delete(m); } };
      },
    },
  };

  function runPipeline(command, echo, options) {
    const ordered = [...hooks.values()].sort((a, b) => b.priority - a.priority);
    for (const h of ordered) {
      const r = h.cb(command, echo, options);
      if (r === null) return { sent: false };
    }
    transport.push(command);
    return { sent: true };
  }

  return {
    api, transport, printed, sentGmcp, popupOpenCalls, storeByChar, popups, menus,
    setCharStore(charName, obj) { storeByChar.set(charName, new Map(Object.entries(obj))); },
    userType(cmd) { return runPipeline(cmd, true, undefined); },
    switchChar(name) {
      if (!storeByChar.has(name)) storeByChar.set(name, new Map());
      activeChar = name;
      for (const fn of [...charListeners]) fn(name);
    },
    emitEvent(ev, payload) { for (const fn of [...(eventListeners.get(ev) || [])]) fn(payload); },
    fireLine(text, type = 'say') {
      const line = makeBufferLine(text);
      let gagged = false;
      for (const t of [...triggers]) {
        if (t.pattern instanceof RegExp && t.pattern.test(text)) {
          const r = t.cb(line, [], type);
          if (r === null) gagged = true;
        }
      }
      return { gagged, text: line.text };
    },
    counts() {
      let evCount = 0;
      for (const s of eventListeners.values()) evCount += s.size;
      return {
        triggers: triggers.size,
        hooks: hooks.size,
        eventListeners: evCount,
        charListeners: charListeners.size,
        menus: menus.size,
      };
    },
  };
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

test('full plugin init registers all subsystems, is idempotent on repeated init and cleans to zero on destroy', async () => {
  const mod = await getPlugin();
  const m = makeRichApi();
  globalThis.client = { sendGmcp(pkg) { m.sentGmcp.push(pkg); } };
  try {
    assert.deepEqual(m.counts(), { triggers: 0, hooks: 0, eventListeners: 0, charListeners: 0, menus: 0 });

    const info1 = await mod.init(m.api);
    assert.equal(info1.name, 'ArkSylab');
    assert.equal(info1.version, '1.0.8');
    assert.equal(mod.PLUGIN_VERSION, '1.0.8');
    assert.equal(mod.stableId, 'arksylab');
    const c1 = m.counts();
    assert.ok(c1.triggers >= 2, `speech + odmien triggers registered: ${JSON.stringify(c1)}`);
    assert.equal(c1.hooks, 2, 'as/ash hook and /arksylab hook registered');
    assert.ok(c1.eventListeners >= 2, 'GMCP/event listeners registered');
    assert.ok(c1.charListeners >= 1);
    assert.equal(c1.menus, 1);
    assert.equal(m.popupOpenCalls.count, 0, 'popup never opened automatically in init');
    assert.ok(m.sentGmcp.includes('char.options'), 'width auto requested char.options through bridge');

    await mod.init(m.api);
    const c2 = m.counts();
    assert.deepEqual(c2, c1, `repeated init on same module must not leak resources: ${JSON.stringify({c1, c2})}`);

    await mod.destroy();
    await mod.destroy();
    assert.deepEqual(m.counts(), { triggers: 0, hooks: 0, eventListeners: 0, charListeners: 0, menus: 0 });
    await sleep(50);
  } finally {
    try { await mod.destroy(); } catch { /* ignore */ }
    delete globalThis.client;
  }
});

test('end-to-end through plugin hooks and triggers: passphrase, open/keyed sends, speech decode, commands, switch and reload', async () => {
  const eng = await getEng();
  const mod = await getPlugin();
  const m = makeRichApi();
  globalThis.client = { sendGmcp() {} };
  try {
    await mod.init(m.api);

    // Set passphrase via command hook; never reaches game transport
    const t0 = m.transport.length;
    assert.deepEqual(m.userType('/arksylab haslo KluczTestowy42'), { sent: false });
    assert.equal(m.transport.length, t0);
    assert.equal(m.storeByChar.get('postaćA').get('passphrase'), 'KluczTestowy42');
    assert.ok(!m.printed.some(p => p.includes('KluczTestowy42')));

    // Open send
    m.userType('as powiedz żółć świadomie');
    const openSent = m.transport[m.transport.length - 1];
    assert.ok(openSent.startsWith('powiedz '), openSent.slice(0, 30));
    assert.ok(!openSent.startsWith('as '));
    const openWire = openSent.slice('powiedz '.length);

    // Keyed send decodes with passphrase-derived key (test via receive line)
    m.userType('ash powiedz kluczowa tresc');
    const keyedSent = m.transport[m.transport.length - 1];
    assert.ok(keyedSent.startsWith('powiedz '), 'ash powiedz builds game command powiedz <wire>');

    // Incoming open line via speech trigger ignores CSS type 'other'
    const inLine = `Postac mowi: ${openWire}`;
    const rOpen = m.fireLine(inLine, 'other');
    assert.equal(rOpen.gagged, false);
    assert.ok(rOpen.text.startsWith('Postac mowi: w ArkSylab dialekt ') && rOpen.text.endsWith(': żółć świadomie'), rOpen.text);

    // Background silent odmien lines are hidden, manual ones pass when idle
    m.emitEvent('gmcp.objects.data', {});
    m.emitEvent('gmcp.room.info', {});
    // Trigger a background odmien by using target command
    m.userType('as szepnij karczmarzowi test');
    // Find background odmien command sent to game transport or via command.send
    const bgOdmien = m.transport.filter(x => x.startsWith('odmien '));
    assert.ok(bgOdmien.length >= 1, 'background odmien sent for room description on target use');

    // Non-matching line untouched and not gagged
    const plain = m.fireLine('Zwykla linia gry o niczym.', 'other');
    assert.deepEqual(plain, { gagged: false, text: 'Zwykla linia gry o niczym.' });

    // Status and help via /arksylab
    m.userType('/arksylab status');
    m.userType('/arksylab pomoc');
    assert.ok(m.printed.some(p => p.startsWith('Haslo:')));
    assert.ok(m.printed.some(p => p.includes('Wysylka:')));
    assert.ok(m.printed.every(p => !/\{[a-zA-Z]+\}/.test(p)));

    // Character switch: character B has its own passphrase in storage
    m.setCharStore('postaćB', { passphrase: 'HasloPostaciB99', colors: { open: '#111122', keyed: '#223344' } });
    m.switchChar('postaćB');
    m.printed.length = 0;
    m.userType('/arksylab status');
    assert.ok(m.printed.some(p => p.includes('ustawione') && p.includes('#111122')), `status after switch: ${JSON.stringify(m.printed)}`);
    m.printed.length = 0;
    m.userType('/arksylab haslo');
    assert.ok(!m.printed.join(' ').includes('HasloPostaciB99'));

    // Clean destroy + re-init cycle
    const beforeDestroyCounts = m.counts();
    await mod.destroy();
    assert.deepEqual(m.counts(), { triggers: 0, hooks: 0, eventListeners: 0, charListeners: 0, menus: 0 });

    await mod.init(m.api);
    assert.deepEqual(m.counts(), beforeDestroyCounts, 're-init after destroy restores same resource counts');
    m.userType('as powiedz po reloadzie');
    const afterReload = m.transport[m.transport.length - 1];
    assert.ok(afterReload.startsWith('powiedz '), 'hook active once after reload');
    await mod.destroy();
    assert.deepEqual(m.counts(), { triggers: 0, hooks: 0, eventListeners: 0, charListeners: 0, menus: 0 });
    void eng;
  } finally {
    try { await mod.destroy(); } catch { /* ignore */ }
    delete globalThis.client;
  }
});

test('background odmien lines are hidden in integrated plugin while manual odmien lines stay visible', async () => {
  const mod = await getPlugin();
  const m = makeRichApi();
  globalThis.client = { sendGmcp() {} };
  try {
    await mod.init(m.api);
    m.emitEvent('gmcp.objects.data', {});
    assert.ok(m.transport.some(x => x.startsWith('odmien ')), 'background odmien was queued and sent for room description');

    const bgHeader = m.fireLine('Szary dziarski czlowiek odmienia sie nastepujaco:');
    assert.equal(bgHeader.gagged, true, 'own background header hidden');
    const vals = [
      ['Mianownik', 'szary dziarski czlowiek'], ['Dopelniacz', 'szarego dziarskiego czlowieka'],
      ['Celownik', 'szaremu dziarskiemu czlowiekowi'], ['Biernik', 'szarego dziarskiego czlowieka'],
      ['Narzednik', 'szarym dziarskim czlowiekiem'], ['Miejscownik', 'szarym dziarskim czlowieku'],
    ];
    vals.forEach(([cn, val], i) => {
      const punct = i < 5 ? ',' : '.';
      assert.equal(m.fireLine(`  ${cn}: ${val}${punct}`).gagged, true, `own ${cn} hidden`);
    });
    assert.equal(m.fireLine('Rozpoznawane nazwy: karczmarz i mezczyzna.').gagged, true);

    // Now learner idle -> manual block fully visible
    const manualHeader = m.fireLine('Zamkniety plecak odmienia sie nastepujaco:');
    assert.equal(manualHeader.gagged, false);
    assert.equal(manualHeader.text, 'Zamkniety plecak odmienia sie nastepujaco:');
    const manualCase = m.fireLine('  Mianownik: zamkniety plecak,');
    assert.equal(manualCase.gagged, false);
    await mod.destroy();
  } finally {
    try { await mod.destroy(); } catch { /* ignore */ }
    delete globalThis.client;
  }
});

test('room prefetch skips self object using GMCP char.info object_num and queries lowercase NPC descriptions', async () => {
  const mod = await getPlugin();
  const m = makeRichApi();
  globalThis.client = { sendGmcp() {} };
  m.api.objects.getObjectsOnLocation = () => [
    { num: 9001, desc: 'WielkaPostac', shortcut: '@' },
    { num: 202, desc: 'Brodaty Bystrooki Mezczyzna', shortcut: '2' },
  ];
  m.api.gmcp.get = () => ({ char: { info: { race: 'gnom', object_num: 9001 } } });
  try {
    await mod.init(m.api);
    m.emitEvent('gmcp.objects.data', {});
    const odm = m.transport.filter(x => x.startsWith('odmien '));
    assert.ok(!odm.some(x => x.toLowerCase().startsWith('odmien wielkapostac')), `self must be skipped in prefetch, got: ${JSON.stringify(odm)}`);
    assert.ok(odm.includes('odmien brodaty bystrooki mezczyzna'), `NPC query sent lowercase, got: ${JSON.stringify(odm)}`);
    await mod.destroy();
  } finally {
    try { await mod.destroy(); } catch { /* ignore */ }
    delete globalThis.client;
  }
});

test('echo on/off przez pelny init pluginu: surowa linia przed odkodowana przy on, jedna linia przy off', async () => {
  const mod = await getPlugin();
  const eng = await getEng();
  const m = makeRichApi();
  globalThis.client = { sendGmcp(pkg) { m.sentGmcp.push(pkg); } };
  try {
    await mod.init(m.api);
    m.userType('as powiedz proba echa');
    const sent = m.transport[m.transport.length - 1].trim();
    const wire = sent.slice(sent.indexOf(' ') + 1);
    const dec = eng.codec.decodePayload(wire, {});
    assert.ok(dec && dec.text === 'proba echa');

    m.userType('/arksylab echo');
    assert.ok(m.printed.some((t) => t.includes('off')));

    m.userType('/arksylab echo on');
    assert.equal(m.printed.at(-1).includes('on'), true);
    const rawLine = `Mowisz: ${wire}`;
    const onRes = m.fireLine(rawLine, 'comm');
    assert.equal(onRes.gagged, false);
    assert.ok(onRes.text.startsWith(rawLine + '\nMowisz: w ArkSylab dialekt '), 'surowa linia potem odkodowana: ' + JSON.stringify(onRes.text));
    assert.ok(onRes.text.endsWith(': proba echa'), 'marker z nazwa dialektu: ' + onRes.text);

    m.userType('/arksylab echo off');
    const offRes = m.fireLine(rawLine, 'comm');
    assert.equal(offRes.text.includes('\n'), false, 'przy off brak dodatkowej linii');
    assert.ok(offRes.text.endsWith(': proba echa'));

    m.switchChar('postaćB');
    const bRes = m.fireLine(rawLine, 'comm');
    assert.equal(bRes.text.includes('\n'), false, 'echo jest per postać — B ma domyslne off');
  } finally {
    await mod.destroy();
  }
});
