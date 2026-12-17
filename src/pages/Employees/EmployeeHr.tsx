import { useCallback, useEffect, useState } from 'react';
import { Alert, Button, Col, DatePicker, Descriptions, Empty, Form, Input, InputNumber, Modal, Popconfirm, Row, Segmented, Select, Space, Spin, Table, Tag, Typography, message } from 'antd';
import { DeleteOutlined, EditOutlined, PlusOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { api, errorMessage } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import { tx } from '../../utils/tx';

const { Text } = Typography;
const PRIMARY = '#1a5c2a';
const money = (v: any) => `${Number(v ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${tx("د.إ")}`;
const days = (v: any) => tx("{0} يوم", [Number(v ?? 0).toLocaleString(undefined, { maximumFractionDigits: 2 })]);
type RType = 'commission' | 'incentive' | 'penalty' | 'warning' | 'leave' | 'eos_payment';
const TYPES: Record<RType, { label: string; color: string }> = {
  commission: { label: tx("عمولة"), color: 'green' }, incentive: { label: tx("حافز / مكافأة"), color: 'cyan' }, penalty: { label: tx("جزاء"), color: 'volcano' },
  warning: { label: tx("إنذار"), color: 'orange' }, leave: { label: tx("إجازة"), color: 'blue' }, eos_payment: { label: tx("دفعة نهاية الخدمة"), color: 'purple' },
};
const LEAVE: Record<string, string> = { annual: tx("سنوية"), sick: tx("مرضية"), unpaid: tx("بدون راتب"), other: tx("أخرى") };

/** M-11: salary, commissions, incentives, leave balance, penalties, warnings and end of service of one employee («payroll» permission). */
export default function EmployeeHr({ employeeId }: { employeeId: number }) {
  const { can } = useAuth();
  const canManage = can('payroll.manage');
  const [d, setD] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [payOpen, setPayOpen] = useState(false);
  const [rec, setRec] = useState<any | null>(null);
  const [filter, setFilter] = useState<RType | 'all'>('all');
  const [payForm] = Form.useForm();
  const [recForm] = Form.useForm();
  const recType: RType = Form.useWatch('type', recForm) ?? 'commission';

  const load = useCallback(() => { setLoading(true); api<any>(`/employees/${employeeId}/hr`).then(setD).catch(e => message.error(errorMessage(e))).finally(() => setLoading(false)); }, [employeeId]);
  useEffect(() => { load(); }, [load]);

  const openPay = () => { payForm.resetFields(); payForm.setFieldsValue({ ...d.pay, leaveBalanceDate: d.pay.leaveBalanceDate ? dayjs(d.pay.leaveBalanceDate) : undefined }); setPayOpen(true); };
  const savePay = async () => {
    const v = await payForm.validateFields(); setSaving(true);
    const n = (x: any) => Number(x ?? 0);
    try {
      await api(`/employees/${employeeId}/hr/pay`, { method: 'PUT', body: { basicSalary: n(v.basicSalary), housingAllowance: n(v.housingAllowance), transportAllowance: n(v.transportAllowance), otherAllowance: n(v.otherAllowance),
        commissionPct: n(v.commissionPct), annualLeaveDays: n(v.annualLeaveDays), leaveBalanceOpening: n(v.leaveBalanceOpening), leaveBalanceDate: v.leaveBalanceDate?.format('YYYY-MM-DD') ?? null, notes: v.notes || null } });
      message.success(tx("تم الحفظ")); setPayOpen(false); load();
    } catch (e) { message.error(errorMessage(e), 6); } finally { setSaving(false); }
  };
  const openRec = (r: any) => {
    recForm.resetFields();
    recForm.setFieldsValue(r.id ? { ...r, date: dayjs(r.date), endDate: r.endDate ? dayjs(r.endDate) : undefined } : { type: filter === 'all' ? 'commission' : filter, date: dayjs(), leaveType: 'annual' });
    setRec(r);
  };
  const saveRec = async () => {
    const v = await recForm.validateFields(); setSaving(true);
    const body = { type: v.type, date: v.date.format('YYYY-MM-DD'), endDate: v.endDate?.format('YYYY-MM-DD') ?? null, leaveType: v.leaveType ?? null, days: v.type === 'leave' ? v.days ?? null : null, amount: v.amount ?? null, reason: v.reason || null };
    try { await api(`/employees/${employeeId}/hr/records${rec.id ? `/${rec.id}` : ''}`, { method: rec.id ? 'PUT' : 'POST', body }); message.success(tx("تم الحفظ")); setRec(null); load(); }
    catch (e) { message.error(errorMessage(e), 6); } finally { setSaving(false); }
  };
  const del = async (id: number) => { try { await api(`/employees/${employeeId}/hr/records/${id}`, { method: 'DELETE' }); load(); } catch (e) { message.error(errorMessage(e), 6); } };

  if (!d) return <div style={{ textAlign: 'center', padding: 40 }}>{loading ? <Spin /> : <Empty />}</div>;
  const rows = d.records.filter((r: any) => filter === 'all' || r.type === filter);
  const isLeave = recType === 'leave'; const hasAmount = !isLeave && recType !== 'warning';
  const noDate = !d.hireDate;

  return (
    <Spin spinning={loading}>
      {noDate && <Alert type="warning" showIcon style={{ marginBottom: 12 }} message={tx("أدخل تاريخ التعيين في بيانات الموظف لحساب رصيد الإجازات ومكافأة نهاية الخدمة.")} />}
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}><Text strong>{tx("الراتب")}</Text>{canManage && <Button size="small" icon={<EditOutlined />} onClick={openPay}>{tx("تعديل")}</Button>}</div>
      <Descriptions column={2} size="small" bordered>
        <Descriptions.Item label={tx("الأساسي")}>{money(d.pay.basicSalary)}</Descriptions.Item>
        <Descriptions.Item label={tx("بدل السكن")}>{money(d.pay.housingAllowance)}</Descriptions.Item>
        <Descriptions.Item label={tx("بدل النقل")}>{money(d.pay.transportAllowance)}</Descriptions.Item>
        <Descriptions.Item label={tx("بدلات أخرى")}>{money(d.pay.otherAllowance)}</Descriptions.Item>
        <Descriptions.Item label={tx("الإجمالي الشهري")}><Text strong style={{ color: PRIMARY }}>{money(d.pay.total)}</Text></Descriptions.Item>
        <Descriptions.Item label={tx("نسبة العمولة")}>{Number(d.pay.commissionPct)}%</Descriptions.Item>
      </Descriptions>

      <Row gutter={12} style={{ margin: '16px 0' }}>
        <Col xs={24} md={12}>
          <Text strong>{tx("رصيد الإجازة السنوية")}</Text>
          <div style={{ background: '#f0f7ff', borderRadius: 10, padding: 12, marginTop: 6 }}>
            <div style={{ fontSize: 22, fontWeight: 800, color: d.leave.balance < 0 ? '#cf1322' : '#1677ff' }}>{days(d.leave.balance)}</div>
            <div style={{ fontSize: 12, color: '#666' }}>{tx("رصيد سابق {0} + مستحق {1} − مأخوذ {2}", [d.leave.opening, d.leave.accrued, d.leave.taken])}</div>
            <div style={{ fontSize: 12, color: '#666' }}>{tx("مرضية هذا العام {0} · بدون راتب {1}", [d.leave.sickThisYear, d.leave.unpaid])}</div>
          </div>
        </Col>
        <Col xs={24} md={12}>
          <Text strong>{tx("مكافأة نهاية الخدمة (تقديرية)")}</Text>
          <div style={{ background: '#f9f0ff', borderRadius: 10, padding: 12, marginTop: 6 }}>
            <div style={{ fontSize: 22, fontWeight: 800, color: '#722ed1' }}>{money(d.endOfService.due)}</div>
            <div style={{ fontSize: 12, color: '#666' }}>{tx("{0} سنة خدمة · {1} يوم أجر أساسي", [d.endOfService.years, d.endOfService.benefitDays])}{d.endOfService.paid > 0 ? ` · ${tx("دُفع {0}", [money(d.endOfService.paid)])}` : ''}</div>
            <div style={{ fontSize: 12, color: '#666' }}>{d.endOfService.years < 1 ? tx("تُستحق بعد إكمال سنة خدمة") : tx("21 يوماً لكل سنة من أول 5 سنوات ثم 30 يوماً، بحد أقصى أجر سنتين")}</div>
          </div>
        </Col>
      </Row>

      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8, gap: 8, flexWrap: 'wrap' }}>
        <Segmented size="small" value={filter} onChange={v => setFilter(v as any)} options={[{ value: 'all', label: tx("الكل") }, ...(Object.keys(TYPES) as RType[]).map(k => ({ value: k, label: TYPES[k].label }))]} />
        {canManage && <Button size="small" type="primary" style={{ background: PRIMARY }} icon={<PlusOutlined />} onClick={() => openRec({})}>{tx("إضافة سجل")}</Button>}
      </div>
      <Table<any> rowKey="id" size="small" dataSource={rows} pagination={{ pageSize: 10, hideOnSinglePage: true }} locale={{ emptyText: tx("لا توجد سجلات") }}
        columns={[
          { title: tx("التاريخ"), dataIndex: 'date', render: (v, r) => r.endDate && r.endDate !== v ? `${v} → ${r.endDate}` : v },
          { title: tx("النوع"), dataIndex: 'type', render: (v: RType, r) => <Tag color={TYPES[v]?.color}>{TYPES[v]?.label}{r.leaveType ? ` — ${LEAVE[r.leaveType]}` : ''}</Tag> },
          { title: tx("القيمة"), key: 'v', render: (_, r) => r.days != null ? days(r.days) : r.amount != null ? money(r.amount) : '—' },
          { title: tx("السبب / الملاحظة"), dataIndex: 'reason', render: v => v ?? '—' },
          { title: '', key: 'a', width: 70, render: (_, r) => canManage && <Space size={0}><Button size="small" type="text" icon={<EditOutlined />} onClick={() => openRec(r)} />
            <Popconfirm title={tx("حذف السجل؟")} okText={tx("حذف")} cancelText={tx("إلغاء")} onConfirm={() => del(r.id)}><Button size="small" type="text" danger icon={<DeleteOutlined />} /></Popconfirm></Space> },
        ]} />
      <Text type="secondary" style={{ fontSize: 12, display: 'block', marginTop: 8 }}>{tx("سجلات إدارية فقط — لا تُرحّل الرواتب والمبالغ إلى المحاسبة تلقائياً.")}</Text>

      <Modal open={payOpen} title={tx("الراتب والإجازات")} onOk={savePay} confirmLoading={saving} okText={tx("حفظ")} cancelText={tx("إلغاء")} onCancel={() => setPayOpen(false)} destroyOnHidden>
        <Form form={payForm} layout="vertical">
          <Row gutter={12}>
            {([['basicSalary', tx("الأساسي")], ['housingAllowance', tx("بدل السكن")], ['transportAllowance', tx("بدل النقل")], ['otherAllowance', tx("بدلات أخرى")]] as const).map(([n, l]) =>
              <Col span={12} key={n}><Form.Item name={n} label={l} rules={n === 'basicSalary' ? [{ required: true, message: tx("مطلوب") }] : undefined}><InputNumber min={0} style={{ width: '100%' }} addonAfter={tx("د.إ")} /></Form.Item></Col>)}
            <Col span={12}><Form.Item name="commissionPct" label={tx("نسبة العمولة")}><InputNumber min={0} max={100} style={{ width: '100%' }} addonAfter="%" /></Form.Item></Col>
            <Col span={12}><Form.Item name="annualLeaveDays" label={tx("أيام الإجازة السنوية المستحقة")}><InputNumber min={0} max={365} style={{ width: '100%' }} /></Form.Item></Col>
            <Col span={12}><Form.Item name="leaveBalanceOpening" label={tx("رصيد إجازة سابق (يوم)")}><InputNumber style={{ width: '100%' }} /></Form.Item></Col>
            <Col span={12}><Form.Item name="leaveBalanceDate" label={tx("بتاريخ")} tooltip={tx("يُحسب الاستحقاق والإجازات المأخوذة من هذا التاريخ. إن تُرك فارغاً فمن تاريخ التعيين.")}><DatePicker style={{ width: '100%' }} /></Form.Item></Col>
            <Col span={24}><Form.Item name="notes" label={tx("ملاحظات")}><Input.TextArea rows={2} /></Form.Item></Col>
          </Row>
        </Form>
      </Modal>
      <Modal open={!!rec} title={rec?.id ? tx("تعديل السجل") : tx("إضافة سجل")} onOk={saveRec} confirmLoading={saving} okText={tx("حفظ")} cancelText={tx("إلغاء")} onCancel={() => setRec(null)} destroyOnHidden>
        <Form form={recForm} layout="vertical">
          <Row gutter={12}>
            <Col span={12}><Form.Item name="type" label={tx("النوع")} rules={[{ required: true }]}><Select options={(Object.keys(TYPES) as RType[]).map(k => ({ value: k, label: TYPES[k].label }))} /></Form.Item></Col>
            <Col span={12}><Form.Item name="date" label={isLeave ? tx("من تاريخ") : tx("التاريخ")} rules={[{ required: true, message: tx("مطلوب") }]}><DatePicker style={{ width: '100%' }} /></Form.Item></Col>
            {isLeave && <>
              <Col span={12}><Form.Item name="leaveType" label={tx("نوع الإجازة")} rules={[{ required: true, message: tx("مطلوب") }]}><Select options={Object.keys(LEAVE).map(k => ({ value: k, label: LEAVE[k] }))} /></Form.Item></Col>
              <Col span={12}><Form.Item name="endDate" label={tx("إلى تاريخ")} rules={[{ required: true, message: tx("مطلوب") }]}><DatePicker style={{ width: '100%' }} /></Form.Item></Col>
              <Col span={12}><Form.Item name="days" label={tx("عدد الأيام")} tooltip={tx("يُحسب من التاريخين إن تُرك فارغاً")}><InputNumber min={0.5} step={0.5} style={{ width: '100%' }} /></Form.Item></Col></>}
            {hasAmount && <Col span={12}><Form.Item name="amount" label={recType === 'penalty' ? tx("مبلغ الخصم (اختياري)") : tx("المبلغ")} rules={recType === 'penalty' ? undefined : [{ required: true, message: tx("مطلوب") }]}><InputNumber min={0} style={{ width: '100%' }} addonAfter={tx("د.إ")} /></Form.Item></Col>}
            <Col span={24}><Form.Item name="reason" label={tx("السبب / الملاحظة")} rules={recType === 'penalty' || recType === 'warning' ? [{ required: true, whitespace: true, message: tx("مطلوب") }] : undefined}><Input.TextArea rows={2} /></Form.Item></Col>
          </Row>
        </Form>
      </Modal>
    </Spin>
  );
}
