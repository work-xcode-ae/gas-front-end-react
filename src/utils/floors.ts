import { tx } from './tx';

/**
 * Floor names as used in the UAE: a floor is a short name, not only a number.
 * B2, B1, LG, G / GF, UG, M / M2, P1…P9 (podium), 1, 2 …, PH, R (roof).
 * Same rules as the API (`Common/FloorName.cs`) — keep both in step.
 */

export type Floor = string | number | null | undefined;

const NUM = /^-?\d{1,3}$/;
const PREFIXED = /^(B|M|P|PH|MZ|POD)\s*-?\s*(\d{1,2})$/;
const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';

const WORDS: Record<string, string> = {
  'أرضي': 'G', 'ارضي': 'G', 'الأرضي': 'G', 'الارضي': 'G', GROUND: 'G', GRD: 'G',
  'ميزانين': 'M', 'الميزانين': 'M', MEZZANINE: 'M', MEZ: 'M',
  'سطح': 'R', 'السطح': 'R', ROOF: 'R', RF: 'R',
  'بنتهاوس': 'PH', PENTHOUSE: 'PH',
  'بدروم': 'B1', 'قبو': 'B1', BASEMENT: 'B1',
  'LOWER GROUND': 'LG', 'UPPER GROUND': 'UG',
};

/** Clean what the user typed: "gf" → "GF", "0" → "G", "-1" → "B1", "ميزانين" → "M". */
export function normalizeFloor(input: Floor): string | null {
  if (input == null) return null;
  let s = String(input).trim().replace(/\s+/g, ' ').toUpperCase();
  if (!s) return null;
  s = s.replace(/[٠-٩]/g, d => String(AR_DIGITS.indexOf(d)));
  s = WORDS[s] ?? s;
  if (NUM.test(s)) {
    const n = parseInt(s, 10);
    return n === 0 ? 'G' : n < 0 ? `B${-n}` : String(n);
  }
  const m = PREFIXED.exec(s);
  if (m) return `${m[1]}${parseInt(m[2], 10)}`;
  return s;
}

/** Order from the lowest floor to the highest (numbered floor n = n × 100). */
export function floorSortKey(f: Floor): number {
  const s = normalizeFloor(f);
  if (s == null) return Number.MAX_SAFE_INTEGER;
  if (NUM.test(s)) return parseInt(s, 10) * 100;
  switch (s) {
    case 'G': case 'GF': case 'GR': return 0;
    case 'LG': case 'LGF': return -50;
    case 'UG': case 'UGF': return 10;
    case 'B': return -100;
    case 'M': case 'MZ': case 'MEZ': return 20;
    case 'P': case 'POD': return 40;
    case 'PH': return 900_000;
    case 'R': case 'RF': case 'TR': return 1_000_000;
  }
  const m = PREFIXED.exec(s);
  if (m) {
    const n = parseInt(m[2], 10);
    switch (m[1]) {
      case 'B': return -100 * n;
      case 'M': case 'MZ': return 20 + n;
      case 'P': case 'POD': return 40 + n;
      case 'PH': return 900_000 + n;
    }
    return 800_000;
  }
  const lead = /^(\d{1,3})/.exec(s);
  if (lead) return parseInt(lead[1], 10) * 100 + 50;
  return 800_000;
}

export const compareFloors = (a: Floor, b: Floor) => floorSortKey(a) - floorSortKey(b);
export const sortFloors = <T extends Floor>(list: T[]) => [...list].sort(compareFloors);

/** Below ground (B1, B2, LG). */
export const isBasement = (f: Floor) => normalizeFloor(f) != null && floorSortKey(f) < 0;

/** Plain numbered floor above ground: "7" → 7, otherwise null. */
export const floorNumber = (f: Floor): number | null => {
  const s = normalizeFloor(f);
  return s != null && /^\d+$/.test(s) ? parseInt(s, 10) : null;
};

/** Short name for tight places (floor tag, chips): G, M, P1, 7, B2. */
export const floorShort = (f: Floor) => normalizeFloor(f) ?? '—';

/** Readable name: «الطابق الأرضي (G)», «ميزانين (M)», «الطابق 7», «بدروم 2 (B2)». */
export function floorName(f: Floor, empty = '—'): string {
  const s = normalizeFloor(f);
  if (s == null) return empty;
  if (/^\d+$/.test(s)) return tx('الطابق {0}', [s]);
  if (s === 'G' || s === 'GF' || s === 'GR') return tx('الطابق الأرضي ({0})', [s]);
  if (s === 'M' || /^M\d+$/.test(s)) return tx('ميزانين ({0})', [s]);
  if (/^B\d+$/.test(s)) return tx('بدروم {0} ({1})', [s.slice(1), s]);
  if (/^P\d*$/.test(s)) return tx('بوديوم ({0})', [s]);
  if (s === 'PH' || /^PH\d+$/.test(s)) return tx('بنتهاوس ({0})', [s]);
  if (s === 'R' || s === 'RF') return tx('السطح ({0})', [s]);
  return tx('الطابق {0}', [s]);
}

/** Quick picks offered next to the floor box. */
export const FLOOR_PRESETS = ['B2', 'B1', 'G', 'GF', 'M', 'P1', 'P2', 'P3', 'PH', 'R'];

/** Validation message for a floor name, or null when it is fine. */
export function floorError(input: Floor): string | null {
  const s = normalizeFloor(input);
  if (s == null) return tx('أدخل الطابق');
  if (s.length > 10) return tx('اسم الطابق طويل (10 أحرف كحد أقصى)');
  if (!/^[A-Z0-9\- ]+$/.test(s)) return tx('استخدم أرقاماً أو حروفاً إنجليزية مثل G أو M أو P1');
  return null;
}
