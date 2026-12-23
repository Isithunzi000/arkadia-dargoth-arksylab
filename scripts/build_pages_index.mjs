#!/usr/bin/env node
// Pisze index.json na GitHub Pages w formacie wymaganym przez publish.py/verify.py.
// Pole zip to wersjonowana paczka katalogowa z releases/ repo (jak w arkszept);
// gracz nadal pobiera z Pages i Release stala paczke arksylab.zip.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.resolve(process.argv[2] || path.join(root, 'pages-dist'));
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'plugin.json'), 'utf8'));
const version = manifest.version;
if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error(`invalid semver: ${version}`);
const jsFile = path.join(outDir, 'arksylab.js');
if (!fs.existsSync(jsFile)) throw new Error(`missing Pages bundle: ${jsFile}`);
const zipFile = path.join(outDir, 'arksylab.zip');
if (!fs.existsSync(zipFile)) throw new Error(`missing Pages zip: ${zipFile}`);
const size = fs.statSync(jsFile).size;
const zip = `arksylab_${version.replace(/\./g, '_')}.zip`;
const doc = {
  built: new Date().toISOString(),
  plugins: [{ name: 'arksylab', zip, file: 'arksylab.js', kb: (size / 1024).toFixed(1) }],
};
fs.writeFileSync(path.join(outDir, 'index.json'), JSON.stringify(doc, null, 2) + '\n', 'utf8');
console.log(`index.json OK -> ${path.join(outDir, 'index.json')} (${zip})`);
