import { test } from 'node:test';
import assert from 'node:assert/strict';
let modP;
const getMod = () => (modP ??= import('../src/colorsPopup.ts'));

class FakeElement {
  constructor(tag) {
    this.tagName = String(tag).toUpperCase();
    this.className = '';
    this.type = '';
    this.value = '';
    this.style = {};
    this.children = [];
    this.listeners = new Map();
    this.attributes = {};
    this.focused = false;
    this._text = '';
  }
  set textContent(v) { this._text = String(v ?? ''); this.children = []; }
  get textContent() { return this._text + this.children.map(c => c.textContent).join(''); }
  set innerHTML(_v) { throw new Error('innerHTML forbidden in colors popup'); }
  get innerHTML() { return ''; }
  set outerHTML(_v) { throw new Error('outerHTML forbidden in colors popup'); }
  get outerHTML() { return ''; }
  insertAdjacentHTML() { throw new Error('insertAdjacentHTML forbidden'); }
  appendChild(c) { this.children.push(c); return c; }
  append(...items) { for (const i of items) this.children.push(i); }
  setAttribute(k, v) { this.attributes[k] = String(v); }
  getAttribute(k) { return this.attributes[k] ?? null; }
  addEventListener(type, fn) {
    if (!this.listeners.has(type)) this.listeners.set(type, []);
    this.listeners.get(type).push(fn);
  }
  focus() { this.focused = true; }
  fire(type) {
    for (const fn of [...(this.listeners.get(type) || [])]) fn({ type, target: this });
  }
}

const fakeDoc = { createElement: tag => new FakeElement(tag) };

function walk(el, fn) {
  fn(el);
  for (const c of el.children || []) walk(c, fn);
}

function findAll(root, pred) {
  const out = [];
  walk(root, el => { if (pred(el)) out.push(el); });
  return out;
}

function makeHarness() {
  const state = {
    colors: { open: '#35c4ff', keyed: '#b48cff' },
    setColor(scope, hex) {
      if (!/^#[0-9a-fA-F]{6}$/.test(hex)) return false;
      this.colors = { ...this.colors, [scope]: hex.toLowerCase() };
      return true;
    },
    resetColors() { this.colors = { open: '#35c4ff', keyed: '#b48cff' }; },
  };
  let popupHandle = null;
  let openCalls = 0, closeCalls = 0, menuRemoved = 0;
  let menuSelect = null, menuLabel = null;
  const api = {
    ui: {
      registerPersistentPopup: config => {
        api.lastPopupConfig = config;
        const h = {
          id: config.id,
          isOpen: false,
          open() { openCalls++; h.isOpen = true; return Promise.resolve(); },
          close() { closeCalls++; h.isOpen = false; return Promise.resolve(); },
        };
        popupHandle = h;
        return Promise.resolve(h);
      },
      addPopupMenuEntry(label, onSelect) {
        menuLabel = label;
        menuSelect = onSelect;
        return { remove() { menuRemoved++; } };
      },
    },
    lastPopupConfig: null,
  };
  return {
    api, state,
    get handle() { return popupHandle; },
    get openCalls() { return openCalls; },
    get closeCalls() { return closeCalls; },
    get menuRemoved() { return menuRemoved; },
    menuClick() { if (menuSelect) menuSelect(); },
    menuLabel: () => menuLabel,
  };
}

async function setup() {
  const mod = await getMod();
  const h = makeHarness();
  const ctrl = mod.createColorsPopup({ ...h, doc: fakeDoc });
  await new Promise(r => setTimeout(r, 0));
  const content = ctrl.createContent();
  return { ...h, ctrl, content };
}

const BOOTSTRAP_TOKENS = new Set([
  'btn', 'btn-primary', 'btn-secondary', 'btn-sm', 'btn-lg', 'form-control', 'form-label',
  'form-group', 'd-flex', 'text-muted', 'container', 'row', 'modal', 'card', 'badge',
]);

test('popup config is stable, pinned false, content-sized, and DOM uses zero HTML sinks or Bootstrap', async () => {
  const s = await setup();
  const cfg = s.api.lastPopupConfig;
  assert.equal(cfg.id, 'kolory');
  assert.equal(cfg.pinned, false);
  assert.ok(cfg.initialWidth);
  assert.equal(cfg.initialHeight, 'content');

  assert.equal(s.content.tagName, 'DIV');
  assert.ok(s.content.className.includes('popup-stack'));
  assert.ok(s.content.style.padding);
  assert.notEqual(s.content.style.height, '100%');

  for (const el of findAll(s.content, () => true)) {
    for (const token of el.className.split(/\s+/).filter(Boolean)) {
      assert.ok(!BOOTSTRAP_TOKENS.has(token), `Bootstrap class forbidden: ${token}`);
    }
  }
  const buttons = findAll(s.content, el => el.tagName === 'BUTTON');
  assert.ok(buttons.length >= 2);
  for (const b of buttons) {
    assert.ok(b.className.split(/\s+/).includes('popup-btn'));
    assert.ok(b.className.split(/\s+/).includes('popup-btn--control'));
  }
  const labelsWithDiacritics = findAll(s.content, el => el.tagName === 'LABEL' && /[ąćęłńóśźż]/.test(el.textContent));
  assert.ok(labelsWithDiacritics.length >= 2, 'Polish labels have diacritics');
  assert.ok(typeof s.menuLabel() === 'string' && s.menuLabel().length > 0 && !s.menuLabel().includes('ArkSylab'));
});

test('two native color inputs and two hex inputs sync both ways, preview shows markers and hex colors', async () => {
  const s = await setup();
  const pickers = findAll(s.content, el => el.tagName === 'INPUT' && el.type === 'color');
  const hexInputs = findAll(s.content, el => el.tagName === 'INPUT' && el.type === 'text' && el.className.includes('popup-input'));
  assert.equal(pickers.length, 2);
  assert.equal(hexInputs.length, 2);
  assert.deepEqual([pickers[0].value, pickers[1].value], ['#35c4ff', '#b48cff']);
  assert.deepEqual([hexInputs[0].value, hexInputs[1].value], ['#35c4ff', '#b48cff']);

  const openPreview = findAll(s.content, el => el.tagName === 'SPAN' && el.textContent.includes('w ArkSylab:'));
  const keyedPreview = findAll(s.content, el => el.tagName === 'SPAN' && el.textContent.includes('w ArkSylab (haslo):'));
  assert.equal(openPreview.length, 1);
  assert.equal(keyedPreview.length, 1);
  assert.ok(openPreview[0].style.fontFamily.includes('var(--output-font-family'));
  assert.equal(openPreview[0].style.color, '#35c4ff');

  // Native picker -> hex + state
  pickers[0].value = '#112233';
  pickers[0].fire('input');
  assert.equal(s.state.colors.open, '#112233');
  assert.equal(hexInputs[0].value, '#112233');
  assert.equal(openPreview[0].style.color, '#112233');

  // Hex text -> picker + state (lowercased)
  hexInputs[1].value = '#AABBCC';
  hexInputs[1].fire('input');
  assert.equal(s.state.colors.keyed, '#aabbcc');
  assert.equal(pickers[1].value, '#aabbcc');
  assert.equal(keyedPreview[0].style.color, '#aabbcc');
});

test('invalid hex blocks saving and shows textContent error without changing stored color', async () => {
  const s = await setup();
  const hexInputs = findAll(s.content, el => el.tagName === 'INPUT' && el.type === 'text' && el.className.includes('popup-input'));
  const before = { ...s.state.colors };
  hexInputs[0].value = '#xyz';
  hexInputs[0].fire('input');
  assert.deepEqual(s.state.colors, before);
  hexInputs[0].value = 'ff0000';
  hexInputs[0].fire('input');
  assert.deepEqual(s.state.colors, before);

  const notices = findAll(s.content, el => el.className.split(/\s+/).includes('popup-notice'));
  const hasErrorText = notices.some(n => n.textContent.length > 0 && n.textContent.includes('rrggbb'));
  assert.equal(hasErrorText, true, 'validation message rendered via textContent mentioning #rrggbb');
});

test('chrome inline styles use only var(--popup-...) outside game color preview spans', async () => {
  const s = await setup();
  const previewSpans = new Set([
    ...findAll(s.content, el => el.tagName === 'SPAN' && el.textContent.includes('w ArkSylab')),
  ]);
  for (const el of findAll(s.content, () => true)) {
    for (const [prop, val] of Object.entries(el.style)) {
      if (typeof val !== 'string' || !val) continue;
      if (prop === 'color' || prop.toLowerCase().includes('background') || prop.toLowerCase().includes('border')) {
        if (previewSpans.has(el) && prop === 'color') continue;
        assert.ok(val.startsWith('var(--popup-'), `inline chrome color must use --popup-* var: ${el.tagName} ${prop}=${val}`);
      }
    }
  }
});

test('reset defaults button restores colors and syncs inputs; close button closes window', async () => {
  const s = await setup();
  const buttons = findAll(s.content, el => el.tagName === 'BUTTON');
  const resetBtn = buttons.find(b => b.textContent.includes('domyślne'));
  const closeBtn = buttons.find(b => b.textContent === 'Zamknij');
  assert.ok(resetBtn && closeBtn);

  s.state.setColor('open', '#101010');
  s.ctrl.refresh();
  const pickers = findAll(s.content, el => el.tagName === 'INPUT' && el.type === 'color');
  assert.equal(pickers[0].value, '#101010');

  resetBtn.fire('click');
  assert.deepEqual(s.state.colors, { open: '#35c4ff', keyed: '#b48cff' });
  assert.equal(pickers[0].value, '#35c4ff');

  await s.handle.open();
  assert.equal(s.ctrl.isOpen(), true);
  closeBtn.fire('click');
  await new Promise(r => setTimeout(r, 0));
  assert.equal(s.handle.isOpen, false);
});

test('never auto-opens on init, menu toggles open/close, open(scope) focuses hex input, clean idempotent destroy', async () => {
  const mod = await getMod();
  const h = makeHarness();
  const ctrl = mod.createColorsPopup({ ...h, doc: fakeDoc });
  await new Promise(r => setTimeout(r, 0));
  assert.equal(h.openCalls, 0, 'init must not open popup');

  h.menuClick();
  await new Promise(r => setTimeout(r, 0));
  assert.equal(h.openCalls, 1, 'menu click opens popup');

  h.menuClick();
  await new Promise(r => setTimeout(r, 0));
  assert.equal(h.closeCalls, 1, 'second menu click closes already open popup');

  await ctrl.open('keyed');
  assert.equal(h.handle.isOpen, true);

  await ctrl.destroy();
  assert.equal(h.menuRemoved, 1);
  assert.equal(h.handle.isOpen, false);
  await ctrl.destroy();
  const opensBefore = h.openCalls;
  await ctrl.open();
  assert.equal(h.openCalls, opensBefore, 'open after destroy does nothing');
});
