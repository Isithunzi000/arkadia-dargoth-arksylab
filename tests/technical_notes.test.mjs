import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const NO_CONTENT_MSG = 'Brak treści wiadomości — nic nie wysłano.';
const TARGET_REFUSAL_MSG = 'Nie rozpoznano odbiorcy lub brak treści wiadomości — nic nie wysłano.';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function readNotes() {
  const p = path.join(root, 'docs', 'NOTATKI-TECHNICZNE.md');
  assert.ok(fs.existsSync(p), 'brak docs/NOTATKI-TECHNICZNE.md');
  return fs.readFileSync(p, 'utf8');
}

test('notatki techniczne wskazuja archiwum dokladnie tagu z LIBRARY-PIN.json', () => {
  const n = readNotes();
  const pin = JSON.parse(fs.readFileSync(path.join(root, 'LIBRARY-PIN.json'), 'utf8')).library;
  assert.equal(pin.tag, 'v1.3.0');
  assert.ok(n.includes(pin.tag), 'notatki podaja tag biblioteki z pinu');
  assert.ok(n.includes(pin.commit), 'notatki podaja commit biblioteki z pinu');
  assert.ok(n.includes(pin.tarball), `notatki powinny zawierac adres archiwum ${pin.tarball}`);
  assert.ok(!n.includes('/tags/v1.1.2'), 'notatki nie moga linkowac archiwum v1.1.2 przy pinie v1.2.0');
});

test('notatki techniczne nie opisuja usunietego gagu/learnera ani starego ukladu release i index.json', () => {
  const n = readNotes();
  for (const stale of [
    'gag własnych odpowiedzi',
    'learner',
    '"zip": "arksylab_X_Y_Z.zip"',
    '3 assety w release',
  ]) {
    assert.ok(!n.toLowerCase().includes(stale.toLowerCase()), `nieaktualny fragment w notatkach: ${stale}`);
  }
});

test('notatki techniczne opisuja aktualny kod, paczke arksylab.zip, wymog skryptow katalogu i wynik live 1.0.10', () => {
  const n = readNotes();
  for (const s of [
    'createOdmianaReader', 'registerOdmienPassiveTrigger', 'matchTargetByStem', 'wordsMatch', 'parseSpeechFrame', 'matchAdverbPrefix', 'pickTarget',
    'arksylab.zip', 'parse_zip_name', '58/58', 'sync_release_zip.mjs', 'main/releases/{zip}',
  ]) {
    assert.ok(n.includes(s), 'brak w notatkach technicznych: ' + s);
  }
  assert.ok(n.includes(NO_CONTENT_MSG), 'notatki cytuja komunikat braku tresci');
  assert.ok(n.includes(TARGET_REFUSAL_MSG), 'notatki cytuja komunikat odmowy celu');
});

test('README Dargoth zachowuje aktualna paczke, brak numeru wersji i brak tla odmien', () => {
  const r = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
  const pj = JSON.parse(fs.readFileSync(path.join(root, 'plugin.json'), 'utf8'));
  assert.ok(!r.includes(`Wersja: **${pj.version}**`) && !r.includes(pj.version), 'README nie zawiera numeru wersji');
  assert.ok(r.includes('releases/latest/download/arksylab.zip'), 'README linkuje arksylab.zip');
  assert.ok(!r.includes('releases/latest/download/arksylab-dargoth-'), 'brak linku z wersja w nazwie');
  assert.ok(/wtyczka nigdy nie pyta sama o odmiany/i.test(r) || /nigdy sama nie pyta/i.test(r), 'README potwierdza brak zapytan w tle');
  assert.ok(r.includes('widać w całości'), 'README mowi o widocznosci recznego odmien');
});
