import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import enCommon from '../locales/en/common.json';
import enNav from '../locales/en/nav.json';
import enAuth from '../locales/en/auth.json';
import enDashboard from '../locales/en/dashboard.json';
import enGames from '../locales/en/games.json';
import enErrors from '../locales/en/errors.json';
import enA11y from '../locales/en/a11y.json';

import teCommon from '../locales/te/common.json';
import teNav from '../locales/te/nav.json';
import teAuth from '../locales/te/auth.json';
import teDashboard from '../locales/te/dashboard.json';
import teGames from '../locales/te/games.json';
import teErrors from '../locales/te/errors.json';
import teA11y from '../locales/te/a11y.json';

import hiCommon from '../locales/hi/common.json';
import hiNav from '../locales/hi/nav.json';
import hiAuth from '../locales/hi/auth.json';
import hiDashboard from '../locales/hi/dashboard.json';
import hiGames from '../locales/hi/games.json';
import hiErrors from '../locales/hi/errors.json';
import hiA11y from '../locales/hi/a11y.json';

export const SUPPORTED_LANGS = ['en', 'te', 'hi'];
export const NAMESPACES = ['common', 'nav', 'auth', 'dashboard', 'games', 'errors', 'a11y'];

const savedLang =
  typeof window !== 'undefined' ? window.localStorage.getItem('ecolearn_lang') : null;

const initialLang = savedLang && SUPPORTED_LANGS.includes(savedLang) ? savedLang : 'en';

i18n.use(initReactI18next).init({
  resources: {
    en: {
      common: enCommon,
      nav: enNav,
      auth: enAuth,
      dashboard: enDashboard,
      games: enGames,
      errors: enErrors,
      a11y: enA11y,
    },
    te: {
      common: teCommon,
      nav: teNav,
      auth: teAuth,
      dashboard: teDashboard,
      games: teGames,
      errors: teErrors,
      a11y: teA11y,
    },
    hi: {
      common: hiCommon,
      nav: hiNav,
      auth: hiAuth,
      dashboard: hiDashboard,
      games: hiGames,
      errors: hiErrors,
      a11y: hiA11y,
    },
  },
  lng: initialLang,
  fallbackLng: 'en',
  defaultNS: 'common',
  ns: NAMESPACES,
  fallbackNS: 'common',
  saveMissing: Boolean(import.meta.env?.DEV),
  missingKeyHandler(lngs, ns, key) {
    if (import.meta.env?.DEV) {
      console.warn(`[i18n] Missing translation key "${ns}:${key}" for [${lngs.join(', ')}]`);
    }
  },
  interpolation: {
    escapeValue: false,
  },
});

export default i18n;