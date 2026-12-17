import type { Rule } from 'antd/es/form';
import { api } from '../api/client';
import { tx } from '../utils/tx';

/**
 * Shared format checks for phone numbers, Emirates ID and IBAN (UAT-01-02/03/04).
 * Empty values pass — mark the field required separately where it must be filled.
 * The API runs the same checks (Services/ContactValidation.cs).
 */

const blank = (v: unknown) => v == null || String(v).trim() === '';

/** Phone: digits only (spaces, dashes, dots and brackets allowed as separators, optional leading +).
 *  UAE mobiles (5X): exactly 9 digits after +971 / 00971 / 971, or exactly 10 digits locally (05X XXX XXXX) — UAT R2-01.
 *  UAE landlines: 8–9 digits after the country code, or local 0 followed by 8–9 digits (04 XXX XXXX).
 *  Other international numbers (+ or 00 prefix): 8–15 digits. */
export function phoneError(value: unknown): string | null {
  if (blank(value)) return null;
  const raw = String(value).trim();
  if (!/^\+?[\d\s\-().]+$/.test(raw)) return tx("رقم الهاتف يجب أن يحتوي على أرقام فقط");
  const plus = raw.startsWith('+');
  const d = raw.replace(/\D/g, '');
  const uae = plus ? d.startsWith('971') : d.startsWith('00971') || d.startsWith('971');
  if (uae) {
    const rest = d.replace(/^(00)?971/, '');
    if (rest.startsWith('5')) return /^5\d{8}$/.test(rest) ? null : tx("رقم الجوال الإماراتي غير صحيح — 9 أرقام بعد +971، مثال: +971 50 123 4567");
    return /^[1-9]\d{7,8}$/.test(rest) ? null : tx("رقم إماراتي غير صحيح — مثال: +971 50 123 4567");
  }
  if (plus || d.startsWith('00')) {
    const n = d.replace(/^00/, '');
    return n.length >= 8 && n.length <= 15 ? null : tx("رقم دولي غير صحيح (8–15 رقماً بعد رمز الدولة)");
  }
  if (d.startsWith('05')) return /^05\d{8}$/.test(d) ? null : tx("رقم الجوال الإماراتي يجب أن يكون 10 أرقام — مثال: 050 123 4567");
  return /^0[1-9]\d{7,8}$/.test(d) ? null : tx("رقم غير صحيح — مثال: 050 123 4567 أو +971 50 123 4567");
}

/** Emirates ID: 15 digits starting with 784 (separators allowed: 784-1990-1234567-1). */
export function emiratesIdError(value: unknown): string | null {
  if (blank(value)) return null;
  const raw = String(value).trim();
  if (!/^[\d\s-]+$/.test(raw)) return tx("رقم الهوية يجب أن يحتوي على أرقام فقط");
  const d = raw.replace(/\D/g, '');
  if (d.length !== 15) return tx("رقم الهوية يجب أن يكون 15 رقماً (المدخل {0})", [d.length]);
  if (!d.startsWith('784')) return tx("رقم الهوية الإماراتية يبدأ بـ 784");
  return null;
}

/** IBAN: country code + 2 check digits + account, valid ISO 13616 checksum (mod 97). UAE: AE + 21 digits = 23 characters. */
export function ibanError(value: unknown): string | null {
  if (blank(value)) return null;
  const s = String(value).replace(/[\s-]/g, '').toUpperCase();
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(s)) return tx("صيغة IBAN غير صحيحة — مثال: AE07 0331 2345 6789 0123 456");
  if (s.startsWith('AE') && !/^AE\d{21}$/.test(s)) return tx("IBAN الإماراتي: AE متبوعاً بـ 21 رقماً (23 خانة)");
  const moved = s.slice(4) + s.slice(0, 4);
  let rem = 0;
  for (const ch of moved) {
    const code = ch >= 'A' ? String(ch.charCodeAt(0) - 55) : ch;
    for (const c of code) rem = (rem * 10 + Number(c)) % 97;
  }
  return rem === 1 ? null : tx("رقم IBAN غير صحيح (فشل رقم التحقق)");
}

const rule = (fn: (v: unknown) => string | null): Rule => ({
  validator: (_, v) => { const e = fn(v); return e ? Promise.reject(new Error(e)) : Promise.resolve(); },
});

export const phoneRule: Rule = rule(phoneError);
export const emiratesIdRule: Rule = rule(emiratesIdError);
export const ibanRule: Rule = rule(ibanError);

/** Identity documents (Emirates ID, passport, trade licence): PDF / JPG / PNG, 5 MB max (UAT-01-05).
 *  Use as <Upload beforeUpload={beforeIdUpload} accept={ID_DOC_ACCEPT}>: an invalid file is rejected and never added to the list. */
export const ID_DOC_ACCEPT = '.pdf,.jpg,.jpeg,.png';
export const ID_DOC_MAX_MB = 5;
export function idDocError(file: { name: string; size: number }): string | null {
  const ext = (file.name.split('.').pop() ?? '').toLowerCase();
  if (!['pdf', 'jpg', 'jpeg', 'png'].includes(ext)) return tx("نوع الملف غير مسموح ({0}) — PDF أو JPG أو PNG فقط", [ext || tx("بدون امتداد")]);
  if (file.size > ID_DOC_MAX_MB * 1024 * 1024) return tx("حجم الملف أكبر من {0} ميجابايت", [ID_DOC_MAX_MB]);
  return null;
}

/** UAT-15: warn (never block) when a phone / email is already used by another party.
 *  antd shows a yellow message under the field because of warningOnly. */
const dupCache = new Map<string, Promise<{ partyCode: string; name?: string }[]>>();
export function dupContactRule(kind: 'phone' | 'email', excludePartyId?: number | null): Rule {
  return {
    warningOnly: true,
    validator: async (_, v) => {
      const value = String(v ?? '').trim();
      if (!value || (kind === 'phone' ? phoneError(value) : !/^\S+@\S+\.\S+$/.test(value))) return;
      const key = `${kind}|${value}|${excludePartyId ?? ''}`;
      if (!dupCache.has(key)) {
        dupCache.set(key, api<{ partyCode: string; name?: string }[]>('/contact-check', { query: { kind, value, excludePartyId: excludePartyId ?? undefined } }).catch(() => []));
      }
      const hits = await dupCache.get(key)!;
      if (hits.length) throw new Error(tx("تنبيه: {0} مستخدم لدى {1}", [kind === 'phone' ? tx("الرقم") : tx("البريد"), hits.map(h => `${h.name ?? ''} (${h.partyCode})`).join(tx("، "))]));
    },
  };
}

/** M-02: a field for Arabic text takes Arabic letters only, a field for English text takes Latin letters only.
 *  Digits, spaces and punctuation are accepted in both. The API runs the same checks (Common/NameLanguage.cs). */
const ARABIC = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;
const NOT_ARABIC_LETTER = /(?![\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF])\p{L}/u;
const NOT_LATIN_LETTER = /(?!\p{Script=Latin})\p{L}/u;

export function arabicError(value: unknown): string | null {
  if (blank(value)) return null;
  return NOT_ARABIC_LETTER.test(String(value)) ? tx("هذا الحقل للنص العربي فقط") : null;
}
export function englishError(value: unknown): string | null {
  if (blank(value)) return null;
  const s = String(value);
  return ARABIC.test(s) || NOT_LATIN_LETTER.test(s) ? tx("هذا الحقل للنص الإنجليزي فقط") : null;
}
/** Long Arabic text (contract terms): may contain {fields}, units and abbreviations, but must be written in Arabic. */
export function arabicTextError(value: unknown): string | null {
  if (blank(value)) return null;
  return ARABIC.test(String(value)) ? null : tx("هذا الحقل للنص العربي فقط");
}

export const arabicRule: Rule = rule(arabicError);
export const englishRule: Rule = rule(englishError);
export const arabicTextRule: Rule = rule(arabicTextError);
