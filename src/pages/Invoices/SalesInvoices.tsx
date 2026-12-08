import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Button, Card, Col, DatePicker, Drawer, Empty, Form, Input, InputNumber, Modal, Row, Select, Space, Spin, Switch, Table, Tag, Tooltip, Typography, message, Popconfirm, Divider, Alert, Checkbox, Segmented,
} from 'antd';
import {
  FileDoneOutlined, PlusOutlined, ThunderboltOutlined, ReloadOutlined, PrinterOutlined, DollarOutlined, StopOutlined, CheckOutlined, DeleteOutlined,
  ClockCircleOutlined, WarningOutlined, CheckCircleOutlined, SearchOutlined, RollbackOutlined, CalendarOutlined,
} from '@ant-design/icons';
import dayjs, { type Dayjs } from 'dayjs';
import { API_BASE, api, errorMessage, type Paged } from '../../api/client';
import { HistoryButton, useTrackView } from '../../components/history/RecordHistory';
import { useAuth } from '../../auth/AuthContext';
import { openPrintWindow, printInvoice } from '../../utils/printDocs';
import {
  PRIMARY, DARK, GOLD, money, INVOICE_STATUS, INVOICE_TYPES, PRINT_CSS, CustomerSelect, BuildingSelect, RecordPaymentModal, methodLabel,
  useTaxOptions, syncTaxLines, newTaxLine, TaxRateSelect,
} from './shared';
import {
  InstallmentsSection, CreditNoteModal, CreditNoteDrawer, CreditNotesList, RefundModal, RefundsList, ScheduleEditor, scheduleBody, CN_STATUS, type ScheduleRow,
} from './Receivables';
import { tx } from '../../utils/tx';

const { Text, Title } = Typography;

export interface InvoiceRow {
  id: number; invoiceNo: string; tenantId: number; customer?: string; buildingId?: number; buildingCode?: string; building?: string;
  contractId?: number; contractNo?: string; unit?: string; date: string; dueDate: string; period?: string; type?: string; typeLabel?: string;
  subtotal: number; vat: number; amount: number; paid: number; balance: number; status?: string; statusLabel?: string; paidDate?: string; notes?: string; journalEntryId?: number;
  credited?: number; nextInstallmentDue?: string; nextInstallmentAmount?: number; installmentCount?: number; overdueInstallments?: number;
}

// ═════════════ invoice drawer (printable) ═════════════
export function InvoiceDrawer({ id, onClose, onChanged, startCancel }: { id: number | null; onClose: () => void; onChanged: () => void; startCancel?: boolean }) {
  const { can } = useAuth();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [payOpen, setPayOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [release, setRelease] = useState(false);
  const [busy, setBusy] = useState(false);
  const [cnOpen, setCnOpen] = useState(false);
  const [cnView, setCnView] = useState<number | null>(null);
  const [refundOpen, setRefundOpen] = useState(false);
  const load = useCallback(() => {
    if (!id) return;
    setLoading(true);
    api<any>(`/invoices/${id}`).then(setData).catch(e => message.error(errorMessage(e))).finally(() => setLoading(false));
  }, [id]);
  useEffect(() => { setData(null); load(); }, [load]);

  const inv = data?.invoice as InvoiceRow | undefined;
  const company = data?.company;
  const act = async (fn: () => Promise<unknown>, ok: string) => {
    setBusy(true);
    try { await fn(); message.success(ok); load(); onChanged(); } catch (e) { message.error(errorMessage(e), 6); } finally { setBusy(false); }
  };
  const st = INVOICE_STATUS[inv?.status ?? ''];
  useTrackView('Invoice', id, inv?.invoiceNo);
  const canCancel = !!inv && inv.status !== 'cancelled' && inv.status !== 'draft' && can('invoices.cancel');
  useEffect(() => { if (startCancel && canCancel) { setReason(''); setRelease(false); setCancelOpen(true); } }, [startCancel, canCancel]);

  return (
    <Drawer open={!!id} onClose={onClose} width={Math.min(window.innerWidth - 40, 880)} destroyOnClose
      title={<Space><FileDoneOutlined style={{ color: PRIMARY }} /><span>{tx("فاتورة")} {inv?.invoiceNo ?? ''}</span>{st && <Tag color={st.color}>{st.label}</Tag>}</Space>}
      extra={inv && (
        <Space wrap className="no-print">
          <HistoryButton entityType="Invoice" id={inv.id} title={tx("فاتورة {0}", [inv.invoiceNo])} size="middle" />
          <Button icon={<PrinterOutlined />} onClick={() => printInvoice(openPrintWindow(), inv.id)}>{tx("طباعة / PDF")}</Button>
          {inv.status === 'draft' && can('invoices.post') && <Button type="primary" icon={<CheckOutlined />} loading={busy} onClick={() => act(() => api(`/invoices/${inv.id}/issue`, { method: 'POST' }), tx("تم إصدار الفاتورة"))}>{tx("إصدار")}</Button>}
          {inv.status === 'draft' && can('invoices.manage') && (
            <Popconfirm title={tx("حذف المسودة؟")} okText={tx("حذف")} cancelText={tx("إلغاء")} onConfirm={() => act(async () => { await api(`/invoices/${inv.id}`, { method: 'DELETE' }); onClose(); }, tx("تم حذف المسودة"))}>
              <Button danger icon={<DeleteOutlined />}>{tx("حذف")}</Button>
            </Popconfirm>)}
          {inv.balance > 0 && inv.status !== 'draft' && inv.status !== 'cancelled' && can('payments.manage') &&
            <Button type="primary" icon={<DollarOutlined />} style={{ background: GOLD, borderColor: GOLD, color: DARK }} onClick={() => setPayOpen(true)}>{tx("تسجيل دفعة")}</Button>}
          {inv.status !== 'cancelled' && inv.status !== 'draft' && can('invoices.cancel') && (
            <Button danger icon={<StopOutlined />} onClick={() => { setReason(''); setRelease(false); setCancelOpen(true); }}>{tx("إلغاء الفاتورة")}</Button>)}
          {inv.status !== 'cancelled' && inv.status !== 'draft' && can('invoices.manage') &&
            <Button icon={<RollbackOutlined />} onClick={() => setCnOpen(true)}>{tx("إشعار دائن")}</Button>}
          {Number(data?.customerCredit ?? 0) > 0 && can('payments.manage') &&
            <Tooltip title={tx("رصيد دائن للعميل {0}", [money(data.customerCredit)])}><Button icon={<RollbackOutlined />} onClick={() => setRefundOpen(true)}>{tx("استرداد للعميل")}</Button></Tooltip>}
        </Space>
      )}>
      <style>{PRINT_CSS}</style>
      {loading || !inv ? <div style={{ textAlign: 'center', padding: 60 }}><Spin /></div> : (
        <div className="print-sheet" style={{ background: '#fff', border: '1px solid #f0f0f0', borderRadius: 10, padding: 24 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', borderBottom: `3px solid ${GOLD}`, paddingBottom: 12, marginBottom: 16 }}>
            <div>
              <Title level={4} style={{ margin: 0, color: PRIMARY }}>{company?.nameAr ?? company?.nameEn ?? ''}</Title>
              {company?.nameEn && <div style={{ fontSize: 12, color: '#888', direction: 'ltr', textAlign: 'start' }}>{company.nameEn}</div>}
              <div style={{ fontSize: 12, color: '#666' }}>{company?.address}</div>
              <div style={{ fontSize: 12, color: '#666' }}>{[company?.phone, company?.email].filter(Boolean).join(' · ')}</div>
              {company?.trn && <div style={{ fontSize: 12 }}>{tx("الرقم الضريبي:")} <b>{company.trn}</b></div>}
            </div>
            <div style={{ textAlign: 'end' }}>
              {company?.logoPath && <img src={`${API_BASE}/files/${company.logoPath}`} alt="" style={{ height: 48, marginBottom: 6 }} onError={e => { (e.target as HTMLImageElement).style.display = 'none'; }} />}
              <div style={{ fontSize: 20, fontWeight: 800, color: PRIMARY }}>{tx("فاتورة ضريبية")}</div>
              <div style={{ fontSize: 12, color: '#888' }}>TAX INVOICE</div>
              <div style={{ marginTop: 6, fontFamily: 'monospace', fontSize: 14 }}>{inv.invoiceNo}</div>
            </div>
          </div>
          <Row gutter={16} style={{ marginBottom: 16 }}>
            <Col span={12}>
              <div style={{ fontSize: 11, color: '#888' }}>{tx("العميل")}</div>
              <div style={{ fontWeight: 700 }}>{inv.customer}</div>
              {inv.building && <div style={{ fontSize: 12 }}>{inv.buildingCode} — {inv.building}{inv.unit ? tx(" · وحدة {0}", [inv.unit]) : ''}</div>}
              {inv.contractNo && <div style={{ fontSize: 12 }}>{tx("العقد:")} {inv.contractNo}</div>}
            </Col>
            <Col span={12} style={{ fontSize: 12 }}>
              <div>{tx("تاريخ الإصدار:")} <b>{inv.date}</b></div>
              <div>{tx("تاريخ الاستحقاق:")} <b style={{ color: inv.status === 'overdue' ? '#ff4d4f' : undefined }}>{inv.dueDate}</b></div>
              {inv.period && <div>{tx("الفترة:")} <b>{inv.period}</b></div>}
              <div>{tx("النوع:")} <b>{inv.typeLabel ?? inv.type}</b></div>
              {data.journal && <div className="no-print">{tx("القيد:")} <b>{data.journal.journalNo}</b></div>}
            </Col>
          </Row>
          <Table size="small" rowKey="id" pagination={false} dataSource={data.items ?? []} bordered
            columns={[
              { title: '#', key: 'n', width: 40, render: (_, __, i) => i + 1 },
              { title: tx("البيان"), dataIndex: 'description', render: (v, r: any) => <div>{v}<div style={{ fontSize: 11, color: '#888' }}>{r.typeLabel}</div></div> },
              { title: tx("الكمية"), dataIndex: 'quantity', width: 80, render: (v, r: any) => `${Number(v).toLocaleString()} ${r.uom ?? ''}` },
              { title: tx("سعر الوحدة"), dataIndex: 'unitPrice', width: 110, render: v => Number(v).toLocaleString(undefined, { maximumFractionDigits: 4 }) },
              { title: tx("المبلغ"), dataIndex: 'amount', width: 110, render: v => money(v) },
              { title: tx("الضريبة"), key: 'vat', width: 110, render: (_, r: any) => <span>{money(r.vat)} <span style={{ fontSize: 10, color: '#888' }}>({r.vatRate}%)</span></span> },
            ]} />
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 12 }}>
            <table style={{ fontSize: 13, minWidth: 280 }}>
              <tbody>
                <tr><td style={{ padding: 4, color: '#666' }}>{tx("المجموع قبل الضريبة")}</td><td style={{ padding: 4, textAlign: 'end' }}>{money(inv.subtotal)}</td></tr>
                <tr><td style={{ padding: 4, color: '#666' }}>{tx("ضريبة القيمة المضافة")}</td><td style={{ padding: 4, textAlign: 'end' }}>{money(inv.vat)}</td></tr>
                <tr style={{ borderTop: '2px solid #333' }}><td style={{ padding: 4, fontWeight: 700 }}>{tx("الإجمالي")}</td><td style={{ padding: 4, textAlign: 'end', fontWeight: 800, color: PRIMARY }}>{money(inv.amount)}</td></tr>
                <tr><td style={{ padding: 4, color: '#52c41a' }}>{tx("المدفوع")}</td><td style={{ padding: 4, textAlign: 'end', color: '#52c41a' }}>{money(inv.paid - Number(inv.credited ?? 0))}</td></tr>
                {Number(inv.credited ?? 0) > 0 && <tr><td style={{ padding: 4, color: '#1677ff' }}>{tx("إشعارات دائنة")}</td><td style={{ padding: 4, textAlign: 'end', color: '#1677ff' }}>{money(inv.credited)}</td></tr>}
                <tr><td style={{ padding: 4, fontWeight: 700 }}>{tx("الرصيد المستحق")}</td><td style={{ padding: 4, textAlign: 'end', fontWeight: 700, color: inv.balance > 0 ? '#d4380d' : '#888' }}>{money(inv.balance)}</td></tr>
              </tbody>
            </table>
          </div>
          {(data.payments ?? []).length > 0 && (
            <>
              <Divider titlePlacement="right" style={{ fontSize: 13 }}>{tx("الدفعات")}</Divider>
              <Table size="small" rowKey="id" pagination={false} dataSource={data.payments}
                columns={[
                  { title: tx("سند القبض"), dataIndex: 'receiptNo' }, { title: tx("التاريخ"), dataIndex: 'date' },
                  { title: tx("الطريقة"), dataIndex: 'method', render: methodLabel }, { title: tx("المرجع"), dataIndex: 'reference', render: v => v ?? '—' },
                  { title: tx("المبلغ"), dataIndex: 'amount', render: money },
                  { title: tx("الحالة"), dataIndex: 'status', render: s => s === 'completed' ? <Tag color="success">{tx("مكتملة")}</Tag> : <Tag>{s}</Tag> },
                ]} />
            </>
          )}
          <InstallmentsSection invoice={inv} rows={data.installments ?? []} onChanged={() => { load(); onChanged(); }} />
          {(data.creditNotes ?? []).length > 0 && (
            <>
              <Divider titlePlacement="right" style={{ fontSize: 13 }}>{tx("الإشعارات الدائنة")}</Divider>
              <Table size="small" rowKey="id" pagination={false} dataSource={data.creditNotes}
                onRow={(c: any) => ({ onClick: () => setCnView(c.id), style: { cursor: 'pointer' } })}
                columns={[
                  { title: tx("رقم الإشعار"), dataIndex: 'creditNoteNo' }, { title: tx("التاريخ"), dataIndex: 'issueDate' },
                  { title: tx("السبب"), dataIndex: 'reason', ellipsis: true }, { title: tx("الإجمالي"), dataIndex: 'totalAmount', render: money },
                  { title: tx("الحالة"), dataIndex: 'status', render: s => <Tag color={CN_STATUS[s]?.color}>{CN_STATUS[s]?.label ?? s}</Tag> },
                ]} />
            </>
          )}
          {inv.notes && <div style={{ marginTop: 12, fontSize: 12, color: '#666', whiteSpace: 'pre-wrap' }}>{tx("ملاحظات:")} {inv.notes}</div>}
        </div>
      )}
      <RecordPaymentModal open={payOpen} tenantId={inv?.tenantId} invoiceId={inv?.id} onClose={() => setPayOpen(false)} onSaved={() => { load(); onChanged(); }} />
      <CreditNoteModal open={cnOpen} invoiceId={inv?.id} onClose={() => setCnOpen(false)} onSaved={cid => { load(); onChanged(); setCnView(cid); }} />
      <CreditNoteDrawer id={cnView} onClose={() => setCnView(null)} onChanged={() => { load(); onChanged(); }} />
      <RefundModal open={refundOpen} tenantId={inv?.tenantId} onClose={() => setRefundOpen(false)} onSaved={() => { load(); onChanged(); }} />
      <Modal open={cancelOpen} title={tx("إلغاء الفاتورة {0}", [inv?.invoiceNo ?? ''])} okText={tx("إلغاء الفاتورة")} cancelText={tx("رجوع")}
        okButtonProps={{ danger: true, disabled: !reason.trim() || (!!inv && inv.paid > 0 && !release) }}
        confirmLoading={busy} onCancel={() => setCancelOpen(false)}
        onOk={() => act(async () => {
          const r = await api<{ releasedToCredit?: number }>(`/invoices/${inv!.id}/cancel`, { method: 'POST', body: { reason, releasePayments: release } });
          setCancelOpen(false);
          if (r?.releasedToCredit) message.info(tx("أصبح {0} رصيداً دائناً للعميل — يمكن تخصيصه لفاتورة أخرى من سند القبض", [money(r.releasedToCredit)]), 8);
        }, tx("تم إلغاء الفاتورة"))}>
        {inv && (
          <div style={{ fontSize: 13, marginBottom: 10 }}>
            {inv.customer} — {money(inv.amount)}{inv.paid > 0 ? tx(" (مدفوع {0})", [money(inv.paid)]) : ''}
          </div>
        )}
        <Alert type="warning" showIcon style={{ marginBottom: 10 }} message={tx("ماذا يحدث عند الإلغاء")}
          description={<ul style={{ margin: 0, paddingInlineStart: 18, fontSize: 12 }}>
            <li>{tx("يُعكس القيد المحاسبي للفاتورة بقيد عكسي بتاريخ اليوم.")}</li>
            <li>{tx("تُحرر قراءات العدادات المرتبطة لتدخل في فاتورة جديدة.")}</li>
            <li>{tx("إن كانت فاتورة قسط صيانة AMC يعود القسط «جاهزاً للإصدار».")}</li>
            <li>{tx("تبقى الفاتورة في السجل بحالة «ملغاة» مع السبب، ولا يمكن التراجع.")}</li>
          </ul>} />
        {inv && inv.paid > 0 && (
          <Alert type="error" showIcon style={{ marginBottom: 10 }}
            message={tx("على الفاتورة دفعات بقيمة {0}", [money(inv.paid)])}
            description={<Checkbox checked={release} onChange={e => setRelease(e.target.checked)}>
              {tx("تحويل المبلغ المدفوع إلى رصيد دائن للعميل (سندات القبض تبقى صحيحة، ويُلغى تخصيصها لهذه الفاتورة)")}
            </Checkbox>} />
        )}
        <Input.TextArea rows={3} placeholder={tx("سبب الإلغاء (إلزامي)")} value={reason} onChange={e => setReason(e.target.value)} />
      </Modal>
    </Drawer>
  );
}

// ═════════════ manual invoice ═════════════
function NewInvoiceModal({ open, onClose, onSaved }: { open: boolean; onClose: () => void; onSaved: (id: number) => void }) {
  const { can } = useAuth();
  const [form] = Form.useForm();
  const [tenantId, setTenantId] = useState<number | undefined>();
  const [contracts, setContracts] = useState<any[]>([]);
  const [saving, setSaving] = useState(false);
  const [withSchedule, setWithSchedule] = useState(false);
  const [schedule, setSchedule] = useState<ScheduleRow[]>([]);
  const items = Form.useWatch('items', form) as any[] | undefined;
  const issueDate = Form.useWatch('issueDate', form) as Dayjs | undefined;
  const issueNow = Form.useWatch('issue', form) as boolean | undefined;
  const tax = useTaxOptions(issueDate, 'sales');
  useEffect(() => { if (open) syncTaxLines(form, 'items', tax); }, [tax, open]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!open) return;
    form.resetFields();
    setTenantId(undefined);
    setWithSchedule(false);
    setSchedule([]);
    form.setFieldsValue({ type: 'other', issueDate: dayjs(), dueDate: dayjs().add(30, 'day'), issue: can('invoices.post'), items: [{ quantity: 1, uom: 'each', ...newTaxLine(tax) }] });
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!tenantId) { setContracts([]); return; }
    api<Paged<any>>('/supply-contracts', { query: { tenantId, pageSize: 0 } }).then(r => setContracts(r.items)).catch(() => setContracts([]));
  }, [tenantId]);
  const totals = (items ?? []).reduce((s, i) => {
    const a = Number(i?.quantity ?? 0) * Number(i?.unitPrice ?? 0);
    return { sub: s.sub + a, vat: s.vat + a * Number(i?.vatRate ?? 0) / 100 };
  }, { sub: 0, vat: 0 });

  const save = async () => {
    const v = await form.validateFields();
    if (!tenantId) { message.warning(tx("اختر العميل")); return; }
    // VAT is rounded per line on the server; the schedule must match the rounded total
    const invTotal = Math.round((v.items as any[]).reduce((s, i) => { const a = Math.round(Number(i.quantity) * Number(i.unitPrice) * 100) / 100; return s + a + Math.round(a * Number(i.vatRate ?? 0)) / 100; }, 0) * 100) / 100;
    if (withSchedule) {
      const sum = Math.round(schedule.reduce((s, r) => s + Number(r.amount || 0), 0) * 100) / 100;
      if (!schedule.length || Math.abs(sum - invTotal) > 0.01) { message.warning(tx("مجموع الأقساط ({0}) يجب أن يساوي إجمالي الفاتورة ({1})", [money(sum), money(invTotal)])); return; }
    }
    setSaving(true);
    try {
      const r = await api<{ id: number; invoiceNo: string }>('/invoices', {
        method: 'POST', body: {
          tenantId, contractId: v.contractId ?? null, buildingId: v.buildingId ?? null, type: v.type, issueDate: v.issueDate.format('YYYY-MM-DD'),
          dueDate: v.dueDate?.format('YYYY-MM-DD') ?? null, periodStart: v.period?.[0]?.format('YYYY-MM-DD') ?? null, periodEnd: v.period?.[1]?.format('YYYY-MM-DD') ?? null,
          notes: v.notes || null, issue: !!v.issue, installments: withSchedule && v.issue ? scheduleBody(schedule) : null,
          items: v.items.map((i: any) => ({ itemType: i.itemType ?? null, description: i.description, quantity: i.quantity, uom: i.uom || null, unitPrice: i.unitPrice, vatRate: i.vatRate ?? 0, taxRateId: i.taxRateId ?? null })),
        },
      });
      message.success(tx("تم إنشاء الفاتورة {0}", [r.invoiceNo]));
      onSaved(r.id);
      onClose();
    } catch (e) { message.error(errorMessage(e), 6); } finally { setSaving(false); }
  };

  return (
    <Modal open={open} title={tx("فاتورة يدوية جديدة")} okText={tx("حفظ")} cancelText={tx("إلغاء")} onOk={save} confirmLoading={saving} onCancel={onClose} width={900} destroyOnClose>
      <Form form={form} layout="vertical">
        <Row gutter={12}>
          <Col xs={24} md={8}><Form.Item label={tx("العميل")} required><CustomerSelect value={tenantId} onChange={v => { setTenantId(v); form.setFieldsValue({ contractId: undefined }); }} style={{ width: '100%' }} /></Form.Item></Col>
          <Col xs={24} md={8}><Form.Item name="contractId" label={tx("العقد (اختياري)")}>
            <Select allowClear placeholder={tx("بدون عقد")} options={contracts.map(c => ({ value: c.id, label: tx("{0} — وحدة {1}", [c.contractNo, c.unit ?? '']) }))} />
          </Form.Item></Col>
          <Col xs={24} md={8}><Form.Item name="buildingId" label={tx("المبنى (اختياري)")}><BuildingSelect style={{ width: '100%' }} /></Form.Item></Col>
          <Col xs={12} md={6}><Form.Item name="type" label={tx("النوع")}><Select options={INVOICE_TYPES} /></Form.Item></Col>
          <Col xs={12} md={6}><Form.Item name="issueDate" label={tx("تاريخ الإصدار")} rules={[{ required: true }]}><DatePicker style={{ width: '100%' }} /></Form.Item></Col>
          <Col xs={12} md={6}><Form.Item name="dueDate" label={tx("تاريخ الاستحقاق")}><DatePicker style={{ width: '100%' }} /></Form.Item></Col>
          <Col xs={12} md={6}><Form.Item name="period" label={tx("فترة الفوترة")}><DatePicker.RangePicker style={{ width: '100%' }} /></Form.Item></Col>
        </Row>
        <Form.List name="items">
          {(fields, { add, remove }) => (
            <>
              {fields.map(f => (
                <Row gutter={8} key={f.key} align="bottom">
                  <Col xs={24} md={9}><Form.Item name={[f.name, 'description']} label={tx("البيان")} rules={[{ required: true, message: tx("مطلوب") }]} style={{ marginBottom: 8 }}><Input /></Form.Item></Col>
                  <Col xs={6} md={3}><Form.Item name={[f.name, 'quantity']} label={tx("الكمية")} rules={[{ required: true }]} style={{ marginBottom: 8 }}><InputNumber min={0.001} style={{ width: '100%' }} /></Form.Item></Col>
                  <Col xs={6} md={3}><Form.Item name={[f.name, 'uom']} label={tx("الوحدة")} style={{ marginBottom: 8 }}><Input placeholder={tx("each / م³")} /></Form.Item></Col>
                  <Col xs={6} md={4}><Form.Item name={[f.name, 'unitPrice']} label={tx("سعر الوحدة")} rules={[{ required: true }]} style={{ marginBottom: 8 }}><InputNumber min={0} style={{ width: '100%' }} /></Form.Item></Col>
                  <Col xs={4} md={3}>
                    <Form.Item name={[f.name, 'taxCode']} hidden><Input /></Form.Item>
                    <Form.Item name={[f.name, 'vatRate']} hidden><InputNumber /></Form.Item>
                    <Form.Item name={[f.name, 'taxRateId']} label={tx("الضريبة")} style={{ marginBottom: 8 }}
                      rules={[{ validator: (_, v) => (tax.items.length === 0 || v != null ? Promise.resolve() : Promise.reject(new Error(tx("غير سارية")))) }]}>
                      <TaxRateSelect tax={tax} form={form} listName="items" index={f.name} />
                    </Form.Item>
                  </Col>
                  <Col xs={2} md={2}><Button danger type="text" icon={<DeleteOutlined />} disabled={fields.length === 1} onClick={() => remove(f.name)} style={{ marginBottom: 8 }} /></Col>
                </Row>
              ))}
              <Button type="dashed" icon={<PlusOutlined />} onClick={() => add({ quantity: 1, uom: 'each', ...newTaxLine(tax) })}>{tx("إضافة بند")}</Button>
            </>
          )}
        </Form.List>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 24, margin: '12px 0', fontSize: 13 }}>
          <span>{tx("قبل الضريبة:")} <b>{money(totals.sub)}</b></span><span>{tx("الضريبة:")} <b>{money(totals.vat)}</b></span>
          <span>{tx("الإجمالي:")} <b style={{ color: PRIMARY }}>{money(totals.sub + totals.vat)}</b></span>
        </div>
        <Row gutter={12}>
          <Col xs={24} md={18}><Form.Item name="notes" label={tx("ملاحظات")}><Input.TextArea rows={2} /></Form.Item></Col>
          <Col xs={24} md={6}><Form.Item name="issue" label={tx("إصدار مباشرة")} valuePropName="checked" extra={!can('invoices.post') ? tx("تُحفظ كمسودة (لا تملك صلاحية الإصدار)") : tx("وإلا تُحفظ كمسودة")}>
            <Switch disabled={!can('invoices.post')} /></Form.Item></Col>
        </Row>
        <div style={{ borderTop: '1px dashed #e5e5e5', paddingTop: 10 }}>
          <Space><Switch checked={withSchedule} disabled={!issueNow} onChange={setWithSchedule} /><CalendarOutlined /><span>{tx("جدول أقساط (اختياري)")}</span>
            {!issueNow && <Text type="secondary" style={{ fontSize: 12 }}>{tx("متاح للفواتير الصادرة فقط")}</Text>}</Space>
          {withSchedule && issueNow && (
            <div style={{ marginTop: 10 }}>
              <ScheduleEditor total={Math.round((totals.sub + totals.vat) * 100) / 100} start={issueDate ?? dayjs()} rows={schedule} onChange={setSchedule} />
            </div>
          )}
        </div>
      </Form>
    </Modal>
  );
}

// ═════════════ billing run ═════════════
function BillingRunModal({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: () => void }) {
  const { can } = useAuth();
  const [form] = Form.useForm();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<any>(null);
  useEffect(() => { if (open) { form.resetFields(); form.setFieldsValue({ month: dayjs().subtract(1, 'month'), issue: can('invoices.post') }); setResult(null); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const run = async () => {
    const v = await form.validateFields();
    setBusy(true);
    try {
      const m = v.month as Dayjs;
      const r = await api<any>('/invoices/generate', {
        method: 'POST', body: { buildingId: v.buildingId ?? null, periodStart: m.startOf('month').format('YYYY-MM-DD'), periodEnd: m.endOf('month').format('YYYY-MM-DD'), issue: !!v.issue },
      });
      setResult(r);
      message.success(tx("تمت الفوترة: {0} فاتورة من {1} عقد", [r.created, r.contracts]));
      onDone();
    } catch (e) { message.error(errorMessage(e), 6); } finally { setBusy(false); }
  };
  return (
    <Modal open={open} title={tx("تشغيل الفوترة الشهرية")} onCancel={onClose} width={720} destroyOnClose
      footer={[<Button key="c" onClick={onClose}>{tx("إغلاق")}</Button>, <Button key="r" type="primary" icon={<ThunderboltOutlined />} loading={busy} onClick={run}>{tx("تشغيل")}</Button>]}>
      <Alert type="info" showIcon style={{ marginBottom: 12 }} message={tx("تُنشأ فواتير استهلاك الغاز لكل عقد توريد نشط من القراءات غير المفوترة والرسوم الشهرية للفترة المختارة. كل عقد يُعالج بشكل مستقل.")} />
      <Form form={form} layout="vertical">
        <Space wrap>
          <Form.Item name="month" label={tx("الشهر")} rules={[{ required: true }]}><DatePicker picker="month" /></Form.Item>
          <Form.Item name="buildingId" label={tx("المبنى (فارغ = كل المباني)")}><BuildingSelect style={{ width: 260 }} /></Form.Item>
          <Form.Item name="issue" label={tx("إصدار الفواتير")} valuePropName="checked"><Switch disabled={!can('invoices.post')} /></Form.Item>
        </Space>
      </Form>
      {result && (
        <Table size="small" rowKey="contractId" pagination={{ pageSize: 8, hideOnSinglePage: true }} dataSource={result.results}
          columns={[
            { title: tx("العقد"), dataIndex: 'contractNo' },
            { title: tx("النتيجة"), key: 'r', render: (_, r: any) => r.created ? <Tag color="success">{r.invoiceNo}</Tag> : r.error ? <Tag color="error">{tx("خطأ")}</Tag> : <Tag>{tx("لا يوجد ما يفوتر")}</Tag> },
            { title: tx("المبلغ"), dataIndex: 'amount', render: v => (v != null ? money(v) : '—') },
            { title: tx("ملاحظة"), dataIndex: 'error', render: v => <Text type="danger" style={{ fontSize: 12 }}>{v}</Text> },
          ]} />
      )}
    </Modal>
  );
}

// ═════════════ page ═════════════
const SalesInvoices: React.FC<{ embedded?: boolean }> = ({ embedded }) => {
  const { can } = useAuth();
  const [rows, setRows] = useState<InvoiceRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [range, setRange] = useState<[Dayjs, Dayjs] | null>([dayjs().startOf('year'), dayjs()]);
  const [buildingId, setBuildingId] = useState<number | undefined>();
  const [tenantId, setTenantId] = useState<number | undefined>();
  const [type, setType] = useState<string | undefined>();
  const [status, setStatus] = useState<string | undefined>();
  const [search, setSearch] = useState('');
  const [openId, setOpenId] = useState<number | null>(null);
  const [cancelMode, setCancelMode] = useState(false);
  const [newOpen, setNewOpen] = useState(false);
  const [runOpen, setRunOpen] = useState(false);
  const [payFor, setPayFor] = useState<InvoiceRow | null>(null);
  const [view, setView] = useState<'invoices' | 'credit_notes' | 'refunds'>('invoices');

  const load = useCallback(() => {
    setLoading(true);
    api<Paged<InvoiceRow>>('/invoices', {
      query: {
        pageSize: 0, buildingId, tenantId, type, status: status === 'overdue' ? undefined : status, overdueOnly: status === 'overdue' || undefined,
        from: range?.[0]?.format('YYYY-MM-DD'), to: range?.[1]?.format('YYYY-MM-DD'), search: search || undefined, desc: true,
      },
    }).then(r => setRows(r.items)).catch(e => message.error(errorMessage(e))).finally(() => setLoading(false));
  }, [buildingId, tenantId, type, status, range, search]);
  useEffect(() => { load(); }, [load]);

  const kpi = useMemo(() => {
    const valid = rows.filter(r => r.status !== 'cancelled' && r.status !== 'draft');
    const m0 = dayjs().startOf('month');
    const month = valid.filter(r => !dayjs(r.date).isBefore(m0));
    const sum = (l: InvoiceRow[], f: keyof InvoiceRow) => l.reduce((s, r) => s + Number(r[f] ?? 0), 0);
    return {
      month: sum(month, 'amount'), monthCount: month.length, paid: sum(valid, 'paid'), balance: sum(valid, 'balance'),
      overdue: sum(valid.filter(r => r.status === 'overdue'), 'balance'), overdueCount: valid.filter(r => r.status === 'overdue').length,
      drafts: rows.filter(r => r.status === 'draft').length,
    };
  }, [rows]);

  const tiles = [
    { label: tx("صادرة هذا الشهر ({0})", [kpi.monthCount]), value: money(kpi.month), color: PRIMARY, bg: '#e8f5e9', icon: <FileDoneOutlined /> },
    { label: tx("المحصّل"), value: money(kpi.paid), color: '#389e0d', bg: '#f6ffed', icon: <CheckCircleOutlined /> },
    { label: tx("المستحق"), value: money(kpi.balance), color: '#d46b08', bg: '#fff7e6', icon: <ClockCircleOutlined /> },
    { label: tx("متأخر ({0})", [kpi.overdueCount]), value: money(kpi.overdue), color: '#cf1322', bg: '#fff1f0', icon: <WarningOutlined />, onClick: () => setStatus('overdue') },
  ];

  return (
    <div style={{ padding: embedded ? 0 : '20px 24px' }}>
      <div style={embedded ? { display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap', marginBottom: 12 } : { background: `linear-gradient(135deg, ${PRIMARY} 0%, ${DARK} 100%)`, borderBottom: `3px solid ${GOLD}`, borderRadius: 14, padding: '16px 20px', marginBottom: 14,
        display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
        {!embedded && (<>
        <span style={{ width: 46, height: 46, borderRadius: 12, background: 'rgba(201,168,76,.18)', color: GOLD, fontSize: 22, display: 'flex', alignItems: 'center', justifyContent: 'center' }}><FileDoneOutlined /></span>
        <div>
          <div style={{ color: '#fff', fontWeight: 700, fontSize: 18 }}>{tx("الفواتير")}</div>
          <div style={{ color: 'rgba(255,255,255,.72)', fontSize: 12.5 }}>{tx("فواتير المستأجرين وعقود الصيانة — الإصدار والتحصيل والإلغاء")}</div>
        </div>
        </>)}
        <Space style={{ marginInlineStart: 'auto' }} wrap>
          {can('invoices.manage') && <Button icon={<ThunderboltOutlined />} onClick={() => setRunOpen(true)}>{tx("الفوترة الشهرية")}</Button>}
          {can('invoices.manage') && <Button type="primary" icon={<PlusOutlined />} onClick={() => setNewOpen(true)} style={{ background: GOLD, borderColor: GOLD, color: DARK, fontWeight: 700 }}>{tx("فاتورة جديدة")}</Button>}
        </Space>
      </div>

      <Row gutter={[10, 10]} style={{ marginBottom: 14 }}>
        {tiles.map(t => (
          <Col key={t.label} xs={12} md={6}>
            <Card size="small" hoverable={!!t.onClick} onClick={t.onClick} style={{ borderRadius: 12, background: t.bg }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div><div style={{ fontSize: 18, fontWeight: 800, color: t.color }}>{t.value}</div><div style={{ fontSize: 11.5, color: t.color }}>{t.label}</div></div>
                <span style={{ fontSize: 22, color: t.color, opacity: .7 }}>{t.icon}</span>
              </div>
            </Card>
          </Col>
        ))}
      </Row>

      <Card styles={{ body: { padding: 14 } }} style={{ borderRadius: 12 }}>
        <Segmented style={{ marginBottom: 12 }} value={view} onChange={v => setView(v as typeof view)}
          options={[{ value: 'invoices', label: tx("الفواتير") }, { value: 'credit_notes', label: tx("الإشعارات الدائنة") }, { value: 'refunds', label: tx("الاستردادات") }]} />
        {view === 'credit_notes' && <CreditNotesList />}
        {view === 'refunds' && <RefundsList />}
        {view === 'invoices' && (<>
        <Space wrap style={{ marginBottom: 12 }}>
          <DatePicker.RangePicker value={range as any} onChange={v => setRange(v as any)} />
          <BuildingSelect value={buildingId} onChange={setBuildingId} style={{ width: 200 }} />
          <CustomerSelect allowClear value={tenantId} onChange={v => setTenantId(v)} style={{ width: 200 }} />
          <Select allowClear placeholder={tx("النوع")} style={{ width: 150 }} value={type} onChange={setType} options={INVOICE_TYPES} />
          <Select allowClear placeholder={tx("الحالة")} style={{ width: 140 }} value={status} onChange={setStatus}
            options={Object.entries(INVOICE_STATUS).map(([k, v]) => ({ value: k, label: v.label }))} />
          <Input.Search allowClear placeholder={tx("رقم الفاتورة / العميل")} prefix={<SearchOutlined />} style={{ width: 220 }} onSearch={setSearch} />
          <Button icon={<ReloadOutlined />} onClick={load} />
          {kpi.drafts > 0 && <Tag color="default" style={{ cursor: 'pointer' }} onClick={() => setStatus('draft')}>{kpi.drafts} {tx("مسودة")}</Tag>}
        </Space>
        <Table<InvoiceRow> size="small" rowKey="id" loading={loading} dataSource={rows} scroll={{ x: 1100 }}
          pagination={{ pageSize: 20, showTotal: t => tx("{0} فاتورة", [t]), showSizeChanger: false }}
          locale={{ emptyText: <Empty description={tx("لا توجد فواتير")} /> }}
          onRow={r => ({ onClick: () => { setCancelMode(false); setOpenId(r.id); }, style: { cursor: 'pointer', background: r.status === 'overdue' ? '#fff1f0' : undefined } })}
          columns={[
            { title: tx("رقم الفاتورة"), dataIndex: 'invoiceNo', render: v => <Text style={{ fontFamily: 'monospace', fontSize: 12, color: PRIMARY }}>{v}</Text> },
            { title: tx("العميل"), dataIndex: 'customer', render: (v, r) => <div>{v}<div style={{ fontSize: 11, color: '#888' }}>{[r.buildingCode, r.unit ? tx("وحدة {0}", [r.unit]) : null].filter(Boolean).join(' · ')}</div></div> },
            { title: tx("النوع"), dataIndex: 'typeLabel', render: (v, r) => <Tag color={r.type === 'maintenance' ? 'purple' : 'blue'}>{r.type === 'maintenance' && !r.contractId ? tx("صيانة AMC") : v}</Tag> },
            { title: tx("التاريخ"), dataIndex: 'date', width: 100 },
            { title: tx("الاستحقاق"), dataIndex: 'dueDate', width: 100, render: (v, r) => <span style={{ color: r.status === 'overdue' ? '#ff4d4f' : undefined }}>{v}</span> },
            { title: tx("القسط القادم"), key: 'next', width: 130, render: (_, r) => !r.installmentCount ? <Text type="secondary">—</Text> : (
              <div style={{ fontSize: 12 }}>
                {r.nextInstallmentDue ? <><div>{r.nextInstallmentDue}</div><div style={{ color: '#888' }}>{money(r.nextInstallmentAmount)}</div></> : <Text type="secondary">{tx("مكتمل")}</Text>}
                {Number(r.overdueInstallments) > 0 && <Tag color="error" style={{ fontSize: 10 }}>{r.overdueInstallments} {tx("متأخر")}</Tag>}
              </div>) },
            { title: tx("الإجمالي"), dataIndex: 'amount', align: 'end' as const, render: money },
            { title: tx("المدفوع"), dataIndex: 'paid', align: 'end' as const, render: v => <span style={{ color: '#389e0d' }}>{money(v)}</span> },
            { title: tx("الرصيد"), dataIndex: 'balance', align: 'end' as const, render: v => <Text strong style={{ color: Number(v) > 0 ? '#d4380d' : '#999' }}>{money(v)}</Text> },
            { title: tx("الحالة"), dataIndex: 'status', render: (s, r) => (
              <div><Tag color={INVOICE_STATUS[s ?? '']?.color}>{INVOICE_STATUS[s ?? '']?.label ?? r.statusLabel}</Tag>
                {s === 'overdue' && <div style={{ fontSize: 10, color: '#ff4d4f' }}>{dayjs().diff(dayjs(r.dueDate), 'day')} {tx("يوم")}</div>}</div>) },
            { title: '', key: 'a', width: 110, render: (_, r) => (
              <Space size={0}>
                <Tooltip title={tx("طباعة الفاتورة")}><Button size="small" type="text" icon={<PrinterOutlined />} onClick={e => { e.stopPropagation(); printInvoice(openPrintWindow(), r.id); }} /></Tooltip>
                {r.balance > 0 && r.status !== 'draft' && r.status !== 'cancelled' && can('payments.manage') && (
                  <Tooltip title={tx("تسجيل دفعة")}><Button size="small" type="text" icon={<DollarOutlined />} onClick={e => { e.stopPropagation(); setPayFor(r); }} /></Tooltip>)}
                {r.status !== 'draft' && r.status !== 'cancelled' && can('invoices.cancel') && (
                  <Tooltip title={tx("إلغاء الفاتورة")}><Button size="small" type="text" danger icon={<StopOutlined />} onClick={e => { e.stopPropagation(); setCancelMode(true); setOpenId(r.id); }} /></Tooltip>)}
              </Space>) },
          ]}
          summary={data => {
            const s = (f: keyof InvoiceRow) => data.filter(r => r.status !== 'cancelled').reduce((a, r) => a + Number(r[f] ?? 0), 0);
            return data.length ? (
              <Table.Summary.Row>
                <Table.Summary.Cell index={0} colSpan={6}><Text strong>{tx("مجموع الصفحة")}</Text></Table.Summary.Cell>
                <Table.Summary.Cell index={6} align="end"><Text strong>{money(s('amount'))}</Text></Table.Summary.Cell>
                <Table.Summary.Cell index={7} align="end"><Text strong>{money(s('paid'))}</Text></Table.Summary.Cell>
                <Table.Summary.Cell index={8} align="end"><Text strong>{money(s('balance'))}</Text></Table.Summary.Cell>
                <Table.Summary.Cell index={9} colSpan={2} />
              </Table.Summary.Row>) : null;
          }} />
        </>)}
      </Card>

      <InvoiceDrawer id={openId} startCancel={cancelMode} onClose={() => { setOpenId(null); setCancelMode(false); }} onChanged={load} />
      <NewInvoiceModal open={newOpen} onClose={() => setNewOpen(false)} onSaved={id => { load(); setOpenId(id); }} />
      <BillingRunModal open={runOpen} onClose={() => setRunOpen(false)} onDone={load} />
      <RecordPaymentModal open={!!payFor} tenantId={payFor?.tenantId} invoiceId={payFor?.id} onClose={() => setPayFor(null)} onSaved={load} />
    </div>
  );
};

export default SalesInvoices;
