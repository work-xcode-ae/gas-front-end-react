import { useCallback, useEffect, useState } from 'react';
import { Drawer, Tabs, Descriptions, Tag, Table, Button, Space, Typography, Spin, Empty, Row, Col, Modal, Form, InputNumber, DatePicker, Input, Checkbox, message, Alert, Select, Popconfirm, Radio } from 'antd';
import { useTranslation } from 'react-i18next';
import { useReference } from '../../api/reference';
import { serviceTypeOptions, usageTypeOptions } from '../../api/terms';
import { SyncOutlined, StopOutlined, FileAddOutlined, PlayCircleOutlined, HomeOutlined, UserOutlined, PlusOutlined, DeleteOutlined, PrinterOutlined } from '@ant-design/icons';
import { openPrintWindow, printSupplyContract } from '../../utils/printDocs';
import dayjs from 'dayjs';
import { api, errorMessage } from '../../api/client';
import { HistoryButton, useTrackView } from '../../components/history/RecordHistory';
import { useAuth } from '../../auth/AuthContext';
import { Kpi, money, d10, PRIMARY, INV_STATUS, CONTRACT_STATUS, PAY_STATUS } from '../Customers/shared';
import NoTankWarning from '../../components/NoTankWarning';
import ContractSignButton, { SignedTag } from '../../components/ContractSigning';
import ContractRenewFields, { endDateText, renewBody } from '../../components/ContractRenew';
import DepositBeforeSystemModal, { DEPOSIT_METHODS } from '../../components/DepositBeforeSystem';
import SettlementAccountFields, { settlementAccount } from '../../components/SettlementAccountFields';
import { tx } from '../../utils/tx';

const { Text } = Typography;
type ActionKind = 'renew' | 'terminate' | 'invoice' | 'activate' | 'fee' | 'deposit' | 'details';
const FEE_TYPES = [
  { value: 'gas_price', label: tx("سعر الغاز (لكل م³)"), cycle: 'per_m3' },
  { value: 'service', label: tx("رسوم الخدمة الشهرية"), cycle: 'monthly' },
  { value: 'maintenance', label: tx("رسوم صيانة"), cycle: 'monthly' },
  { value: 'admin', label: tx("رسوم إدارية"), cycle: 'one_time' },
  { value: 'meter_rent', label: tx("إيجار العداد"), cycle: 'monthly' },
  { value: 'connection', label: tx("رسوم التوصيل"), cycle: 'one_time' },
  { value: 'disconnection', label: tx("رسوم القطع"), cycle: 'one_time' },
  { value: 'inspection', label: tx("رسوم فحص"), cycle: 'one_time' },
  { value: 'insurance', label: tx("تأمين"), cycle: 'yearly' },
  { value: 'other', label: tx("أخرى"), cycle: 'monthly' },
];
const FEE_CYCLES = [{ value: 'per_m3', label: tx("لكل م³") }, { value: 'monthly', label: tx("شهرية") }, { value: 'yearly', label: tx("سنوية") }, { value: 'one_time', label: tx("مرة واحدة") }];

/** Supply contract: fees, consumption per meter, invoices, terms + renew / terminate / bill / activate. */
export default function ContractDrawer({ contractId, onClose, onChanged, onOpenUnit, onOpenCustomer }: {
  contractId: number | null; onClose: () => void; onChanged: () => void; onOpenUnit: (unitId: number) => void; onOpenCustomer?: (tenantId: number) => void;
}) {
  const { can } = useAuth();
  const canManage = can('contracts.manage');
  const canPrice = canManage && can('contracts.price');   // M-05
  const [d, setD] = useState<any>(null);
  const [cons, setCons] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [action, setAction] = useState<ActionKind | null>(null);
  const [busy, setBusy] = useState(false);
  const [form] = Form.useForm();
  const [key, setKey] = useState(0);
  const [dep, setDep] = useState<any>(null);
  const [oldDeposit, setOldDeposit] = useState(false);
  const { i18n } = useTranslation();
  const { data: ref } = useReference(i18n.language);

  const load = useCallback(() => {
    if (!contractId) return;
    setLoading(true);
    Promise.all([api<any>(`/supply-contracts/${contractId}`), api<any>(`/supply-contracts/${contractId}/consumption`).catch(() => null)])
      .then(([x, y]) => { setD(x); setCons(y); }).catch(e => message.error(errorMessage(e))).finally(() => setLoading(false));
    api<any>(`/supply-contracts/${contractId}/deposit`).then(setDep).catch(() => setDep(null));
  }, [contractId]);
  useEffect(() => { setD(null); load(); }, [load, key]);

  const c = d?.contract;
  const locked = !!c?.isSigned;   // M-06: signed → data locked
  const openAction = (a: ActionKind) => {
    form.resetFields();
    if (a === 'renew') form.setFieldsValue({ renewMode: c.isActive ? 'months' : 'open', months: c.renewalPeriod ?? 12 });
    if (a === 'terminate') form.setFieldsValue({ date: dayjs(), issueFinalInvoice: true, iban: dep?.account?.iban ?? undefined, bankName: dep?.account?.bankName ?? undefined, accountName: dep?.account?.accountName ?? undefined });
    if (a === 'invoice') {
      // unbilled readings up to today; never before the contract start
      const from = dayjs().subtract(1, 'month').startOf('month');
      const start = c?.startDate ? dayjs(c.startDate) : null;
      form.setFieldsValue({ period: [start && start.isAfter(from) ? start : from, dayjs()], issue: true });
    }
    if (a === 'activate') form.setFieldsValue({ openingDate: dayjs() });
    if (a === 'details') {
      const x = d?.details ?? {};
      form.setFieldsValue({ serviceType: x.serviceType ?? undefined, usageType: x.usageType ?? undefined, billingCycleMonths: x.billingCycleMonths ?? undefined,
        billDelivery: [x.billByEmail ? 'email' : null, x.billByPost ? 'post' : null].filter(Boolean) });
    }
    if (a === 'deposit') form.setFieldsValue({ date: dayjs(), applyToInvoices: true, refund: true, refundMethod: dep?.account?.iban ? 'bank_transfer' : 'cash',
      iban: dep?.account?.iban ?? undefined, bankName: dep?.account?.bankName ?? undefined, accountName: dep?.account?.accountName ?? c?.tenant });
    if (a === 'fee') form.setFieldsValue({ type: d?.fees?.some((f: any) => f.type === 'gas_price' && f.isActive) ? 'maintenance' : 'gas_price', cycle: undefined, effectiveFrom: dayjs() });
    setAction(a);
  };
  const submit = async () => {
    const v = await form.validateFields();
    setBusy(true);
    try {
      const base = `/supply-contracts/${c.id}`;
      if (action === 'renew') { await api(`${base}/renew`, { method: 'POST', body: renewBody(v) }); message.success(isLive ? tx("تم تجديد العقد") : tx("العقد {0} نشط الآن", [c.contractNo])); }
      if (action === 'terminate') {
        const r = await api<any>(`${base}/terminate`, { method: 'POST', body: { date: v.date.format('YYYY-MM-DD'), reason: v.reason || null, closingReading: v.closingReading ?? null, issueFinalInvoice: !!v.issueFinalInvoice, ...settlementAccount(v) } });
        message.success(r?.invoiceId ? tx("تم إنهاء العقد وإصدار الفاتورة الختامية") : tx("تم إنهاء العقد"));
      }
      if (action === 'invoice') {
        const r = await api<any>(`${base}/generate-invoice`, { method: 'POST', body: { periodStart: v.period[0].format('YYYY-MM-DD'), periodEnd: v.period[1].format('YYYY-MM-DD'), issue: !!v.issue } });
        if (r?.created) message.success(tx("تم إصدار الفاتورة {0} — {1}", [r.invoiceNo, money(r.totalAmount)])); else message.info(tx("لا يوجد ما يُفوتر لهذه الفترة"));
      }
      if (action === 'activate') { await api(`${base}/activate`, { method: 'POST', body: { openingReading: v.openingReading ?? null, openingReadingDate: v.openingDate ? v.openingDate.toISOString() : null } }); message.success(tx("تم تفعيل العقد")); }
      if (action === 'deposit') {
        const r = await api<any>(`${base}/settle-deposit`, { method: 'POST', body: { date: v.date?.format('YYYY-MM-DD') ?? null, applyToInvoices: !!v.applyToInvoices, refund: !!v.refund, refundMethod: v.refundMethod, reference: v.reference || null, ...settlementAccount(v) } });
        message.success(tx("تمت تسوية التأمين — خُصم من الفواتير {0}{1}", [money(r.applied), r.refunded ? tx(" وأُعيد للعميل {0}", [money(r.refunded)]) : '']), 6);
      }
      if (action === 'details') {
        await api(`${base}/details`, { method: 'PUT', body: { serviceType: v.serviceType ?? null, usageType: v.usageType ?? null,
          billByEmail: (v.billDelivery ?? []).includes('email'), billByPost: (v.billDelivery ?? []).includes('post'), billingCycleMonths: v.billingCycleMonths ?? null } });
        message.success(tx("تم حفظ تفاصيل العقد"));
      }
      if (action === 'fee') {
        const cycle = v.cycle ?? FEE_TYPES.find(t => t.value === v.type)?.cycle;
        await api(`${base}/fees`, { method: 'POST', body: [{ type: v.type, cycle, amount: v.amount, effectiveFrom: v.effectiveFrom?.format('YYYY-MM-DD') ?? null, notes: v.notes || null }] });
        message.success(tx("تمت إضافة الرسم"));
      }
      setAction(null);
      setKey(k => k + 1);
      onChanged();
    } catch (e) { message.error(errorMessage(e), 6); } finally { setBusy(false); }
  };

  const undoOldDeposit = async () => {
    try { await api(`/supply-contracts/${c.id}/deposit-before-system`, { method: 'DELETE' }); message.success(tx("عادت الوديعة غير مسددة")); setKey(k => k + 1); onChanged(); }
    catch (e) { message.error(errorMessage(e), 6); }
  };
  const removeFee = async (feeId: number) => {
    try { await api(`/supply-contracts/${c.id}/fees/${feeId}`, { method: 'DELETE' }); message.success(tx("تم حذف الرسم")); setKey(k => k + 1); onChanged(); }
    catch (e) { message.error(errorMessage(e), 6); }
  };

  const status = c?.status as string | undefined;
  const isLive = status === 'active' || c?.isActive;
  const payStatus = c ? (Number(c.invoiced) > 0 ? c.paymentStatus : 'none') : 'none';
  useTrackView('SupplyContract', contractId, c?.contractNo);
  return (
    <Drawer open={!!contractId} onClose={onClose} width={Math.min(window.innerWidth - 24, 920)} destroyOnClose
      title={c ? <Space wrap><span>{tx("عقد توريد")}</span><Tag style={{ fontFamily: 'monospace' }}>{c.contractNo}</Tag><Tag color={CONTRACT_STATUS[status ?? '']?.color}>{CONTRACT_STATUS[status ?? '']?.label ?? c.statusLabel}</Tag>
        <Tag color={PAY_STATUS[payStatus]?.color}>{PAY_STATUS[payStatus]?.label}</Tag><SignedTag contract={c} /></Space> : tx("عقد توريد")}
      extra={c && (
        <Space wrap>
          <HistoryButton entityType="SupplyContract" id={contractId} title={tx("عقد {0}", [c.contractNo])} size="middle" />
          <Button icon={<PrinterOutlined />} onClick={() => printSupplyContract(openPrintWindow(), c.id)}>{tx("طباعة العقد")}</Button>
          <ContractSignButton contract={c} canManage={canManage} onChanged={() => { setKey(k => k + 1); onChanged(); }} />
          {canManage && <>
          {(status === 'draft' || status === 'pending') && <Button type="primary" icon={<PlayCircleOutlined />} onClick={() => openAction('activate')}>{tx("تفعيل")}</Button>}
          {isLive && can('invoices.manage') && <Button icon={<FileAddOutlined />} onClick={() => openAction('invoice')}>{tx("إصدار فاتورة")}</Button>}
          {(isLive || status === 'expired') && <Button type={isLive ? 'default' : 'primary'} icon={<SyncOutlined />} onClick={() => openAction('renew')}>{isLive ? tx("تجديد") : tx("إعادة تفعيل العقد")}</Button>}
          {isLive && <Button danger icon={<StopOutlined />} onClick={() => openAction('terminate')}>{tx("إنهاء")}</Button>}
          {!isLive && dep?.canSettle && can('invoices.manage') && <Button type="primary" onClick={() => openAction('deposit')}>{tx("تسوية التأمين (")}{money(dep.held)})</Button>}
          </>}
        </Space>
      )}>
      {!c || loading ? <div style={{ textAlign: 'center', padding: 60 }}><Spin /></div> : (
        <>
          <Row gutter={[10, 10]} style={{ marginBottom: 14 }}>
            <Col xs={12} md={6}><Kpi label={tx("المفوتر")} value={money(c.invoiced)} color={PRIMARY} bg="#e8f5e9" /></Col>
            <Col xs={12} md={6}><Kpi label={tx("المدفوع")} value={money(c.paid)} color="#52c41a" bg="#f6ffed" /></Col>
            <Col xs={12} md={6}><Kpi label={tx("الرصيد")} value={money(c.balanceAmount)} color="#fa8c16" bg="#fff7e6" /></Col>
            <Col xs={12} md={6}><Kpi label={tx("غاز غير مفوتر")} value={tx("{0} م³", [Number(cons?.unbilled ?? c.balanceM3 ?? 0).toLocaleString()])} color="#1677ff" bg="#e6f4ff" /></Col>
          </Row>
          {Number(c.overdueAmount) > 0 && <Alert type="error" showIcon style={{ marginBottom: 12 }} message={tx("متأخرات بقيمة {0}", [money(c.overdueAmount)])} />}
          <Tabs items={[
            { key: 'info', label: tx("البيانات"), children: (
              <Descriptions bordered size="small" column={{ xs: 1, md: 2 }} labelStyle={{ width: 150, background: '#fafafa' }}>
                <Descriptions.Item label={tx("العميل")}><Space>{c.tenant}{onOpenCustomer && <Button size="small" type="link" icon={<UserOutlined />} onClick={() => onOpenCustomer(c.tenantId)}>{tx("الملف")}</Button>}</Space></Descriptions.Item>
                <Descriptions.Item label={tx("المبنى / الوحدة")}><Space>{c.building} — {c.unit}<Button size="small" type="link" icon={<HomeOutlined />} onClick={() => onOpenUnit(c.unitId)}>{tx("ملف الوحدة")}</Button></Space></Descriptions.Item>
                <Descriptions.Item label={tx("العداد")}>{c.meter ?? '—'}</Descriptions.Item>
                <Descriptions.Item label={tx("الفترة")}>{d10(c.startDate)} → {endDateText(c.endDate)}</Descriptions.Item>
                <Descriptions.Item label={tx("تجديد تلقائي")}>{c.autoRenew ? tx("نعم — كل {0} شهر", [c.renewalPeriod ?? 12]) : tx("لا")}</Descriptions.Item>
                <Descriptions.Item label={tx("الوديعة")}>{c.depositAmount ? <span>{money(c.depositAmount)} {c.depositPaid ? <Tag color="success">{tx("مسددة")} {d10(c.depositDate)}</Tag> : <Tag color="error">{tx("غير مسددة")}</Tag>}
                  {c.depositBeforeSystem && <Tag>{tx("قبل النظام")}</Tag>}
                  {c.depositPaid && (c.depositMethod || c.depositReference) && <Text type="secondary" style={{ fontSize: 12 }}>{[DEPOSIT_METHODS.find(x => x.value === c.depositMethod)?.label, c.depositReference].filter(Boolean).join(' · ')}</Text>}
                  {canManage && !c.depositPaid && status !== 'terminated' && <Button size="small" type="link" onClick={() => setOldDeposit(true)}>{tx("استُلمت قبل النظام")}</Button>}
                  {canManage && c.depositBeforeSystem && isLive && (
                    <Popconfirm title={tx("إلغاء تسجيل الوديعة وعكس قيدها الافتتاحي؟")} okText={tx("نعم")} cancelText={tx("إلغاء")} onConfirm={undoOldDeposit}><Button size="small" type="link">{tx("تراجع")}</Button></Popconfirm>)}
                </span> : '—'}</Descriptions.Item>
                <Descriptions.Item label={tx("سعر م³")}>{c.gasUnitPrice != null ? money(c.gasUnitPrice) : '—'}</Descriptions.Item>
                <Descriptions.Item label={tx("الرسوم الشهرية")}>{money(c.monthlyFee)}</Descriptions.Item>
                <Descriptions.Item label={tx("رسوم التوصيل")}>{c.connectionFee != null ? money(c.connectionFee) : '—'}</Descriptions.Item>
                <Descriptions.Item label={tx("رسوم القطع")}>{c.disconnectionFee != null ? money(c.disconnectionFee) : '—'}</Descriptions.Item>
                <Descriptions.Item label={tx("القراءة الافتتاحية")}>{c.openingReading != null ? `${c.openingReading} (${d10(c.openingReadDate)})` : '—'}</Descriptions.Item>
                <Descriptions.Item label={tx("آخر قراءة")}>{c.lastReading != null ? `${c.lastReading} (${d10(c.lastReadDate)})` : '—'}</Descriptions.Item>
                {c.terminatedAt && <Descriptions.Item label={tx("تاريخ الإنهاء")}>{d10(c.terminatedAt)}</Descriptions.Item>}
                <Descriptions.Item label={tx("نوع الخدمة")}>{d.details?.serviceTypeLabel ?? '—'}</Descriptions.Item>
                <Descriptions.Item label={tx("نوع العقد")}>{d.details?.usageTypeLabel ?? '—'}</Descriptions.Item>
                <Descriptions.Item label={tx("استلام الفاتورة")}>{[d.details?.billByEmail && tx("البريد الإلكتروني"), d.details?.billByPost && tx("صندوق البريد")].filter(Boolean).join(' + ') || '—'}</Descriptions.Item>
                <Descriptions.Item label={tx("فاتورة كل")}>{d.details?.billingCycleMonths ? tx("{0} شهر", [d.details.billingCycleMonths]) : '—'}
                  {canManage && !locked && <Button size="small" type="link" onClick={() => openAction('details')}>{tx("تعديل التفاصيل")}</Button>}</Descriptions.Item>
                {c.settlementIban && <Descriptions.Item label={tx("حساب التسوية (IBAN)")} span={2}><Text copyable style={{ direction: 'ltr', unicodeBidi: 'embed', fontFamily: 'monospace' }}>{c.settlementIban}</Text>
                  {[c.settlementBankName, c.settlementAccountName].filter(Boolean).length > 0 && <span> — {[c.settlementBankName, c.settlementAccountName].filter(Boolean).join(' · ')}</span>}</Descriptions.Item>}
              </Descriptions>
            ) },
            { key: 'fees', label: tx("الرسوم ({0})", [d.fees?.length ?? 0]), children: (
              <>
              {locked && <Alert type="info" showIcon style={{ marginBottom: 10 }} message={tx("العقد موقّع — الأسعار والرسوم مقفلة.")} />}
              {!locked && canManage && !canPrice && <Alert type="info" showIcon style={{ marginBottom: 10 }} message={tx("تعديل الأسعار والرسوم لمدير النظام أو مدير العمليات فقط.")} />}
              {canPrice && !locked && status !== 'terminated' && (
                <div style={{ marginBottom: 10 }}>
                  {!d.fees?.some((f: any) => f.type === 'gas_price' && f.isActive) && <Alert type="warning" showIcon style={{ marginBottom: 8 }} message={tx("لا يوجد سعر غاز لهذا العقد — لن تُصدر فواتير الاستهلاك حتى تُضيفه.")} />}
                  <Button type="dashed" icon={<PlusOutlined />} onClick={() => openAction('fee')}>{tx("إضافة رسم")}</Button>
                </div>
              )}
              <Table size="small" rowKey="id" pagination={false} dataSource={d.fees ?? []} locale={{ emptyText: <Empty description={tx("لا توجد رسوم")} /> }}
                columns={[
                  { title: tx("البند"), dataIndex: 'typeLabel' },
                  { title: tx("الدورة"), dataIndex: 'cycleLabel' },
                  { title: tx("المبلغ"), dataIndex: 'amount', render: v => money(v) },
                  { title: tx("من"), dataIndex: 'effectiveFrom', render: d10 },
                  { title: tx("إلى"), dataIndex: 'effectiveTo', render: v => (v ? d10(v) : '—') },
                  { title: tx("الحالة"), dataIndex: 'isActive', render: v => (v ? <Tag color="success">{tx("فعالة")}</Tag> : <Tag>{tx("موقوفة")}</Tag>) },
                  ...(canPrice && !locked ? [{ title: '', key: 'x', width: 50, render: (_: any, f: any) => (
                    <Popconfirm title={tx("حذف هذا الرسم؟")} okText={tx("حذف")} cancelText={tx("إلغاء")} okButtonProps={{ danger: true }} onConfirm={() => removeFee(f.id)}>
                      <Button size="small" type="text" danger icon={<DeleteOutlined />} />
                    </Popconfirm>) }] : []),
                ]} />
              </>
            ) },
            { key: 'cons', label: tx("الاستهلاك والقراءات"), children: !cons ? <Empty /> : (
              <div>
                <Space wrap style={{ marginBottom: 10 }}>
                  <Tag color="blue">{tx("الإجمالي")} {Number(cons.total).toLocaleString()} {tx("م³")}</Tag>
                  <Tag color="green">{tx("مفوتر")} {Number(cons.billed).toLocaleString()} {tx("م³")}</Tag>
                  <Tag color="orange">{tx("غير مفوتر")} {Number(cons.unbilled).toLocaleString()} {tx("م³")}</Tag>
                </Space>
                <Table size="small" rowKey="meterId" pagination={false} dataSource={cons.meters ?? []} style={{ marginBottom: 12 }}
                  columns={[
                    { title: tx("العداد"), dataIndex: 'meterNo' },
                    { title: tx("من"), key: 'f', render: (_, m: any) => `${m.startReading} (${d10(m.from)})` },
                    { title: tx("إلى"), key: 't', render: (_, m: any) => `${m.endReading} (${d10(m.to)})` },
                    { title: tx("الاستهلاك م³"), dataIndex: 'consumption' },
                    { title: tx("مفوتر"), dataIndex: 'billed' },
                  ]} />
                <Table size="small" rowKey="id" dataSource={[...(cons.readings ?? [])].reverse()} pagination={{ pageSize: 10, hideOnSinglePage: true }}
                  columns={[
                    { title: tx("التاريخ"), dataIndex: 'date', render: d10 },
                    { title: tx("العداد"), dataIndex: 'meterNo' },
                    { title: tx("القراءة"), dataIndex: 'value' },
                    { title: tx("الاستهلاك"), dataIndex: 'consumption', render: v => v ?? '—' },
                    { title: tx("النوع"), dataIndex: 'typeLabel', render: v => v ?? '—' },
                    { title: tx("الفوترة"), dataIndex: 'billed', render: v => (v ? <Tag color="success">{tx("مفوترة")}</Tag> : <Tag color="orange">{tx("غير مفوترة")}</Tag>) },
                  ]} />
              </div>
            ) },
            { key: 'inv', label: tx("الفواتير ({0})", [d.invoices?.length ?? 0]), children: (
              <Table size="small" rowKey="id" pagination={false} dataSource={d.invoices ?? []} locale={{ emptyText: <Empty description={tx("لا توجد فواتير")} /> }}
                columns={[
                  { title: tx("رقم الفاتورة"), dataIndex: 'invoiceNo', render: v => <Text style={{ fontFamily: 'monospace', fontSize: 12 }}>{v}</Text> },
                  { title: tx("الفترة"), dataIndex: 'period', render: v => v ?? '—' },
                  { title: tx("التاريخ"), dataIndex: 'issueDate' },
                  { title: tx("الاستحقاق"), dataIndex: 'dueDate' },
                  { title: tx("المبلغ"), dataIndex: 'amount', render: v => money(v) },
                  { title: tx("الحالة"), dataIndex: 'status', render: (s, i: any) => {
                    const st = s !== 'paid' && s !== 'cancelled' && dayjs(i.dueDate).isBefore(dayjs(), 'day') ? 'overdue' : s;
                    return <Tag color={INV_STATUS[st]?.color}>{INV_STATUS[st]?.label ?? s}</Tag>;
                  } },
                ]} />
            ) },
            { key: 'terms', label: tx("الشروط ({0})", [d.terms?.length ?? 0]), children: (d.terms ?? []).length === 0 ? <Empty description={tx("لا توجد شروط")} /> : (
              <ol style={{ paddingInlineStart: 20 }}>
                {d.terms.map((t: any) => <li key={t.id} style={{ marginBottom: 6 }}>{t.text} {t.isCustom && <Tag color="purple">{tx("مخصص")}</Tag>}{t.isModified && <Tag color="orange">{tx("معدل")}</Tag>}</li>)}
              </ol>
            ) },
          ]} />
        </>
      )}

      <DepositBeforeSystemModal open={oldDeposit} contract={c} onClose={() => setOldDeposit(false)} onSaved={() => { setKey(k => k + 1); onChanged(); }} />
      <Modal open={!!action} onCancel={() => setAction(null)} onOk={submit} confirmLoading={busy} cancelText={tx("إلغاء")} destroyOnClose
        okText={action === 'details' ? tx("حفظ") : action === 'terminate' ? tx("إنهاء العقد") : action === 'invoice' ? tx("إصدار") : action === 'activate' ? tx("تفعيل") : action === 'fee' ? tx("إضافة") : action === 'deposit' ? tx("تسوية") : isLive ? tx("تجديد") : tx("تفعيل")} okButtonProps={{ danger: action === 'terminate' }}
        title={action === 'details' ? tx("تفاصيل العقد") : action === 'renew' ? (isLive ? tx("تجديد العقد") : tx("إعادة تفعيل العقد")) : action === 'terminate' ? tx("إنهاء العقد") : action === 'invoice' ? tx("إصدار فاتورة استهلاك") : action === 'fee' ? tx("إضافة رسم للعقد") : action === 'deposit' ? tx("تسوية تأمين العقد") : tx("تفعيل العقد")}>
        <Form form={form} layout="vertical">
          {action === 'renew' && c && <ContractRenewFields contract={c} />}
          {action === 'terminate' && (<>
            <Alert type="warning" showIcon style={{ marginBottom: 10 }} message={tx("تُسجل القراءة الختامية ويُغلق العقد وتصبح الوحدة شاغرة.")} />
            <Form.Item name="date" label={tx("تاريخ الإنهاء")} rules={[{ required: true }]}><DatePicker style={{ width: '100%' }} /></Form.Item>
            <Form.Item name="closingReading" label={tx("القراءة الختامية للعداد{0}", [c?.lastReading != null ? tx(" (آخر قراءة {0})", [c.lastReading]) : ''])}><InputNumber min={0} style={{ width: '100%' }} /></Form.Item>
            <Form.Item name="reason" label={tx("السبب")}><Input.TextArea rows={2} /></Form.Item>
            <Form.Item name="issueFinalInvoice" valuePropName="checked"><Checkbox>{tx("إصدار الفاتورة الختامية (الاستهلاك غير المفوتر + رسوم القطع)")}</Checkbox></Form.Item>
            {Number(dep?.held ?? c?.depositAmount ?? 0) > 0 && <Text type="secondary" style={{ fontSize: 12, display: 'block', margin: '4px 0 8px' }}>{tx("حساب المستأجر لإعادة باقي التأمين — يمكن إدخاله الآن أو عند تسوية التأمين.")}</Text>}
            <SettlementAccountFields />
          </>)}
          {action === 'deposit' && dep && (<>
            <Descriptions bordered size="small" column={1} style={{ marginBottom: 12 }} labelStyle={{ width: 190 }}>
              <Descriptions.Item label={tx("التأمين المحتجز")}>{money(dep.held)}</Descriptions.Item>
              <Descriptions.Item label={tx("المستحق على العميل")}>{money(dep.owed)}</Descriptions.Item>
              <Descriptions.Item label={tx("يُخصم من الفواتير")}>{money(dep.applicable)}</Descriptions.Item>
              <Descriptions.Item label={tx("يُعاد للعميل")}>{money(dep.refundable)}</Descriptions.Item>
            </Descriptions>
            <Text type="secondary" style={{ fontSize: 12, display: 'block', marginBottom: 8 }}>{tx("القيد: مدين تأمينات العملاء / دائن حساب العميل (الخصم) ودائن الصندوق أو البنك (الإعادة)")}</Text>
            <Form.Item name="date" label={tx("التاريخ")} rules={[{ required: true }]}><DatePicker style={{ width: '100%' }} /></Form.Item>
            <Form.Item name="applyToInvoices" valuePropName="checked"><Checkbox>{tx("خصم المستحق من التأمين")}</Checkbox></Form.Item>
            <Form.Item name="refund" valuePropName="checked"><Checkbox>{tx("إعادة الباقي للعميل")}</Checkbox></Form.Item>
            <Form.Item name="refundMethod" label={tx("طريقة الإعادة")}><Select options={[{ value: 'cash', label: tx("نقداً") }, { value: 'bank_transfer', label: tx("تحويل بنكي") }, { value: 'cheque', label: tx("شيك") }]} /></Form.Item>
            <Form.Item noStyle shouldUpdate={(a, b) => a.refundMethod !== b.refundMethod || a.refund !== b.refund}>
              {({ getFieldValue }) => <SettlementAccountFields required={!!getFieldValue('refund') && getFieldValue('refundMethod') === 'bank_transfer' && Number(dep.refundable) > 0} />}
            </Form.Item>
            <Form.Item name="reference" label={tx("المرجع")}><Input /></Form.Item>
          </>)}
          {action === 'details' && (<>
            <Form.Item name="serviceType" label={tx("نوع الخدمة")}>
              <Radio.Group optionType="button" buttonStyle="solid" options={serviceTypeOptions(ref?.lookups?.CONTRACT_SERVICE_TYPE)} />
            </Form.Item>
            <Form.Item name="usageType" label={tx("نوع العقد")}>
              <Radio.Group optionType="button" buttonStyle="solid" options={usageTypeOptions(ref?.lookups?.CONTRACT_USAGE_TYPE)} />
            </Form.Item>
            <Form.Item name="billDelivery" label={tx("طريقة استلام الفاتورة")}>
              <Checkbox.Group options={[{ value: 'email', label: tx("البريد الإلكتروني") }, { value: 'post', label: tx("صندوق البريد") }]} />
            </Form.Item>
            <Form.Item name="billingCycleMonths" label={tx("فاتورة واحدة كل")}>
              <Select allowClear options={[1, 2, 3, 6, 12].map(m => ({ value: m, label: m === 1 ? tx("شهر (شهرياً)") : m === 3 ? tx("3 أشهر (ربع سنوي)") : tx("{0} أشهر", [m]) }))} />
            </Form.Item>
          </>)}
          {action === 'fee' && (<>
            <Form.Item name="type" label={tx("البند")} rules={[{ required: true }]}><Select options={FEE_TYPES.map(({ value, label }) => ({ value, label }))} onChange={() => form.setFieldsValue({ cycle: undefined })} /></Form.Item>
            <Form.Item noStyle shouldUpdate={(a, b) => a.type !== b.type}>
              {({ getFieldValue }) => (
                <Form.Item name="cycle" label={tx("الدورة")} extra={tx("الافتراضي: {0}", [FEE_CYCLES.find(x => x.value === FEE_TYPES.find(t => t.value === getFieldValue('type'))?.cycle)?.label ?? '—'])}>
                  <Select allowClear placeholder={tx("افتراضي")} options={FEE_CYCLES} />
                </Form.Item>)}
            </Form.Item>
            <Form.Item name="amount" label={tx("المبلغ (د.إ)")} rules={[{ required: true, message: tx("المبلغ مطلوب") }]}><InputNumber min={0} step={0.1} style={{ width: '100%' }} /></Form.Item>
            <Form.Item name="effectiveFrom" label={tx("ساري من")}><DatePicker style={{ width: '100%' }} /></Form.Item>
            <Form.Item name="notes" label={tx("ملاحظات")}><Input /></Form.Item>
          </>)}
          {action === 'invoice' && (<>
            <Form.Item name="period" label={tx("فترة الفوترة")} rules={[{ required: true }]}><DatePicker.RangePicker style={{ width: '100%' }} /></Form.Item>
            <Form.Item name="issue" valuePropName="checked"><Checkbox>{tx("إصدار مباشر (وإلا تُحفظ كمسودة)")}</Checkbox></Form.Item>
          </>)}
          {action === 'activate' && (<>
            <NoTankWarning buildingId={c?.buildingId} />
            <Form.Item name="openingReading" label={tx("القراءة الافتتاحية للعداد")}><InputNumber min={0} style={{ width: '100%' }} /></Form.Item>
            <Form.Item name="openingDate" label={tx("تاريخ القراءة")}><DatePicker showTime style={{ width: '100%' }} /></Form.Item>
          </>)}
        </Form>
      </Modal>
    </Drawer>
  );
}
