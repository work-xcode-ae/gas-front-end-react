import { useCallback, useEffect, useState } from 'react';
import { Alert, Button, Card, Col, DatePicker, Drawer, Empty, Form, Input, InputNumber, Modal, Popconfirm, Progress, Row, Segmented, Select, Space, Table, Tag, Tooltip, Typography, message } from 'antd';
import { CarOutlined, DashboardOutlined, DeleteOutlined, HistoryOutlined, MinusCircleOutlined, PrinterOutlined, ReloadOutlined, ShoppingOutlined, WarningOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { useNavigate } from 'react-router-dom';
import { api, errorMessage } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import { useSheetPrint } from '../../utils/printSheet';
import { tx } from '../../utils/tx';

const { Title, Text } = Typography;
const PRIMARY = '#1a5c2a';
const cardStyle = { borderRadius: 14, border: 'none', boxShadow: '0 1px 6px rgba(0,0,0,0.07)' } as const;
const num = (v: any) => Number(v ?? 0).toLocaleString(undefined, { maximumFractionDigits: 2 });
const dt = (v: any) => (v ? dayjs(v).format('YYYY-MM-DD HH:mm') : '—');
type MoveType = 'purchase' | 'delivery' | 'reading';
const TYPE: Record<MoveType, { label: string; color: string }> = {
  purchase: { label: tx("شراء / تعبئة الصهريج"), color: 'green' },
  delivery: { label: tx("تعبئة خزان"), color: 'orange' },
  reading: { label: tx("قراءة مستوى"), color: 'blue' },
};

/** M-04: gas level of each tanker and its statement of purchases and refills (/tankers). */
export default function TankersPage() {
  const { can } = useAuth();
  const canManage = can('tanks.manage');
  const [own, setOwn] = useState(true);
  const [data, setData] = useState<{ items: any[]; vehiclesWithoutCapacity: number }>({ items: [], vehiclesWithoutCapacity: 0 });
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState<any | null>(null);
  const [entry, setEntry] = useState<{ tanker: any; type: MoveType } | null>(null);
  const [key, setKey] = useState(0);
  const navigate = useNavigate();

  const load = useCallback(() => {
    setLoading(true);
    api<any>('/tankers', { query: { own } }).then(setData).catch(e => message.error(errorMessage(e))).finally(() => setLoading(false));
  }, [own]);
  useEffect(() => { load(); }, [load, key]);

  const t = data.items; const cap = t.reduce((n, x) => n + Number(x.capacity), 0), lvl = t.reduce((n, x) => n + (x.needsReading ? 0 : Number(x.level)), 0);
  const kpis = [
    { title: tx("الصهاريج"), value: t.length, sub: tx("السعة {0} لتر", [num(cap)]) },
    { title: tx("الغاز في الصهاريج الآن"), value: num(lvl), sub: cap > 0 ? `${Math.round(lvl * 100 / cap)}%` : '—' },
    { title: tx("مشتريات هذا الشهر (لتر)"), value: num(t.reduce((n, x) => n + Number(x.purchasedThisMonth), 0)), sub: tx("عُبّئت في الصهاريج") },
    { title: tx("تعبئات هذا الشهر (لتر)"), value: num(t.reduce((n, x) => n + Number(x.deliveredThisMonth), 0)), sub: tx("سُلّمت إلى الخزانات") },
  ];

  return (
    <div style={{ padding: '20px 24px', background: '#f7f8fa', minHeight: '100vh' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20, gap: 12, flexWrap: 'wrap' }}>
        <Space size={12}>
          <div style={{ width: 44, height: 44, borderRadius: 12, background: '#e8f5e9', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 22, color: PRIMARY }}><CarOutlined /></div>
          <div><Title level={4} style={{ margin: 0 }}>{tx("صهاريج الغاز")}</Title><Text type="secondary" style={{ fontSize: 13 }}>{tx("مستوى الغاز في كل صهريج وكشف المشتريات والتعبئات")}</Text></div>
        </Space>
        <Space wrap>
          <Segmented value={own ? 'own' : 'all'} onChange={v => setOwn(v === 'own')} options={[{ value: 'own', label: tx("صهاريجنا") }, { value: 'all', label: tx("الكل (مع الموردين)") }]} />
          <Button icon={<ReloadOutlined />} onClick={() => setKey(k => k + 1)}>{tx("تحديث")}</Button>
        </Space>
      </div>
      <Row gutter={[16, 16]} style={{ marginBottom: 20 }}>
        {kpis.map(k => <Col xs={12} lg={6} key={k.title}><Card style={cardStyle} styles={{ body: { padding: 16 } }}><Text style={{ fontSize: 12, color: '#888' }}>{k.title}</Text>
          <div style={{ fontSize: 24, fontWeight: 800, color: PRIMARY }}>{k.value}</div><Text type="secondary" style={{ fontSize: 11.5 }}>{k.sub}</Text></Card></Col>)}
      </Row>
      {data.vehiclesWithoutCapacity > 0 && <Alert type="info" showIcon style={{ marginBottom: 16 }} message={tx("{0} مركبة بدون سعة مسجلة لا تظهر هنا. إن كانت صهريج غاز فأدخل سعتها.", [data.vehiclesWithoutCapacity])}
        action={<Button size="small" onClick={() => navigate('/vehicles')}>{tx("إدارة المركبات")}</Button>} />}
      <Card style={cardStyle} styles={{ body: { padding: 16 } }}>
        <Table<any> rowKey="id" size="middle" loading={loading} dataSource={t} scroll={{ x: 1100 }} pagination={false} locale={{ emptyText: <Empty description={tx("لا توجد صهاريج — أدخل سعة المركبة في «إدارة المركبات»")} /> }}
          columns={[
            { title: tx("الصهريج"), key: 'p', render: (_, r) => <div><a onClick={() => setOpen(r)} style={{ fontWeight: 600, color: PRIMARY }}>{r.plateNo}</a><div style={{ fontSize: 11, color: '#999' }}>{r.owned ? r.driver ?? '' : r.owner}</div></div> },
            { title: tx("السعة (لتر)"), dataIndex: 'capacity', render: num },
            { title: tx("المستوى الحالي"), key: 'l', width: 230, render: (_, r) => r.needsReading
              ? <Tooltip title={tx("المستوى المحسوب {0} لتر غير ممكن: توجد حركة غير مسجلة. سجّل قراءة المستوى لتصحيحه.", [num(r.level)])}><Tag color="error" icon={<WarningOutlined />}>{tx("يحتاج إلى قراءة")}</Tag></Tooltip>
              : <div><Progress percent={Number(r.levelPct)} size="small" strokeColor={PRIMARY} /><div style={{ fontSize: 11, color: '#999' }}>{r.hasMovements ? `${num(r.level)} / ${num(r.capacity)} ${tx("لتر")}` : tx("لا توجد حركات بعد")}</div></div> },
            { title: tx("آخر شراء"), key: 'b', render: (_, r) => r.lastPurchaseAt ? <div>{num(r.lastPurchaseLitres)} {tx("لتر")}<div style={{ fontSize: 11, color: '#999' }}>{dt(r.lastPurchaseAt)}</div></div> : '—' },
            { title: tx("آخر تعبئة"), key: 'f', render: (_, r) => r.lastRefillAt ? <div>{num(r.lastRefillLitres)} {tx("لتر")}<div style={{ fontSize: 11, color: '#999' }}>{dt(r.lastRefillAt)}</div></div> : '—' },
            { title: '', key: 'a', width: 330, render: (_, r) => <Space size={4} wrap>
              <Button size="small" icon={<HistoryOutlined />} onClick={() => setOpen(r)}>{tx("كشف الحركة")}</Button>
              {canManage && <Button size="small" icon={<ShoppingOutlined />} onClick={() => setEntry({ tanker: r, type: 'purchase' })}>{tx("شراء")}</Button>}
              {canManage && <Button size="small" icon={<DashboardOutlined />} onClick={() => setEntry({ tanker: r, type: 'reading' })}>{tx("قراءة")}</Button>}</Space> },
          ]} />
      </Card>
      {open && <Statement tanker={open} reloadKey={key} canManage={canManage} onClose={() => setOpen(null)} onEntry={type => setEntry({ tanker: open, type })} onChanged={() => setKey(k => k + 1)} />}
      {entry && <EntryModal {...entry} onClose={() => setEntry(null)} onSaved={() => { setEntry(null); setKey(k => k + 1); }} />}
    </div>
  );
}

function Statement({ tanker, reloadKey, canManage, onClose, onEntry, onChanged }: { tanker: any; reloadKey: number; canManage: boolean; onClose: () => void; onEntry: (t: MoveType) => void; onChanged: () => void }) {
  const [range, setRange] = useState<[dayjs.Dayjs, dayjs.Dayjs]>([dayjs().subtract(1, 'month'), dayjs()]);
  const [s, setS] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  useSheetPrint(true);
  useEffect(() => {
    setLoading(true);
    api<any>(`/tankers/${tanker.id}/statement`, { query: { from: range[0].format('YYYY-MM-DD'), to: range[1].format('YYYY-MM-DD') } }).then(setS).catch(e => message.error(errorMessage(e))).finally(() => setLoading(false));
  }, [tanker.id, range, reloadKey]);
  const del = async (id: number) => { try { await api(`/tankers/${tanker.id}/movements/${id}`, { method: 'DELETE' }); onChanged(); } catch (e) { message.error(errorMessage(e), 6); } };
  return (
    <Drawer open onClose={onClose} width={Math.min(window.innerWidth - 24, 1100)} title={<Space><CarOutlined style={{ color: PRIMARY }} />{tx("كشف حركة الصهريج {0}", [tanker.plateNo])}</Space>}
      extra={<Button icon={<PrinterOutlined />} onClick={() => window.print()}>{tx("طباعة")}</Button>}>
      <Space wrap style={{ marginBottom: 12 }}>
        <DatePicker.RangePicker value={range} allowClear={false} onChange={v => v && v[0] && v[1] && setRange([v[0], v[1]])} />
        {canManage && <>
          <Button icon={<ShoppingOutlined />} onClick={() => onEntry('purchase')}>{tx("تسجيل شراء")}</Button>
          <Button icon={<MinusCircleOutlined />} onClick={() => onEntry('delivery')}>{tx("تسجيل تفريغ")}</Button>
          <Button icon={<DashboardOutlined />} onClick={() => onEntry('reading')}>{tx("قراءة مستوى")}</Button></>}
      </Space>
      <div className="print-sheet">
        <div style={{ marginBottom: 10 }}><Text strong>{tx("كشف حركة الصهريج {0}", [tanker.plateNo])}</Text> <Text type="secondary">{range[0].format('YYYY-MM-DD')} → {range[1].format('YYYY-MM-DD')}</Text></div>
        {s && <Row gutter={[8, 8]} style={{ marginBottom: 12 }}>
          {[[tx("الرصيد الافتتاحي"), s.opening], [tx("المشتريات"), s.purchased], [tx("التعبئات"), s.delivered], [tx("تصحيح القراءات"), s.corrections], [tx("الرصيد الختامي"), s.closing]].map(([l, v]) =>
            <Col flex="1" key={l as string}><div style={{ background: '#f6faf6', borderRadius: 8, padding: '8px 12px' }}><Text type="secondary" style={{ fontSize: 11.5 }}>{l}</Text><div style={{ fontWeight: 700 }}>{num(v)} {tx("لتر")}</div></div></Col>)}
        </Row>}
        <Table<any> rowKey="key" size="small" loading={loading} dataSource={s?.rows ?? []} pagination={false} locale={{ emptyText: tx("لا توجد حركات في هذه الفترة") }}
          columns={[
            { title: tx("التاريخ"), dataIndex: 'at', render: dt },
            { title: tx("الحركة"), dataIndex: 'type', render: (v: MoveType) => <Tag color={TYPE[v]?.color}>{TYPE[v]?.label}</Tag> },
            { title: tx("المورد / الموقع"), key: 's', render: (_, r) => r.supplier ?? ([r.site, r.tankNo].filter(Boolean).join(' · ') || r.notes || '—') },
            { title: tx("المرجع"), key: 'r', render: (_, r) => r.requestId ? <a onClick={() => navigate(`/refilling-requests?open=${r.requestId}`)}>{r.requestNo}</a> : r.reference ?? '—' },
            { title: tx("وارد (لتر)"), key: 'in', render: (_, r) => r.change > 0 ? <Text style={{ color: '#389e0d' }}>{num(r.change)}</Text> : '' },
            { title: tx("صادر (لتر)"), key: 'out', render: (_, r) => r.change < 0 ? <Text style={{ color: '#d46b08' }}>{num(-r.change)}</Text> : '' },
            { title: tx("الرصيد (لتر)"), dataIndex: 'balance', render: v => <Text strong type={v < 0 ? 'danger' : undefined}>{num(v)}</Text> },
            { title: tx("المبلغ"), dataIndex: 'amount', render: v => v != null ? num(v) : '—' },
            { title: '', key: 'x', width: 40, className: 'no-print', render: (_, r) => canManage && r.source === 'manual' && <Popconfirm title={tx("حذف هذه الحركة؟")} okText={tx("حذف")} cancelText={tx("إلغاء")} onConfirm={() => del(r.id)}><Button size="small" type="text" danger icon={<DeleteOutlined />} /></Popconfirm> },
          ]} />
      </div>
    </Drawer>
  );
}

function EntryModal({ tanker, type, onClose, onSaved }: { tanker: any; type: MoveType; onClose: () => void; onSaved: () => void }) {
  const [form] = Form.useForm();
  const [vendors, setVendors] = useState<any[]>([]);
  const [saving, setSaving] = useState(false);
  useEffect(() => { if (type === 'purchase') api<any[]>('/vendors/options', { query: { excludeType: 'refill_contractor' } }).then(r => setVendors(r.filter(v => v.code !== 'OWN-COMPANY' && v.code !== 'CIVIL-DEFENSE'))).catch(() => setVendors([])); }, [type]);
  const save = async () => {
    const v = await form.validateFields(); setSaving(true);
    try {
      await api(`/tankers/${tanker.id}/movements`, { method: 'POST', body: { type, at: v.at.toISOString(), litres: v.litres, vendorId: v.vendorId ?? null, amount: v.amount ?? null, reference: v.reference || null, notes: v.notes || null } });
      message.success(tx("تم الحفظ")); onSaved();
    } catch (e) { message.error(errorMessage(e), 7); } finally { setSaving(false); }
  };
  const title = type === 'purchase' ? tx("شراء غاز للصهريج {0}", [tanker.plateNo]) : type === 'delivery' ? tx("تفريغ من الصهريج {0}", [tanker.plateNo]) : tx("قراءة مستوى الصهريج {0}", [tanker.plateNo]);
  return (
    <Modal open title={title} onOk={save} confirmLoading={saving} okText={tx("حفظ")} cancelText={tx("إلغاء")} onCancel={onClose}>
      <Alert type="info" showIcon style={{ marginBottom: 12 }} message={type === 'reading' ? tx("القراءة تصبح هي المستوى الحالي للصهريج من تاريخها.")
        : type === 'purchase' ? tx("المشتريات المسجلة في طلبات التعبئة تظهر تلقائياً. سجّل هنا الشراء خارج الطلبات فقط. لا يُرحّل إلى المحاسبة — سجّل فاتورة المورد من فواتير المشتريات.")
          : tx("التعبئات المسجلة في طلبات التعبئة تظهر تلقائياً. سجّل هنا ما تم خارج الطلبات فقط.")} />
      <Form form={form} layout="vertical" initialValues={{ at: dayjs() }}>
        <Row gutter={12}>
          <Col span={12}><Form.Item name="at" label={tx("التاريخ والوقت")} rules={[{ required: true, message: tx("مطلوب") }]}><DatePicker showTime={{ format: 'HH:mm' }} format="YYYY-MM-DD HH:mm" style={{ width: '100%' }} disabledDate={d => d.isAfter(dayjs(), 'day')} /></Form.Item></Col>
          <Col span={12}><Form.Item name="litres" label={type === 'reading' ? tx("المستوى (لتر)") : tx("الكمية (لتر)")} rules={[{ required: true, message: tx("مطلوب") }]}><InputNumber min={type === 'reading' ? 0 : 0.01} max={Number(tanker.capacity)} style={{ width: '100%' }} /></Form.Item></Col>
          {type === 'purchase' && <>
            <Col span={12}><Form.Item name="vendorId" label={tx("المورد")}><Select allowClear showSearch optionFilterProp="label" options={vendors.map(v => ({ value: v.id, label: v.name }))} /></Form.Item></Col>
            <Col span={12}><Form.Item name="amount" label={tx("المبلغ (اختياري)")}><InputNumber min={0} style={{ width: '100%' }} /></Form.Item></Col></>}
          {type !== 'reading' && <Col span={24}><Form.Item name="reference" label={tx("رقم المرجع")}><Input /></Form.Item></Col>}
          <Col span={24}><Form.Item name="notes" label={tx("ملاحظات")}><Input /></Form.Item></Col>
        </Row>
      </Form>
    </Modal>
  );
}
