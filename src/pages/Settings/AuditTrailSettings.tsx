import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Table, Tag, Select, DatePicker, Input, Space, Button, Typography, Tooltip, message, Empty } from 'antd';
import { ReloadOutlined, FilterOutlined, LoginOutlined, PlusCircleOutlined, EditOutlined, DeleteOutlined, BranchesOutlined, CloseCircleOutlined, EyeOutlined, PrinterOutlined, DownloadOutlined, LogoutOutlined } from '@ant-design/icons';
import dayjs, { type Dayjs } from 'dayjs';
import { api, errorMessage, type Paged } from '../../api/client';
import { HistoryButton } from '../../components/history/RecordHistory';
import { entityLabel } from '../../components/history/labels';
import { tx } from '../../utils/tx';

const { Text } = Typography;

/** Arabic names of the tables (anything not listed shows its table name). */
export const TABLE_LABELS: Record<string, string> = {
  building: tx("مبنى"), unit: tx("وحدة"), building_owner: tx("مالك مبنى"), party: tx("طرف / مالك"), party_contact: tx("اتصال طرف"), tenant: tx("مستأجر / عميل"),
  supply_contract: tx("عقد توريد"), contract_fee: tx("رسوم عقد"), contract_term: tx("شروط وأحكام"), meter: tx("عداد"), meter_assignment: tx("تركيب عداد"),
  meter_reading: tx("قراءة عداد"), meter_service: tx("خدمة عداد"), meter_topup: tx("شحن عداد"), tank: tx("خزان"), tank_level_history: tx("قراءة مستوى خزان"),
  tank_refill: tx("تعبئة خزان"), refill_request: tx("طلب تعبئة"), refill_po: tx("أمر شراء غاز"), refill_collection: tx("استلام غاز"), refill_schedule: tx("جدولة توصيل"),
  refill_supplier_payment: tx("دفع مورد (تعبئة)"), refill_purchase_invoice: tx("فاتورة شراء (تعبئة)"), refill_stage_history: tx("مراحل طلب تعبئة"),
  amc_contract: tx("عقد صيانة AMC"), amc_payment_schedule: tx("قسط عقد صيانة"), amc_scope_item: tx("نطاق عقد صيانة"), amc_term: tx("شرط عقد صيانة"),
  maintenance_visit: tx("زيارة صيانة"), visit_checklist_item: tx("بند فحص زيارة"), visit_finding: tx("ملاحظة زيارة"), service_request: tx("طلب خدمة"),
  cd_certificate: tx("شهادة دفاع مدني"), cd_renewal: tx("تجديد دفاع مدني"), invoice: tx("فاتورة"), invoice_item: tx("بند فاتورة"), payment: tx("دفعة / سند قبض"),
  payment_allocation: tx("تخصيص دفعة"), vendor: tx("مورد"), vendor_contact: tx("اتصال مورد"), vendor_bill: tx("فاتورة مورد"), vendor_bill_item: tx("بند فاتورة مورد"),
  vendor_payment: tx("دفعة لمورد"), vendor_payment_allocation: tx("تخصيص دفعة مورد"), driver: tx("سائق"), vehicle: tx("مركبة"), journal_entry: tx("قيد يومية"),
  journal_line: tx("سطر قيد"), account: tx("حساب"), account_mapping: tx("ربط حساب"), fiscal_period: tx("فترة مالية"), document: tx("مستند / مرفق"),
  app_user: tx("مستخدم"), user_role: tx("دور مستخدم"), user_branch: tx("فرع مستخدم"), role: tx("دور"), role_permission: tx("صلاحية دور"), permission: tx("صلاحية"),
  lookup_type: tx("نوع قائمة"), lookup_value: tx("قيمة قائمة"), branch: tx("فرع"), company: tx("الشركة"), city: tx("مدينة"), gas_type: tx("نوع غاز"), currency: tx("عملة"),
  checklist_template: tx("قالب فحص"), checklist_template_item: tx("بند قالب فحص"), party_bank_account: tx("حساب بنكي"),
};

const ACTIONS: Record<string, { color: string; label: string; icon: ReactNode }> = {
  insert: { color: 'green', label: tx("إضافة"), icon: <PlusCircleOutlined /> },
  update: { color: 'blue', label: tx("تعديل"), icon: <EditOutlined /> },
  delete: { color: 'red', label: tx("حذف"), icon: <DeleteOutlined /> },
  hard_delete: { color: 'volcano', label: tx("حذف نهائي"), icon: <DeleteOutlined /> },
  login: { color: 'cyan', label: tx("تسجيل دخول"), icon: <LoginOutlined /> },
  login_failed: { color: 'magenta', label: tx("دخول فاشل"), icon: <CloseCircleOutlined /> },
  view: { color: 'default', label: tx("فتح / عرض"), icon: <EyeOutlined /> },
  print: { color: 'purple', label: tx("طباعة"), icon: <PrinterOutlined /> },
  export: { color: 'geekblue', label: tx("تصدير"), icon: <DownloadOutlined /> },
  download: { color: 'geekblue', label: tx("تحميل"), icon: <DownloadOutlined /> },
  logout: { color: 'default', label: tx("تسجيل خروج"), icon: <LogoutOutlined /> },
  rejected: { color: 'volcano', label: tx("عملية مرفوضة"), icon: <CloseCircleOutlined /> },
};

interface Row {
  id: number; occurredAt: string; transactionId: string; userId?: number; userName?: string; action: string; table?: string; entityType?: string;
  entityId?: string; changes?: Record<string, { old: unknown; new: unknown }> | null; httpMethod?: string; requestPath?: string; ipAddress?: string;
}

const fmt = (v: unknown) => {
  if (v === null || v === undefined) return <Text type="secondary">—</Text>;
  if (typeof v === 'boolean') return v ? tx("نعم") : tx("لا");
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(v)) return dayjs(v).format('YYYY-MM-DD HH:mm');
  if (typeof v === 'object') return <code style={{ fontSize: 11 }}>{JSON.stringify(v)}</code>;
  return String(v);
};

/** Changes of one row as a field / before / after table. */
export function ChangesTable({ r }: { r: Row }) {
  const entries = Object.entries(r.changes ?? {});
  return (
    <div style={{ padding: '6px 12px', background: '#fafafa', borderRadius: 8 }}>
      {entries.length === 0 ? <Text type="secondary" style={{ fontSize: 12 }}>{tx("لا توجد تفاصيل حقول")}</Text> : (
        <table style={{ width: '100%', fontSize: 12, borderCollapse: 'collapse' }}>
          <thead><tr style={{ color: '#888', textAlign: 'start' }}>
            <th style={{ textAlign: 'start', padding: 4, width: '25%' }}>{tx("الحقل")}</th>
            {r.action !== 'insert' && <th style={{ textAlign: 'start', padding: 4 }}>{tx("قبل")}</th>}
            {r.action !== 'delete' && r.action !== 'hard_delete' && <th style={{ textAlign: 'start', padding: 4 }}>{tx("بعد")}</th>}
          </tr></thead>
          <tbody>
            {entries.map(([k, v]) => (
              <tr key={k} style={{ borderTop: '1px solid #eee' }}>
                <td style={{ padding: 4, fontFamily: 'monospace', direction: 'ltr', textAlign: 'start' }}>{k}</td>
                {r.action !== 'insert' && <td style={{ padding: 4, color: '#cf1322', background: '#fff1f0' }}>{fmt(v?.old)}</td>}
                {r.action !== 'delete' && r.action !== 'hard_delete' && <td style={{ padding: 4, color: '#389e0d', background: '#f6ffed' }}>{fmt(v?.new)}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <div style={{ fontSize: 11, color: '#999', marginTop: 6, direction: 'ltr', textAlign: 'end' }}>
        {r.httpMethod} {r.requestPath} · IP {r.ipAddress ?? '—'} · tx {r.transactionId?.slice(0, 8)}
      </div>
    </div>
  );
}

export default function AuditTrailSettings() {
  const [rows, setRows] = useState<Row[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [tables, setTables] = useState<{ table: string; count: number }[]>([]);
  const [users, setUsers] = useState<{ userId: number; name?: string; count: number }[]>([]);
  const [f, setF] = useState<{ table?: string; userId?: number; action?: string; range?: [Dayjs, Dayjs] | null; search?: string; entityId?: string; transactionId?: string }>({
    range: [dayjs().subtract(7, 'day'), dayjs()],
  });

  useEffect(() => {
    api<any[]>('/audit-trail/tables').then(setTables).catch(() => setTables([]));
    api<any[]>('/audit-trail/users').then(setUsers).catch(() => setUsers([]));
  }, []);

  const load = useCallback((p = 1) => {
    setLoading(true);
    api<Paged<Row>>('/audit-trail', {
      query: {
        page: p, pageSize: 50, table: f.table, userId: f.userId, action: f.action, search: f.search, entityId: f.entityId, transactionId: f.transactionId,
        from: f.range?.[0]?.format('YYYY-MM-DD'), to: f.range?.[1]?.format('YYYY-MM-DD'),
      },
    })
      .then(r => { setRows(r.items); setTotal(r.total); setPage(p); })
      .catch(e => message.error(errorMessage(e)))
      .finally(() => setLoading(false));
  }, [f]);
  useEffect(() => { load(1); }, [load]);

  const label = (t?: string) => (t ? TABLE_LABELS[t] ?? t : '—');
  const hasExtra = !!(f.entityId || f.transactionId);

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', margin: '8px 0 12px', flexWrap: 'wrap', gap: 8 }}>
        <div>
          <Text strong style={{ fontSize: 15 }}>{tx("سجل التدقيق")}</Text>
          <div style={{ fontSize: 12, color: '#888' }}>{tx("كل عملية إضافة أو تعديل أو حذف في النظام، مع المستخدم والوقت والقيم قبل وبعد. السجل للقراءة فقط ولا يمكن تعديله أو حذفه.")}</div>
        </div>
        <Button icon={<ReloadOutlined />} onClick={() => load(page)}>{tx("تحديث")}</Button>
      </div>

      <Space wrap style={{ marginBottom: 12 }}>
        <DatePicker.RangePicker value={f.range as any} onChange={v => setF(x => ({ ...x, range: v as any }))} allowClear />
        <Select allowClear showSearch optionFilterProp="label" placeholder={tx("الجدول / نوع السجل")} style={{ width: 200 }} value={f.table}
          onChange={v => setF(x => ({ ...x, table: v }))} options={tables.map(t => ({ value: t.table, label: `${label(t.table)} (${t.count})` }))} />
        <Select allowClear showSearch optionFilterProp="label" placeholder={tx("المستخدم")} style={{ width: 170 }} value={f.userId}
          onChange={v => setF(x => ({ ...x, userId: v }))} options={users.map(u => ({ value: u.userId, label: u.name ?? `#${u.userId}` }))} />
        <Select allowClear placeholder={tx("العملية")} style={{ width: 140 }} value={f.action} onChange={v => setF(x => ({ ...x, action: v }))}
          options={Object.entries(ACTIONS).map(([k, a]) => ({ value: k, label: a.label }))} />
        <Input.Search allowClear placeholder={tx("بحث: رقم السجل، قيمة، مستخدم…")} style={{ width: 240 }} onSearch={v => setF(x => ({ ...x, search: v || undefined }))} />
        {hasExtra && (
          <Tag closable color="purple" onClose={() => setF(x => ({ ...x, entityId: undefined, transactionId: undefined }))} icon={<FilterOutlined />}>
            {f.transactionId ? tx("نفس العملية {0}", [f.transactionId.slice(0, 8)]) : tx("السجل #{0}", [f.entityId])}
          </Tag>
        )}
      </Space>

      <Table<Row> size="small" rowKey="id" loading={loading} dataSource={rows} scroll={{ x: 900 }}
        locale={{ emptyText: <Empty description={tx("لا توجد عمليات في هذه الفترة")} /> }}
        pagination={{ current: page, pageSize: 50, total, showSizeChanger: false, onChange: p => load(p), showTotal: t => tx("{0} عملية", [t.toLocaleString()]) }}
        expandable={{ expandedRowRender: r => <ChangesTable r={r} />, rowExpandable: r => r.action !== 'login' && r.action !== 'login_failed' }}
        columns={[
          { title: tx("الوقت"), dataIndex: 'occurredAt', width: 150, render: v => <div><div style={{ fontSize: 12 }}>{dayjs(v).format('YYYY-MM-DD')}</div><div style={{ fontSize: 11, color: '#888' }}>{dayjs(v).format('HH:mm:ss')}</div></div> },
          { title: tx("المستخدم"), dataIndex: 'userName', width: 150, render: (v, r) => v ?? (r.userId ? `#${r.userId}` : <Text type="secondary">{tx("النظام")}</Text>) },
          { title: tx("العملية"), dataIndex: 'action', width: 120, render: a => <Tag color={ACTIONS[a]?.color} icon={ACTIONS[a]?.icon}>{ACTIONS[a]?.label ?? a}</Tag> },
          { title: tx("السجل"), key: 'rec', render: (_, r) => (
            <div>
              <Text style={{ fontSize: 12 }}>{r.table ? label(r.table) : r.entityType ? entityLabel(r.entityType) : (String((r.changes as any)?.title ?? r.requestPath ?? '—'))}</Text>
              {r.entityId && <a style={{ marginInlineStart: 6, fontFamily: 'monospace', fontSize: 12 }} onClick={() => setF(x => ({ ...x, table: r.table, entityId: r.entityId, range: null }))}>#{r.entityId}</a>}
            </div>) },
          { title: tx("الحقول المتغيرة"), key: 'fields', render: (_, r) => {
            const keys = Object.keys(r.changes ?? {});
            if (!keys.length) return <Text type="secondary" style={{ fontSize: 11 }}>—</Text>;
            return <Tooltip title={keys.join(tx("، "))}><Text style={{ fontSize: 11, fontFamily: 'monospace' }}>{keys.slice(0, 4).join(', ')}{keys.length > 4 ? ` +${keys.length - 4}` : ''}</Text></Tooltip>;
          } },
          { title: '', key: 'hist', width: 50, render: (_, r) => r.entityType && r.entityId
            ? <HistoryButton entityType={r.entityType} id={r.entityId} label={null} type="text" /> : null },
          { title: '', key: 'tx', width: 50, render: (_, r) => (
            <Tooltip title={tx("كل السجلات في نفس العملية")}><Button size="small" type="text" icon={<BranchesOutlined />}
              onClick={() => setF(x => ({ ...x, transactionId: r.transactionId, entityId: undefined, table: undefined, range: null }))} /></Tooltip>) },
        ]} />
    </div>
  );
}
