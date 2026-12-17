import { useEffect, useState } from 'react';
import { Alert, Button, Checkbox, DatePicker, Form, Input, message, Modal, Space, Tag, Tooltip, Typography, Upload } from 'antd';
import { DownloadOutlined, LockOutlined, SafetyCertificateOutlined, UploadOutlined, UnlockOutlined } from '@ant-design/icons';
import type { UploadFile } from 'antd';
import dayjs from 'dayjs';
import { API_BASE, api, apiUpload, authFetch, errorMessage } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { tx } from '../utils/tx';

const { Text } = Typography;
const MAX_MB = 10;
interface Signing { isSigned: boolean; signedOn?: string | null; markedBy?: string | null; canReopen: boolean; copies: { id: number; fileName?: string; createdAt: string }[] }

/** «موقّع» tag of a signed contract (M-06). */
export const SignedTag = ({ contract }: { contract?: { isSigned?: boolean; signedOn?: string | null } | null }) => contract?.isSigned
  ? <Tooltip title={tx("العقد موقّع — بياناته مقفلة")}><Tag color="green" icon={<LockOutlined />}>{tx("موقّع")}{contract.signedOn ? ` ${contract.signedOn}` : ''}</Tag></Tooltip> : null;

async function download(doc: { id: number; fileName?: string }) {
  const r = await authFetch(`${API_BASE}/documents/${doc.id}/download`);
  if (!r.ok) throw new Error(tx("تعذر تنزيل الملف"));
  const a = document.createElement('a');
  a.href = URL.createObjectURL(await r.blob()); a.download = doc.fileName ?? `document-${doc.id}`; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}

/**
 * M-06: mark a contract as signed — upload the signed copy or tick «signed». After that its data is locked (the API refuses changes).
 * Works for unit gas contracts, AMC contracts and villa / restaurant gas contracts: they share one contract id.
 */
export default function ContractSignButton({ contract, canManage, onChanged, size, iconOnly }: {
  contract?: { id: number; contractNo: string; status?: string; isSigned?: boolean; signedOn?: string | null; signedDate?: string | null } | null;
  canManage: boolean; onChanged: () => void; size?: 'small' | 'middle'; iconOnly?: boolean;
}) {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [info, setInfo] = useState<Signing | null>(null);
  const [files, setFiles] = useState<UploadFile[]>([]);
  const [busy, setBusy] = useState(false);
  const [reason, setReason] = useState('');
  const [reopening, setReopening] = useState(false);
  const [form] = Form.useForm();
  const id = contract?.id;

  useEffect(() => {
    if (!open || !id) return;
    setFiles([]); setReason(''); setReopening(false); setInfo(null); form.resetFields();
    form.setFieldsValue({ signedOn: contract?.signedDate ? dayjs(contract.signedDate) : dayjs(), confirmed: false });
    api<Signing>(`/contract-signing/${id}`).then(setInfo).catch(e => message.error(errorMessage(e)));
  }, [open, id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!contract) return null;
  const ended = contract.status === 'terminated' || contract.status === 'expired';
  if (!contract.isSigned && (!canManage || ended)) return null;
  const signed = !!contract.isSigned;

  const submit = async () => {
    const v = await form.validateFields();
    const file = files[0]?.originFileObj as File | undefined;
    if (!file && (signed || !v.confirmed)) { message.warning(signed ? tx("اختر الملف أولاً") : tx("ارفع النسخة الموقّعة أو ضع علامة «العقد موقّع»")); return; }
    const body = new FormData();
    if (file) body.append('file', file);
    body.append('confirmed', String(!!v.confirmed));
    if (v.signedOn) body.append('signedOn', v.signedOn.format('YYYY-MM-DD'));
    setBusy(true);
    try {
      await apiUpload(`/contract-signing/${contract.id}`, body);
      message.success(signed ? tx("تمت إضافة النسخة الموقّعة") : tx("تم تسجيل توقيع العقد — بياناته مقفلة الآن"));
      setOpen(false); onChanged();
    } catch (e) { message.error(errorMessage(e), 6); } finally { setBusy(false); }
  };
  const reopen = async () => {
    if (!reason.trim()) { message.warning(tx("اكتب السبب")); return; }
    setBusy(true);
    try {
      await api(`/contract-signing/${contract.id}/reopen`, { method: 'POST', body: { reason: reason.trim() } });
      message.success(tx("أُلغيت علامة التوقيع — يمكن تعديل العقد")); setOpen(false); onChanged();
    } catch (e) { message.error(errorMessage(e), 6); } finally { setBusy(false); }
  };

  const label = signed ? tx("التوقيع") : tx("تسجيل التوقيع");
  const icon = signed ? <LockOutlined /> : <SafetyCertificateOutlined />;
  return (
    <>
      {iconOnly ? <Tooltip title={label}><Button type="text" size="small" icon={icon} onClick={e => { e.stopPropagation(); setOpen(true); }} /></Tooltip>
        : <Button size={size} icon={icon} onClick={e => { e.stopPropagation(); setOpen(true); }}>{label}</Button>}
      <Modal open={open} onCancel={() => setOpen(false)} destroyOnHidden title={tx("توقيع العقد {0}", [contract.contractNo])}
        footer={canManage ? undefined : null} okText={signed ? tx("إضافة النسخة") : tx("حفظ وقفل البيانات")} cancelText={tx("إلغاء")} onOk={submit} confirmLoading={busy}
        okButtonProps={signed && files.length === 0 ? { disabled: true } : undefined}>
        <div onClick={e => e.stopPropagation()}>
          {signed
            ? <Alert type="success" showIcon style={{ marginBottom: 12 }} message={tx("وُقّع بتاريخ {0}{1} — لا يمكن تعديل بيانات العقد.", [info?.signedOn ?? contract.signedOn ?? '—', info?.markedBy ? ` (${info.markedBy})` : ''])} />
            : <Alert type="warning" showIcon style={{ marginBottom: 12 }} message={tx("بعد الحفظ تُقفل بيانات العقد: التواريخ والأسعار والرسوم والشروط. يبقى التجديد والإنهاء متاحين.")} />}
          {(info?.copies ?? []).map(d => (
            <div key={d.id} style={{ marginBottom: 6 }}><Button type="link" size="small" icon={<DownloadOutlined />} onClick={() => download(d).catch(e => message.error(errorMessage(e)))}>{d.fileName}</Button>
              <Text type="secondary" style={{ fontSize: 11 }}>{dayjs(d.createdAt).format('YYYY-MM-DD')}</Text></div>
          ))}
          {signed && info && info.copies.length === 0 && <Text type="secondary">{tx("لم تُرفع نسخة موقّعة.")}</Text>}
          {canManage && (
            <Form form={form} layout="vertical" style={{ marginTop: 8 }}>
              <Form.Item label={signed ? tx("إضافة نسخة موقّعة") : tx("النسخة الموقّعة")} extra={tx("PDF أو JPG أو PNG — حتى {0} ميجابايت", [MAX_MB])}>
                <Upload maxCount={1} fileList={files} accept=".pdf,.jpg,.jpeg,.png" onRemove={() => { setFiles([]); }}
                  beforeUpload={f => {
                    const ext = (f.name.split('.').pop() ?? '').toLowerCase();
                    if (!['pdf', 'jpg', 'jpeg', 'png'].includes(ext)) { message.error(tx("نوع الملف غير مسموح ({0}) — PDF أو JPG أو PNG فقط", [ext])); return Upload.LIST_IGNORE; }
                    if (f.size > MAX_MB * 1024 * 1024) { message.error(tx("حجم الملف أكبر من {0} ميجابايت", [MAX_MB])); return Upload.LIST_IGNORE; }
                    setFiles([{ uid: f.uid, name: f.name, originFileObj: f }]); return false;
                  }}>
                  <Button icon={<UploadOutlined />}>{tx("اختر الملف")}</Button>
                </Upload>
              </Form.Item>
              {!signed && <>
                <Form.Item name="confirmed" valuePropName="checked"><Checkbox>{tx("العقد موقّع من الطرفين")}</Checkbox></Form.Item>
                <Form.Item name="signedOn" label={tx("تاريخ التوقيع")} rules={[{ required: true, message: tx("مطلوب") }]}>
                  <DatePicker style={{ width: '100%' }} disabledDate={d => d.isAfter(dayjs(), 'day')} /></Form.Item>
              </>}
            </Form>
          )}
          {signed && user?.isAdmin && (reopening
            ? <Space.Compact style={{ width: '100%' }}><Input value={reason} onChange={e => setReason(e.target.value)} placeholder={tx("سبب إلغاء علامة التوقيع")} />
                <Button danger loading={busy} onClick={reopen}>{tx("فتح العقد")}</Button></Space.Compact>
            : <Button type="link" danger size="small" icon={<UnlockOutlined />} style={{ padding: 0 }} onClick={() => setReopening(true)}>{tx("إلغاء علامة التوقيع (مدير النظام)")}</Button>)}
        </div>
      </Modal>
    </>
  );
}
