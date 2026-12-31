import { useEffect, useState } from 'react';
import { Alert, DatePicker, Form, Input, InputNumber, Modal, Select, message } from 'antd';
import dayjs from 'dayjs';
import { api, errorMessage } from '../api/client';
import { tx } from '../utils/tx';

export const DEPOSIT_METHODS = [
  { value: 'cash', label: tx("نقداً") }, { value: 'bank_transfer', label: tx("تحويل بنكي") }, { value: 'cheque', label: tx("شيك") }, { value: 'card', label: tx("بطاقة") },
];

/** The deposit of a saved contract was received before this system: keeps the original details, records no receipt. */
export default function DepositBeforeSystemModal({ contract, open, onClose, onSaved }: {
  contract?: { id: number; contractNo: string; startDate: string; depositAmount?: number | null } | null; open: boolean; onClose: () => void; onSaved: () => void;
}) {
  const [form] = Form.useForm();
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open && contract) form.setFieldsValue({ amount: contract.depositAmount || undefined, date: dayjs(contract.startDate), method: 'cash', reference: undefined });
  }, [open, contract?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const save = async () => {
    let v: any;
    try { v = await form.validateFields(); } catch { return; }
    setBusy(true);
    try {
      await api(`/supply-contracts/${contract!.id}/deposit-before-system`, { method: 'POST', body: { amount: v.amount, date: v.date.format('YYYY-MM-DD'), method: v.method, reference: v.reference?.trim() || null } });
      message.success(tx("تم تسجيل الوديعة كمسددة"));
      onClose(); onSaved();
    } catch (e) { message.error(errorMessage(e), 8); } finally { setBusy(false); }
  };
  return (
    <Modal open={open && !!contract} onCancel={onClose} onOk={save} confirmLoading={busy} okText={tx("حفظ")} cancelText={tx("إلغاء")} destroyOnHidden
      title={tx("وديعة مستلمة قبل النظام — {0}", [contract?.contractNo ?? ''])}>
      <Alert type="info" showIcon style={{ marginBottom: 14 }}
        message={tx("تُحفظ بتفاصيلها الأصلية وتُرحّل مرة واحدة كرصيد افتتاحي، بدون سند قبض جديد. تصبح متاحة للتسوية عند إنهاء العقد.")} />
      <Form form={form} layout="vertical">
        <Form.Item name="amount" label={tx("مبلغ الوديعة")} rules={[{ required: true, message: tx("المبلغ مطلوب") }]}><InputNumber min={0.01} style={{ width: '100%' }} addonAfter={tx("د.إ")} /></Form.Item>
        <Form.Item name="date" label={tx("تاريخ الاستلام الأصلي")} rules={[{ required: true, message: tx("مطلوب") }]}><DatePicker style={{ width: '100%' }} disabledDate={x => x.isAfter(dayjs(), 'day')} /></Form.Item>
        <Form.Item name="method" label={tx("طريقة استلام الوديعة")} rules={[{ required: true }]}><Select options={DEPOSIT_METHODS} /></Form.Item>
        <Form.Item name="reference" label={tx("المرجع (رقم الإيصال القديم / الشيك / التحويل)")}><Input maxLength={100} /></Form.Item>
      </Form>
    </Modal>
  );
}
