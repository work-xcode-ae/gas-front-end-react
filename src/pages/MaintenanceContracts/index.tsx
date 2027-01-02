import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Card, Table, Tag, Button, Select, Input, Space, Drawer, Descriptions, Typography, Tabs, Modal, Form, DatePicker, InputNumber, message, Empty, Progress, Dropdown,
} from 'antd';
import {
  ToolOutlined, PlusOutlined, CheckCircleOutlined, WarningOutlined, CalendarOutlined, FileDoneOutlined, ReloadOutlined, EditOutlined,
  UploadOutlined, MoreOutlined, ThunderboltOutlined, ClockCircleOutlined, SafetyCertificateOutlined, PrinterOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import { useSearchParams } from 'react-router-dom';
import { api, errorMessage, type Paged } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import AmcInvoicesPanel from '../Buildings/AmcInvoicesPanel';
import { RecordVisitModal, UploadReportModal } from '../Buildings/AmcVisitModals';
import AmcTerminateModal from '../Buildings/AmcTerminateModal';
import AddAmcContractModal from '../Buildings/AddAmcContractModal';
import { openPrintWindow, printAmcContract } from '../../utils/printDocs';
import { PageHeader, KpiRow, useBuildings, buildingLabel, PRIMARY } from './shared';
import ContractSignButton, { SignedTag } from '../../components/ContractSigning';
import { tx } from '../../utils/tx';

const { Text } = Typography;
const STATUS: Record<string, { color: string; label: string }> = {
  active: { color: 'success', label: tx("نشط") }, pending: { color: 'gold', label: tx("معلق") }, expired: { color: 'error', label: tx("منتهي") }, terminated: { color: 'default', label: tx("ملغي") },
};
const FREQ: Record<string, string> = { monthly: tx("شهري"), bimonthly: tx("كل شهرين"), quarterly: tx("ربع سنوي"), semi_annual: tx("نصف سنوي"), annual: tx("سنوي") };
const VISIT_STATUS: Record<string, { color: string; label: string }> = {
  scheduled: { color: 'blue', label: tx("مجدولة") }, in_progress: { color: 'processing', label: tx("قيد التنفيذ") }, completed: { color: 'success', label: tx("مكتملة") }, cancelled: { color: 'default', label: tx("ملغاة") },
};
const money = (n?: number) => tx("{0} د.إ", [Number(n ?? 0).toLocaleString(undefined, { maximumFractionDigits: 2 })]);
const today = dayjs().startOf('day');
const daysLeft = (c: any) => (c.endDate ? dayjs(c.endDate).diff(today, 'day') : null);
const overdueVisits = (c: any) => (c.visits ?? []).filter((v: any) => v.status === 'scheduled' && dayjs(v.scheduledDate).isBefore(today)).length;
const readyLines = (c: any) => (c.paymentSchedule ?? []).filter((l: any) => l.status === 'ready').length;
const overdueLines = (c: any) => (c.paymentSchedule ?? []).filter((l: any) => l.status === 'overdue');

type Quick = 'all' | 'active' | 'expiring' | 'visits' | 'ready' | 'overdue';

const MaintenanceContractsPage: React.FC = () => {
  const { can } = useAuth();
  const canManage = can('amc.manage');
  const buildings = useBuildings();
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [buildingId, setBuildingId] = useState<number | undefined>();
  const [status, setStatus] = useState<string | undefined>();
  const [search, setSearch] = useState('');
  const [quick, setQuick] = useState<Quick>('all');
  const [reload, setReload] = useState(0);
  const [params, setParams] = useSearchParams();
  const [selId, setSelId] = useState<number | null>(null);
  const [tab, setTab] = useState('info');
  const [endFor, setEndFor] = useState<any>(null);
  // a notification opens its contract: ?open=12&tab=invoices
  const openParam = params.get('open');
  const tabParam = params.get('tab');
  useEffect(() => {
    if (!openParam) return;
    setSelId(Number(openParam)); setTab(tabParam ?? 'info');
    setParams({}, { replace: true });
  }, [openParam, tabParam, setParams]);
  const [visitFor, setVisitFor] = useState<any>(null);
  const [reportFor, setReportFor] = useState<any>(null);
  const [renewFor, setRenewFor] = useState<any>(null);
  const [newPick, setNewPick] = useState(false);
  const [newBuilding, setNewBuilding] = useState<number | null>(null);
  const [newOpen, setNewOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [renewForm] = Form.useForm();

  const load = useCallback(() => {
    setLoading(true);
    api<Paged<any>>('/amc-contracts', { query: { pageSize: 0, buildingId, status, search: search || undefined } })
      .then(r => setRows(r.items)).catch(e => message.error(errorMessage(e))).finally(() => setLoading(false));
  }, [buildingId, status, search]);
  useEffect(() => { load(); }, [load, reload]);
  const refresh = () => setReload(k => k + 1);
  const sel = rows.find(r => r.id === selId) ?? null;

  const kpi = useMemo(() => ({
    active: rows.filter(c => c.status === 'active').length,
    expiring: rows.filter(c => c.status === 'active' && (daysLeft(c) ?? 999) <= 60).length,
    visits: rows.reduce((s, c) => s + overdueVisits(c), 0),
    ready: rows.reduce((s, c) => s + readyLines(c), 0),
    overdue: rows.reduce((s, c) => s + overdueLines(c).reduce((x: number, l: any) => x + Number(l.balance ?? 0), 0), 0),
  }), [rows]);

  const shown = rows.filter(c => quick === 'all' ? true
    : quick === 'active' ? c.status === 'active'
    : quick === 'expiring' ? c.status === 'active' && (daysLeft(c) ?? 999) <= 60
    : quick === 'visits' ? overdueVisits(c) > 0
    : quick === 'ready' ? readyLines(c) > 0
    : overdueLines(c).length > 0);

  const openRenew = (c: any) => {
    const start = c.endDate ? dayjs(c.endDate).add(1, 'day') : today;
    renewForm.setFieldsValue({ startDate: start, endDate: start.add(1, 'year').subtract(1, 'day'), annualValue: c.annualValue });
    setRenewFor(c);
  };
  const submitRenew = async () => {
    const v = await renewForm.validateFields();
    setBusy(true);
    try {
      const r = await api<any>(`/amc-contracts/${renewFor.id}/renew`, { method: 'POST', body: {
        startDate: v.startDate.format('YYYY-MM-DD'), endDate: v.endDate.format('YYYY-MM-DD'), annualValue: v.annualValue ?? null } });
      message.success(tx("تم إنشاء العقد المجدد {0}", [r?.contractNo ?? '']));
      setRenewFor(null); refresh();
    } catch (e) { message.error(errorMessage(e), 6); } finally { setBusy(false); }
  };
  const issueDue = async (c: any) => {
    try {
      const r = await api<any[]>(`/amc-contracts/${c.id}/invoice-due`, { method: 'POST' });
      message.success(tx("تم إصدار {0} فاتورة", [r.length])); refresh();
    } catch (e) { message.error(errorMessage(e), 6); }
  };

  const actions = (c: any) => {
    const items = [
      { key: 'visit', label: tx("تسجيل زيارة"), icon: <CalendarOutlined />, disabled: !canManage },
      { key: 'report', label: tx("رفع تقرير"), icon: <UploadOutlined />, disabled: !canManage },
      { key: 'invoice', label: tx("إصدار الفواتير المستحقة{0}", [readyLines(c) ? ` (${readyLines(c)})` : '']), icon: <ThunderboltOutlined />, disabled: !canManage || readyLines(c) === 0 },
      { key: 'renew', label: tx("تجديد العقد"), icon: <EditOutlined />, disabled: !canManage },
      ...(c.status === 'active' ? [{ key: 'terminate', label: tx("إلغاء العقد"), icon: <WarningOutlined />, danger: true, disabled: !canManage }] : []),
    ];
    return (
      <Dropdown trigger={['click']} menu={{ items, onClick: ({ key, domEvent }) => {
        domEvent.stopPropagation();
        if (key === 'visit') setVisitFor(c);
        if (key === 'report') setReportFor(c);
        if (key === 'invoice') Modal.confirm({ title: tx("إصدار {0} فاتورة بتاريخ اليوم؟", [readyLines(c)]), content: tx("تأكد أن العقد ما زال سارياً. تُسجَّل الضريبة عند الإصدار."), okText: tx("إصدار"), cancelText: tx("رجوع"), onOk: () => issueDue(c) });
        if (key === 'renew') openRenew(c);
        if (key === 'terminate') setEndFor(c);
      } }}>
        <Button size="small" icon={<MoreOutlined />} onClick={e => e.stopPropagation()} />
      </Dropdown>
    );
  };

  return (
    <div>
      <PageHeader icon={<ToolOutlined />} title={tx("عقود الصيانة السنوية (AMC)")} subtitle={tx("كل عقود الصيانة في المباني — الزيارات، الفواتير، التجديد")}
        extra={<Space>
          <Button icon={<ReloadOutlined />} onClick={refresh}>{tx("تحديث")}</Button>
          {canManage && <Button type="primary" icon={<PlusOutlined />} style={{ background: '#c9a84c', borderColor: '#c9a84c', color: '#0b2e18', fontWeight: 600 }}
            onClick={() => { setNewBuilding(null); setNewPick(true); }}>{tx("عقد صيانة جديد")}</Button>}
        </Space>} />

      <KpiRow items={[
        { label: tx("إجمالي العقود"), value: rows.length, color: PRIMARY, bg: '#e8f5e9', icon: <ToolOutlined />, onClick: () => setQuick('all'), active: quick === 'all' },
        { label: tx("نشطة"), value: kpi.active, color: '#389e0d', bg: '#f6ffed', icon: <CheckCircleOutlined />, onClick: () => setQuick('active'), active: quick === 'active' },
        { label: tx("تنتهي خلال 60 يوماً"), value: kpi.expiring, color: '#d48806', bg: '#fffbe6', icon: <ClockCircleOutlined />, onClick: () => setQuick('expiring'), active: quick === 'expiring' },
        { label: tx("زيارات متأخرة"), value: kpi.visits, color: '#cf1322', bg: '#fff1f0', icon: <CalendarOutlined />, onClick: () => setQuick('visits'), active: quick === 'visits' },
        { label: tx("فواتير جاهزة للإصدار"), value: kpi.ready, color: '#1677ff', bg: '#e6f4ff', icon: <FileDoneOutlined />, onClick: () => setQuick('ready'), active: quick === 'ready' },
        { label: tx("مستحقات متأخرة"), value: money(kpi.overdue), color: '#a8071a', bg: '#fff1f0', icon: <WarningOutlined />, onClick: () => setQuick('overdue'), active: quick === 'overdue' },
      ]} />

      <Card bordered={false} style={{ borderRadius: 12 }}>
        <Space wrap style={{ marginBottom: 12 }}>
          <Select allowClear showSearch optionFilterProp="label" placeholder={tx("المبنى")} style={{ width: 240 }} value={buildingId} onChange={setBuildingId}
            options={buildings.map(b => ({ value: b.id, label: buildingLabel(b) }))} />
          <Select allowClear placeholder={tx("الحالة")} style={{ width: 140 }} value={status} onChange={setStatus}
            options={Object.entries(STATUS).map(([k, v]) => ({ value: k, label: v.label }))} />
          <Input.Search allowClear placeholder={tx("رقم العقد / المزود")} style={{ width: 220 }} onSearch={setSearch} />
          {quick !== 'all' && <Tag closable color="green" onClose={() => setQuick('all')}>{tx("فلتر سريع مفعّل")}</Tag>}
        </Space>
        <Table size="small" rowKey="id" loading={loading} dataSource={shown} scroll={{ x: 1100 }} pagination={{ pageSize: 15, hideOnSinglePage: true }}
          locale={{ emptyText: <Empty description={tx("لا توجد عقود صيانة")} /> }}
          onRow={c => ({ onClick: () => { setTab('info'); setSelId(c.id); }, style: { cursor: 'pointer' } })}
          columns={[
            { title: tx("رقم العقد"), dataIndex: 'contractNo', render: v => <Text strong style={{ fontFamily: 'monospace', color: PRIMARY }}>{v}</Text> },
            { title: tx("المبنى / الموقع"), key: 'b', render: (_, c) => c.siteId
              ? <div>{c.site}<div style={{ fontSize: 11, color: '#888' }}><Tag color={c.siteType === 'villa' ? 'green' : 'volcano'} style={{ fontSize: 10 }}>{c.siteType === 'villa' ? tx("فيلا") : tx("مطعم")}</Tag>{c.siteCode}{c.siteType === 'restaurant' ? tx(" · في {0}", [c.building]) : ''}</div></div>
              : <div>{c.building}<div style={{ fontSize: 11, color: '#888' }}>{c.buildingCode}</div></div> },
            { title: tx("العميل (المالك)"), dataIndex: 'ownerName', render: v => v ?? '—' },
            { title: tx("الفترة"), key: 'p', render: (_, c) => {
              const d = daysLeft(c);
              return <div style={{ fontSize: 12 }}>{c.startDate} → {c.endDate}
                {c.status === 'active' && d != null && d <= 60 && <div><Tag color={d < 0 ? 'error' : 'warning'} style={{ fontSize: 10 }}>{d < 0 ? tx("منتهي") : tx("ينتهي خلال {0} يوم", [d])}</Tag></div>}</div>;
            } },
            { title: tx("القيمة السنوية"), dataIndex: 'annualValue', render: v => money(v) },
            { title: tx("الزيارات"), key: 'v', render: (_, c) => (
              <div style={{ minWidth: 110 }}>
                <Progress percent={c.visitsTotal ? Math.round(c.visitsDone * 100 / c.visitsTotal) : 0} size="small" format={() => `${c.visitsDone}/${c.visitsTotal}`} />
                <div style={{ fontSize: 10, color: '#888' }}>{FREQ[c.visitFrequency] ?? c.visitFrequency}{overdueVisits(c) ? <span style={{ color: '#cf1322' }}> · {overdueVisits(c)} {tx("متأخرة")}</span> : ''}</div>
              </div>) },
            { title: tx("الفواتير"), key: 'i', render: (_, c) => {
              const od = overdueLines(c); const rd = readyLines(c);
              return <Space size={2} wrap>
                {rd > 0 && <Tag color="gold" style={{ fontSize: 10 }}>{rd} {tx("جاهزة")}</Tag>}
                {od.length > 0 && <Tag color="error" style={{ fontSize: 10 }}>{od.length} {tx("متأخرة")}</Tag>}
                {!rd && !od.length && <Text type="secondary" style={{ fontSize: 11 }}>{tx("منتظمة")}</Text>}
              </Space>;
            } },
            { title: tx("الحالة"), dataIndex: 'status', render: (s, c) => <Space size={2} wrap><Tag color={STATUS[s]?.color}>{STATUS[s]?.label ?? s}</Tag><SignedTag contract={c} /></Space> },
            { title: '', key: 'a', width: 50, render: (_, c) => actions(c) },
          ]} />
      </Card>

      {/* ── contract drawer ── */}
      <Drawer open={!!sel} onClose={() => setSelId(null)} width={Math.min(960, window.innerWidth - 40)} destroyOnClose
        title={sel && <Space wrap><SafetyCertificateOutlined style={{ color: PRIMARY }} /><span>{sel.contractNo}</span><Tag color={STATUS[sel.status]?.color}>{STATUS[sel.status]?.label}</Tag><SignedTag contract={sel} /><Text type="secondary" style={{ fontSize: 12 }}>{sel.building}</Text></Space>}
        extra={sel && <Space>
          <Button size="small" icon={<PrinterOutlined />} onClick={() => printAmcContract(openPrintWindow(), sel.id)}>{tx("طباعة العقد")}</Button>
          <ContractSignButton size="small" contract={sel} canManage={canManage} onChanged={refresh} />
          {canManage && <>
          <Button size="small" icon={<CalendarOutlined />} onClick={() => setVisitFor(sel)}>{tx("تسجيل زيارة")}</Button>
          <Button size="small" icon={<UploadOutlined />} onClick={() => setReportFor(sel)}>{tx("رفع تقرير")}</Button>
          <Button size="small" type="primary" icon={<EditOutlined />} onClick={() => openRenew(sel)}>{tx("تجديد")}</Button>
          </>}
        </Space>}>
        {sel && (
          <Tabs activeKey={tab} onChange={setTab} items={[
            { key: 'info', label: tx("بيانات العقد"), children: (
              <div>
                <Descriptions bordered size="small" column={{ xs: 1, sm: 2 }} labelStyle={{ width: 150, background: '#fafafa' }}>
                  <Descriptions.Item label={tx("المبنى")}>{sel.building} ({sel.buildingCode})</Descriptions.Item>
                  <Descriptions.Item label={tx("الفترة")}>{sel.startDate} → {sel.endDate}</Descriptions.Item>
                  <Descriptions.Item label={tx("العميل (المالك)")}>{sel.ownerName ?? '—'}</Descriptions.Item>
                  <Descriptions.Item label={tx("هاتف / بريد العميل")}>{[sel.ownerPhone, sel.ownerEmail].filter(Boolean).join(' · ') || '—'}</Descriptions.Item>
                  <Descriptions.Item label={tx("مقدم الخدمة")}>{sel.vendor}</Descriptions.Item>
                  <Descriptions.Item label={tx("اتصال المزود")}>{[sel.vendorContact, sel.vendorEmail].filter(Boolean).join(' · ') || '—'}</Descriptions.Item>
                  <Descriptions.Item label={tx("القيمة السنوية")}>{money(sel.annualValue)}</Descriptions.Item>
                  <Descriptions.Item label={tx("الزيارات")}>{FREQ[sel.visitFrequency] ?? sel.visitFrequency} — {sel.visitsDone}/{sel.visitsTotal}</Descriptions.Item>
                  <Descriptions.Item label={tx("زمن الاستجابة")}>{sel.responseTime ?? '—'}</Descriptions.Item>
                  <Descriptions.Item label={tx("الطوارئ")}>{sel.emergencyIncluded ? tx("مشمولة") : tx("غير مشمولة")}</Descriptions.Item>
                  {sel.notes && <Descriptions.Item label={tx("ملاحظات")} span={2}>{sel.notes}</Descriptions.Item>}
                </Descriptions>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 12, marginTop: 14 }}>
                  <Card size="small" title={tx("نطاق الصيانة")} style={{ borderRadius: 10 }}>
                    {(sel.scope ?? []).length === 0 ? <Text type="secondary">—</Text> : (sel.scope as string[]).map((s, i) => <div key={i} style={{ fontSize: 12, marginBottom: 4 }}><CheckCircleOutlined style={{ color: '#52c41a' }} /> {s}</div>)}
                    {(sel.excludedScope ?? []).length > 0 && <div style={{ marginTop: 8 }}><Text type="secondary" style={{ fontSize: 11 }}>{tx("غير مشمول:")}</Text>
                      {(sel.excludedScope as string[]).map((s, i) => <div key={i} style={{ fontSize: 12, color: '#999' }}>✕ {s}</div>)}</div>}
                  </Card>
                  <Card size="small" title={tx("الشروط والأحكام")} style={{ borderRadius: 10 }}>
                    {[...(sel.terms ?? []), ...(sel.customTerms ?? [])].length === 0 ? <Text type="secondary">—</Text>
                      : [...(sel.terms ?? []), ...(sel.customTerms ?? [])].map((t: string, i: number) => <div key={i} style={{ fontSize: 12, marginBottom: 4 }}>{i + 1}. {t}</div>)}
                  </Card>
                </div>
              </div>) },
            { key: 'visits', label: tx("الزيارات ({0})", [(sel.visits ?? []).length]), children: (
              <Table size="small" rowKey="id" pagination={false} dataSource={sel.visits ?? []}
                columns={[
                  { title: tx("الزيارة"), key: 'n', render: (_, v: any) => <div>{v.periodLabel || v.visitNo}<div style={{ fontSize: 11, color: '#888' }}>{v.visitNo}</div></div> },
                  { title: tx("الموعد"), dataIndex: 'scheduledDate' },
                  { title: tx("التنفيذ"), dataIndex: 'visitDate', render: v => v ?? '—' },
                  { title: tx("الحالة"), dataIndex: 'status', render: (s, v: any) => s === 'scheduled' && dayjs(v.scheduledDate).isBefore(today)
                    ? <Tag color="error">{tx("متأخرة")}</Tag> : <Tag color={VISIT_STATUS[s]?.color}>{VISIT_STATUS[s]?.label ?? s}</Tag> },
                ]} />) },
            { key: 'invoices', label: <span>{tx("الفواتير والأقساط")}{overdueLines(sel).length ? <Tag color="error" style={{ marginInlineStart: 6 }}>{overdueLines(sel).length}</Tag> : null}</span>,
              children: <AmcInvoicesPanel contractId={sel.id} schedule={sel.paymentSchedule ?? []} onChanged={refresh} /> },
          ]} />
        )}
      </Drawer>

      <AmcTerminateModal contract={endFor} onClose={() => setEndFor(null)} onDone={refresh} />
      <RecordVisitModal open={!!visitFor} contract={visitFor} onClose={() => setVisitFor(null)} onDone={refresh} />
      <UploadReportModal open={!!reportFor} contract={reportFor} onClose={() => setReportFor(null)} onDone={refresh} />

      <Modal open={!!renewFor} title={tx("تجديد العقد {0}", [renewFor?.contractNo ?? ''])} okText={tx("تجديد")} cancelText={tx("إلغاء")} onOk={submitRenew} confirmLoading={busy}
        onCancel={() => setRenewFor(null)} destroyOnClose>
        <Text type="secondary" style={{ fontSize: 12, display: 'block', marginBottom: 10 }}>
          {tx("يُنشأ عقد جديد بنفس مقدم الخدمة والعميل والنطاق والشروط وتكرار الزيارات وعدد الدفعات السنوية، مع توليد الزيارات وجدول الدفعات للفترة الجديدة.")}
        </Text>
        <Form form={renewForm} layout="vertical">
          <Space wrap>
            <Form.Item name="startDate" label={tx("البداية")} rules={[{ required: true }]}><DatePicker /></Form.Item>
            <Form.Item name="endDate" label={tx("النهاية")} rules={[{ required: true }]}><DatePicker /></Form.Item>
          </Space>
          <Form.Item name="annualValue" label={tx("القيمة السنوية (د.إ)")}><InputNumber min={0} disabled={!can('contracts.price')} style={{ width: '100%' }} /></Form.Item>
        </Form>
      </Modal>

      <Modal open={newPick} title={tx("عقد صيانة جديد — اختر المبنى")} okText={tx("متابعة")} cancelText={tx("إلغاء")} okButtonProps={{ disabled: !newBuilding }}
        onCancel={() => setNewPick(false)} onOk={() => { setNewPick(false); setNewOpen(true); }}>
        <Select style={{ width: '100%' }} showSearch optionFilterProp="label" placeholder={tx("اختر المبنى…")} value={newBuilding ?? undefined} onChange={setNewBuilding}
          options={buildings.map(b => ({ value: b.id, label: buildingLabel(b) }))} />
      </Modal>
      {newBuilding && (
        <AddAmcContractModal open={newOpen} buildingId={newBuilding} buildingName={buildings.find(b => b.id === newBuilding)?.name ?? ''}
          onClose={() => setNewOpen(false)} onSave={() => { setNewOpen(false); refresh(); }} />
      )}
    </div>
  );
};

export default MaintenanceContractsPage;
