import { test } from 'node:test';
import assert from 'node:assert/strict';

let sendP, engP;
const getSend = () => (sendP ??= import('../src/send.ts'));
const getEng = () => (engP ??= import('../src/engine.ts'));

function makeDeps(over = {}) {
  const sent = [];
  const objects = over.objects || [];
  const deps = {
    api: {
      command: { send(c, echo, opts) { sent.push({ command: c, echo, options: opts }); return Promise.resolve(); } },
      output: { print() {} },
      objects: { getObjectsOnLocation: () => objects },
    },
    hasPassphrase: () => true,
    getKey: () => new Uint8Array(32).fill(7),
    getDialectId: () => 0,
    getOdmianaForms: over.getOdmianaForms || (() => undefined),
  };
  return { deps, sent };
}

test('rdzenie: wielowyrazowy odmieniony opis z pokoju dobierany na zimnym cache bez odmien do serwera (szepnij i powiedz do)', async () => {
  const send = await getSend();
  const objects = [
    { num: 1, desc: 'Andrzej', shortcut: '1' },
    { num: 2, desc: 'wielkouchy cichy elf', shortcut: '2' },
  ];
  const { deps, sent } = makeDeps({ objects });

  const a = send.decideSend('szepnij andrzejowi halo', 'open', deps);
  assert.equal(a.kind, 'game');
  assert.equal(a.recipient, 'andrzejowi');
  assert.equal(a.text, 'halo');

  const b = send.decideSend('szepnij wielkouchemu cichemu elfowi halo swiat', 'open', deps);
  assert.equal(b.kind, 'game');
  assert.equal(b.recipient, 'wielkouchemu cichemu elfowi');
  assert.equal(b.text, 'halo swiat');
  assert.ok(b.command.startsWith('szepnij wielkouchemu cichemu elfowi '));

  const c = send.decideSend('powiedz do wielkouchego cichego elfa halo', 'open', deps);
  assert.equal(c.kind, 'game');
  assert.equal(c.recipient, 'do wielkouchego cichego elfa');
  assert.equal(c.text, 'halo');

  const d = send.decideSend('ppowiedz wesolo do wielkouchego cichego elfa halo', 'open', deps);
  assert.equal(d.kind, 'game');
  assert.equal(d.adverb, 'wesolo');
  assert.equal(d.recipient, 'do wielkouchego cichego elfa');
  assert.equal(d.text, 'halo');

  assert.equal(sent.length, 0, 'decideSend nigdy samo nie wysyla komend do gry');
});

test('rdzenie: zachowuje oryginalna pisownie, wielkosci liter i odstepy w wycinku celu', async () => {
  const send = await getSend();
  const { deps } = makeDeps({ objects: [{ num: 2, desc: 'wielkouchy cichy elf' }] });
  const r = send.decideSend('szepnij Wielkouchemu  cichemu Elfowi   halo swiat', 'open', deps);
  assert.equal(r.kind, 'game');
  assert.equal(r.recipient, 'Wielkouchemu  cichemu Elfowi');
  assert.equal(r.text, 'halo swiat');
});

test('rdzenie: wspolny pierwszy wyraz z roznym drugim rozstrzyga sie po kolejnych pozycjach, a wynik nie zalezy od kolejnosci obiektow', async () => {
  const send = await getSend();
  const base = [
    { num: 1, desc: 'stary karczmarz' },
    { num: 2, desc: 'stary zbrojmistrz' },
    { num: 3, desc: 'mieszkaniec' },
  ];
  const permutations = [
    [0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0],
  ];
  for (const perm of permutations) {
    const objects = perm.map(i => base[i]);
    const { deps } = makeDeps({ objects });
    const r = send.decideSend('szepnij staremu karczmarzowi halo', 'open', deps);
    assert.equal(r.kind, 'game');
    assert.equal(r.recipient, 'staremu karczmarzowi');
    assert.equal(r.text, 'halo');
  }
});

test('rdzenie: identyczne lub podobne opisy wielu postaci daja ten sam podzial, a wybor konkretnej istoty idzie przez ob_ lub @skrot', async () => {
  const send = await getSend();
  const objects = [
    { num: 11, desc: 'szary karczmarz', shortcut: '1' },
    { num: 12, desc: 'szary karczmarz', shortcut: '2' },
  ];
  const { deps } = makeDeps({ objects });
  const r2 = send.decideSend('szepnij szaremu karczmarzowi halo', 'open', deps);
  assert.equal(r2.kind, 'game');
  assert.equal(r2.recipient, 'szaremu karczmarzowi');
  assert.equal(r2.text, 'halo');

  const explicitOb = send.decideSend('szepnij ob_12 szaremu karczmarzowi halo', 'open', deps);
  assert.equal(explicitOb.recipient, 'ob_12');
  assert.equal(explicitOb.text, 'szaremu karczmarzowi halo');

  const explicitAt = send.decideSend('szepnij @2 szaremu karczmarzowi halo', 'open', deps);
  assert.equal(explicitAt.recipient, 'ob_12');
  assert.equal(explicitAt.text, 'szaremu karczmarzowi halo');
});

test('rdzenie: dluzsze N wygrywa tylko gdy po celu zostaje tresc, wyrazy funkcyjne (w, z, na) moga pasowac doslownie', async () => {
  const send = await getSend();
  const objects = [
    { num: 1, desc: 'cichy elf' },
    { num: 2, desc: 'cichy elf z lasu' },
  ];
  const { deps } = makeDeps({ objects });

  const longOne = send.decideSend('szepnij cichemu elfowi z lasu halo', 'open', deps);
  assert.equal(longOne.kind, 'game');
  assert.equal(longOne.recipient, 'cichemu elfowi z lasu');
  assert.equal(longOne.text, 'halo');

  const shortMsg = send.decideSend('szepnij cichemu elfowi halo', 'open', deps);
  assert.equal(shortMsg.kind, 'game');
  assert.equal(shortMsg.recipient, 'cichemu elfowi');
  assert.equal(shortMsg.text, 'halo');

  const shortForm = send.decideSend('szepnij krotki napis na scianie tresc', 'open', makeDeps({ objects: [{ num: 3, desc: 'krotki napis na scianie' }] }).deps);
  assert.equal(shortForm.kind, 'game');
  assert.equal(shortForm.recipient, 'krotki napis na scianie');
  assert.equal(shortForm.text, 'tresc');
});

test('rdzenie: brak tresci po celu daje odmowe, separator w celu daje TARGET_REFUSAL bez wysylki i bez klucza', async () => {
  const send = await getSend();
  let keyCalls = 0;
  const { deps, sent } = makeDeps({ objects: [{ num: 1, desc: 'wielkouchy cichy elf' }] });
  deps.getKey = () => { keyCalls++; return new Uint8Array(32).fill(1); };

  for (const args of [
    'szepnij wielkouchy cichy elf',
    'powiedz do wielkouchy cichy elf',
    'szepnij wielkouchemu',
  ]) {
    const d = send.decideSend(args, 'open', deps);
    assert.equal(d.kind, 'refuse', args);
    assert.equal(d.message, 'Nie rozpoznano odbiorcy lub brak treści wiadomości — nic nie wysłano.');
  }

  const sep = send.decideSend('szepnij wielkouchemu;cichemu elfowi halo', 'open', deps);
  assert.equal(sep.kind, 'refuse');
  assert.equal(sep.message, 'Nie rozpoznano odbiorcy lub brak treści wiadomości — nic nie wysłano.');
  assert.equal(sent.length, 0);
  assert.equal(keyCalls, 0);
});

test('rdzenie: brak trafienia w opisach uzywa fallbacku jednego slowa (np. slowo kluczowe spoza desc) i nie pyta odmien', async () => {
  const send = await getSend();
  const { deps, sent } = makeDeps({ objects: [{ num: 5, desc: 'gruby mezczyzna w fartuchu' }] });
  const d = send.decideSend('szepnij karczmarzowi halo swiat', 'open', deps);
  assert.equal(d.kind, 'game');
  assert.equal(d.recipient, 'karczmarzowi');
  assert.equal(d.text, 'halo swiat');
  assert.equal(sent.length, 0);

  // Nośniki bez odbiorcy nie uzywaja dopasowania rdzeni
  const k = send.decideSend('krzyknij wielkouchemu cichemu elfowi halo', 'open', deps);
  assert.equal(k.kind, 'game');
  assert.equal(k.recipient, null);
  assert.equal(k.text, 'wielkouchemu cichemu elfowi halo');
});

test('rdzenie: pula z cache ma priorytet przed dopasowaniem po rdzeniach (istniejace zachowanie fraz z RAM)', async () => {
  const send = await getSend();
  const { deps } = makeDeps({ objects: [{ num: 7, desc: 'szary karczmarz' }] });
  const cachedForms = { cases: { Celownik: 'szaremu karczmarzowi' }, keywords: ['barman'] };
  deps.getOdmianaForms = () => cachedForms;
  const d = send.decideSend('szepnij szaremu karczmarzowi halo', 'open', deps);
  assert.equal(d.kind, 'game');
  assert.equal(d.recipient, 'szaremu karczmarzowi');
  assert.equal(d.text, 'halo');
});
