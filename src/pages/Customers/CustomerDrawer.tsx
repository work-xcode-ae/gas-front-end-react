import { useCallback, useEffect, useState } from 'react';
import { Drawer, Tabs, Descriptions, Tag, Table, Button, Space, Avatar, Typography, Spin, Empty, Row, Col, Popconfirm, message, DatePicker, Modal, Input } from 'antd';
import { EditOutlined, DollarOutlined, StopOutlined, PlayCircleOutlined, DeleteOutlined, PhoneOutlined, MailOutlined, IdcardOutlined } from '@ant-design/icons';
import type { Dayjs } from 'dayjs';
import { api, errorMessage, type Paged } from '../../api/client';
import { HistoryButton, useTrackView } from '../../components/history/RecordHistory';
import { useAuth } from '../../auth/AuthContext';
import { Kpi, money, d10, PRIMARY, PAY_STATUS, INV_STATUS, CONTRACT_STATUS } from './shared';
import { CustomerFormModal, RecordPaymentModal } from './CustomerModals';
import MobileAccessPanel from './MobileAccessPanel';
import { endDateText } from '../../components/ContractRenew';
import { tx } from '../../utils/tx';

const { Text } = Typography;

/** Customer profile: details, contracts, invoices, payments and account statement. */
export default function CustomerDrawer({ customerId, onClose, onChanged }: { customerId: number | null; onClose: () => void; onChanged: () => void }) {
  const { can } = useAuth();
  const canManage = can('tenants.manage');
  const [c, setC] = useState<any>(null);
  const [invoices, setInvoices] = useState<any[]>([]);
  const [payments, setPayments] = useState<any[]>([]);
  const [statement, setStatement] = useState<any>(null);
  const [range, setRange] = useState<[Dayjs, Dayjs] | null>(null);
  const [loading, setLoading] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [payOpen, setPayOpen] = useState(false);
  const [key, setKey] = useState(0);

  const load = useCallback(() => {
    if (!customerId) return;
    setLoading(true);
    Promise.all([
      api<any>(`/tenants/${customerId}`),
      api<Paged<any>>('/invoices', { query: { tenantId: customerId, pageSize: 0 } }).then(r => r.items).catch(() => []),
      api<Paged<any>>('/payments', { query: { tenantId: customerId, pageSize: 0 } }).then(r => r.items).catch(() => []),
    ]).then(([t, inv, pay]) => { setC(t); setInvoices(inv); setPayments(pay); })
      .catch(e => message.error(errorMessage(e))).finally(() => setLoading(false));
  }, [customerId]);
  useEffect(() => { setC(null); load(); }, [load, key]);
  useEffect(() => {
    if (!customerId) return;
    api<any>(`/tenants/${customerId}/statement`, { query: { from: range?.[0]?.format('YYYY-MM-DD'), to: range?.[1]?.format('YYYY-MM-DD') } })
      .then(setStatement).catch(() => setStatement(null));
  }, [customerId, range, key]);

  const changed = () => { setKey(k => k + 1); onChanged(); };
  const toggleActive = () => {
    let reason = '';
    Modal.confirm({
      title: c.isActive ? tx("إيقاف العميل؟") : tx("تفعيل العميل؟"),
      content: c.isActive ? <div><Text type="secondary" style={{ fontSize: 12 }}>{tx("يبقى العميل وسجلاته محفوظة.")}</Text><Input style={{ marginTop: 8 }} placeholder={tx("السبب (اختياري)")} onChange={e => { reason = e.target.value; }} /></div> : undefined,
      okText: c.isActive ? tx("إيقاف") : tx("تفعيل"), cancelText: tx("إلغاء"),
      onOk: async () => {
        try { await api(`/tenants/${c.id}/active`, { method: 'PATCH', body: { isActive: !c.isActive, reason: reason || null } }); message.success(tx("تم")); changed(); }
        catch (e) { message.error(errorMessage(e), 6); }
      },
    });
  };
  const remove = async () => {
    try { await api(`/tenants/${c.id}`, { method: 'DELETE' }); message.success(tx("تم حذف العميل")); onChanged(); onClose(); }
    catch (e) { message.error(errorMessage(e), 6); }
  };

  useTrackView('Tenant', customerId, c?.nameAr ?? c?.name);
  return (
    <Drawer open={!!customerId} onClose={onClose} width={Math.min(window.innerWidth - 24, 900)} destroyOnClose
      title={c ? <Space><Avatar style={{ background: PRIMARY }}>{c.avatar}</Avatar><span>{c.nameAr ?? c.name}</span><Tag style={{ fontFamily: 'monospace' }}>{c.code}</Tag>
        {!c.isActive && <Tag>{tx("موقوف")}</Tag>}<Tag color={PAY_STATUS[c.paymentStatus]?.color}>{PAY_STATUS[c.paymentStatus]?.label}</Tag></Space> : tx("العميل")}
      extra={c && (
        <Space wrap>
          <HistoryButton entityType="Tenant" id={customerId} title={c.nameAr ?? c.name} size="middle" />
          {can('payments.manage') && <Button type="primary" icon={<DollarOutlined />} onClick={() => setPayOpen(true)}>{tx("تسجيل دفعة")}</Button>}
          {canManage && <Button icon={<EditOutlined />} onClick={() => setEditOpen(true)}>{tx("تعديل")}</Button>}
          {canManage && <Button icon={c.isActive ? <StopOutlined /> : <PlayCircleOutlined />} onClick={toggleActive}>{c.isActive ? tx("إيقاف") : tx("تفعيل")}</Button>}
          {canManage && <Popconfirm title={tx("حذف العميل؟ (لا يُسمح مع عقد نشط أو رصيد)")} okText={tx("حذف")} cancelText={tx("إلغاء")} onConfirm={remove}><Button danger icon={<DeleteOutlined />} /></Popconfirm>}
        </Space>
      )}>
      {!c || loading ? <div style={{ textAlign: 'center', padding: 60 }}><Spin /></div> : (
        <>
          <Row gutter={[10, 10]} style={{ marginBottom: 14 }}>
            <Col xs={12} md={6}><Kpi label={tx("إجمالي المفوتر")} value={money(c.invoiced)} color={PRIMARY} bg="#e8f5e9" /></Col>
            <Col xs={12} md={6}><Kpi label={tx("المدفوع")} value={money(c.paid)} color="#52c41a" bg="#f6ffed" /></Col>
            <Col xs={12} md={6}><Kpi label={tx("الرصيد المستحق")} value={money(c.balance)} color="#fa8c16" bg="#fff7e6" /></Col>
            <Col xs={12} md={6}><Kpi label={tx("متأخر")} value={money(c.overdue)} color="#ff4d4f" bg="#fff1f0" /></Col>
          </Row>
          <Tabs items={[
            { key: 'info', label: tx("البيانات"), children: (
              <Descriptions bordered size="small" column={{ xs: 1, md: 2 }} labelStyle={{ width: 150, background: '#fafafa' }}>
                <Descriptions.Item label={tx("الاسم")}>{c.nameAr ?? '—'}</Descriptions.Item>
                <Descriptions.Item label={tx("الاسم بالإنجليزية")}>{c.nameEn ?? '—'}</Descriptions.Item>
                <Descriptions.Item label={<><PhoneOutlined /> {tx("الهاتف")}</>}><span dir="ltr">{c.phone ?? '—'}</span></Descriptions.Item>
                <Descriptions.Item label={<><MailOutlined /> {tx("البريد")}</>}><span dir="ltr">{c.email ?? '—'}</span></Descriptions.Item>
                <Descriptions.Item label={<><IdcardOutlined /> {tx("الهوية")}</>}><span dir="ltr" style={{ fontFamily: 'monospace' }}>{c.emiratesId ?? '—'}</span></Descriptions.Item>
                <Descriptions.Item label={tx("الجنسية")}>{c.nationality ?? '—'}</Descriptions.Item>
                <Descriptions.Item label={tx("تاريخ الميلاد")}>{d10(c.dob)}</Descriptions.Item>
                <Descriptions.Item label={tx("المدينة")}>{c.city ?? '—'}</Descriptions.Item>
                <Descriptions.Item label={tx("العنوان")} span={2}>{c.address ?? '—'}</Descriptions.Item>
                <Descriptions.Item label={tx("المبنى / الوحدة")}>{c.building ? tx("{0} — وحدة {1}", [c.building, c.unit]) : '—'}</Descriptions.Item>
                <Descriptions.Item label={tx("العداد")}>{c.meterNo ?? '—'}</Descriptions.Item>
                <Descriptions.Item label={tx("رصيد الغاز غير المفوتر")}>{Number(c.gasBalance ?? 0).toLocaleString()} {tx("م³")}</Descriptions.Item>
                <Descriptions.Item label={tx("آخر قراءة")}>{c.lastReading ? `${c.lastReading.readingValue} (${d10(c.lastReading.readingDate)})` : '—'}</Descriptions.Item>
                <Descriptions.Item label={tx("رصيد دائن")}>{money(c.credit)}</Descriptions.Item>
                <Descriptions.Item label={tx("عميل منذ")}>{d10(c.createdAt)}</Descriptions.Item>
              </Descriptions>
            ) },
            { key: 'contracts', label: tx("العقود ({0})", [c.contracts?.length ?? 0]), children: (
              <Table size="small" rowKey="id" pagination={false} dataSource={c.contracts ?? []} locale={{ emptyText: <Empty description={tx("لا توجد عقود")} /> }}
                columns={[
                  { title: tx("رقم العقد"), dataIndex: 'contractNo', render: v => <Text style={{ fontFamily: 'monospace', fontSize: 12 }}>{v}</Text> },
                  { title: tx("المبنى / الوحدة"), key: 'u', render: (_, r: any) => `${r.building ?? ''} — ${r.unitNo ?? ''}` },
                  { title: tx("العداد"), dataIndex: 'meterNo', render: v => v ?? '—' },
                  { title: tx("الفترة"), key: 'p', render: (_, r: any) => `${d10(r.startDate)} → ${endDateText(r.endDate)}` },
                  { title: tx("الوديعة"), key: 'dep', render: (_, r: any) => r.depositAmount ? <span>{money(r.depositAmount)} {r.depositPaid ? <Tag color="success">{tx("مسددة")}</Tag> : <Tag color="error">{tx("غير مسددة")}</Tag>}</span> : '—' },
                  { title: tx("الحالة"), dataIndex: 'status', render: s => <Tag color={CONTRACT_STATUS[s]?.color}>{CONTRACT_STATUS[s]?.label ?? s}</Tag> },
                ]} />
            ) },
            { key: 'invoices', label: tx("الفواتير ({0})", [invoices.length]), children: (
              <Table size="small" rowKey="id" dataSource={invoices} pagination={{ pageSize: 10, hideOnSinglePage: true }} scroll={{ x: 700 }}
                onRow={i => ({ style: i.status === 'overdue' ? { background: '#fff1f0' } : undefined })}
                columns={[
                  { title: tx("رقم الفاتورة"), dataIndex: 'invoiceNo', render: v => <Text style={{ fontFamily: 'monospace', fontSize: 12 }}>{v}</Text> },
                  { title: tx("النوع"), dataIndex: 'typeLabel' },
                  { title: tx("التاريخ"), dataIndex: 'date' },
                  { title: tx("الاستحقاق"), dataIndex: 'dueDate' },
                  { title: tx("الإجمالي"), dataIndex: 'amount', render: v => money(v) },
                  { title: tx("الرصيد"), dataIndex: 'balance', render: v => <Text strong style={{ color: Number(v) > 0 ? '#d4380d' : '#888' }}>{money(v)}</Text> },
                  { title: tx("الحالة"), dataIndex: 'status', render: s => <Tag color={INV_STATUS[s]?.color}>{INV_STATUS[s]?.label ?? s}</Tag> },
                ]} />
            ) },
            { key: 'payments', label: tx("المدفوعات ({0})", [payments.length]), children: (
              <Table size="small" rowKey="id" dataSource={payments} pagination={{ pageSize: 10, hideOnSinglePage: true }} scroll={{ x: 700 }}
                columns={[
                  { title: tx("رقم السند"), dataIndex: 'receiptNo', render: v => <Text style={{ fontFamily: 'monospace', fontSize: 12 }}>{v}</Text> },
                  { title: tx("التاريخ"), dataIndex: 'date' },
                  { title: tx("المبلغ"), dataIndex: 'amount', render: v => <Text strong style={{ color: '#52c41a' }}>{money(v)}</Text> },
                  { title: tx("الطريقة"), dataIndex: 'methodLabel' },
                  { title: tx("المرجع"), dataIndex: 'reference', render: v => v ?? '—' },
                  { title: tx("الفواتير"), dataIndex: 'invoiceLabel', render: v => v || '—' },
                  { title: tx("الحالة"), dataIndex: 'statusLabel', render: (v, p: any) => <Tag color={p.status === 'completed' ? 'success' : 'default'}>{v}</Tag> },
                ]} />
            ) },
            { key: 'statement', label: tx("كشف الحساب"), children: (
              <div>
                <Space style={{ marginBottom: 10 }} wrap>
                  <DatePicker.RangePicker value={range as any} onChange={v => setRange(v as any)} allowClear />
                  {statement && <Text type="secondary" style={{ fontSize: 12 }}>{tx("رصيد افتتاحي")} {money(statement.opening)} {tx("· مدين")} {money(statement.totalDebit)} {tx("· دائن")} {money(statement.totalCredit)} {tx("· رصيد ختامي")} <Text strong>{money(statement.closing)}</Text></Text>}
                </Space>
                <Table size="small" rowKey={(r: any) => `${r.type}-${r.id}`} pagination={false} dataSource={statement?.lines ?? []} scroll={{ x: 650 }}
                  columns={[
                    { title: tx("التاريخ"), dataIndex: 'date' },
                    { title: tx("المستند"), key: 'ref', render: (_, r: any) => <span><Tag color={r.type === 'invoice' ? 'blue' : 'green'}>{r.type === 'invoice' ? tx("فاتورة") : tx("سند قبض")}</Tag><Text style={{ fontFamily: 'monospace', fontSize: 12 }}>{r.reference}</Text></span> },
                    { title: tx("البيان"), dataIndex: 'description', render: v => v ?? '—' },
                    { title: tx("مدين"), dataIndex: 'debit', render: v => (Number(v) ? money(v) : '') },
                    { title: tx("دائن"), dataIndex: 'credit', render: v => (Number(v) ? money(v) : '') },
                    { title: tx("الرصيد"), dataIndex: 'balance', render: v => <Text strong>{money(v)}</Text> },
                  ]} />
              </div>
            ) },
            { key: 'mobile', label: tx("تطبيق الجوال"), children: <MobileAccessPanel tenantId={c.id} canManage={canManage} /> },
          ]} />
        </>
      )}
      <CustomerFormModal open={editOpen} customer={c} onClose={() => setEditOpen(false)} onSaved={() => { setEditOpen(false); changed(); }} />
      <RecordPaymentModal open={payOpen} tenantId={c?.id ?? null} tenantName={c?.nameAr ?? c?.name} onClose={() => setPayOpen(false)} onSaved={() => { setPayOpen(false); changed(); }} />
    </Drawer>
  );
}

