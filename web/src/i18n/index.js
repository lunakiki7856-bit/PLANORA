import en from './en.js';
import am from './am.js';

// To add a language: create <code>.js with the keys you have, register it here and
// add it to SUPPORTED_LANGUAGES in server/src/routes/me.js. Missing keys fall back to English.
export const LANGUAGES = [
  { code: 'en', label: 'English', locale: 'en-US', dict: en },
  { code: 'am', label: 'አማርኛ', locale: 'am-ET', dict: am },
];

// variant 'male' picks '<key>.male' where the language has one (words that change with ZURI's gender).
export function makeT(code, variant) {
  const lang = LANGUAGES.find((l) => l.code === code) || LANGUAGES[0];
  return (key, vars) => {
    let s = (variant === 'male' ? lang.dict[`${key}.male`] : undefined) ?? lang.dict[key] ?? en[key] ?? key;
    if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v));
    return s;
  };
}

export const localeOf = (code) => (LANGUAGES.find((l) => l.code === code) || LANGUAGES[0]).locale;
