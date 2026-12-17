import { useCallback, useEffect, useMemo, useState } from 'react';
import dayjs from 'dayjs';
import {
  Row, Col, Card, Table, Button, Tag, Input, InputNumber, Select, Space, Typography, Tooltip, Progress, Segmented, Alert, Modal, Form, Switch,
  Popconfirm, message,
} from 'antd';
import {
  FireOutlined, ReloadOutlined, PlusOutlined, ShopOutlined, BankOutlined, TeamOutlined, BellOutlined, StopOutlined,
  SafetyCertificateOutlined, CheckCircleOutlined, EditOutlined, DeleteOutlined, DashboardOutlined,
} from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import { api, errorMessage, type Paged } from '../../api/client';
import { useReference, locName } from '../../api/reference';
import { useAuth } from '../../auth/AuthContext';
import { RefillRequestDrawer, mapLiveRefill, type RefillRequestItem } from '../Buildings/RefillRequestDrawer';
import { phoneRule, arabicRule, englishRule } from '../../utils/validators';
import { tx } from '../../utils/tx';

const { Title, Text } = Typography;
const PRIMARY = '#1a5c2a';
const PRIMARY_LIGHT = '#e8f5e9';
const cardStyle = { borderRadius: 14, border: 'none', boxShadow: '0 1px 6px rgba(0,0,0,0.07)' } as const;
const d10 = (v: any) => (v ? String(v).slice(0, 10) : '—');
const dt = (v: any) => (v ? dayjs(v).format('YYYY-MM-DD HH:mm') : '—');
const num = (v: any) => Number(v ?? 0).toLocaleString();

/** UAT R2-04: the three refill workflows. */
export type RefillType = 'building' | 'third_party' | 'supplier';
export const REFILL_TYPE_META: Record<RefillType, { label: string; color: string; icon: React.ReactNode }> = {
  building:    { label: tx("مبنى — بن سدرة"), color: 'green', icon: <BankOutlined /> },
  third_party: { label: tx("مبنى — شركة طرف ثالث"), color: 'purple', icon: <TeamOutlined /> },
  supplier:    { label: tx("محطة غاز — طلب مورد"), color: 'blue', icon: <ShopOutlined /> },
};

const DOC_PROBLEM: Record<string, string> = {
  missing: tx("غير موجودة"), expired: tx("منتهية"), not_yet_valid: tx("لم تبدأ صلاحيتها بعد"), pending: tx("قيد الإصدار"), no_expiry: tx("بدون تاريخ انتهاء"),
};

interface StationOption { id: number; code: string; name: string; tanks: any[] }

/**
 * Refilling Requests (/refilling-requests) — UAT R2-04.
 * One list for Bin Sidra building refills, third-party building refills and supplier refills of gas stations,
 * the refill alerts (sent only while the building's NOC and Istifa are both valid), and the gas stations with their tanks.
 */
export default function RefillingRequestsPage() {
  const { i18n } = useTranslation();
  const isAr = i18n.language === 'ar';
  const { can } = useAuth();
  const canManage = can('tanks.manage');
  const [params, setParams] = useSearchParams();
  const [view, setView] = useState<'requests' | 'alerts' | 'stations'>(params.get('tab') === 'alerts' ? 'alerts' : params.get('tab') === 'stations' ? 'stations' : 'requests');
  const [key, setKey] = useState(0);
  const reload = () => setKey(k => k + 1);

  // ---- KPIs
  const [counts, setCounts] = useState<{ building: number; third_party: number; supplier: number; sent: number; withheld: number } | null>(null);
  useEffect(() => {
    const open = (type: RefillType) => api<Paged<any>>('/refill-requests', { query: { type, openOnly: true, pageSize: 1 } }).then(r => r.total).catch(() => 0);
    Promise.all([open('building'), open('third_party'), open('supplier'), api<{ sent: number; withheld: number }>('/refill-alerts/summary').catch(() => ({ sent: 0, withheld: 0 }))])
      .then(([b, t, s, a]) => setCounts({ building: b, third_party: t, supplier: s, sent: a.sent, withheld: a.withheld }));
  }, [key]);

  // ---- drawer (any request type)
  const [selected, setSelected] = useState<RefillRequestItem | null>(null);
  const openRequest = useCallback(async (id: number | string) => {
    try { setSelected(mapLiveRefill(await api<any>(`/refill-requests/${id}`))); } catch (e) { message.error(errorMessage(e)); }
  }, []);
  useEffect(() => {
    const id = params.get('open');
    if (id) { openRequest(id); params.delete('open'); setParams(params, { replace: true }); }
  }, [params, setParams, openRequest]);

  // ---- supplier request modal
  const [supplierOpen, setSupplierOpen] = useState<{ stationId?: number; tankId?: number } | null>(null);

  const kpiCards = [
    { title: tx("مباني — بن سدرة"), value: counts?.building ?? 0, sub: tx("طلبات مفتوحة"), color: PRIMARY, bg: PRIMARY_LIGHT, icon: <BankOutlined /> },
    { title: tx("مباني — شركات طرف ثالث"), value: counts?.third_party ?? 0, sub: tx("طلبات مفتوحة"), color: '#722ed1', bg: '#f9f0ff', icon: <TeamOutlined /> },
    { title: tx("محطات الغاز — الموردون"), value: counts?.supplier ?? 0, sub: tx("طلبات مفتوحة"), color: '#1677ff', bg: '#e6f4ff', icon: <ShopOutlined /> },
    { title: tx("تنبيهات تعبئة مرسلة"), value: counts?.sent ?? 0, sub: tx("{0} محجوبة — المستندات غير سارية", [counts?.withheld ?? 0]), color: '#fa8c16', bg: '#fff7e6', icon: <BellOutlined />, onClick: () => setView('alerts') },
  ];

  return (
    <div style={{ padding: '20px 24px', background: '#f7f8fa', minHeight: '100vh' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 24, gap: 12, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{ width: 44, height: 44, borderRadius: 12, background: '#fff7e6', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 22, color: '#fa8c16' }}>
            <FireOutlined />
          </div>
          <div>
            <Title level={4} style={{ margin: 0, color: '#1a1a2e' }}>{tx("طلبات التعبئة")}</Title>
            <Text type="secondary" style={{ fontSize: 13 }}>{tx("تعبئة مباني بن سدرة، التعبئة عبر شركات طرف ثالث، وطلبات الموردين لمحطات الغاز — في قائمة واحدة")}</Text>
          </div>
        </div>
        <Space wrap>
          <Tooltip title={tx("تحديث")}><Button icon={<ReloadOutlined />} size="large" style={{ borderRadius: 10, height: 42 }} onClick={reload} /></Tooltip>
          {canManage && (
            <Button type="primary" icon={<PlusOutlined />} size="large" onClick={() => setSupplierOpen({})}
              style={{ background: PRIMARY, borderColor: PRIMARY, borderRadius: 10, fontWeight: 600, height: 42, paddingInline: 20 }}>
              {tx("إنشاء طلب تعبئة من مورد")}
            </Button>
          )}
        </Space>
      </div>

      <Row gutter={[16, 16]} style={{ marginBottom: 20 }}>
        {kpiCards.map(k => (
          <Col xs={24} sm={12} lg={6} key={k.title}>
            <Card style={{ ...cardStyle, cursor: k.onClick ? 'pointer' : undefined }} styles={{ body: { padding: 18 } }} onClick={k.onClick}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div>
                  <Text style={{ fontSize: 12, color: '#888' }}>{k.title}</Text>
                  <div style={{ fontSize: 26, fontWeight: 700, color: k.color, lineHeight: 1.3 }}>{k.value}</div>
                  <Text style={{ fontSize: 11.5, color: '#999' }}>{k.sub}</Text>
                </div>
                <div style={{ width: 42, height: 42, borderRadius: 10, background: k.bg, color: k.color, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 20 }}>{k.icon}</div>
              </div>
            </Card>
          </Col>
        ))}
      </Row>

      <Segmented value={view} onChange={v => setView(v as any)} style={{ marginBottom: 16 }}
        options={[
          { value: 'requests', label: <Space><FireOutlined />{tx("طلبات التعبئة")}</Space> },
          { value: 'alerts', label: <Space><BellOutlined />{tx("تنبيهات التعبئة")}</Space> },
          { value: 'stations', label: <Space><ShopOutlined />{tx("محطات الغاز")}</Space> },
        ]} />

      {view === 'requests' && <RequestsTab reloadKey={key} onOpen={r => openRequest(r.id)} />}
      {view === 'alerts' && <AlertsTab reloadKey={key} onChanged={reload} />}
      {view === 'stations' && <StationsTab reloadKey={key} canManage={canManage} isAr={isAr} onChanged={reload}
        onNewRequest={(stationId, tankId) => setSupplierOpen({ stationId, tankId })} onOpenRequest={openRequest} />}

      <RefillRequestDrawer open={!!selected} request={selected} live onClose={() => { setSelected(null); reload(); }}
        onUpdate={u => setSelected(u)} />
      {supplierOpen && (
        <SupplierRequestModal initial={supplierOpen} onClose={() => setSupplierOpen(null)}
          onCreated={async id => { setSupplierOpen(null); reload(); await openRequest(id); }} />
      )}
    </div>
  );
}

// =====================================================================================================================
// Requests: all three workflows in one list
// =====================================================================================================================

function RequestsTab({ reloadKey, onOpen }: { reloadKey: number; onOpen: (r: any) => void }) {
  const [rows, setRows] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [type, setType] = useState<RefillType | 'all'>('all');
  const [state, setState] = useState<'open' | 'completed' | 'cancelled' | 'all'>('open');
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState<string>();
  useEffect(() => { const t = setTimeout(() => { setSearch(searchInput.trim() || undefined); setPage(1); }, 400); return () => clearTimeout(t); }, [searchInput]);

  const load = useCallback((p: number) => {
    setLoading(true);
    api<Paged<any>>('/refill-requests', { query: {
      page: p, pageSize: 20, search, type: type === 'all' ? undefined : type,
      openOnly: state === 'open' ? true : undefined, status: state === 'completed' || state === 'cancelled' ? state : undefined,
    } })
      .then(r => { setRows(r.items); setTotal(r.total); setPage(p); })
      .catch(e => message.error(errorMessage(e))).finally(() => setLoading(false));
  }, [search, type, state]);
  useEffect(() => { load(1); }, [load, reloadKey]);

  const columns = [
    { title: tx("رقم الطلب"), dataIndex: 'requestNo', width: 130, render: (v: string) => <Text strong style={{ fontFamily: 'monospace' }}>{v}</Text> },
    { title: tx("النوع"), dataIndex: 'requestType', width: 190, render: (v: RefillType) => { const m = REFILL_TYPE_META[v] ?? REFILL_TYPE_META.building; return <Tag color={m.color} icon={m.icon}>{m.label}</Tag>; } },
    { title: tx("الموقع"), key: 'site', render: (_: any, r: any) => r.gasStation
        ? <Space size={4}><ShopOutlined style={{ color: '#1677ff' }} /><span>{r.gasStation}</span><Text type="secondary" style={{ fontSize: 11 }}>{r.gasStationCode}</Text></Space>
        : r.building ? <Space size={4}><BankOutlined style={{ color: PRIMARY }} /><span>{r.building}</span><Text type="secondary" style={{ fontSize: 11 }}>{r.buildingCode}</Text></Space> : '—' },
    { title: tx("الخزان"), dataIndex: 'tank', width: 90 },
    { title: tx("الشركة / المورد"), dataIndex: 'company', render: (v: string) => v ?? <Text type="secondary">{tx("لم يُحدد بعد")}</Text> },
    { title: tx("الكمية (لتر)"), dataIndex: 'requestedQty', width: 110, render: (v: number) => num(v) },
    { title: tx("الحالة"), key: 'st', width: 190, render: (_: any, r: any) => (<>
        <Tag color={r.status === 'completed' ? 'success' : r.status === 'cancelled' ? 'default' : r.status === 'pending_approval' ? 'orange' : 'processing'}>{r.statusLabel ?? r.status}</Tag>
          {r.onHold && <Tooltip title={r.holdReasonText}><Tag color="warning" icon={<StopOutlined />}>{tx("معلّق")}</Tag></Tooltip>}
          {r.isAuto && <Tag color="geekblue">{tx("تلقائي")}</Tag>}</>) },
    { title: tx("تاريخ الطلب"), dataIndex: 'requestDate', width: 110, render: d10 },
  ];

  return (
    <Card style={cardStyle} styles={{ body: { padding: 16 } }}>
      <Space wrap style={{ marginBottom: 12 }}>
        <Input.Search allowClear placeholder={tx("بحث برقم الطلب أو المبنى أو المحطة أو الشركة…")} style={{ width: 300 }} value={searchInput} onChange={e => setSearchInput(e.target.value)} />
        <Select value={type} onChange={v => { setType(v); setPage(1); }} style={{ width: 220 }}
          options={[{ value: 'all', label: tx("كل الأنواع") }, ...(Object.keys(REFILL_TYPE_META) as RefillType[]).map(k => ({ value: k, label: REFILL_TYPE_META[k].label }))]} />
        <Segmented value={state} onChange={v => { setState(v as any); setPage(1); }}
          options={[{ value: 'open', label: tx("مفتوحة") }, { value: 'completed', label: tx("مكتملة") }, { value: 'cancelled', label: tx("ملغاة") }, { value: 'all', label: tx("الكل") }]} />
      </Space>
      <Table rowKey="id" size="middle" loading={loading} dataSource={rows} columns={columns as any} scroll={{ x: 1000 }}
        onRow={r => ({ onClick: () => onOpen(r), style: { cursor: 'pointer' } })}
        pagination={{ current: page, pageSize: 20, total, showSizeChanger: false, onChange: load }} />
    </Card>
  );
}

// =====================================================================================================================
// Refill alerts (R2-04.1): sent only while NOC and Istifa are both valid
// =====================================================================================================================

function AlertsTab({ reloadKey, onChanged }: { reloadKey: number; onChanged: () => void }) {
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [checking, setChecking] = useState(false);
  const [status, setStatus] = useState<'all' | 'sent' | 'withheld'>('all');
  const [openOnly, setOpenOnly] = useState(true);

  const load = useCallback(() => {
    setLoading(true);
    api<Paged<any>>('/refill-alerts', { query: { pageSize: 0, openOnly, status: status === 'all' ? undefined : status } })
      .then(r => setRows(r.items)).catch(e => message.error(errorMessage(e))).finally(() => setLoading(false));
  }, [status, openOnly]);
  useEffect(() => { load(); }, [load, reloadKey]);

  const check = async () => {
    setChecking(true);
    try {
      const r = await api<{ checked: number; sent: number; withheld: number; resolved: number; created?: number }>('/refill-alerts/check', { method: 'POST' });
      message.success(tx("تم الفحص: {0} خزان — {1} تنبيه أُرسل، {2} محجوب، {3} طلب أُنشئ", [r.checked, r.sent, r.withheld, r.created ?? 0]));
      onChanged(); load();
    } catch (e) { message.error(errorMessage(e)); }
    setChecking(false);
  };

  const doc = (valid: boolean, expiry: string | null, problem?: string) => valid
    ? <Tag color="success" icon={<CheckCircleOutlined />}>{tx("سارية حتى {0}", [d10(expiry)])}</Tag>
    : <Tag color="error" icon={<StopOutlined />}>{problem ? DOC_PROBLEM[problem] ?? problem : tx("غير سارية")}{expiry ? ` (${d10(expiry)})` : ''}</Tag>;
  const problemOf = (reason: string | null, docKey: 'noc' | 'istifa') =>
    (reason ?? '').split(',').map(p => p.split(':')).find(([d]) => d === docKey)?.[1];

  const columns = [
    { title: tx("المبنى"), key: 'b', render: (_: any, r: any) => <Space size={4}><BankOutlined style={{ color: PRIMARY }} />{r.building}<Text type="secondary" style={{ fontSize: 11 }}>{r.buildingCode}</Text></Space> },
    { title: tx("الخزان"), dataIndex: 'tankNo', width: 80 },
    { title: tx("المستوى"), key: 'lv', width: 150, render: (_: any, r: any) => (
        <Tooltip title={`${num(r.levelLitres)} / ${num(r.capacity)} ${tx("لتر")}`}>
          <Progress percent={Math.round(Number(r.levelPct ?? 0))} size="small" strokeColor="#ff4d4f" format={p => `${p}%`} />
        </Tooltip>) },
    { title: tx("شهادة عدم الممانعة (NOC)"), key: 'noc', width: 190, render: (_: any, r: any) => doc(r.nocValid, r.nocExpiry, problemOf(r.reason, 'noc')) },
    { title: tx("الاستيفاء"), key: 'ist', width: 190, render: (_: any, r: any) => doc(r.istifaValid, r.istifaExpiry, problemOf(r.reason, 'istifa')) },
    { title: tx("التنبيه"), key: 'st', width: 160, render: (_: any, r: any) => r.resolvedAt
        ? <Tag>{r.resolution === 'refill_requested' ? tx("أُنشئ طلب تعبئة") : r.resolution === 'level_restored' ? tx("عاد المستوى طبيعياً") : tx("مغلق")}</Tag>
        : r.status === 'sent'
          ? <Tag color="orange" icon={<BellOutlined />}>{tx("أُرسل")}</Tag>
          : <Tooltip title={r.reasonText}><Tag color="default" icon={<StopOutlined />}>{tx("محجوب")}</Tag></Tooltip> },
    { title: tx("وقت الإرسال / آخر فحص"), key: 't', width: 170, render: (_: any, r: any) => <Text style={{ fontSize: 12 }}>{dt(r.sentAt ?? r.checkedAt)}</Text> },
  ];

  return (
    <Card style={cardStyle} styles={{ body: { padding: 16 } }}>
      <Alert type="info" showIcon icon={<SafetyCertificateOutlined />} style={{ marginBottom: 12 }}
        message={tx("يُرسل تنبيه التعبئة (البوابة وتطبيق الجوال) فقط عندما يحتاج خزان المبنى إلى تعبئة وتكون شهادة عدم الممانعة (NOC) والاستيفاء ساريتين كلتاهما في تاريخ التنبيه. إذا كانت إحداهما غير موجودة أو منتهية يُحجب التنبيه.")}
        description={tx("أضف الشهادتين من ملف المبنى ← الدفاع المدني (نوع الشهادة: NOC أو استيفاء). يُعاد الفحص كل 15 دقيقة، وبعد كل قراءة مستوى، وبعد أي تعديل على الشهادتين.")} />
      <Alert type="info" showIcon icon={<FireOutlined />} style={{ marginBottom: 12 }}
        message={tx("عند وصول خزان المبنى إلى مستوى التعبئة ينشئ النظام طلب التعبئة تلقائياً (حتى 80% من السعة ويمكن تعديل الكمية). إذا لم تكن المستندات سارية يُنشأ الطلب معلّقاً ويُفعَّل تلقائياً عند تجديدها.")} />
      <Space wrap style={{ marginBottom: 12 }}>
        <Segmented value={status} onChange={v => setStatus(v as any)}
          options={[{ value: 'all', label: tx("الكل") }, { value: 'sent', label: tx("مرسلة") }, { value: 'withheld', label: tx("محجوبة") }]} />
        <Space size={6}><Switch size="small" checked={openOnly} onChange={setOpenOnly} /><Text>{tx("المفتوحة فقط")}</Text></Space>
        <Button icon={<ReloadOutlined />} loading={checking} onClick={check}>{tx("فحص الآن")}</Button>
      </Space>
      <Table rowKey="id" size="middle" loading={loading} dataSource={rows} columns={columns as any} scroll={{ x: 1100 }} pagination={{ pageSize: 20, hideOnSinglePage: true }}
        locale={{ emptyText: tx("لا توجد خزانات مبانٍ تحتاج إلى تعبئة حالياً") }} />
    </Card>
  );
}

// =====================================================================================================================
// Gas stations (R2-04.3) and their tanks
// =====================================================================================================================

function StationsTab({ reloadKey, canManage, isAr, onChanged, onNewRequest, onOpenRequest }: {
  reloadKey: number; canManage: boolean; isAr: boolean; onChanged: () => void;
  onNewRequest: (stationId: number, tankId?: number) => void; onOpenRequest: (id: number) => void;
}) {
  const { i18n } = useTranslation();
  const { data: ref } = useReference(i18n.language);
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [editing, setEditing] = useState<any | null>(null);
  const [saving, setSaving] = useState(false);
  const [form] = Form.useForm();
  const [details, setDetails] = useState<Record<number, any>>({});
  const [tankFor, setTankFor] = useState<number | null>(null);
  const [tankForm] = Form.useForm();
  const [reading, setReading] = useState<any | null>(null);
  const [readingForm] = Form.useForm();

  const load = useCallback(() => {
    setLoading(true);
    api<Paged<any>>('/gas-stations', { query: { pageSize: 0 } })
      .then(r => setRows(r.items)).catch(e => message.error(errorMessage(e))).finally(() => setLoading(false));
  }, []);
  useEffect(() => { load(); setDetails({}); }, [load, reloadKey]);
  const loadDetail = (id: number) => api<any>(`/gas-stations/${id}`).then(d => setDetails(p => ({ ...p, [id]: d }))).catch(e => message.error(errorMessage(e)));
  const refresh = (id?: number) => { load(); if (id) loadDetail(id); onChanged(); };

  const openEdit = (s?: any) => {
    form.resetFields();
    form.setFieldsValue(s ? { ...s } : { isActive: true, branchId: ref?.branches?.[0]?.id });
    setEditing(s ?? {});
  };
  const save = async () => {
    const v = await form.validateFields();
    setSaving(true);
    try {
      if (editing?.id) await api(`/gas-stations/${editing.id}`, { method: 'PUT', body: v });
      else await api('/gas-stations', { method: 'POST', body: v });
      message.success(tx("تم الحفظ"));
      setEditing(null); refresh(editing?.id);
    } catch (e) { message.error(errorMessage(e), 6); }
    setSaving(false);
  };
  const remove = async (id: number) => {
    try { await api(`/gas-stations/${id}`, { method: 'DELETE' }); message.success(tx("تم الحذف")); refresh(); }
    catch (e) { message.error(errorMessage(e), 6); }
  };
  const addTank = async () => {
    const v = await tankForm.validateFields();
    try {
      await api(`/gas-stations/${tankFor}/tanks`, { method: 'POST', body: v });
      message.success(tx("تمت إضافة الخزان"));
      const id = tankFor!; setTankFor(null); refresh(id);
    } catch (e) { message.error(errorMessage(e), 6); }
  };
  const removeTank = async (stationId: number, tankId: number) => {
    try { await api(`/gas-stations/${stationId}/tanks/${tankId}`, { method: 'DELETE' }); refresh(stationId); }
    catch (e) { message.error(errorMessage(e), 6); }
  };
  const saveReading = async () => {
    const v = await readingForm.validateFields();
    try {
      await api(`/tanks/${reading.tank.id}/levels`, { method: 'POST', body: { levelLitres: v.levelLitres, eventType: 'manual_reading', eventDate: v.eventDate ? dayjs(v.eventDate).toISOString() : undefined, notes: v.notes || null } });
      message.success(tx("تم تسجيل القراءة"));
      const sid = reading.stationId; setReading(null); refresh(sid);
    } catch (e) { message.error(errorMessage(e), 6); }
  };

  const tankColumns = (stationId: number) => [
    { title: tx("الخزان"), key: 'no', render: (_: any, r: any) => <Text strong>{r.tank.tankNo}</Text> },
    { title: tx("نوع الغاز"), key: 'g', render: (_: any, r: any) => r.tank.gasTypeName ?? r.tank.gasType },
    { title: tx("السعة (لتر)"), key: 'c', render: (_: any, r: any) => num(r.tank.capacityLitres) },
    { title: tx("المستوى الحالي"), key: 'l', width: 200, render: (_: any, r: any) => (
        <Tooltip title={`${num(r.tank.currentLevel)} ${tx("لتر")}${r.tank.levelEstimated ? ` — ${tx("تقديري")}` : ''}`}>
          <Progress percent={Math.round(Number(r.tank.levelPct ?? 0))} size="small" status={r.tank.status === 'low' ? 'exception' : 'normal'} strokeColor={r.tank.status === 'low' ? undefined : PRIMARY} />
        </Tooltip>) },
    { title: tx("الحالة"), key: 's', render: (_: any, r: any) => <Tag color={r.tank.status === 'low' ? 'error' : r.tank.status === 'ok' ? 'success' : 'default'}>{r.tank.statusLabel ?? r.tank.status}</Tag> },
    { title: tx("طلب مفتوح"), key: 'o', render: (_: any, r: any) => r.openRequestId ? <Button type="link" size="small" onClick={() => onOpenRequest(r.openRequestId)}>{r.openRequest}</Button> : '—' },
    { title: '', key: 'a', width: 260, render: (_: any, r: any) => canManage && (
        <Space size={4} wrap>
          <Button size="small" icon={<DashboardOutlined />} onClick={() => { readingForm.resetFields(); setReading({ stationId, tank: r.tank }); }}>{tx("قراءة")}</Button>
          {!r.openRequestId && <Button size="small" type="primary" ghost icon={<FireOutlined />} onClick={() => onNewRequest(stationId, r.tank.id)}>{tx("طلب تعبئة")}</Button>}
          <Popconfirm title={tx("حذف الخزان؟")} onConfirm={() => removeTank(stationId, r.tank.id)}><Button size="small" danger type="text" icon={<DeleteOutlined />} /></Popconfirm>
        </Space>) },
  ];

  const columns = [
    { title: tx("الرمز"), dataIndex: 'code', width: 100, render: (v: string) => <Text strong style={{ fontFamily: 'monospace' }}>{v}</Text> },
    { title: tx("المحطة"), dataIndex: 'name' },
    { title: tx("المدينة"), dataIndex: 'city', render: (v: string) => v ?? '—' },
    { title: tx("الخزانات"), dataIndex: 'tanks', width: 90 },
    { title: tx("المستوى"), key: 'lv', width: 180, render: (_: any, r: any) => r.capacity > 0
        ? <Tooltip title={`${num(r.level)} / ${num(r.capacity)} ${tx("لتر")}`}><Progress percent={Math.round(Number(r.levelPct))} size="small" strokeColor={PRIMARY} /></Tooltip> : '—' },
    { title: tx("خزانات منخفضة"), dataIndex: 'lowTanks', width: 120, render: (v: number) => v > 0 ? <Tag color="error">{v}</Tag> : <Tag color="success">0</Tag> },
    { title: tx("الحالة"), dataIndex: 'isActive', width: 90, render: (v: boolean) => v ? <Tag color="success">{tx("نشطة")}</Tag> : <Tag>{tx("موقوفة")}</Tag> },
    { title: '', key: 'a', width: 200, render: (_: any, r: any) => canManage && (
        <Space size={4} onClick={e => e.stopPropagation()}>
          <Button size="small" icon={<PlusOutlined />} onClick={() => { tankForm.resetFields(); tankForm.setFieldsValue({ gasType: 'LPG' }); setTankFor(r.id); }}>{tx("خزان")}</Button>
          <Button size="small" icon={<EditOutlined />} onClick={() => openEdit(r)} />
          <Popconfirm title={tx("حذف المحطة وخزاناتها؟")} onConfirm={() => remove(r.id)}><Button size="small" danger icon={<DeleteOutlined />} /></Popconfirm>
        </Space>) },
  ];

  const cityOptions = useMemo(() => (ref?.cities ?? []).map(c => ({ value: c.id, label: locName(c, isAr) })), [ref, isAr]);
  const gasOptions = useMemo(() => (ref?.gasTypes ?? []).map(g => ({ value: g.code, label: locName(g, isAr) || g.code })), [ref, isAr]);

  return (
    <Card style={cardStyle} styles={{ body: { padding: 16 } }}>
      <Space style={{ marginBottom: 12, width: '100%', justifyContent: 'space-between' }} wrap>
        <Text type="secondary">{tx("محطات الغاز التابعة لبن سدرة وخزاناتها — تُعبأ عبر طلبات الموردين.")}</Text>
        {canManage && <Button type="primary" icon={<PlusOutlined />} style={{ background: PRIMARY }} onClick={() => openEdit()}>{tx("محطة جديدة")}</Button>}
      </Space>
      <Table rowKey="id" size="middle" loading={loading} dataSource={rows} columns={columns as any} scroll={{ x: 1000 }} pagination={{ pageSize: 20, hideOnSinglePage: true }}
        locale={{ emptyText: tx("لا توجد محطات غاز — أضف محطة") }}
        expandable={{
          onExpand: (exp, r) => { if (exp && !details[r.id]) loadDetail(r.id); },
          expandedRowRender: r => (
            <Table rowKey={x => x.tank.id} size="small" pagination={false} dataSource={details[r.id]?.tanks ?? []} loading={!details[r.id]} columns={tankColumns(r.id) as any}
              locale={{ emptyText: tx("لا توجد خزانات — أضف خزاناً") }} />),
        }} />

      <Modal open={!!editing} title={editing?.id ? tx("تعديل المحطة {0}", [editing.code]) : tx("محطة غاز جديدة")} onOk={save} confirmLoading={saving}
        okText={tx("حفظ")} cancelText={tx("إلغاء")} onCancel={() => setEditing(null)} destroyOnClose width={620}>
        <Form form={form} layout="vertical">
          <Row gutter={12}>
            <Col span={12}><Form.Item name="nameAr" label={tx("اسم المحطة (عربي)")} rules={[arabicRule, { required: true, whitespace: true, message: tx("مطلوب") }]}><Input /></Form.Item></Col>
            <Col span={12}><Form.Item name="nameEn" label={tx("الاسم بالإنجليزية")} rules={[englishRule]}><Input dir="ltr" /></Form.Item></Col>
            <Col span={12}>
              <Form.Item name="branchId" label={tx("الفرع")} rules={[{ required: true, message: tx("الرجاء اختيار الفرع") }]}>
                <Select options={(ref?.branches ?? []).map(b => ({ value: b.id, label: locName(b, isAr) || b.code }))} />
              </Form.Item>
            </Col>
            <Col span={12}><Form.Item name="cityId" label={tx("المدينة")}><Select allowClear showSearch optionFilterProp="label" options={cityOptions} /></Form.Item></Col>
            <Col span={12}><Form.Item name="address" label={tx("العنوان")}><Input /></Form.Item></Col>
            <Col span={12}><Form.Item name="contactName" label={tx("مسؤول المحطة")}><Input /></Form.Item></Col>
            <Col span={12}><Form.Item name="contactPhone" label={tx("الهاتف")} rules={[phoneRule]}><Input dir="ltr" placeholder="+971 50 000 0000" /></Form.Item></Col>
            <Col span={24}><Form.Item name="notes" label={tx("ملاحظات")}><Input.TextArea rows={2} /></Form.Item></Col>
            <Col span={24}><Form.Item name="isActive" label={tx("نشطة")} valuePropName="checked"><Switch /></Form.Item></Col>
          </Row>
        </Form>
      </Modal>

      <Modal open={tankFor != null} title={tx("خزان جديد للمحطة")} onOk={addTank} okText={tx("إضافة")} cancelText={tx("إلغاء")} onCancel={() => setTankFor(null)} destroyOnClose>
        <Form form={tankForm} layout="vertical">
          <Row gutter={12}>
            <Col span={12}><Form.Item name="tankNo" label={tx("رقم الخزان")}><Input placeholder="T1" /></Form.Item></Col>
            <Col span={12}><Form.Item name="gasType" label={tx("نوع الغاز")} rules={[{ required: true, message: tx("مطلوب") }]}><Select options={gasOptions} /></Form.Item></Col>
            <Col span={12}><Form.Item name="capacityLitres" label={tx("السعة (لتر)")} rules={[{ required: true, message: tx("مطلوب") }]}><InputNumber min={1} style={{ width: '100%' }} /></Form.Item></Col>
            <Col span={12}>
              <Form.Item name="currentLevelLitres" label={tx("المستوى الحالي (لتر)")} dependencies={['capacityLitres']}
                rules={[({ getFieldValue }) => ({ validator: (_, v) => v == null || v <= (getFieldValue('capacityLitres') ?? 0) ? Promise.resolve() : Promise.reject(new Error(tx("المستوى أكبر من السعة"))) })]}>
                <InputNumber min={0} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
          </Row>
        </Form>
      </Modal>

      <Modal open={!!reading} title={tx("قراءة مستوى — خزان {0}", [reading?.tank?.tankNo ?? ''])} onOk={saveReading} okText={tx("حفظ")} cancelText={tx("إلغاء")} onCancel={() => setReading(null)} destroyOnClose>
        <Form form={readingForm} layout="vertical">
          <Form.Item name="levelLitres" label={tx("المستوى (لتر)")} rules={[{ required: true, message: tx("مطلوب") }]}><InputNumber min={0} max={Number(reading?.tank?.capacityLitres ?? undefined)} style={{ width: '100%' }} /></Form.Item>
          <Form.Item name="eventDate" label={tx("التاريخ والوقت")}><Input type="datetime-local" max={dayjs().format('YYYY-MM-DDTHH:mm')} /></Form.Item>
          <Form.Item name="notes" label={tx("ملاحظات")}><Input /></Form.Item>
        </Form>
      </Modal>
    </Card>
  );
}

// =====================================================================================================================
// Create supplier refill request (R2-04.3): gas station tank → same multi-step form as building refills
// =====================================================================================================================

function SupplierRequestModal({ initial, onClose, onCreated }: { initial: { stationId?: number; tankId?: number }; onClose: () => void; onCreated: (id: number) => void }) {
  const [form] = Form.useForm();
  const [stations, setStations] = useState<StationOption[]>([]);
  const [saving, setSaving] = useState(false);
  const stationId = Form.useWatch('stationId', form);
  useEffect(() => {
    api<StationOption[]>('/gas-stations/options').then(s => {
      setStations(s);
      const st = s.find(x => x.id === initial.stationId);
      const tank = st?.tanks.find(t => t.id === initial.tankId);
      form.setFieldsValue({ stationId: initial.stationId, tankId: initial.tankId,
        requestedQty: tank ? Math.max(0, Math.round(tank.capacityLitres - tank.currentLevel)) : undefined });
    }).catch(e => message.error(errorMessage(e)));
  }, [form, initial]);
  const tanks = stations.find(s => s.id === stationId)?.tanks ?? [];

  const submit = async () => {
    const v = await form.validateFields();
    setSaving(true);
    try {
      const r = await api<{ id: number }>('/refill-requests', { method: 'POST', body: {
        tankId: v.tankId, requestedQty: v.requestedQty, priority: v.priority, requestDate: v.requestDate || undefined, notes: v.notes || undefined, type: 'supplier',
      } });
      message.success(tx("تم إنشاء طلب التعبئة بنجاح"));
      onCreated(r.id);
    } catch (e) { message.error(errorMessage(e), 6); }
    setSaving(false);
  };

  return (
    <Modal open title={<Space><ShopOutlined style={{ color: '#1677ff' }} />{tx("طلب تعبئة من مورد — محطة غاز")}</Space>} onCancel={onClose} onOk={submit}
      okText={tx("إنشاء الطلب")} cancelText={tx("إلغاء")} okButtonProps={{ loading: saving, style: { background: PRIMARY } }} width={640} destroyOnClose>
      <Alert type="info" showIcon style={{ margin: '8px 0 14px', fontSize: 12 }}
        message={tx("بعد الإنشاء يُفتح الطلب بنفس مراحل تعبئة المباني: أمر الشراء للمورد ← الدفع ← استلام الغاز ← فاتورة الشراء ← جدولة التوصيل ← تعبئة خزان المحطة ← موافقة الإدارة.")} />
      <Form form={form} layout="vertical" initialValues={{ priority: 'medium', requestDate: dayjs().format('YYYY-MM-DD') }}>
        <Row gutter={12}>
          <Col span={12}>
            <Form.Item name="stationId" label={tx("محطة الغاز")} rules={[{ required: true, message: tx("اختر المحطة") }]}>
              <Select showSearch optionFilterProp="label" placeholder={tx("اختر المحطة…")} notFoundContent={tx("لا توجد محطات — أضفها من تبويب محطات الغاز")}
                options={stations.map(s => ({ value: s.id, label: `${s.code} — ${s.name}` }))} onChange={() => form.setFieldsValue({ tankId: undefined, requestedQty: undefined })} />
            </Form.Item>
          </Col>
          <Col span={12}>
            <Form.Item name="tankId" label={tx("الخزان")} rules={[{ required: true, message: tx("اختر الخزان") }]}>
              <Select placeholder={tx("اختر الخزان…")} disabled={!stationId} notFoundContent={tx("لا توجد خزانات لهذه المحطة")}
                options={tanks.map(t => ({ value: t.id, label: `${t.tankNo} — ${Math.round(Number(t.levelPct))}% (${num(t.currentLevel)} / ${num(t.capacityLitres)} ${tx("لتر")})` }))}
                onChange={(id: number) => { const t = tanks.find(x => x.id === id); if (t) form.setFieldsValue({ requestedQty: Math.max(0, Math.round(t.capacityLitres - t.currentLevel)) }); }} />
            </Form.Item>
          </Col>
          <Col span={12}><Form.Item name="requestedQty" label={tx("الكمية المطلوبة (لتر)")} rules={[{ required: true, message: tx("الكمية مطلوبة") }]}><InputNumber min={1} style={{ width: '100%' }} /></Form.Item></Col>
          <Col span={12}>
            <Form.Item name="priority" label={tx("الأولوية")}>
              <Select options={[{ value: 'low', label: tx("منخفض") }, { value: 'medium', label: tx("متوسط") }, { value: 'high', label: tx("عالي") }, { value: 'urgent', label: tx("عاجل") }]} />
            </Form.Item>
          </Col>
          <Col span={12}><Form.Item name="requestDate" label={tx("تاريخ الطلب")}><Input type="date" /></Form.Item></Col>
          <Col span={24}><Form.Item name="notes" label={tx("ملاحظات")}><Input.TextArea rows={2} placeholder={tx("اختياري")} /></Form.Item></Col>
        </Row>
      </Form>
    </Modal>
  );
}
