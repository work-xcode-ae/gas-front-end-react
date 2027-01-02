import { useEffect, useState } from 'react';
import { Alert, Checkbox, Input, Modal, Typography, message } from 'antd';
import { api, errorMessage } from '../../api/client';
import { tx } from '../../utils/tx';
import type { AmcInstalment } from './AmcInvoicesPanel';

const { Text } = Typography;

/** Cancel a maintenance contract: later payments are cancelled; for each payment already due the user decides if it is still invoiced. */
export default function AmcTerminateModal({ contract, onClose, onDone }: { contract: any | null; onClose: () => void; onDone: () => void }) {
  const [cancelIds, setCancelIds] = useState<number[]>([]);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { setCancelIds([]); setReason(''); }, [contract?.id]);
  const lines: AmcInstalment[] = contract?.paymentSchedule ?? [];
  const due = lines.filter(l => l.status === 'ready');
  const later = lines.filter(l => l.status === 'scheduled');
  const invoiced = lines.some(l => l.invoiceId);

  const submit = async () => {
    if (!reason.trim()) { message.warning(tx("اكتب سبب الإلغاء")); return; }
    setBusy(true);
    try {
      await api(`/amc-contracts/${contract.id}/status`, { method: 'PATCH', body: { status: 'terminated', cancelLineIds: cancelIds, reason: reason.trim() } });
      message.success(tx("تم إلغاء العقد"));
      onClose(); onDone();
    } catch (e) { message.error(errorMessage(e), 6); } finally { setBusy(false); }
  };

  return (
    <Modal open={!!contract} title={tx("إلغاء العقد {0}؟", [contract?.contractNo ?? ''])} okText={tx("إلغاء العقد")} okButtonProps={{ danger: true }} cancelText={tx("رجوع")}
      onOk={submit} confirmLoading={busy} onCancel={onClose} destroyOnHidden>
      <div style={{ marginBottom: 10 }}>{tx("دفعات قادمة ستُلغى بدون فاتورة: {0}", [later.length])}</div>
      {due.length > 0 && (
        <div style={{ marginBottom: 12, padding: 10, borderRadius: 8, background: '#fffbe6', border: '1px solid #ffe58f' }}>
          <Text strong style={{ fontSize: 12 }}>{tx("دفعات حل موعدها ولم تصدر فاتورتها. حدد ما تريد إلغاءه، والباقي يبقى جاهزاً للإصدار:")}</Text>
          <Checkbox.Group value={cancelIds} onChange={v => setCancelIds(v as number[])} style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 8 }}>
            {due.map(l => <Checkbox key={l.id} value={l.id}>{l.label} — {l.dueDate} — {tx("{0} د.إ", [Number(l.total ?? l.amount).toLocaleString()])}</Checkbox>)}
          </Checkbox.Group>
        </div>
      )}
      {invoiced && <Alert type="info" showIcon style={{ marginBottom: 12 }} message={tx("الفواتير الصادرة لا تتغير. أصدر إشعاراً دائناً للأشهر غير المستخدمة إن لزم.")} />}
      <Input.TextArea rows={2} value={reason} onChange={e => setReason(e.target.value)} placeholder={tx("سبب الإلغاء")} maxLength={300} />
    </Modal>
  );
}
