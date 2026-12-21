import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LOCALES_DIR = path.resolve(__dirname, '../src/locales');
const TARGET_LANGS = ['te', 'hi'];
const ALL_LANGS = ['en', 'te', 'hi'];
const NAMESPACES = ['common', 'nav', 'auth', 'dashboard', 'games', 'errors', 'a11y'];

const PLURAL_SUFFIXES = ['_zero', '_one', '_two', '_few', '_many', '_other'];

const OTHER_INDIC_SCRIPTS = [
  { name: 'Kannada', re: /[\u0C80-\u0CFF]/ },
  { name: 'Tamil', re: /[\u0B80-\u0BFF]/ },
  { name: 'Bengali', re: /[\u0980-\u09FF]/ },
  { name: 'Gujarati', re: /[\u0A80-\u0AFF]/ },
  { name: 'Gurmukhi', re: /[\u0A00-\u0A7F]/ },
  { name: 'Malayalam', re: /[\u0D00-\u0D7F]/ },
  { name: 'Oriya', re: /[\u0B00-\u0B7F]/ },
];

const SCRIPT_RANGES = {
  te: { name: 'Telugu', requiredRe: /[\u0C00-\u0C7F]/, nativeDigitsRe: /[\u0C66-\u0C6F]/ },
  hi: { name: 'Devanagari', requiredRe: /[\u0900-\u097F]/, nativeDigitsRe: /[\u0966-\u096F]/ },
};

function shaShort(text) {
  return crypto.createHash('sha256').update(String(text), 'utf8').digest('hex').slice(0, 12);
}

function readJsonStrict(filePath) {
  const raw = fs.readFileSync(filePath, 'utf8');
  return JSON.parse(raw);
}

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

function extractPlaceholders(str) {
  const matches = str.match(/\{\{\s*[^}]+\s*\}\}/g) || [];
  return matches.map((m) => m.replace(/\s+/g, '')).sort();
}

function extractTags(str) {
  const matches = str.match(/<\/?[a-zA-Z0-9_-]+(?:\s[^>]*)?>/g) || [];
  return matches.map((t) => t.replace(/\s+/g, ' ').trim()).sort();
}

function pluralBase(key) {
  for (const suf of PLURAL_SUFFIXES) {
    if (key.endsWith(suf)) return { base: key.slice(0, -suf.length), suffix: suf };
  }
  return null;
}

function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function stripAllowedLatin(str, dntTokens, allowList) {
  let cleaned = str.replace(/\{\{[^}]+\}\}/g, ' ').replace(/<\/?[^>]+>/g, ' ');
  const combined = [...dntTokens, ...allowList].sort((a, b) => b.length - a.length);
  for (const tok of combined) {
    if (!tok) continue;
    const isWord = /^[A-Za-z0-9._-]+$/.test(tok);
    const re = isWord
      ? new RegExp(`(?<![A-Za-z0-9])${escapeRegExp(tok)}(?![A-Za-z0-9])`, 'g')
      : new RegExp(escapeRegExp(tok), 'g');
    cleaned = cleaned.replace(re, ' ');
  }
  return cleaned;
}

function main() {
  const glossary = readJsonStrict(path.join(LOCALES_DIR, '_glossary.json'));
  const dnt = readJsonStrict(path.join(LOCALES_DIR, '_do-not-translate.json'));
  const manifest = readJsonStrict(path.join(LOCALES_DIR, '_manifest.json'));

  const dntTokens = dnt.doNotTranslate || [];
  const latinAllow = dnt.latinAllowList || [];
  const identicalAllow = new Set(dnt.identicalAllowList || []);
  const sortedGlossaryTerms = [...(glossary.terms || [])].sort((a, b) => b.en.length - a.en.length);

  const nsArgIdx = process.argv.indexOf('--ns');
  const nsFlag = nsArgIdx !== -1 ? process.argv[nsArgIdx + 1] : null;
  const activeNamespaces = nsFlag
    ? NAMESPACES.filter((n) => nsFlag.split(',').includes(n))
    : NAMESPACES;

  const errors = [];
  const warnings = [];
  let checkedKeys = 0;

  const addErr = (ns, lang, key, rule, msg) => errors.push({ ns, lang, key, rule, msg });
  const addWarn = (ns, lang, key, rule, msg) => warnings.push({ ns, lang, key, rule, msg });

  for (const ns of activeNamespaces) {
    const flatByLang = {};
    for (const lang of ALL_LANGS) {
      const p = path.join(LOCALES_DIR, lang, `${ns}.json`);
      if (!fs.existsSync(p)) {
        addErr(ns, lang, '*', 'missing-file', `Missing locale file ${p}`);
        flatByLang[lang] = {};
        continue;
      }
      try {
        flatByLang[lang] = flatten(readJsonStrict(p));
      } catch (e) {
        addErr(ns, lang, '*', 'invalid-json', `Invalid JSON in ${p}: ${e.message}`);
        flatByLang[lang] = {};
      }
    }

    const enFlat = flatByLang.en;
    const enKeys = Object.keys(enFlat);

    // Plural group completeness check on en
    const pluralGroups = new Map();
    for (const k of enKeys) {
      const pb = pluralBase(k);
      if (pb) {
        if (!pluralGroups.has(pb.base)) pluralGroups.set(pb.base, new Set());
        pluralGroups.get(pb.base).add(pb.suffix);
      }
    }

    for (const lang of ALL_LANGS) {
      const langFlat = flatByLang[lang];
      const langKeys = Object.keys(langFlat);

      if (lang !== 'en') {
        // (a) Parity: missing or extra keys
        for (const k of enKeys) {
          if (!(k in langFlat)) addErr(ns, lang, k, 'parity-missing', 'Missing key present in en');
        }
        for (const k of langKeys) {
          if (!(k in enFlat)) addErr(ns, lang, k, 'parity-extra', 'Extra key absent from en');
        }
      }

      // Check plural parity per language
      for (const [base, enSufs] of pluralGroups.entries()) {
        for (const suf of enSufs) {
          if (!(`${base}${suf}` in langFlat)) {
            addErr(ns, lang, `${base}${suf}`, 'plural-parity', `Missing plural form ${suf}`);
          }
        }
      }
    }

    for (const k of enKeys) {
      checkedKeys += 1;
      const enVal = enFlat[k];
      const fullKey = `${ns}.${k}`;
      const mEntry = manifest.entries?.[fullKey];

      if (typeof enVal !== 'string') {
        addErr(ns, 'en', k, 'non-string', 'Value must be a string');
        continue;
      }
      if (!enVal.trim()) addErr(ns, 'en', k, 'empty', 'English value is empty');
      if (enVal !== enVal.normalize('NFC')) addErr(ns, 'en', k, 'nfc', 'Not NFC normalized');

      // (i) Stale check
      const currentHash = shaShort(enVal);
      if (!mEntry) {
        addErr(ns, 'manifest', k, 'stale-missing', 'Missing entry in _manifest.json');
      } else if (mEntry.sourceHash !== currentHash) {
        addErr(ns, 'manifest', k, 'stale-hash', `English changed (${mEntry.sourceHash} != ${currentHash})`);
      }

      const enPlaceholders = extractPlaceholders(enVal);
      const enTags = extractTags(enVal);

      for (const lang of TARGET_LANGS) {
        const val = flatByLang[lang][k];
        if (typeof val !== 'string') continue;

        const langMeta = mEntry?.[lang];
        const isDeferred = langMeta?.status === 'deferred';

        // (c) Empty / TODO / TRANSLATE
        if (!val.trim()) {
          addErr(ns, lang, k, 'empty', 'Value is empty or whitespace-only');
          continue;
        }
        if (/\b(?:TODO|TRANSLATE)\b/i.test(val)) {
          addErr(ns, lang, k, 'todo-marker', `Contains untranslated marker: "${val}"`);
        }

        // (d) NFC + spacing
        if (val !== val.normalize('NFC')) addErr(ns, lang, k, 'nfc', 'Not NFC normalized');
        if (val !== val.trim()) addErr(ns, lang, k, 'whitespace', 'Has leading or trailing spaces');
        if (/ {2,}/.test(val)) addErr(ns, lang, k, 'double-space', 'Contains double spaces');

        // (b) Placeholders & HTML tags parity
        const langPlaceholders = extractPlaceholders(val);
        if (JSON.stringify(enPlaceholders) !== JSON.stringify(langPlaceholders)) {
          addErr(
            ns,
            lang,
            k,
            'placeholder-mismatch',
            `Expected ${enPlaceholders.join(', ') || 'none'}, got ${langPlaceholders.join(', ') || 'none'}`
          );
        }
        const langTags = extractTags(val);
        if (JSON.stringify(enTags) !== JSON.stringify(langTags)) {
          addErr(
            ns,
            lang,
            k,
            'html-tag-mismatch',
            `Expected tags ${enTags.join(', ') || 'none'}, got ${langTags.join(', ') || 'none'}`
          );
        }

        if (isDeferred) continue;

        // (h) Identical to English check
        if (val === enVal && !identicalAllow.has(fullKey)) {
          addErr(ns, lang, k, 'identical-to-en', `Translation is identical to English: "${val}"`);
        }

        // (e) Script & Latin check + Western numerals check
        const cfg = SCRIPT_RANGES[lang];
        if (!identicalAllow.has(fullKey)) {
          if (!cfg.requiredRe.test(val)) {
            addErr(ns, lang, k, 'script-missing', `Expected ${cfg.name} characters in "${val}"`);
          }
          if (cfg.nativeDigitsRe.test(val)) {
            addErr(ns, lang, k, 'native-digits', `Use Western digits (0-9) instead of native digits in "${val}"`);
          }
          for (const other of OTHER_INDIC_SCRIPTS) {
            if (other.re.test(val)) {
              addErr(ns, lang, k, 'wrong-indic-script', `Contains unexpected ${other.name} characters in "${val}"`);
            }
          }
          const leftover = stripAllowedLatin(val, dntTokens, latinAllow);
          const strayLatin = leftover.match(/[A-Za-z]+/g);
          if (strayLatin) {
            addErr(ns, lang, k, 'stray-latin', `Unexpected Latin token(s) [${strayLatin.join(', ')}] in "${val}"`);
          }
        }

        // (g) Length ratio check
        if (enVal.length >= 4 && val.length > enVal.length * 2.2) {
          addWarn(
            ns,
            lang,
            k,
            'length-ratio',
            `Length ${val.length} exceeds 2.2x English (${enVal.length})`
          );
        }

        // (f) Glossary adherence
        const enMatchedSpans = [];
        for (const term of sortedGlossaryTerms) {
          const termRe = new RegExp(`\\b${escapeRegExp(term.en)}\\b`, 'gi');
          let m;
          let matchedThisTerm = false;
          while ((m = termRe.exec(enVal)) !== null) {
            const start = m.index;
            const end = start + m[0].length;
            const overlaps = enMatchedSpans.some(([s, e]) => start < e && end > s);
            if (!overlaps) {
              enMatchedSpans.push([start, end]);
              matchedThisTerm = true;
            }
          }
          if (matchedThisTerm) {
            const allowedForms =
              lang === 'te'
                ? term.teForms || [term.te]
                : term.hiForms || [term.hi];
            const hasApproved = allowedForms.some((f) => val.includes(f));
            if (!hasApproved) {
              addWarn(
                ns,
                lang,
                k,
                'glossary-mismatch',
                `English mentions "${term.en}"; expected one of [${allowedForms.join(' | ')}] in "${val}"`
              );
            }
          }
        }
      }
    }
  }

  console.log(`i18n:check scanned ${checkedKeys} English keys across ${activeNamespaces.length} namespace(s).`);
  console.log(`Errors: ${errors.length}, Warnings: ${warnings.length}`);

  if (warnings.length > 0) {
    console.log('\n--- WARNINGS ---');
    for (const w of warnings.slice(0, 40)) {
      console.log(`[WARN][${w.ns}][${w.lang}] ${w.key} (${w.rule}): ${w.msg}`);
    }
    if (warnings.length > 40) console.log(`... and ${warnings.length - 40} more warnings.`);
  }

  if (errors.length > 0) {
    console.error('\n--- FAILURES ---');
    for (const err of errors.slice(0, 60)) {
      console.error(`[FAIL][${err.ns}][${err.lang}] ${err.key} (${err.rule}): ${err.msg}`);
    }
    if (errors.length > 60) console.error(`... and ${errors.length - 60} more failures.`);
    process.exit(1);
  }

  console.log('ALL i18n checks passed!');
}

main();
