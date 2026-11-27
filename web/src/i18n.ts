// Idiomas de la interfaz. El texto en español es la clave; los diccionarios están en i18n-dict.ts.
import { DICT } from './i18n-dict';

export type Lang = 'es' | 'en' | 'fr' | 'de' | 'it';
export const LANGS: { code: Lang; label: string; name: string; locale: string }[] = [
  { code: 'es', label: 'ES', name: 'Español', locale: 'es-ES' },
  { code: 'en', label: 'EN', name: 'English', locale: 'en-GB' },
  { code: 'fr', label: 'FR', name: 'Français', locale: 'fr-FR' },
  { code: 'de', label: 'DE', name: 'Deutsch', locale: 'de-DE' },
  { code: 'it', label: 'IT', name: 'Italiano', locale: 'it-IT' },
];
const IDX: Record<Lang, number> = { es: -1, en: 0, fr: 1, de: 2, it: 3 };
const LS_LANG = 'knspace.lang.v1';

function detect(): Lang {
  try {
    const s = localStorage.getItem(LS_LANG) as Lang | null;
    if (s && s in IDX) return s;
  } catch { /* sin almacenamiento */ }
  return 'es'; // por defecto español; el usuario elige otro idioma en la cabecera
}

let lang: Lang = detect();

export function getLang(): Lang { return lang; }
export function locale(): string { return LANGS.find((l) => l.code === lang)!.locale; }
export function setLang(l: Lang) {
  lang = l;
  try { localStorage.setItem(LS_LANG, l); } catch { /* sin almacenamiento */ }
}

export function t(s: string, p?: Record<string, string | number>): string {
  let r = s;
  if (lang !== 'es') {
    const row = DICT[s];
    if (row) r = row[IDX[lang]] || s;
  }
  if (p) r = r.replace(/\{(\w+)\}/g, (_, k) => (k in p ? String(p[k]) : `{${k}}`));
  return r;
}
