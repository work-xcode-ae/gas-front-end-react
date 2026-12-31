import type { ReactNode } from 'react';
import { Card, Typography } from 'antd';
import { tx } from '../../utils/tx';

const { Text } = Typography;
export const PRIMARY = '#1a5c2a';
export const DARK = '#0b2e18';
export const GOLD = '#c9a84c';
export const money = (n?: number | null) => tx("{0} د.إ", [Number(n ?? 0).toLocaleString(undefined, { maximumFractionDigits: 2 })]);
export const d10 = (v?: string | null) => (v ? String(v).slice(0, 10) : '—');

export const PAY_STATUS: Record<string, { color: string; label: string }> = {
  paid: { color: 'success', label: tx("مسدد") }, pending: { color: 'gold', label: tx("مستحق") }, overdue: { color: 'error', label: tx("متأخر") },
  none: { color: 'default', label: tx("لا توجد فواتير") },
};
export const INV_STATUS: Record<string, { color: string; label: string }> = {
  draft: { color: 'default', label: tx("مسودة") }, pending: { color: 'gold', label: tx("صادرة") }, partial: { color: 'cyan', label: tx("مسددة جزئياً") },
  paid: { color: 'success', label: tx("مسددة") }, overdue: { color: 'error', label: tx("متأخرة") }, cancelled: { color: 'default', label: tx("ملغاة") },
};
export const CONTRACT_STATUS: Record<string, { color: string; label: string }> = {
  draft: { color: 'default', label: tx("مسودة") }, active: { color: 'success', label: tx("نشط") }, pending: { color: 'gold', label: tx("معلق") },
  expired: { color: 'error', label: tx("منتهي") }, terminated: { color: 'volcano', label: tx("ملغي") },
};
export const METHODS = [
  { value: 'cash', label: tx("نقداً") }, { value: 'bank_transfer', label: tx("تحويل بنكي") }, { value: 'cheque', label: tx("شيك") },
  { value: 'card', label: tx("بطاقة") }, { value: 'online', label: tx("إلكتروني") },
];

/** Page banner used by the list pages (same look as Settings). */
export function PageBanner({ icon, title, subtitle, extra }: { icon: ReactNode; title: string; subtitle: string; extra?: ReactNode }) {
  return (
    <div style={{ background: `linear-gradient(135deg, ${PRIMARY} 0%, ${DARK} 100%)`, borderBottom: `3px solid ${GOLD}`, borderRadius: 14, padding: '16px 20px', marginBottom: 14,
      display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
      <span style={{ width: 46, height: 46, borderRadius: 12, background: 'rgba(201,168,76,.18)', color: GOLD, fontSize: 22, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{icon}</span>
      <div style={{ flex: 1, minWidth: 200 }}>
        <div style={{ color: '#fff', fontWeight: 700, fontSize: 18 }}>{title}</div>
        <div style={{ color: 'rgba(255,255,255,.7)', fontSize: 12.5 }}>{subtitle}</div>
      </div>
      {extra}
    </div>
  );
}

export function Kpi({ label, value, color, bg, icon, onClick, active }: { label: string; value: ReactNode; color: string; bg: string; icon?: ReactNode; onClick?: () => void; active?: boolean }) {
  return (
    <Card size="small" bordered={false} hoverable={!!onClick} onClick={onClick}
      style={{ borderRadius: 12, background: bg, cursor: onClick ? 'pointer' : undefined, outline: active ? `2px solid ${color}` : undefined, height: '100%' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        {icon && <div style={{ fontSize: 22, color }}>{icon}</div>}
        <div>
          <div style={{ fontSize: 18, fontWeight: 700, color }}>{value}</div>
          <Text style={{ fontSize: 11.5, color, opacity: 0.85 }}>{label}</Text>
        </div>
      </div>
    </Card>
  );
}
