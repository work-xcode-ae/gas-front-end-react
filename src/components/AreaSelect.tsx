import { useMemo } from 'react';
import { Select } from 'antd';
import type { CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { locName, useReference } from '../api/reference';
import { tx } from '../utils/tx';

const norm = (s?: string | null) => (s ?? '').trim().toLowerCase()
  .replace(/[\u064B-\u0652\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');

/**
 * M-09: the area is chosen from a searchable list (lookup AREA — Settings → lists) instead of free text.
 * Search works in Arabic and English. With a city / emirate chosen only its areas are listed (the area's code starts with the
 * emirate's code, e.g. dxb_al_nahda_1; areas added without a prefix are always listed). Stores the Arabic name of the area.
 * A value saved earlier as free text stays visible until it is replaced.
 */
export default function AreaSelect({ value, onChange, cityId, emirateId, size, style, id }: {
  value?: string | null; onChange?: (v?: string) => void; cityId?: number | null; emirateId?: number | null; size?: 'large' | 'middle' | 'small'; style?: CSSProperties; id?: string;
}) {
  const { i18n } = useTranslation();
  const isAr = i18n.language !== 'en';
  const { data: ref, loading } = useReference(i18n.language);

  const { options, current } = useMemo(() => {
    const all = ref?.lookups?.AREA ?? [];
    const prefixes = (ref?.emirates ?? []).map(e => `${e.code.toLowerCase()}_`);
    const em = emirateId ?? ref?.cities?.find(c => c.id === cityId)?.emirateId;
    const prefix = em == null ? null : `${ref?.emirates?.find(e => e.id === em)?.code?.toLowerCase() ?? ''}_`;
    const emirateOf = (code: string) => ref?.emirates?.find(e => code.startsWith(`${e.code.toLowerCase()}_`));
    const cur = all.find(a => norm(a.nameAr) === norm(value) || norm(a.nameEn) === norm(value));
    const curValue = !value ? undefined : cur ? (cur.nameAr ?? cur.nameEn) : value;
    const rows = all.filter(a => !prefix || a.code.startsWith(prefix) || !prefixes.some(p => a.code.startsWith(p)) || a === cur);
    const opts = rows.map(a => ({
      value: (a.nameAr ?? a.nameEn)!, label: locName(a, isAr), search: `${norm(a.nameAr)} ${norm(a.nameEn)}`, hint: prefix ? '' : locName(emirateOf(a.code), isAr),
    }));
    if (value && !cur) opts.unshift({ value, label: tx("{0} (خارج القائمة)", [value]), search: norm(value), hint: '' });
    return { options: opts, current: curValue };
  }, [ref, value, cityId, emirateId, isAr]);

  return (
    <Select id={id} allowClear showSearch loading={loading} size={size} style={{ width: '100%', ...style }} value={current} onChange={v => onChange?.(v)}
      placeholder={tx("ابحث واختر المنطقة")} options={options} filterOption={(q, o) => (o?.search ?? '').includes(norm(q))}
      optionRender={o => <span>{o.data.label}{o.data.hint ? <span style={{ color: '#999', fontSize: 11 }}> · {o.data.hint}</span> : null}</span>}
      notFoundContent={tx("المنطقة غير موجودة — يضيفها مدير النظام من الإعدادات ← القوائم")} />
  );
}
