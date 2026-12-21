import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LOCALES_DIR = path.resolve(__dirname, '../src/locales');
const REVIEW_DIR = path.join(LOCALES_DIR, '_review');
const NAMESPACES = ['common', 'nav', 'auth', 'dashboard', 'games', 'errors', 'a11y'];
const TARGET_LANGS = ['te', 'hi'];

function flatten(obj, prefix = '') {
  const out = {};
  for (const [k, v] of Object.entries(obj || {})) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      Object.assign(out, flatten(v, key));
    } else {
      out[key] = v;
    }
  }
  return out;
}

function csvEscape(val) {
  const s = val == null ? '' : String(val);
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function main() {
  fs.mkdirSync(REVIEW_DIR, { recursive: true });
  const manifestPath = path.join(LOCALES_DIR, '_manifest.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

  for (const lang of TARGET_LANGS) {
    const rows = [
      ['key', 'namespace', 'context', 'english', 'translation', 'back_translation', 'status', 'note', 'reviewer_edit'].join(','),
    ];
    let count = 0;

    for (const ns of NAMESPACES) {
      const enFlat = flatten(JSON.parse(fs.readFileSync(path.join(LOCALES_DIR, 'en', `${ns}.json`), 'utf8')));
      const langFlat = flatten(JSON.parse(fs.readFileSync(path.join(LOCALES_DIR, lang, `${ns}.json`), 'utf8')));

      for (const [k, enVal] of Object.entries(enFlat)) {
        const fullKey = `${ns}.${k}`;
        const meta = manifest.entries?.[fullKey]?.[lang] || {};
        if (meta.status === 'deferred') continue;

        const row = [
          k,
          ns,
          manifest.entries?.[fullKey]?.context || '',
          enVal,
          langFlat[k] ?? '',
          meta.backTranslation || '',
          meta.status || 'pending',
          meta.note || '',
          '',
        ].map(csvEscape);

        rows.push(row.join(','));
        count += 1;
      }
    }

    const outPath = path.join(REVIEW_DIR, `review-${lang}.csv`);
    fs.writeFileSync(outPath, '\uFEFF' + rows.join('\n') + '\n', 'utf8');
    console.log(`Exported ${count} rows to ${outPath}`);
  }
}

main();
