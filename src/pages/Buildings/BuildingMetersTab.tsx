import React, { useEffect, useMemo, useState } from 'react';
import { Button, Card, Empty, Input, Spin, Tag, Tooltip, message } from 'antd';
import {
  CalendarOutlined, DatabaseOutlined, EyeOutlined, FireOutlined, HomeOutlined, ReloadOutlined, SearchOutlined, ToolOutlined, UserOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import { api, errorMessage, type Paged } from '../../api/client';
import { unitsApi, type UnitDto } from '../../api/units';
import UnitProfileDrawer from './UnitProfileDrawer';
import type { UnitAction } from './UnitActionModal';
import { meterStatusStyle, CalibrationTag, MeterStatusModal } from '../Meters/meterStatus';
import { HistoryButton } from '../../components/history/RecordHistory';
import { tx } from '../../utils/tx';
import { floorNumber, floorShort } from '../../utils/floors';

const PRIMARY = '#1a5c2a';

/** Row of GET /meters?buildingId= */
interface MeterRow {
  id: number; meterNo: string; serial?: string; unitId?: number | null; unit?: string | null; floor?: string | number | null;
  type?: string; typeLabel?: string; status?: string; statusLabel?: string; installDate?: string | null;
  lastRead?: string | null; lastReadValue?: number; monthlyAvg?: number; unbilledM3?: number; balance?: number;
  tenantId?: number | null; tenant?: string | null; contractId?: number | null; contractNo?: string | null; brand?: string | null;
  calibrationDate?: string | null; calibrationExpiry?: string | null; calibrationState?: string | null;
}

const st = (s?: string) => { const x = meterStatusStyle(s); return { ...x, border: `${x.color}66` }; };
const floorLabel = (f?: string | number | null) => { const n = floorNumber(f); return f == null ? '' : n != null ? tx("ط {0}", [n]) : floorShort(f); };
const m3 = (v?: number | null) => tx("{0} م³", [Number(v ?? 0).toLocaleString()]);

/** Building profile → «العدادات»: meters installed in this building's units (live data). */
const BuildingMetersTab: React.FC<{ buildingId: number; buildingName?: string; canManage?: boolean; onCount?: (n: number) => void; onChanged?: () => void }> = ({
  buildingId, buildingName, canManage, onCount, onChanged,
}) => {
  const [rows, setRows] = useState<MeterRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [key, setKey] = useState(0);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<string>('all');
  const [unit, setUnit] = useState<UnitDto | null>(null);
  const [openAction, setOpenAction] = useState<{ action: UnitAction; nonce: number } | null>(null);
  const [statusMeter, setStatusMeter] = useState<MeterRow | null>(null);

  useEffect(() => {
    const ctrl = new AbortController();
    setLoading(true);
    api<Paged<MeterRow>>('/meters', { query: { buildingId, pageSize: 0 }, signal: ctrl.signal })
      .then(r => { setRows(r.items); onCount?.(r.items.length); })
      .catch(e => { if (e?.name !== 'AbortError') message.error(errorMessage(e)); })
      .finally(() => { if (!ctrl.signal.aborted) setLoading(false); });
    return () => ctrl.abort();
  }, [buildingId, key]); // eslint-disable-line react-hooks/exhaustive-deps

  const kpis = useMemo(() => {
    const avg = rows.length ? Math.round(rows.reduce((t, m) => t + Number(m.monthlyAvg ?? 0), 0) / rows.length) : 0;
    return [
      { label: tx("إجمالي العدادات"), value: rows.length, color: PRIMARY, bg: '#e8f5e9' },
      { label: tx("سليم / نشط"), value: rows.filter(m => m.status === 'active').length, color: '#52c41a', bg: '#f6ffed' },
      { label: tx("عطل"), value: rows.filter(m => m.status === 'fault').length, color: '#ff4d4f', bg: '#fff1f0' },
      { label: tx("تالف"), value: rows.filter(m => m.status === 'damaged').length, color: '#a8071a', bg: '#fff1f0' },
      { label: tx("صيانة"), value: rows.filter(m => m.status === 'maintenance').length, color: '#d46b08', bg: '#fff7e6' },
      { label: tx("مفصول"), value: rows.filter(m => m.status === 'disconnected').length, color: '#8c8c8c', bg: '#f5f5f5' },
      { label: tx("معايرة منتهية"), value: rows.filter(m => m.calibrationState === 'expired').length, color: '#ad6800', bg: '#fffbe6' },
      { label: tx("عداد ذكي"), value: rows.filter(m => m.type === 'smart').length, color: '#1677ff', bg: '#e6f4ff' },
      { label: tx("متوسط الاستهلاك الشهري"), value: m3(avg), color: '#fa8c16', bg: '#fff7e6' },
    ];
  }, [rows]);

  const q = search.trim().toLowerCase();
  const shown = rows.filter(m => (filter === 'all' || (filter === 'cal' ? m.calibrationState === 'expired' || m.calibrationState === 'due_soon' : m.status === filter))
    && (!q || [m.meterNo, m.serial, m.unit, m.tenant, m.contractNo].some(v => (v ?? '').toLowerCase().includes(q))));

  /** open the unit panel (live forms: reading, service request, details) */
  const openUnit = async (m: MeterRow, action?: UnitAction) => {
    if (!m.unitId) { message.info(tx("العداد غير مركّب في وحدة")); return; }
    try {
      const u = await unitsApi.get(m.unitId);
      setUnit(u);
      setOpenAction(action ? { action, nonce: Date.now() } : null);
    } catch (e) { message.error(errorMessage(e)); }
  };

  return (
    <div>
      <style>{`
        .bm-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 14px; }
        .bm-card { border-radius: 12px; border: 2px solid; background: #fff; padding: 12px 14px; display: flex; flex-direction: column; gap: 8px; min-width: 0; overflow: hidden; }
        .bm-row { display: flex; justify-content: space-between; align-items: center; font-size: 12px; color: #777; }
        .bm-box { background: #f7f8fa; border-radius: 8px; padding: 8px 10px; }
        .bm-box b { color: #263238; font-size: 14px; }
        .bm-meta { font-size: 12px; color: #555; display: flex; align-items: center; gap: 6px; }
      `}</style>

      <div style={{ display: 'flex', gap: 8, marginBottom: 16, flexWrap: 'wrap' }}>
        {kpis.map(s => (
          <Card key={s.label} size="small" variant="borderless" style={{ borderRadius: 10, background: s.bg, minWidth: 100, textAlign: 'center', flex: '1 1 90px' }}>
            <div style={{ fontSize: 20, fontWeight: 700, color: s.color }}>{s.value}</div>
            <div style={{ fontSize: 11, color: s.color, opacity: 0.85 }}>{s.label}</div>
          </Card>
        ))}
      </div>

      <div style={{ display: 'flex', gap: 8, marginBottom: 16, flexWrap: 'wrap', alignItems: 'center' }}>
        <Input prefix={<SearchOutlined style={{ color: '#ccc' }} />} placeholder={tx("بحث برقم العداد، الوحدة، المستأجر...")} value={search}
          onChange={e => setSearch(e.target.value)} style={{ flex: 1, minWidth: 200 }} allowClear />
        {[{ key: 'all', label: tx("الكل") }, { key: 'active', label: tx("سليم") }, { key: 'fault', label: tx("عطل") }, { key: 'damaged', label: tx("تالف") }, { key: 'maintenance', label: tx("صيانة") },
          { key: 'disconnected', label: tx("مفصول") }, { key: 'cal', label: tx("معايرة منتهية / قريبة") }].map(f => (
          <Button key={f.key} type={filter === f.key ? 'primary' : 'default'} onClick={() => setFilter(f.key)}
            style={{ borderRadius: 8, ...(filter === f.key ? { background: PRIMARY, borderColor: PRIMARY } : {}) }}>{f.label}</Button>
        ))}
        <Tooltip title={tx("تحديث")}><Button icon={<ReloadOutlined />} onClick={() => setKey(k => k + 1)} loading={loading} /></Tooltip>
      </div>

      <Spin spinning={loading}>
        {!loading && shown.length === 0 ? (
          <Empty image={<FireOutlined style={{ fontSize: 40, color: '#ccc' }} />}
            description={rows.length ? tx("لا توجد عدادات مطابقة") : tx("لا توجد عدادات مركّبة في وحدات هذا المبنى — ركّب العداد من مخطط الوحدات")} />
        ) : (
          <div className="bm-grid">
            {shown.map(m => {
              const s = st(m.status);
              const owes = Number(m.balance ?? 0) > 0;
              const unbilled = Number(m.unbilledM3 ?? 0);
              return (
                <div key={m.id} className="bm-card" style={{ borderColor: s.border }}>
                  <div className="bm-row">
                    <div>
                      <div style={{ fontWeight: 700, color: PRIMARY, fontSize: 14, fontFamily: 'monospace' }}>{m.meterNo}</div>
                      <div style={{ fontSize: 11, color: '#999', fontFamily: 'monospace' }}>{m.serial}</div>
                    </div>
                    <div style={{ textAlign: 'end' }}>
                      <Tag style={{ margin: 0, color: s.color, background: s.bg, borderColor: s.border }}>{m.statusLabel ?? s.label}</Tag>
                      <div><Tag color={m.type === 'smart' ? 'blue' : 'default'} style={{ margin: '4px 0 0', fontSize: 11 }}>{m.typeLabel ?? m.type ?? '—'}</Tag></div>
                      <div style={{ marginTop: 4 }}><CalibrationTag state={m.calibrationState} expiry={m.calibrationExpiry} short /></div>
                    </div>
                  </div>
                  <div className="bm-box">
                    <div className="bm-row"><span>{tx("آخر قراءة")}</span><b>{m3(m.lastReadValue)}</b></div>
                    <div className="bm-row" style={{ marginTop: 4 }}><span>{tx("متوسط شهري")}</span><span>{m3(m.monthlyAvg)}</span></div>
                    <div className="bm-row" style={{ marginTop: 4 }}><span>{tx("غير مفوتر")}</span><span style={{ color: '#d46b08' }}>{m3(m.unbilledM3)}</span></div>
                  </div>
                  <div className="bm-row"><span>{tx("رصيد المستأجر")}</span>
                    {!m.contractId ? <b style={{ color: '#aaa' }}>—</b>
                      : owes ? <Tooltip title={tx("مبالغ فواتير صادرة لم تُسدَّد")}><b style={{ color: '#cf1322' }}>{tx("{0} د.إ مستحق", [Number(m.balance).toLocaleString()])}</b></Tooltip>
                      : unbilled > 0 ? <Tooltip title={tx("لا توجد فواتير غير مسددة، لكن {0} لم تصدر بها فاتورة بعد", [m3(unbilled)])}><b style={{ color: '#d46b08' }}>{tx("بانتظار الفوترة")}</b></Tooltip>
                      : <Tooltip title={tx("لا فواتير مستحقة ولا استهلاك غير مفوتر")}><b style={{ color: PRIMARY }}>{tx("لا مستحقات")}</b></Tooltip>}</div>
                  <div className="bm-meta"><HomeOutlined style={{ color: '#999' }} /> {m.unit ? `${m.unit}${m.floor != null ? ` — ${floorLabel(m.floor)}` : ''}` : tx("غير مركّب")}</div>
                  <div className="bm-meta"><UserOutlined style={{ color: '#999' }} /> {m.tenant ?? <span style={{ color: '#aaa' }}>{tx("بدون مستأجر")}</span>}</div>
                  <div className="bm-meta" style={{ color: '#999' }}><CalendarOutlined /> {tx("آخر قراءة:")} {m.lastRead ? dayjs(m.lastRead).format('YYYY-MM-DD') : '—'}</div>
                  {/* UAT-11-01: actions wrap inside the card instead of spilling over the next card */}
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 'auto' }}>
                    {canManage && <Button size="small" icon={<DatabaseOutlined />} onClick={() => openUnit(m, 'reading')}>{tx("قراءة")}</Button>}
                    {canManage && <Button size="small" icon={<ToolOutlined />} onClick={() => openUnit(m, 'service')}>{tx("طلب خدمة")}</Button>}
                    {canManage && <Button size="small" onClick={() => setStatusMeter(m)}>{tx("الحالة")}</Button>}
                    <HistoryButton entityType="Meter" id={m.id} title={tx("عداد {0}", [m.meterNo])} label={null} />
                    <Button size="small" type="primary" icon={<EyeOutlined />} style={{ background: PRIMARY, borderColor: PRIMARY, marginInlineStart: 'auto' }}
                      onClick={() => openUnit(m)}>{tx("تفاصيل")}</Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Spin>

      <MeterStatusModal meter={statusMeter} onClose={() => setStatusMeter(null)} onSaved={() => { setKey(k => k + 1); onChanged?.(); }} />
      <UnitProfileDrawer unit={unit} buildingName={buildingName} canManage={canManage} openAction={openAction}
        onClose={() => { setUnit(null); setOpenAction(null); }}
        onChanged={() => { setKey(k => k + 1); onChanged?.(); unit && unitsApi.get(unit.id).then(setUnit).catch(() => undefined); }} />
    </div>
  );
};

export default BuildingMetersTab;
