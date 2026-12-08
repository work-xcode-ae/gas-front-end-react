import { useEffect, useState } from 'react';
import { Table, Tag, Typography, Card, Empty, Progress, Tooltip, Rate } from 'antd';
import { WarningOutlined, CheckCircleOutlined, ClockCircleOutlined, SafetyCertificateOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { api, errorMessage, type Paged } from '../../api/client';
import { VisitDrawer } from '../Maintenance/VisitDrawer';
import { tx } from '../../utils/tx';

const { Text } = Typography;
const PRIMARY = '#1a5c2a';

function useList<T>(path: string, query: Record<string, any>, reloadKey?: number) {
  const [rows, setRows] = useState<T[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const key = JSON.stringify(query);
  useEffect(() => {
    setLoading(true);
    api<Paged<T>>(path, { query: { ...query, pageSize: 0 } })
      .then(r => { setRows(r.items); setError(null); })
      .catch(e => { setRows([]); setError(errorMessage(e)); })
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, key, reloadKey]);
  return { rows, loading, error };
}

const Summary = ({ items }: { items: { label: string; value: number | string; color: string; bg: string }[] }) => (
  <div style={{ display: 'flex', gap: 8, marginBottom: 14, flexWrap: 'wrap' }}>
    {items.map(s => (
      <Card key={s.label} size="small" bordered={false} style={{ borderRadius: 10, background: s.bg, minWidth: 110, textAlign: 'center', flex: '1 1 100px' }}>
        <div style={{ fontSize: 18, fontWeight: 700, color: s.color }}>{s.value}</div>
        <div style={{ fontSize: 11, color: s.color, opacity: 0.85 }}>{s.label}</div>
      </Card>
    ))}
  </div>
);

interface TabProps { buildingId: number; reloadKey?: number }

// ═════════════ maintenance visits (all AMC contracts of the building) ═════════════
const VISIT_STATUS: Record<string, { color: string; label: string }> = {
  scheduled: { color: 'blue', label: tx("مجدولة") }, in_progress: { color: 'processing', label: tx("قيد التنفيذ") },
  completed: { color: 'success', label: tx("مكتملة") }, cancelled: { color: 'default', label: tx("ملغاة") },
};
const VISIT_TYPE: Record<string, string> = { preventive: tx("وقائية"), corrective: tx("تصحيحية"), emergency: tx("طارئة"), inspection: tx("فحص") };

export function BuildingVisitsTab({ buildingId, reloadKey }: TabProps) {
  const [k, setK] = useState(0);
  const [sel, setSel] = useState<any>(null);
  const { rows, loading, error } = useList<any>('/maintenance-visits', { buildingId }, (reloadKey ?? 0) + k);
  const sorted = [...rows].sort((a, b) => String(b.visitDate ?? b.scheduledDate).localeCompare(String(a.visitDate ?? a.scheduledDate)));
  return (
    <div>
      <Summary items={[
        { label: tx("إجمالي الزيارات"), value: rows.length, color: PRIMARY, bg: '#e8f5e9' },
        { label: tx("مكتملة"), value: rows.filter(v => v.status === 'completed').length, color: '#52c41a', bg: '#f6ffed' },
        { label: tx("مجدولة"), value: rows.filter(v => v.status === 'scheduled' && !v.overdue).length, color: '#1677ff', bg: '#e6f4ff' },
        { label: tx("متأخرة"), value: rows.filter(v => v.overdue).length, color: '#ff4d4f', bg: '#fff1f0' },
      ]} />
      <Table size="small" rowKey="id" loading={loading} dataSource={sorted} pagination={{ pageSize: 15, hideOnSinglePage: true }} scroll={{ x: 1100 }}
        locale={{ emptyText: <Empty description={error ?? tx("لا توجد زيارات صيانة — تُنشأ تلقائياً مع عقد AMC")} /> }}
        onRow={v => ({ onClick: () => setSel(v), style: { cursor: 'pointer', background: v.overdue ? '#fff1f0' : undefined } })}
        columns={[
          { title: tx("الزيارة"), key: 'no', render: (_, v) => <div><Text strong style={{ fontSize: 12 }}>{v.periodLabel || v.visitNo}</Text><div style={{ fontSize: 11, color: '#888', fontFamily: 'monospace' }}>{v.visitNo}</div></div> },
          { title: tx("العقد"), dataIndex: 'contractNo', render: t => <Text style={{ fontFamily: 'monospace', fontSize: 12 }}>{t}</Text> },
          { title: tx("النوع"), dataIndex: 'visitType', render: t => VISIT_TYPE[t] ?? t ?? '—' },
          { title: tx("الموعد"), dataIndex: 'scheduledDate' },
          { title: tx("تاريخ التنفيذ"), dataIndex: 'visitDate', render: t => t ?? '—' },
          { title: tx("الموظف المنفذ"), dataIndex: 'technician', render: t => t ?? <Text type="secondary" style={{ fontSize: 11 }}>{tx("غير مسند")}</Text> },
          { title: tx("قائمة الفحص"), key: 'chk', render: (_, v) => v.checklistTotal ? <Progress percent={Math.round(v.checklistDone * 100 / v.checklistTotal)} size="small" style={{ width: 90, margin: 0 }} format={() => `${v.checklistDone}/${v.checklistTotal}`} /> : '—' },
          { title: tx("ملاحظات"), dataIndex: 'findings', render: n => n ? <Tag color="orange" icon={<WarningOutlined />}>{n}</Tag> : '—' },
          { title: tx("التقرير"), dataIndex: 'reportSummary', ellipsis: true, render: t => t ? <Tooltip title={t}><Text style={{ fontSize: 12 }}>{t}</Text></Tooltip> : '—' },
          { title: tx("تقييم العميل"), dataIndex: 'customerRating', render: r => r ? <Rate disabled value={r} style={{ fontSize: 11 }} /> : '—' },
          { title: tx("الحالة"), key: 'st', render: (_, v) => v.overdue ? <Tag color="error" icon={<ClockCircleOutlined />}>{tx("متأخرة")}</Tag> : <Tag color={VISIT_STATUS[v.status]?.color}>{VISIT_STATUS[v.status]?.label ?? v.statusLabel}</Tag> },
        ]} />
      <Text type="secondary" style={{ fontSize: 11 }}>{tx("اضغط على الزيارة لإسنادها لموظف، تسجيل الإنجاز والملاحظات، رفع التقرير، وتسجيل رأي العميل.")}</Text>
      <VisitDrawer row={sel} onClose={() => setSel(null)} onChanged={() => setK(x => x + 1)} />
    </div>
  );
}

// ═════════════ service requests ═════════════
const SR_STATUS: Record<string, string> = { pending: 'gold', in_progress: 'processing', completed: 'success', cancelled: 'default', closed: 'success' };
const PRIORITY: Record<string, string> = { low: 'default', medium: 'blue', high: 'orange', urgent: 'red' };

export function BuildingServiceRequestsTab({ buildingId, reloadKey }: TabProps) {
  const { rows, loading, error } = useList<any>('/service-requests', { buildingId }, reloadKey);
  const open = rows.filter(r => r.status === 'pending' || r.status === 'in_progress');
  return (
    <div>
      <Summary items={[
        { label: tx("إجمالي الطلبات"), value: rows.length, color: PRIMARY, bg: '#e8f5e9' },
        { label: tx("مفتوحة"), value: open.length, color: '#fa8c16', bg: '#fff7e6' },
        { label: tx("عاجلة / عالية"), value: open.filter(r => r.priority === 'urgent' || r.priority === 'high').length, color: '#ff4d4f', bg: '#fff1f0' },
        { label: tx("مكتملة"), value: rows.filter(r => r.status === 'completed').length, color: '#52c41a', bg: '#f6ffed' },
      ]} />
      <Table size="small" rowKey="id" loading={loading} dataSource={rows} pagination={{ pageSize: 15, hideOnSinglePage: true }} scroll={{ x: 800 }}
        locale={{ emptyText: <Empty description={error ?? tx("لا توجد طلبات خدمة — تُفتح من الوحدة في مخطط المبنى")} /> }}
        columns={[
          { title: tx("رقم الطلب"), dataIndex: 'requestNo', render: t => <Text style={{ fontFamily: 'monospace', fontSize: 12 }}>{t}</Text> },
          { title: tx("الوحدة"), dataIndex: 'unit', render: (t, r) => <div>{t ?? '—'}{r.tenant && <div style={{ fontSize: 11, color: '#888' }}>{r.tenant}</div>}</div> },
          { title: tx("الوصف"), dataIndex: 'description', ellipsis: true },
          { title: tx("الأولوية"), dataIndex: 'priority', render: (p, r) => <Tag color={PRIORITY[p]}>{r.priorityLabel ?? p}</Tag> },
          { title: tx("المكلّف"), key: 'as', render: (_, r) => r.assignee ?? r.vendor ?? '—' },
          { title: tx("تاريخ الطلب"), dataIndex: 'requestedAt', render: t => t ? dayjs(t).format('YYYY-MM-DD HH:mm') : '—' },
          { title: tx("الإغلاق"), dataIndex: 'closedAt', render: t => t ? dayjs(t).format('YYYY-MM-DD') : '—' },
          { title: tx("الحالة"), dataIndex: 'status', render: (s, r) => <Tag color={SR_STATUS[s]}>{r.statusLabel ?? s}</Tag> },
        ]} />
    </div>
  );
}

// ═════════════ civil defence certificates ═════════════
const CD_STATUS: Record<string, { color: string; label: string }> = {
  active: { color: 'success', label: tx("سارية") }, expired: { color: 'error', label: tx("منتهية") },
  renewal_in_progress: { color: 'processing', label: tx("قيد التجديد") }, pending: { color: 'gold', label: tx("قيد الإصدار") },
};

export function BuildingCocTab({ buildingId, reloadKey }: TabProps) {
  const { rows, loading, error } = useList<any>('/cd-certificates', { buildingId }, reloadKey);
  const active = rows.find(c => c.status === 'active');
  return (
    <div>
      <Summary items={[
        { label: tx("إجمالي الشهادات"), value: rows.length, color: PRIMARY, bg: '#e8f5e9' },
        { label: tx("سارية"), value: rows.filter(c => c.status === 'active').length, color: '#52c41a', bg: '#f6ffed' },
        { label: tx("قيد التجديد"), value: rows.filter(c => c.status === 'renewal_in_progress' || c.renewal?.status === 'in_progress').length, color: '#1677ff', bg: '#e6f4ff' },
        { label: tx("منتهية"), value: rows.filter(c => c.status === 'expired' || (c.daysToExpiry ?? 1) < 0).length, color: '#ff4d4f', bg: '#fff1f0' },
        { label: tx("تنتهي الشهادة الحالية"), value: active?.expiryDate ?? '—', color: '#fa8c16', bg: '#fff7e6' },
      ]} />
      <Table size="small" rowKey="id" loading={loading} dataSource={rows} pagination={false} scroll={{ x: 800 }}
        locale={{ emptyText: <Empty description={error ?? tx("لا توجد شهادات دفاع مدني لهذا المبنى")} /> }}
        columns={[
          { title: tx("رقم الشهادة"), dataIndex: 'certificateNo', render: t => <Text style={{ fontFamily: 'monospace', fontSize: 12 }}><SafetyCertificateOutlined style={{ color: PRIMARY }} /> {t}</Text> },
          { title: tx("النوع"), dataIndex: 'certTypeLabel' },
          { title: tx("الجهة المصدرة"), dataIndex: 'issuedBy', render: t => t ?? '—' },
          { title: tx("تاريخ الإصدار"), dataIndex: 'issueDate', render: t => t ?? '—' },
          { title: tx("تاريخ الانتهاء"), key: 'exp', render: (_, c) => c.expiryDate ? (
            <div>{c.expiryDate}{c.daysToExpiry != null && (
              <div style={{ fontSize: 11, color: c.daysToExpiry < 0 ? '#ff4d4f' : c.daysToExpiry <= 60 ? '#fa8c16' : '#52c41a' }}>
                {c.daysToExpiry < 0 ? tx("منتهية منذ {0} يوم", [-c.daysToExpiry]) : tx("متبقي {0} يوم", [c.daysToExpiry])}
              </div>)}</div>) : '—' },
          { title: tx("المفتش"), key: 'insp', render: (_, c) => c.inspectorName ? <div>{c.inspectorName}<div style={{ fontSize: 11, color: '#888' }}>{c.inspectionDate}</div></div> : '—' },
          { title: tx("الحالة"), key: 'st', render: (_, c) => {
            const s = CD_STATUS[c.status] ?? { color: 'default', label: c.statusLabel ?? c.status };
            return <Tag color={s.color} icon={c.status === 'active' ? <CheckCircleOutlined /> : undefined}>{s.label}</Tag>;
          } },
        ]} />
    </div>
  );
}
