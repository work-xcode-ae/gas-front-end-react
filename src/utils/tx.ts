import en from '../locales/en-dict.json';

/**
 * UAT-17: UI text translation. The Arabic text stays in the code; in English the same text is looked up in
 * locales/en-dict.json (Arabic → English). Missing entries fall back to Arabic, so Arabic mode is unchanged.
 * Templates keep their values as {0}, {1} … placeholders: tx('الطابق {0}', [n]).
 * The language is read once per page load (changing it reloads the page), so module-level constants translate too.
 */
const KEY = 'sedra.lang';
const dict = en as Record<string, string>;
let lang: string | null = null;

export function currentLang(): string {
  if (lang == null) { try { lang = localStorage.getItem(KEY) || 'ar'; } catch { lang = 'ar'; } }
  return lang;
}

/** Saves the language and reloads, so every screen (and every module constant) comes back in that language. */
export function switchLang(next: 'ar' | 'en') {
  try { localStorage.setItem(KEY, next); } catch { /* private mode: stays for this page only */ }
  window.location.reload();
}

export function tx(ar: string, args?: unknown[]): string {
  let s = currentLang() === 'en' ? (dict[ar] ?? ar) : ar;
  if (args) s = s.replace(/\{(\d+)\}/g, (_, i: string) => String(args[Number(i)]));
  return s;
}
