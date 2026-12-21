import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LOCALES_DIR = path.resolve(__dirname, '../src/locales');
const REVIEW_DIR = path.join(LOCALES_DIR, '_review');
const TARGET_LANGS = ['te', 'hi'];

function shaShort(text) {
  return crypto.createHash('sha256').update(String(text), 'utf8').digest('hex').slice(0, 12);
}

function parseCsv(text) {
  const clean = text.replace(/^\uFEFF/, '');
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"' && clean[i + 1] === '"') {
        field += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r') {
      continue;
    } else if (ch === '\n') {
      row.push(field);
      if (row.some((cell) => cell !== '')) rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (field !== '' || row.length > 0) {
    row.push(field);
    if (row.some((cell) => cell !== '')) rows.push(row);
  }
  return rows;
}

function setNested(obj, dotKey, value) {
  const parts = dotKey.split('.');
  let cur = obj;
  for (let i = 0; i < parts.length - 1; i += 1) {
    const p = parts[i];
    if (!cur[p] || typeof cur[p] !== 'object') cur[p] = {};
    cur = cur[p];
  }
  cur[parts[parts.length - 1]] = value;
}

function getNested(obj, dotKey) {
  const parts = dotKey.split('.');
  let cur = obj;
  for (const p of parts) {
    if (!cur || typeof cur !== 'object') return undefined;
    cur = cur[p];
  }
  return cur;
}

function main() {
  const manifestPath = path.join(LOCALES_DIR, '_manifest.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  let applied = 0;

  for (const lang of TARGET_LANGS) {
    const csvPath = path.join(REVIEW_DIR, `review-${lang}.csv`);
    if (!fs.existsSync(csvPath)) continue;

    const rows = parseCsv(fs.readFileSync(csvPath, 'utf8'));
    if (rows.length < 2) continue;

    const header = rows[0];
    const idx = Object.fromEntries(header.map((h, i) => [h.trim(), i]));
    const cache = new Map();

    const loadNs = (ns) => {
      if (!cache.has(ns)) {
        const p = path.join(LOCALES_DIR, lang, `${ns}.json`);
        cache.set(ns, { p, data: JSON.parse(fs.readFileSync(p, 'utf8')) });
      }
      return cache.get(ns);
    };

    for (let r = 1; r < rows.length; r += 1) {
      const cells = rows[r];
      const key = cells[idx.key];
      const ns = cells[idx.namespace];
      const edit = (cells[idx.reviewer_edit] || '').trim();
      if (!key || !ns || !edit) continue;

      const nsFile = loadNs(ns);
      setNested(nsFile.data, key, edit.normalize('NFC'));

      const enFile = JSON.parse(fs.readFileSync(path.join(LOCALES_DIR, 'en', `${ns}.json`), 'utf8'));
      const enVal = getNested(enFile, key);
      const fullKey = `${ns}.${key}`;
      manifest.entries[fullKey] = manifest.entries[fullKey] || {};
      if (enVal !== undefined) manifest.entries[fullKey].sourceHash = shaShort(enVal);
      manifest.entries[fullKey][lang] = {
        ...(manifest.entries[fullKey][lang] || {}),
        status: 'reviewed',
      };
      applied += 1;
    }

    for (const { p, data } of cache.values()) {
      fs.writeFileSync(p, JSON.stringify(data, null, 2) + '\n', 'utf8');
    }
  }

  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  console.log(`Applied ${applied} reviewer edit(s) and updated _manifest.json.`);

  execFileSync(process.execPath, [path.join(__dirname, 'i18n-check.mjs')], { stdio: 'inherit' });
}

main();
