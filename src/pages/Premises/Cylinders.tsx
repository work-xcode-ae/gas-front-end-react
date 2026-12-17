import { useCallback, useEffect, useState } from 'react';
import { Alert, Button, Card, Col, DatePicker, Empty, Form, Input, InputNumber, Modal, Row, Select, Space, Table, Tag, Tooltip, Typography, message } from 'antd';
import { DeleteOutlined, EditOutlined, FileDoneOutlined, PlusOutlined, PrinterOutlined, StopOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { useTranslation } from 'react-i18next';
import { api, errorMessage } from '../../api/client';
import { cylindersApi, type CylinderDeliveryRow, type CylinderPrice } from '../../api/cylinders';
import { useReference, locName } from '../../api/reference';
import { useAuth } from '../../auth/AuthContext';
import { openPrintWindow, printInvoice } from '../../utils/printDocs';
import { PRIMARY, money } from './forms';
import { tx } from '../../utils/tx';

const { Text } = Typography;
const cardStyle = { borderRadius: 14, border: 'none', boxShadow: '0 1px 6px rgba(0,0,0,0.07)' } as const;

/** Price list inputs (form list «cylinders»): size, price per cylinder, cylinders already at the restaurant. */
export function CylinderListFields({ lockPrice, saved }: { lockPrice?: boolean; saved?: number[] }) {
  const { i18n } = useTranslation();
  const { data: ref } = useReference(i18n.language);
  const sizes = ref?.lookups?.CYLINDER_SIZE ?? [];
  return (
    <Form.List name="cylinders" rules={[{ validator: (_, v) => (v && v.length ? Promise.resolve() : Promise.reject(new Error(tx("أضف حجم أسطوانة واحداً على الأقل")))) }]}>
      {(fields, { add, remove }, { errors }) => (
        <>
          {fields.map(f => (
            <Form.Item key={f.key} noStyle shouldUpdate>{({ getFieldValue }) => {
              const rows: any[] = getFieldValue('cylinders') ?? [];
              const size = rows[f.name]?.sizeId; const locked = !!lockPrice && (saved ?? []).includes(size);
              return (
                <Row gutter={12} align="middle">
                  <Col xs={24} md={8}><Form.Item name={[f.name, 'sizeId']} label={tx("حجم الأسطوانة")} rules={[{ required: true, message: tx("مطلوب") }]}>
                    <Select disabled={(saved ?? []).includes(size)} options={sizes.map(s => ({ value: s.id, label: locName(s, i18n.language === 'ar'), disabled: rows.some((r, i) => i !== f.name && r?.sizeId === s.id) }))} /></Form.Item></Col>
                  <Col xs={12} md={7}><Form.Item name={[f.name, 'price']} label={tx("سعر الأسطوانة (قبل الضريبة)")} rules={[{ required: true, message: tx("مطلوب") }]}>
                    <InputNumber min={0.01} disabled={locked} style={{ width: '100%' }} addonAfter={tx("د.إ")} /></Form.Item></Col>
                  <Col xs={9} md={7}><Form.Item name={[f.name, 'openingQty']} label={tx("رصيد الأسطوانات الافتتاحي")} tooltip={tx("الأسطوانات الموجودة لدى المطعم قبل أول توصيل مسجل في النظام")} initialValue={0}>
                    <InputNumber min={0} precision={0} style={{ width: '100%' }} /></Form.Item></Col>
                  <Col xs={3} md={2}><Button type="text" danger disabled={locked} icon={<DeleteOutlined />} onClick={() => remove(f.name)} /></Col>
                </Row>);
            }}</Form.Item>
          ))}
          <Button type="dashed" block icon={<PlusOutlined />} disabled={fields.length >= sizes.length} onClick={() => add({ openingQty: 0 })}>{tx("إضافة حجم")}</Button>
          <Form.ErrorList errors={errors} />
        </>
      )}
    </Form.List>
  );
}
export const cylindersOf = (rows: any[] | undefined) => (rows ?? []).filter(Boolean).map(c => ({ sizeId: c.sizeId, price: c.price, openingQty: c.openingQty ?? 0 }));

/** Invoice one delivery. */
export function useCylinderInvoice(onDone: () => void) {
  const [row, setRow] = useState<CylinderDeliveryRow | null>(null);
  const [date, setDate] = useState(dayjs());
  const [saving, setSaving] = useState(false);
  const submit = async () => {
    if (!row) return;
    setSaving(true);
    try {
      const r = await cylindersApi.invoice(row.id, date.format('YYYY-MM-DD'));
      message.success(tx("تم إصدار الفاتورة {0} — {1}", [r.invoiceNo, money(r.totalAmount)]), 5);
      setRow(null); onDone();
    } catch (e) { message.error(errorMessage(e), 7); } finally { setSaving(false); }
  };
  const modal = (
    <Modal open={!!row} onCancel={() => setRow(null)} onOk={submit} confirmLoading={saving} okText={tx("إصدار الفاتورة وترحيلها")} cancelText={tx("إلغاء")} okButtonProps={{ style: { background: PRIMARY } }}
      title={tx("فاتورة توصيل الأسطوانات {0} — {1}", [row?.deliveryNo ?? '', row?.premisesCode ?? ''])}>
      {row && <Space direction="vertical" style={{ width: '100%', marginTop: 8 }}>
        {row.lines.filter(l => l.delivered > 0).map(l => <div key={l.sizeId} style={{ display: 'flex', justifyContent: 'space-between' }}><span>{l.size} × {l.delivered}</span><Text>{money(l.delivered * l.unitPrice)}</Text></div>)}
        <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid #f0f0f0', paddingTop: 6 }}><Text strong>{tx("المبلغ قبل الضريبة")}</Text><Text strong style={{ color: PRIMARY }}>{money(row.amount)}</Text></div>
        <div><Text type="secondary">{tx("تاريخ الفاتورة")}</Text><DatePicker value={date} allowClear={false} onChange={d => d && setDate(d)} style={{ width: '100%' }}
          disabledDate={d => d.isAfter(dayjs(), 'day') || d.isBefore(dayjs(row.deliveryDate), 'day')} /></div>
        <Text type="secondary" style={{ fontSize: 12 }}>{tx("تُرحّل الفاتورة إلى حساب العميل (المالك) وإيرادات الغاز 4101 وضريبة المخرجات تلقائياً.")}</Text>
      </Space>}
    </Modal>
  );
  return { open: (r: CylinderDeliveryRow) => { setDate(dayjs()); setRow(r); }, modal };
}

/** «الأسطوانات» tab of a restaurant: cylinders held, prices, deliveries with the empties taken back, invoices. */
export function CylindersTab({ premisesId, isActive, canManage, canInvoice, reloadKey, onChanged }: {
  premisesId: number; isActive: boolean; canManage: boolean; canInvoice: boolean; reloadKey?: number; onChanged: () => void;
}) {
  const { can } = useAuth();
  const [prices, setPrices] = useState<CylinderPrice[]>([]);
  const [rows, setRows] = useState<CylinderDeliveryRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [priceOpen, setPriceOpen] = useState(false);
  const [deliverOpen, setDeliverOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [vehicles, setVehicles] = useState<any[]>([]);
  const [drivers, setDrivers] = useState<any[]>([]);
  const [pForm] = Form.useForm();
  const [dForm] = Form.useForm();

  const load = useCallback(() => {
    setLoading(true);
    Promise.all([cylindersApi.prices(premisesId), cylindersApi.deliveries({ premisesId, pageSize: 0 })])
      .then(([p, d]) => { setPrices(p.items); setRows(d.items); }).catch(e => message.error(errorMessage(e))).finally(() => setLoading(false));
  }, [premisesId]);
  useEffect(() => { load(); }, [load, reloadKey]);
  const changed = () => { load(); onChanged(); };
  const inv = useCylinderInvoice(changed);

  const openPrices = () => { pForm.resetFields(); pForm.setFieldsValue({ cylinders: prices.length ? prices.map(p => ({ sizeId: p.sizeId, price: p.price, openingQty: p.openingQty })) : [{ openingQty: 0 }] }); setPriceOpen(true); };
  const savePrices = async () => {
    const v = await pForm.validateFields(); setSaving(true);
    try { await cylindersApi.savePrices(premisesId, cylindersOf(v.cylinders)); message.success(tx("تم الحفظ")); setPriceOpen(false); changed(); }
    catch (e) { message.error(errorMessage(e), 6); } finally { setSaving(false); }
  };
  const openDeliver = () => {
    dForm.resetFields(); dForm.setFieldsValue({ deliveryDate: dayjs(), qty: Object.fromEntries(prices.map(p => [p.sizeId, { delivered: 0, returned: 0 }])) });
    api<{ items: any[] }>('/vehicles', { query: { pageSize: 0 } }).then(r => setVehicles(r.items.filter(x => x.isActive))).catch(() => setVehicles([]));
    api<{ items: any[] }>('/drivers', { query: { pageSize: 0 } }).then(r => setDrivers(r.items)).catch(() => setDrivers([]));
    setDeliverOpen(true);
  };
  const saveDelivery = async () => {
    const v = await dForm.validateFields(); setSaving(true);
    try {
      const r = await cylindersApi.deliver({
        premisesId, deliveryDate: v.deliveryDate.format('YYYY-MM-DD'), vehicleId: v.vehicleId ?? null, driverId: v.driverId ?? null, receivedBy: v.receivedBy || null, notes: v.notes || null,
        lines: prices.map(p => ({ sizeId: p.sizeId, delivered: v.qty?.[p.sizeId]?.delivered ?? 0, returned: v.qty?.[p.sizeId]?.returned ?? 0 })),
      });
      message.success(tx("تم تسجيل التوصيل {0}", [r.deliveryNo])); setDeliverOpen(false); changed();
    } catch (e) { message.error(errorMessage(e), 7); } finally { setSaving(false); }
  };
  const cancel = (d: CylinderDeliveryRow) => {
    let reason = '';
    Modal.confirm({
      title: tx("إلغاء التوصيل {0}؟", [d.deliveryNo]), okText: tx("إلغاء التوصيل"), okType: 'danger', cancelText: tx("رجوع"), centered: true,
      content: <Input.TextArea rows={2} placeholder={tx("السبب (مطلوب)")} onChange={e => { reason = e.target.value; }} />,
      onOk: async () => { try { await cylindersApi.cancel(d.id, reason); message.success(tx("تم إلغاء التوصيل")); changed(); } catch (e) { message.error(errorMessage(e), 6); throw e; } },
    });
  };

  return (
    <>
      <Row gutter={[12, 12]} style={{ marginBottom: 16 }}>
        {prices.map(p => (
          <Col xs={12} md={6} key={p.sizeId}>
            <Card size="small" style={cardStyle}>
              <Text type="secondary" style={{ fontSize: 12 }}>{tx("أسطوانة {0}", [p.size ?? ''])}</Text>
              <div style={{ fontSize: 24, fontWeight: 800, color: PRIMARY }}>{p.held ?? 0}</div>
              <Text type="secondary" style={{ fontSize: 12 }}>{tx("لدى المطعم الآن")} · {money(p.price)}</Text>
            </Card>
          </Col>
        ))}
      </Row>
      <Card style={cardStyle} title={<Text strong>{tx("توصيل الأسطوانات")}</Text>} extra={canManage && <Space>
        <Button size="small" icon={<EditOutlined />} onClick={openPrices}>{tx("الأحجام والأسعار")}</Button>
        <Tooltip title={!prices.length ? tx("أضف أحجام الأسطوانات وأسعارها أولاً") : ''}><Button size="small" type="primary" style={{ background: PRIMARY }} icon={<PlusOutlined />} disabled={!prices.length || !isActive} onClick={openDeliver}>{tx("تسجيل توصيل")}</Button></Tooltip></Space>}>
        {!loading && !prices.length && <Alert type="info" showIcon style={{ marginBottom: 12 }} message={tx("أضف أحجام الأسطوانات وأسعارها أولاً")} />}
        <Table<CylinderDeliveryRow> rowKey="id" size="small" loading={loading} dataSource={rows} scroll={{ x: 900 }} pagination={{ pageSize: 15, hideOnSinglePage: true }}
          locale={{ emptyText: <Empty description={tx("لا توجد توصيلات بعد")} /> }} rowClassName={r => (r.status === 'cancelled' ? 'ant-table-row-cancelled' : '')}
          columns={[
            { title: tx("الرقم"), dataIndex: 'deliveryNo', render: v => <Text code>{v}</Text> },
            { title: tx("التاريخ"), dataIndex: 'deliveryDate' },
            { title: tx("الأسطوانات"), key: 'l', render: (_, d) => d.lines.map(l => <div key={l.sizeId} style={{ fontSize: 12 }}>{tx("{0}: سُلّم {1} · استُرجع {2}", [l.size ?? '', l.delivered, l.returned])}</div>) },
            { title: tx("المبلغ قبل الضريبة"), dataIndex: 'amount', render: v => money(v) },
            { title: tx("المركبة / السائق"), key: 'v', render: (_, d) => [d.vehicle, d.driver].filter(Boolean).join(' · ') || '—' },
            { title: tx("المستلم"), dataIndex: 'receivedBy', render: v => v ?? '—' },
            { title: tx("الفاتورة"), key: 'i', render: (_, d) => d.status === 'cancelled' ? <Tooltip title={d.notes}><Tag>{tx("ملغاة")}</Tag></Tooltip> : d.invoiceNo
              ? <Space size={2}><Tag color="green">{d.invoiceNo}</Tag><Tooltip title={tx("طباعة الفاتورة / PDF")}><Button type="text" size="small" icon={<PrinterOutlined />} onClick={() => printInvoice(openPrintWindow(), d.invoiceId!)} /></Tooltip></Space>
              : d.readyToInvoice ? <Tag color="orange">{tx("جاهزة")}</Tag> : '—' },
            { title: '', key: 'a', render: (_, d) => d.status === 'delivered' && <Space size={2}>
              {d.readyToInvoice && canInvoice && <Button size="small" type="primary" style={{ background: PRIMARY }} icon={<FileDoneOutlined />} onClick={() => inv.open(d)}>{tx("إصدار فاتورة")}</Button>}
              {canManage && !d.invoiceId && <Tooltip title={tx("إلغاء التوصيل")}><Button size="small" type="text" danger icon={<StopOutlined />} onClick={() => cancel(d)} /></Tooltip>}</Space> },
          ]} />
      </Card>
      {inv.modal}
      <Modal open={priceOpen} title={tx("أحجام الأسطوانات وأسعارها")} width={760} onOk={savePrices} confirmLoading={saving} okText={tx("حفظ")} cancelText={tx("إلغاء")} onCancel={() => setPriceOpen(false)} destroyOnHidden>
        {!can('contracts.price') && <Alert type="info" showIcon style={{ marginBottom: 12 }} message={tx("تعديل الأسعار والرسوم لمدير النظام أو مدير العمليات فقط.")} />}
        <Form form={pForm} layout="vertical"><CylinderListFields lockPrice={!can('contracts.price')} saved={prices.map(p => p.sizeId)} /></Form>
      </Modal>
      <Modal open={deliverOpen} title={tx("توصيل أسطوانات")} width={640} onOk={saveDelivery} confirmLoading={saving} okText={tx("حفظ")} cancelText={tx("إلغاء")} onCancel={() => setDeliverOpen(false)} destroyOnHidden>
        <Form form={dForm} layout="vertical">
          {prices.map(p => (
            <Row gutter={12} key={p.sizeId} align="middle">
              <Col span={8}><Text strong>{p.size}</Text><div style={{ fontSize: 12, color: '#888' }}>{money(p.price)} · {tx("لديه {0}", [p.held ?? 0])}</div></Col>
              <Col span={8}><Form.Item name={['qty', p.sizeId, 'delivered']} label={tx("عدد المسلّم")}><InputNumber min={0} precision={0} style={{ width: '100%' }} /></Form.Item></Col>
              <Col span={8}><Form.Item name={['qty', p.sizeId, 'returned']} label={tx("الفارغ المسترجع")}><InputNumber min={0} precision={0} style={{ width: '100%' }} /></Form.Item></Col>
            </Row>
          ))}
          <Row gutter={12}>
            <Col span={12}><Form.Item name="deliveryDate" label={tx("تاريخ التوصيل")} rules={[{ required: true, message: tx("مطلوب") }]}><DatePicker style={{ width: '100%' }} disabledDate={d => d.isAfter(dayjs(), 'day')} /></Form.Item></Col>
            <Col span={12}><Form.Item name="receivedBy" label={tx("المستلم")}><Input /></Form.Item></Col>
            <Col span={12}><Form.Item name="vehicleId" label={tx("المركبة")}><Select allowClear showSearch optionFilterProp="label" options={vehicles.map(v => ({ value: v.id, label: v.plateNo }))} /></Form.Item></Col>
            <Col span={12}><Form.Item name="driverId" label={tx("السائق")}><Select allowClear showSearch optionFilterProp="label" options={drivers.map(v => ({ value: v.id, label: v.nameAr ?? v.nameEn ?? `#${v.id}` }))} /></Form.Item></Col>
            <Col span={24}><Form.Item name="notes" label={tx("ملاحظات")}><Input /></Form.Item></Col>
          </Row>
        </Form>
      </Modal>
    </>
  );
}

/** All cylinder deliveries waiting for their invoice (Restaurants page). */
export function ReadyCylinders({ onOpen, onChanged }: { onOpen: (premisesId: number) => void; onChanged: () => void }) {
  const { can } = useAuth();
  const [rows, setRows] = useState<CylinderDeliveryRow[]>([]);
  const [loading, setLoading] = useState(false);
  const load = useCallback(() => { setLoading(true); cylindersApi.deliveries({ readyOnly: true, pageSize: 0 }).then(r => setRows(r.items)).catch(e => message.error(errorMessage(e))).finally(() => setLoading(false)); }, []);
  useEffect(() => { load(); }, [load]);
  const inv = useCylinderInvoice(() => { load(); onChanged(); });
  return (
    <>
      <Table<CylinderDeliveryRow> rowKey="id" loading={loading} dataSource={rows} scroll={{ x: 900 }} locale={{ emptyText: <Empty description={tx("لا توجد توصيلات أسطوانات بانتظار الفاتورة")} /> }}
        columns={[
          { title: tx("الرقم"), dataIndex: 'deliveryNo', render: v => <Text code>{v}</Text> },
          { title: tx("المطعم"), key: 'p', render: (_, d) => <a onClick={() => onOpen(d.premisesId)}>{d.premisesCode} — {d.premises}</a> },
          { title: tx("تاريخ التوصيل"), dataIndex: 'deliveryDate' },
          { title: tx("الأسطوانات"), key: 'l', render: (_, d) => d.lines.filter(l => l.delivered > 0).map(l => `${l.size} × ${l.delivered}`).join(' · ') },
          { title: tx("المبلغ (قبل الضريبة)"), dataIndex: 'amount', render: v => <Text strong>{money(v)}</Text> },
          { title: '', key: 'a', render: (_, d) => can('invoices.manage') && <Button size="small" type="primary" icon={<FileDoneOutlined />} style={{ background: PRIMARY }} onClick={() => inv.open(d)}>{tx("إصدار فاتورة")}</Button> },
        ]} />
      {inv.modal}
    </>
  );
}
