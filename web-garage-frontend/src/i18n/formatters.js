const LOCALE_TAGS = {
  en: 'en-IN',
  te: 'te-IN-u-nu-latn',
  hi: 'hi-IN-u-nu-latn',
};

export function getIntlLocale(lang) {
  return LOCALE_TAGS[lang] || LOCALE_TAGS.en;
}

export function formatNumber(value, lang = 'en', options) {
  const num = Number(value ?? 0);
  if (Number.isNaN(num)) return String(value ?? 0);
  return new Intl.NumberFormat(getIntlLocale(lang), options).format(num);
}

export function formatDate(value, lang = 'en', options) {
  if (!value) return '';
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat(getIntlLocale(lang), options).format(d);
}
