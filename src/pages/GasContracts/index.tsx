import { useEffect, useMemo, useState } from 'react';
import { Row, Col, Card, Table, Input, Select, Button, Tag, Typography, Space, Modal, Segmented, message, Empty } from 'antd';
import { useNavigate } from 'react-router-dom';
import { FireOutlined, PlusOutlined, CheckCircleOutlined, ClockCircleOutlined, WarningOutlined, StopOutlined, ReloadOutlined, FileTextOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { api, errorMessage, type Paged } from '../../api/client';
import { unitsApi, type UnitDto } from '../../api/units';
import { useAuth } from '../../auth/AuthContext';
import UnitProfileDrawer from '../Buildings/UnitProfileDrawer';
import CustomerDrawer from '../Customers/CustomerDrawer';
import { PageBanner, Kpi, money, d10, PRIMARY, GOLD, CONTRACT_STATUS, PAY_STATUS } from '../Customers/shared';
import ContractDrawer from './ContractDrawer';
import { endDateText } from '../../components/ContractRenew';
import { tx } from '../../utils/tx';

const { Text } = Typography;
const daysLeft = (end?: string | null) => (end ? dayjs(end).diff(dayjs().startOf('day'), 'day') : null);

/** Gas supply contracts across all buildings. */
export default function GasContractsPage() {
  const { can } = useAuth();
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [buildings, setBuildings] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [buildingId, setBuildingId] = useState<number>();
  const [status, setStatus] = useState<string>();
  const [expiring, setExpiring] = useState<number>();
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [openId, setOpenId] = useState<number | null>(null);
  const [customerId, setCustomerId] = useState<number | null>(null);
  const [unit, setUnit] = useState<UnitDto | null>(null);
  const [unitAction, setUnitAction] = useState<{ action: any; nonce: number } | null>(null);
  const [newOpen, setNewOpen] = useState(false);
  const [newBuilding, setNewBuilding] = useState<number>();
  const [vacant, setVacant] = useState<UnitDto[]>([]);
  const [newUnit, setNewUnit] = useState<number>();
  const [key, setKey] = useState(0);
  /** all | units (building units) | villa | restaurant */
  const [kind, setKind] = useState<string>('all');
  const navigate = useNavigate();

  useEffect(() => {
    setLoading(true);
    // building-unit supply contracts + villa / restaurant delivery contracts (price per litre)
    Promise.all([
      api<Paged<any>>('/supply-contracts', { query: { pageSize: 0 } }).then(r => r.items.map((x: any) => ({ ...x, kind: 'units' }))),
      api<Paged<any>>('/premises/contracts', { query: { pageSize: 0 } }).then(r => r.items.map((c: any) => ({
        ...c, id: `p${c.id}`, contractId: c.id, kind: c.premisesType, tenant: c.customer, building: c.premises, monthlyFee: null,
        balanceAmount: null, overdueAmount: 0, paymentStatus: null,
      }))).catch(() => []),
    ]).then(([a, b]) => setRows([...a, ...b])).catch(e => message.error(errorMessage(e))).finally(() => setLoading(false));
  }, [key]);
  useEffect(() => { api<Paged<any>>('/buildings', { query: { pageSize: 0, sort: 'code' } }).then(r => setBuildings(r.items)).catch(() => setBuildings([])); }, []);
  useEffect(() => {
    setNewUnit(undefined); setVacant([]);
    if (newBuilding) api<Paged<UnitDto>>('/units', { query: { buildingId: newBuilding, vacantOnly: true, pageSize: 0 } }).then(r => setVacant(r.items.filter(u => u.isActive !== false))).catch(() => setVacant([]));
  }, [newBuilding]);

  const active = rows.filter(r => r.isActive);
  const exp = (n: number) => active.filter(r => { const d = daysLeft(r.endDate); return d != null && d >= 0 && d <= n; });
  const overdue = rows.filter(r => Number(r.overdueAmount) > 0);
  const shown = useMemo(() => rows.filter(r => {
    if (kind !== 'all' && r.kind !== kind) return false;
    if (buildingId && r.buildingId !== buildingId) return false;
    if (status && r.status !== status) return false;
    if (expiring) { const d = daysLeft(r.endDate); if (!r.isActive || d == null || d < 0 || d > expiring) return false; }
    if (overdueOnly && !(Number(r.overdueAmount) > 0)) return false;
    if (search) { const s = search.toLowerCase(); if (![r.contractNo, r.tenant, r.unit, r.building, r.meter, r.premisesCode].some(x => String(x ?? '').toLowerCase().includes(s))) return false; }
    return true;
  }), [rows, kind, buildingId, status, expiring, overdueOnly, search]);

  const refresh = () => setKey(k => k + 1);
  const openUnit = async (unitId: number, action?: 'tenant') => {
    try { setUnit(await unitsApi.get(unitId)); setUnitAction(action ? { action, nonce: Date.now() } : null); } catch (e) { message.error(errorMessage(e)); }
  };
  const resetFilters = () => { setStatus(undefined); setExpiring(undefined); setOverdueOnly(false); };

  return (
    <div>
      <PageBanner icon={<FireOutlined />} title={tx("عقود توريد الغاز")} subtitle={tx("كل عقود التوريد: وحدات المباني والفلل والمطاعم — التجديد والإنهاء والفوترة والاستهلاك")}
        extra={<Space>
          <Button icon={<ReloadOutlined />} onClick={refresh} style={{ background: 'rgba(255,255,255,.15)', color: '#fff', borderColor: 'transparent' }} />
          {(can('contracts.manage') || can('buildings.manage')) && <Button icon={<PlusOutlined />} style={{ background: GOLD, borderColor: GOLD, color: '#0b2e18', fontWeight: 600 }}
            onClick={() => { setNewBuilding(undefined); setNewOpen(true); }}>{tx("عقد جديد")}</Button>}
        </Space>} />

      <Row gutter={[10, 10]} style={{ marginBottom: 14 }}>
        <Col xs={12} md={8} xl={4}><Kpi label={tx("إجمالي العقود")} value={rows.length} color={PRIMARY} bg="#e8f5e9" icon={<FileTextOutlined />} onClick={resetFilters} /></Col>
        <Col xs={12} md={8} xl={4}><Kpi label={tx("نشطة")} value={active.length} color="#52c41a" bg="#f6ffed" icon={<CheckCircleOutlined />} active={status === 'active'} onClick={() => { resetFilters(); setStatus('active'); }} /></Col>
        <Col xs={12} md={8} xl={4}><Kpi label={tx("تنتهي خلال 30 يوم")} value={exp(30).length} color="#fa541c" bg="#fff2e8" icon={<ClockCircleOutlined />} active={expiring === 30} onClick={() => { resetFilters(); setExpiring(30); }} /></Col>
        <Col xs={12} md={8} xl={4}><Kpi label={tx("تنتهي خلال 60 يوم")} value={exp(60).length} color="#fa8c16" bg="#fff7e6" icon={<ClockCircleOutlined />} active={expiring === 60} onClick={() => { resetFilters(); setExpiring(60); }} /></Col>
        <Col xs={12} md={8} xl={4}><Kpi label={tx("متأخرات ({0})", [overdue.length])} value={money(overdue.reduce((s, r) => s + Number(r.overdueAmount), 0))} color="#ff4d4f" bg="#fff1f0" icon={<WarningOutlined />} active={overdueOnly} onClick={() => { resetFilters(); setOverdueOnly(true); }} /></Col>
        <Col xs={12} md={8} xl={4}><Kpi label={tx("منتهية / ملغاة")} value={rows.filter(r => r.status === 'expired' || r.status === 'terminated').length} color="#8c8c8c" bg="#fafafa" icon={<StopOutlined />} /></Col>
      </Row>

      <Card bordered={false} style={{ borderRadius: 12 }}>
        <Space wrap style={{ marginBottom: 12 }}>
          <Segmented value={kind} onChange={v => setKind(String(v))} options={[
            { value: 'all', label: tx("الكل ({0})", [rows.length]) },
            { value: 'units', label: tx("وحدات المباني ({0})", [rows.filter(r => r.kind === 'units').length]) },
            { value: 'villa', label: tx("الفلل ({0})", [rows.filter(r => r.kind === 'villa').length]) },
            { value: 'restaurant', label: tx("المطاعم ({0})", [rows.filter(r => r.kind === 'restaurant').length]) },
          ]} />
          <Input.Search allowClear placeholder={tx("بحث: رقم العقد، العميل، الوحدة، العداد…")} style={{ width: 300 }} onSearch={setSearch} onChange={e => !e.target.value && setSearch('')} />
          <Select allowClear showSearch optionFilterProp="label" placeholder={tx("المبنى")} style={{ width: 200 }} value={buildingId} onChange={setBuildingId}
            options={buildings.map(b => ({ value: b.id, label: `${b.code} — ${b.name ?? ''}` }))} />
          <Select allowClear placeholder={tx("الحالة")} style={{ width: 140 }} value={status} onChange={setStatus}
            options={Object.entries(CONTRACT_STATUS).map(([k, v]) => ({ value: k, label: v.label }))} />
          <Select allowClear placeholder={tx("ينتهي خلال")} style={{ width: 140 }} value={expiring} onChange={setExpiring}
            options={[30, 60, 90].map(n => ({ value: n, label: tx("{0} يوم", [n]) }))} />
          {(status || expiring || overdueOnly || buildingId) && <Button onClick={() => { resetFilters(); setBuildingId(undefined); }}>{tx("مسح الفلاتر")}</Button>}
        </Space>
        <Table rowKey="id" size="middle" loading={loading} dataSource={shown} scroll={{ x: 1100 }}
          locale={{ emptyText: <Empty description={tx("لا توجد عقود")} /> }}
          pagination={{ pageSize: 20, showTotal: t => tx("{0} عقد", [t]) }}
          onRow={r => ({ onClick: () => (r.kind === 'units' ? setOpenId(r.id) : navigate(`/${r.kind === 'villa' ? 'villas' : 'restaurants'}?id=${r.premisesId}`)), style: { cursor: 'pointer', background: Number(r.overdueAmount) > 0 ? '#fff8f8' : undefined } })}
          columns={[
            { title: tx("رقم العقد"), dataIndex: 'contractNo', render: v => <Text strong style={{ fontFamily: 'monospace', fontSize: 12, color: PRIMARY }}>{v}</Text> },
            { title: tx("العميل"), dataIndex: 'tenant' },
            { title: tx("المبنى / الوحدة"), key: 'u', render: (_, r) => r.kind === 'units'
              ? <div>{r.building}<div style={{ fontSize: 11, color: '#888' }}>{tx("وحدة")} {r.unit}{r.meter ? ` · ${r.meter}` : ''}</div></div>
              : <div>{r.building}<div style={{ fontSize: 11, color: '#888' }}><Tag color={r.kind === 'villa' ? 'green' : 'volcano'} style={{ fontSize: 10 }}>{r.kind === 'villa' ? tx("فيلا") : tx("مطعم")}</Tag>{r.premisesCode}</div></div> },
            { title: tx("الفترة"), key: 'p', render: (_, r) => {
              const d = daysLeft(r.endDate);
              return <div style={{ fontSize: 12 }}>{d10(r.startDate)} → {endDateText(r.endDate)}
                {r.isActive && d != null && d >= 0 && d <= 60 && <div><Tag color={d <= 30 ? 'volcano' : 'orange'} style={{ fontSize: 10 }}>{tx("ينتهي خلال {0} يوم", [d])}</Tag></div>}</div>;
            } },
            { title: tx("الرسوم / السعر"), dataIndex: 'monthlyFee', render: (v, r) => r.kind === 'units' ? money(v)
              : <span>{Number(r.pricePerLitre).toLocaleString()} {tx("د.إ / لتر")}<div style={{ fontSize: 11, color: '#888' }}>{tx("حسب التعبئة")}</div></span> },
            { title: tx("الرصيد"), dataIndex: 'balanceAmount', render: (v, r) => r.kind !== 'units'
              ? <span style={{ fontSize: 12 }}>{tx("مفوتر")} {money(r.invoicedTotal)}</span> : <div><Text strong style={{ color: Number(v) > 0 ? '#d4380d' : '#52c41a' }}>{money(v)}</Text>
              {Number(r.overdueAmount) > 0 && <div style={{ fontSize: 11, color: '#ff4d4f' }}>{tx("متأخر")} {money(r.overdueAmount)}</div>}</div> },
            { title: tx("السداد"), dataIndex: 'paymentStatus', render: (v, r) => { const s = v != null && !(Number(r.invoiced) > 0) ? 'none' : v; return s == null ? <Text type="secondary">—</Text> : <Tag color={PAY_STATUS[s]?.color}>{PAY_STATUS[s]?.label ?? s}</Tag>; } },
            { title: tx("الحالة"), dataIndex: 'status', render: s => <Tag color={CONTRACT_STATUS[s]?.color}>{CONTRACT_STATUS[s]?.label ?? s}</Tag> },
          ]} />
      </Card>

      <ContractDrawer contractId={openId} onClose={() => setOpenId(null)} onChanged={refresh} onOpenUnit={id => openUnit(id)} onOpenCustomer={id => setCustomerId(id)} />
      <CustomerDrawer customerId={customerId} onClose={() => setCustomerId(null)} onChanged={refresh} />
      <UnitProfileDrawer unit={unit} buildingName={unit?.buildingName} canManage={can('buildings.manage') || can('contracts.manage')} openAction={unitAction}
        onClose={() => { setUnit(null); setUnitAction(null); }}
        onChanged={() => { refresh(); unit && unitsApi.get(unit.id).then(setUnit).catch(() => undefined); }} />

      <Modal open={newOpen} title={tx("عقد توريد جديد — اختر المبنى والوحدة")} okText={tx("متابعة")} cancelText={tx("إلغاء")} okButtonProps={{ disabled: !newUnit }}
        onCancel={() => setNewOpen(false)} onOk={() => { setNewOpen(false); if (newUnit) openUnit(newUnit, 'tenant'); }}>
        <Text type="secondary" style={{ fontSize: 12, display: 'block', marginBottom: 10 }}>{tx("يُنشأ العقد من ملف الوحدة: المستأجر، الرسوم، الشروط والأحكام، والعداد.")}</Text>
        <Select style={{ width: '100%', marginBottom: 10 }} showSearch optionFilterProp="label" placeholder={tx("المبنى")} value={newBuilding} onChange={setNewBuilding}
          options={buildings.filter(b => b.isActive !== false).map(b => ({ value: b.id, label: tx("{0} — {1} ({2} شاغرة)", [b.code, b.name ?? '', b.vacant ?? 0]) }))} />
        <Select style={{ width: '100%' }} showSearch optionFilterProp="label" placeholder={tx("الوحدة الشاغرة")} value={newUnit} onChange={setNewUnit} disabled={!newBuilding}
          notFoundContent={tx("لا توجد وحدات شاغرة في هذا المبنى")}
          options={vacant.map(u => ({ value: u.id, label: tx("وحدة {0}{1}{2}", [u.no, u.floor != null ? tx(" — طابق {0}", [u.floor]) : '', u.typeLabel ? ` — ${u.typeLabel}` : '']) }))} />
      </Modal>
    </div>
  );
}
