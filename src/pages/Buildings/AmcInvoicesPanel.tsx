import React, { useState } from 'react';
import { Table, Tag, Button, Tooltip, Modal, Form, InputNumber, DatePicker, Select, Input, Typography, message, Space } from 'antd';
import { FileDoneOutlined, DollarOutlined, ClockCircleOutlined, WarningOutlined, CheckCircleOutlined, ThunderboltOutlined, CalendarOutlined, StopOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { api, errorMessage } from '../../api/client';
import { postReceipt } from '../../api/receipts';
import { useAuth } from '../../auth/AuthContext';
import { tx } from '../../utils/tx';

const { Text } = Typography;

/** One instalment of an AMC contract with its client invoice (from GET /amc-contracts → paymentSchedule). */
export interface AmcInstalment {
  id: number; dueDate: string; amount: number; label?: string;
  invoiceId?: number | null; invoiceNo?: string | null; issueDate?: string | null; invoiceDueDate?: string | null;
  total?: number; paid?: number; balance?: number; customerId?: number | null;
  status: 'scheduled' | 'ready' | 'issued' | 'partial' | 'paid' | 'overdue' | 'cancelled'; daysLate?: number;
  /** service days this payment covers */
  periodStart?: string; periodEnd?: string; notes?: string | null;
  /** the first invoice of the contract: the system issues it on its date */
  autoIssue?: boolean;
}

const STATUS: Record<string, { color: string; label: string; icon?: React.ReactNode }> = {
  scheduled: { color: 'default', label: tx("مجدولة"), icon: <ClockCircleOutlined /> },
  ready: { color: 'gold', label: tx("جاهزة للإصدار"), icon: <ThunderboltOutlined /> },
  issued: { color: 'blue', label: tx("صادرة"), icon: <FileDoneOutlined /> },
  partial: { color: 'cyan', label: tx("مسددة جزئياً") },
  paid: { color: 'success', label: tx("مسددة"), icon: <CheckCircleOutlined /> },
  overdue: { color: 'error', label: tx("متأخرة السداد"), icon: <WarningOutlined /> },
  cancelled: { color: 'default', label: tx("ملغاة"), icon: <StopOutlined /> },
};
const money = (n?: number) => tx("{0} د.إ", [Number(n ?? 0).toLocaleString(undefined, { maximumFractionDigits: 2 })]);

interface Props { contractId: number | string; schedule: AmcInstalment[]; onChanged: () => void; }

export default function AmcInvoicesPanel({ contractId, schedule, onChanged }: Props) {
  const [busy, setBusy] = useState<string | null>(null);
  const [issueLine, setIssueLine] = useState<AmcInstalment | null>(null);
  const [payLine, setPayLine] = useState<AmcInstalment | null>(null);
  const [dateLine, setDateLine] = useState<AmcInstalment | null>(null);
  const [cancelLine, setCancelLine] = useState<AmcInstalment | null>(null);
  const { can } = useAuth();
  const canManage = can('amc.manage');
  const [issueForm] = Form.useForm();
  const [dateForm] = Form.useForm();
  const [cancelForm] = Form.useForm();
  const [payForm] = Form.useForm();
  const today = dayjs().startOf('day');
  const lines = [...(schedule ?? [])].sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  const readyCount = lines.filter(l => l.status === 'ready').length;
  const overdue = lines.filter(l => l.status === 'overdue');
  const totals = {
    invoiced: lines.filter(l => l.invoiceId).reduce((s, l) => s + Number(l.total ?? 0), 0),
    paid: lines.reduce((s, l) => s + Number(l.paid ?? 0), 0),
    overdue: overdue.reduce((s, l) => s + Number(l.balance ?? 0), 0),
    open: lines.filter(l => l.invoiceId).reduce((s, l) => s + Number(l.balance ?? 0), 0),
  };

  const submitDate = async () => {
    if (!dateLine) return;
    const v = await dateForm.validateFields();
    setBusy(`d${dateLine.id}`);
    try {
      await api(`/amc-contracts/${contractId}/schedule/${dateLine.id}/date`, { method: 'POST', body: { dueDate: v.dueDate.format('YYYY-MM-DD'), reason: v.reason.trim() } });
      message.success(tx("تم تغيير تاريخ الفاتورة"));
      setDateLine(null);
      onChanged();
    } catch (e) { message.error(errorMessage(e), 6); } finally { setBusy(null); }
  };

  const submitCancel = async () => {
    if (!cancelLine) return;
    const v = await cancelForm.validateFields();
    setBusy(`c${cancelLine.id}`);
    try {
      await api(`/amc-contracts/${contractId}/schedule/${cancelLine.id}/cancel`, { method: 'POST', body: { reason: v.reason.trim() } });
      message.success(tx("تم إلغاء الدفعة"));
      setCancelLine(null);
      onChanged();
    } catch (e) { message.error(errorMessage(e), 6); } finally { setBusy(null); }
  };

  const confirmIssueDue = () => Modal.confirm({
    title: tx("إصدار {0} فاتورة بتاريخ اليوم؟", [readyCount]), content: tx("تأكد أن العقد ما زال سارياً. تُسجَّل الضريبة عند الإصدار."),
    okText: tx("إصدار"), cancelText: tx("إلغاء"), onOk: issueDue,
  });
  const issueDue = async () => {
    setBusy('due');
    try {
      const r = await api<any[]>(`/amc-contracts/${contractId}/invoice-due`, { method: 'POST' });
      message.success(tx("تم إصدار {0} فاتورة", [r.length]));
      onChanged();
    } catch (e) { message.error(errorMessage(e)); } finally { setBusy(null); }
  };

  const submitIssue = async () => {
    if (!issueLine) return;
    const v = await issueForm.validateFields();
    setBusy(`i${issueLine.id}`);
    try {
      const r = await api<any>(`/amc-contracts/${contractId}/schedule/${issueLine.id}/invoice`, {
        method: 'POST', body: { issueDate: v.issueDate.format('YYYY-MM-DD') },
      });
      message.success(tx("تم إصدار الفاتورة {0}", [r.invoiceNo]));
      setIssueLine(null);
      onChanged();
    } catch (e) { message.error(errorMessage(e)); } finally { setBusy(null); }
  };

  const submitPay = async () => {
    if (!payLine?.customerId) return;
    const v = await payForm.validateFields();
    setBusy(`p${payLine.id}`);
    try {
      await postReceipt({
        method: 'POST', body: {
          tenantId: payLine.customerId, invoiceId: payLine.invoiceId, amount: v.amount, date: v.date.format('YYYY-MM-DD'),
          method: v.method, reference: v.reference || null, notes: v.notes || null,
        },
      });
      message.success(tx("تم تسجيل الدفعة"));
      setPayLine(null);
      onChanged();
    } catch (e) { message.error(errorMessage(e)); } finally { setBusy(null); }
  };

  const columns = [
    {
      title: tx("القسط"), key: 'label', render: (_: any, l: AmcInstalment) => (
        <div>
          <Text strong style={{ fontSize: 12 }}>{l.label || '—'}</Text>
          <div style={{ fontSize: 11, color: '#888' }}>{tx("تاريخ الفاتورة:")} {l.dueDate}</div>
          {l.periodStart && <div style={{ fontSize: 11, color: '#888' }}>{tx("فترة الخدمة:")} <bdi dir="ltr">{l.periodStart} → {l.periodEnd}</bdi></div>}
          {l.notes && <div style={{ fontSize: 11, color: '#ad6800', whiteSpace: 'pre-line' }}>{l.notes}</div>}
        </div>
      ),
    },
    {
      title: tx("رقم الفاتورة"), key: 'inv', render: (_: any, l: AmcInstalment) => l.invoiceNo
        ? <div><Text style={{ fontFamily: 'monospace', fontSize: 12 }}>{l.invoiceNo}</Text><div style={{ fontSize: 11, color: '#888' }}>{tx("صدرت")} {l.issueDate}</div></div>
        : <Text type="secondary" style={{ fontSize: 11 }}>{tx("لم تصدر")}</Text>,
    },
    {
      title: tx("تاريخ الاستحقاق"), key: 'due', render: (_: any, l: AmcInstalment) => (
        <Text style={{ fontSize: 12, color: l.status === 'overdue' ? '#ff4d4f' : undefined }}>{l.invoiceDueDate ?? '—'}</Text>
      ),
    },
    { title: tx("الإجمالي"), key: 'total', render: (_: any, l: AmcInstalment) => <Text style={{ fontSize: 12 }}>{money(l.total ?? l.amount)}</Text> },
    { title: tx("المدفوع"), key: 'paid', render: (_: any, l: AmcInstalment) => <Text style={{ fontSize: 12, color: '#52c41a' }}>{money(l.paid)}</Text> },
    {
      title: tx("الرصيد"), key: 'bal', render: (_: any, l: AmcInstalment) =>
        <Text strong style={{ fontSize: 12, color: Number(l.balance) > 0 && l.invoiceId ? '#d4380d' : '#888' }}>{l.invoiceId ? money(l.balance) : '—'}</Text>,
    },
    {
      title: tx("الحالة"), key: 'status', render: (_: any, l: AmcInstalment) => {
        const s = STATUS[l.status] ?? { color: 'default', label: l.status };
        return (
          <div>
            <Tag color={s.color} icon={s.icon} style={{ marginInlineEnd: 0 }}>{s.label}</Tag>
            {l.status === 'overdue' && <div style={{ fontSize: 11, color: '#ff4d4f', marginTop: 2 }}>{tx("متأخرة")} {l.daysLate} {tx("يوم")}</div>}
            {l.status === 'ready' && (l.daysLate ?? 0) > 0 && <div style={{ fontSize: 11, color: '#d48806', marginTop: 2 }}>{tx("تأخر الإصدار")} {l.daysLate} {tx("يوم")}</div>}
            {l.status === 'scheduled' && <div style={{ fontSize: 11, color: '#888', marginTop: 2 }}>{tx("بعد")} {dayjs(l.dueDate).diff(today, 'day')} {tx("يوم")}</div>}
            {l.autoIssue && <div style={{ fontSize: 11, color: '#389e0d', marginTop: 2 }}>{tx("تصدر تلقائياً")}</div>}
          </div>
        );
      },
    },
    {
      title: '', key: 'act', render: (_: any, l: AmcInstalment) => {
        if (!l.invoiceId) {
          const notYet = dayjs(l.dueDate).isAfter(today);
          if (l.status === 'cancelled' || !canManage) return null;
          return (
            <Space size={4} wrap>
              <Tooltip title={notYet ? tx("إصدار مبكر بتاريخ اليوم (مثلاً إذا دفع العميل مقدماً)") : undefined}>
                <Button size="small" type={notYet ? 'default' : 'primary'} icon={<FileDoneOutlined />} loading={busy === `i${l.id}`}
                  onClick={() => { issueForm.setFieldsValue({ issueDate: today }); setIssueLine(l); }}>
                  {notYet ? tx("إصدار مبكر") : tx("إصدار الفاتورة")}
                </Button>
              </Tooltip>
              <Tooltip title={tx("تغيير تاريخ الفاتورة")}>
                <Button size="small" icon={<CalendarOutlined />} aria-label={tx("تغيير تاريخ الفاتورة")} loading={busy === `d${l.id}`}
                  onClick={() => { dateForm.setFieldsValue({ dueDate: dayjs(l.dueDate), reason: '' }); setDateLine(l); }} />
              </Tooltip>
              {!notYet && <Tooltip title={tx("إلغاء الدفعة (لن تصدر لها فاتورة)")}>
                <Button size="small" danger icon={<StopOutlined />} aria-label={tx("إلغاء الدفعة (لن تصدر لها فاتورة)")} loading={busy === `c${l.id}`}
                  onClick={() => { cancelForm.setFieldsValue({ reason: '' }); setCancelLine(l); }} />
              </Tooltip>}
            </Space>
          );
        }
        if (Number(l.balance) > 0 && l.customerId)
          return (
            <Button size="small" icon={<DollarOutlined />} loading={busy === `p${l.id}`}
              onClick={() => { payForm.setFieldsValue({ amount: Number(l.balance), date: today, method: 'bank_transfer' }); setPayLine(l); }}>
              {tx("تسجيل دفعة")}
            </Button>
          );
        return null;
      },
    },
  ];

  return (
    <div>
      <div style={{ fontSize: 11.5, color: '#888', marginBottom: 6 }}>{tx("تصدر الفاتورة الأولى تلقائياً. الفواتير التالية يصدرها الموظف بعد تنبيه قبل 7 أيام، ثم في موعدها، ثم كل 3 أيام حتى الإصدار.")}</div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
        <Space size={6} wrap>
          <Tag color="blue">{tx("مُفوتر:")} {money(totals.invoiced)}</Tag>
          <Tag color="success">{tx("مدفوع:")} {money(totals.paid)}</Tag>
          <Tag color="orange">{tx("مستحق:")} {money(totals.open)}</Tag>
          {overdue.length > 0 && <Tag color="error" icon={<WarningOutlined />}>{tx("متأخر:")} {money(totals.overdue)} ({overdue.length} {tx("فاتورة)")}</Tag>}
        </Space>
        <Button size="small" type="primary" ghost icon={<ThunderboltOutlined />} disabled={readyCount === 0 || !canManage} loading={busy === 'due'} onClick={confirmIssueDue}>
          {tx("إصدار الفواتير المستحقة")} {readyCount > 0 ? `(${readyCount})` : ''}
        </Button>
      </div>
      <Table<AmcInstalment> size="small" rowKey="id" pagination={false} dataSource={lines} columns={columns as any}
        scroll={{ x: 760 }} locale={{ emptyText: tx("لا توجد أقساط لهذا العقد") }}
        rowClassName={(l) => (l.status === 'overdue' ? 'amc-row-overdue' : '')}
        onRow={(l) => ({ style: l.status === 'overdue' ? { background: '#fff1f0' } : undefined })} />

      <Modal open={!!issueLine} title={tx("إصدار فاتورة — {0}", [issueLine?.label ?? ''])} okText={tx("إصدار")} cancelText={tx("إلغاء")}
        onOk={submitIssue} confirmLoading={!!busy} onCancel={() => setIssueLine(null)} destroyOnClose>
        <div style={{ marginBottom: 12, fontSize: 12, color: '#666' }}>
          {tx("المبلغ قبل الضريبة:")} <Text strong>{money(issueLine?.amount)}</Text> {tx("— الإجمالي المتوقع مع الضريبة:")} <Text strong>{money(issueLine?.total)}</Text>
        </div>
        <Form form={issueForm} layout="vertical">
          <Form.Item name="issueDate" label={tx("تاريخ الفاتورة")} rules={[{ required: true, message: tx("اختر التاريخ") }]}
            extra={issueLine?.status === 'scheduled' ? tx("الإصدار المبكر يكون بتاريخ اليوم") : tx("لا يسبق تاريخ القسط ({0}) ولا يتجاوز اليوم", [issueLine?.dueDate])}>
            <DatePicker style={{ width: '100%' }}
              disabledDate={d => !!issueLine && (d.isBefore(issueLine.status === 'scheduled' ? today : dayjs(issueLine.dueDate), 'day') || d.isAfter(today, 'day'))} />
          </Form.Item>
        </Form>
      </Modal>

      <Modal open={!!dateLine} title={tx("تغيير تاريخ الفاتورة — {0}", [dateLine?.label ?? ''])} okText={tx("حفظ")} cancelText={tx("إلغاء")}
        onOk={submitDate} confirmLoading={!!busy} onCancel={() => setDateLine(null)} destroyOnHidden>
        <div style={{ marginBottom: 12, fontSize: 12, color: '#666' }}>{tx("فترة الخدمة لا تتغير:")} <Text strong><bdi dir="ltr">{dateLine?.periodStart} → {dateLine?.periodEnd}</bdi></Text></div>
        <Form form={dateForm} layout="vertical">
          <Form.Item name="dueDate" label={tx("تاريخ الفاتورة")} rules={[{ required: true, message: tx("اختر التاريخ") }]}><DatePicker style={{ width: '100%' }} /></Form.Item>
          <Form.Item name="reason" label={tx("السبب")} rules={[{ required: true, whitespace: true, message: tx("اكتب السبب") }]}><Input.TextArea rows={2} maxLength={300} /></Form.Item>
        </Form>
      </Modal>

      <Modal open={!!cancelLine} title={tx("إلغاء الدفعة — {0}", [cancelLine?.label ?? ''])} okText={tx("إلغاء الدفعة")} okButtonProps={{ danger: true }} cancelText={tx("رجوع")}
        onOk={submitCancel} confirmLoading={!!busy} onCancel={() => setCancelLine(null)} destroyOnHidden>
        <div style={{ marginBottom: 12, fontSize: 12, color: '#666' }}>{tx("لن تصدر فاتورة لهذه الدفعة وستتوقف تنبيهاتها.")}</div>
        <Form form={cancelForm} layout="vertical">
          <Form.Item name="reason" label={tx("السبب")} rules={[{ required: true, whitespace: true, message: tx("اكتب السبب") }]}><Input.TextArea rows={2} maxLength={300} /></Form.Item>
        </Form>
      </Modal>

      <Modal open={!!payLine} title={tx("تسجيل دفعة — {0}", [payLine?.invoiceNo ?? ''])} okText={tx("حفظ")} cancelText={tx("إلغاء")}
        onOk={submitPay} confirmLoading={!!busy} onCancel={() => setPayLine(null)} destroyOnClose>
        <Form form={payForm} layout="vertical">
          <Form.Item name="amount" label={tx("المبلغ (الرصيد {0})", [money(payLine?.balance)])} rules={[{ required: true }]}>
            <InputNumber min={0.01} max={Number(payLine?.balance ?? 0)} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="date" label={tx("تاريخ الدفع")} rules={[{ required: true }]}>
            <DatePicker style={{ width: '100%' }} disabledDate={d => d.isAfter(today, 'day')} />
          </Form.Item>
          <Form.Item name="method" label={tx("طريقة الدفع")} rules={[{ required: true }]}>
            <Select options={[
              { value: 'bank_transfer', label: tx("تحويل بنكي") }, { value: 'cheque', label: tx("شيك") }, { value: 'cash', label: tx("نقداً") },
              { value: 'card', label: tx("بطاقة") }, { value: 'online', label: tx("إلكتروني") },
            ]} />
          </Form.Item>
          <Form.Item name="reference" label={tx("المرجع")}><Input /></Form.Item>
          <Form.Item name="notes" label={tx("ملاحظات")}><Input.TextArea rows={2} /></Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
