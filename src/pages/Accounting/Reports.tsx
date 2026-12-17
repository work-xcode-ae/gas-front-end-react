import { useEffect, useState, type ReactNode } from 'react';
import { Segmented, Card, Space, DatePicker, Button, Table, Typography, Empty, Tag, Row, Col, Statistic, Checkbox, Select, message } from 'antd';
import { PrinterOutlined, DownloadOutlined, SearchOutlined } from '@ant-design/icons';
import dayjs, { type Dayjs } from 'dayjs';
import { api, errorMessage } from '../../api/client';
import { AccountSelect, ACCOUNT_TYPES, BranchSelect, DARK, GOLD, PRIMARY, SOURCE_TYPES, downloadCsv, num, useAccounts } from './shared';
import { useSheetPrint } from '../../utils/printSheet';
import { tx } from '../../utils/tx';

const { Text } = Typography;
type Kind = 'tb' | 'gl' | 'pl' | 'bs' | 'cf' | 'bp' | 'ap';
const TITLES: Record<Kind, { ar: string; en: string }> = {
  tb: { ar: tx("ميزان المراجعة"), en: 'TRIAL BALANCE' }, gl: { ar: tx("دفتر الأستاذ العام"), en: 'GENERAL LEDGER' },
  pl: { ar: tx("قائمة الدخل (الأرباح والخسائر)"), en: 'PROFIT & LOSS' }, bs: { ar: tx("الميزانية العمومية (المركز المالي)"), en: 'BALANCE SHEET' },
  cf: { ar: tx("قائمة التدفقات النقدية"), en: 'CASH FLOW STATEMENT' }, bp: { ar: tx("ربحية المباني"), en: 'PROFIT BY BUILDING' },
  ap: { ar: tx("أعمار ديون الموردين"), en: 'ACCOUNTS PAYABLE AGING' },
};
const CF_SECTIONS = { operating: tx("الأنشطة التشغيلية"), investing: tx("الأنشطة الاستثمارية"), financing: tx("الأنشطة التمويلية") } as const;

/** Building picker for the building profit report (empty = all buildings). */
function BuildingFilter({ value, onChange }: { value?: number; onChange: (v?: number) => void }) {
  const [opts, setOpts] = useState<{ value: number; label: string }[]>([]);
  useEffect(() => {
    api<any>('/buildings', { query: { pageSize: 0 } }).then(r => setOpts(r.items.map((b: any) => ({ value: b.id, label: `${b.code ?? ''} ${b.name ?? ''}`.trim() })))).catch(() => setOpts([]));
  }, []);
  return <Select allowClear showSearch optionFilterProp="label" placeholder={tx("كل المباني")} style={{ width: 220 }} value={value} onChange={v => onChange(v)} options={opts} />;
}

const neg = (v: number) => v < 0 ? <span style={{ color: '#cf1322' }}>({num(-v)})</span> : num(v);

function Sheet({ kind, subtitle, children }: { kind: Kind; subtitle: string; children: ReactNode }) {
  return (
    <div className="print-sheet" style={{ background: '#fff', borderRadius: 12, padding: 20, border: '1px solid #f0f0f0' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: `3px solid ${GOLD}`, paddingBottom: 10, marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
        <div><div style={{ fontSize: 20, fontWeight: 900, color: PRIMARY }}>{TITLES[kind].ar}</div><div style={{ fontSize: 11, color: '#888' }}>{TITLES[kind].en}</div></div>
        <div style={{ fontSize: 12, textAlign: 'left', color: DARK }}><div>{subtitle}</div><div style={{ color: '#999' }}>{tx("تاريخ الطباعة")} {dayjs().format('YYYY-MM-DD HH:mm')}</div></div>
      </div>
      {children}
    </div>
  );
}

export default function Reports({ ledgerAccountId }: { ledgerAccountId?: number }) {
  const [kind, setKind] = useState<Kind>(ledgerAccountId ? 'gl' : 'tb');
  const [range, setRange] = useState<[Dayjs, Dayjs]>([dayjs().startOf('year'), dayjs()]);
  const [asOf, setAsOf] = useState<Dayjs>(dayjs());
  const [branchId, setBranchId] = useState<number>();
  const [accountId, setAccountId] = useState<number | undefined>(ledgerAccountId);
  const [hideZero, setHideZero] = useState(true);
  const [bpBuilding, setBpBuilding] = useState<number>();
  // the result is tagged with the report it belongs to: right after switching reports (or when an older request
  // answers late) the previous report's data must never be rendered by the new report's layout
  const [res, setRes] = useState<{ kind: string; data: any } | null>(null);
  const data = res && res.kind === kind ? res.data : null;
  const [loading, setLoading] = useState(false);
  const accounts = useAccounts();
  // many columns → landscape; the two-column statements stay portrait
  useSheetPrint(kind === 'gl' || kind === 'tb' || kind === 'ap' || kind === 'bp');
  const from = range[0].format('YYYY-MM-DD'), to = range[1].format('YYYY-MM-DD'), asOfS = asOf.format('YYYY-MM-DD');

  const run = (k = kind, acc = accountId) => {
    let path = '', query: any = { branchId };
    if (k === 'tb') { path = '/accounting/trial-balance'; query = { ...query, from, to }; }
    if (k === 'gl') { if (!acc) { setRes(null); return; } path = `/accounting/ledger/${acc}`; query = { ...query, from, to }; }
    if (k === 'pl') { path = '/accounting/profit-loss'; query = { ...query, from, to }; }
    if (k === 'bs') { path = '/accounting/balance-sheet'; query = { ...query, asOf: asOfS }; }
    if (k === 'ap') { path = '/accounting/ap-aging'; query = { ...query, asOf: asOfS }; }
    if (k === 'cf') { path = '/accounting/cash-flow'; query = { ...query, from, to }; }
    if (k === 'bp') { path = '/accounting/building-profit'; query = { ...query, from, to, buildingId: bpBuilding }; }
    setLoading(true);
    api<any>(path, { query }).then(d => setRes({ kind: k, data: d })).catch(e => { setRes(null); message.error(errorMessage(e)); }).finally(() => setLoading(false));
  };
  useEffect(() => { setRes(null); run(kind); }, [kind]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (kind === 'bp') run('bp'); }, [bpBuilding]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (ledgerAccountId) { setKind('gl'); setAccountId(ledgerAccountId); run('gl', ledgerAccountId); } }, [ledgerAccountId]); // eslint-disable-line react-hooks/exhaustive-deps

  const periodText = tx("من {0} إلى {1}", [from, to]), asOfText = tx("كما في {0}", [asOfS]);

  const exportCsv = () => {
    if (!data) return;
    if (kind === 'tb') downloadCsv(tx("ميزان-المراجعة-{0}-{1}", [from, to]), [tx("الرقم"), tx("الحساب"), tx("النوع"), tx("رصيد أول المدة"), tx("مدين"), tx("دائن"), tx("رصيد مدين"), tx("رصيد دائن")],
      data.rows.map((r: any) => [r.accountCode, r.account, ACCOUNT_TYPES[r.type]?.label ?? r.type, r.opening, r.debit, r.credit, r.closingDebit, r.closingCredit]));
    if (kind === 'gl') downloadCsv(tx("دفتر-الأستاذ-{0}-{1}-{2}", [data.account?.accountCode ?? '', from, to]), [tx("التاريخ"), tx("رقم القيد"), tx("المصدر"), tx("البيان"), tx("مدين"), tx("دائن"), tx("الرصيد")],
      [['', '', '', tx("رصيد افتتاحي"), '', '', data.opening], ...data.lines.map((l: any) => [l.entryDate, l.journalNo, SOURCE_TYPES[l.sourceType] ?? l.sourceType, l.description, l.debit, l.credit, l.balance]), ['', '', '', tx("رصيد ختامي"), '', '', data.closing]]);
    if (kind === 'pl') downloadCsv(tx("قائمة-الدخل-{0}-{1}", [from, to]), [tx("القسم"), tx("الرقم"), tx("الحساب"), tx("الفترة الحالية"), tx("الفترة السابقة"), tx("التغير"), tx("التغير %")],
      [...data.revenue.rows.map((r: any) => [tx("إيرادات"), r.accountCode, r.account, r.current, r.previous, r.change, r.changePct]), [tx("إجمالي الإيرادات"), '', '', data.revenue.current, data.revenue.previous],
       ...data.expenses.rows.map((r: any) => [tx("مصروفات"), r.accountCode, r.account, r.current, r.previous, r.change, r.changePct]), [tx("إجمالي المصروفات"), '', '', data.expenses.current, data.expenses.previous],
       [tx("صافي الربح"), '', '', data.netProfit.current, data.netProfit.previous]]);
    if (kind === 'bs') downloadCsv(tx("الميزانية-{0}", [asOfS]), [tx("القسم"), tx("الرقم"), tx("الحساب"), tx("الرصيد")],
      [...['assets', 'liabilities', 'equity'].flatMap(s => data[s].rows.map((r: any) => [s === 'assets' ? tx("أصول") : s === 'liabilities' ? tx("خصوم") : tx("حقوق ملكية"), r.accountCode, r.account, r.balance])),
       [tx("حقوق ملكية"), '', tx("أرباح السنة الحالية"), data.currentYearProfit], [tx("حقوق ملكية"), '', tx("أرباح سنوات سابقة (غير مرحلة)"), data.priorYearsProfit],
       [tx("إجمالي الأصول"), '', '', data.totals.assets], [tx("إجمالي الخصوم وحقوق الملكية"), '', '', data.totals.liabilitiesAndEquity]]);
    if (kind === 'cf') downloadCsv(tx("التدفقات-النقدية-{0}-{1}", [from, to]), [tx("القسم"), tx("البند"), tx("المبلغ")],
      [['', tx("رصيد النقدية أول المدة"), data.openingCash],
       ...(['operating', 'investing', 'financing'] as const).flatMap(k => [...data[k].lines.map((l: any) => [CF_SECTIONS[k], l.label, l.amount]), [CF_SECTIONS[k], tx("صافي"), data[k].total]]),
       ['', tx("صافي التغير في النقدية"), data.netChange], ['', tx("رصيد النقدية آخر المدة"), data.closingCash]]);
    if (kind === 'bp') downloadCsv(tx("ربحية-المباني-{0}-{1}", [from, to]), [tx("الرمز"), tx("المبنى"), tx("الإيرادات"), tx("المصروفات"), tx("الربح"), tx("الهامش %")],
      data.buildings.map((b: any) => [b.code ?? '', b.building, b.revenue, b.expenses, b.profit, b.margin ?? '']));
    if (kind === 'ap') downloadCsv(tx("أعمار-الموردين-{0}", [asOfS]), [tx("المورد"), tx("الرمز"), tx("غير مستحق"), '1-30', '31-60', '61-90', '+90', tx("الإجمالي")],
      data.vendors.map((v: any) => [v.vendor, v.vendorCode, v.current, v.d1_30, v.d31_60, v.d61_90, v.d90_plus, v.total]));
  };

  const plSection = (title: string, sec: any) => (<>
    <Table size="small" rowKey="id" pagination={false} dataSource={sec.rows} title={() => <b style={{ color: PRIMARY }}>{title}</b>}
      columns={[
        { title: tx("الحساب"), key: 'a', render: (_, r: any) => <span><Text style={{ fontFamily: 'monospace' }}>{r.accountCode}</Text> {r.account}</span> },
        { title: tx("الفترة الحالية"), dataIndex: 'current', width: 140, render: neg },
        { title: tx("الفترة السابقة"), dataIndex: 'previous', width: 140, render: neg },
        { title: tx("التغير"), dataIndex: 'change', width: 120, render: neg },
        { title: '%', dataIndex: 'changePct', width: 80, render: v => v == null ? '—' : <Tag color={v >= 0 ? 'green' : 'red'}>{Number(v).toFixed(1)}%</Tag> },
      ]}
      summary={() => <Table.Summary.Row style={{ background: '#fafafa' }}>
        <Table.Summary.Cell index={0}><b>{tx("إجمالي")} {title}</b></Table.Summary.Cell>
        <Table.Summary.Cell index={1}><b>{num(sec.current)}</b></Table.Summary.Cell>
        <Table.Summary.Cell index={2}><b>{num(sec.previous)}</b></Table.Summary.Cell>
        <Table.Summary.Cell index={3} colSpan={2}><b>{neg(sec.current - sec.previous)}</b></Table.Summary.Cell>
      </Table.Summary.Row>} />
  </>);

  const bsSection = (title: string, sec: any, extra: { label: string; v: number }[] = [], total?: number) => (
    <Table size="small" rowKey={(r: any) => r.id ?? r.label} pagination={false} dataSource={[...sec.rows, ...extra.map(e => ({ id: e.label, account: e.label, balance: e.v, virtual: true }))]}
      title={() => <b style={{ color: PRIMARY }}>{title}</b>}
      columns={[
        { title: tx("الحساب"), key: 'a', render: (_, r: any) => r.virtual ? <i>{r.account}</i> : <span><Text style={{ fontFamily: 'monospace' }}>{r.accountCode}</Text> {r.account}</span> },
        { title: tx("الرصيد"), dataIndex: 'balance', width: 150, render: neg },
      ]}
      summary={() => <Table.Summary.Row style={{ background: '#fafafa' }}>
        <Table.Summary.Cell index={0}><b>{tx("الإجمالي")}</b></Table.Summary.Cell>
        <Table.Summary.Cell index={1}><b>{num(total ?? sec.total)}</b></Table.Summary.Cell>
      </Table.Summary.Row>} />
  );

  let body: ReactNode = <Empty style={{ padding: 40 }} description={kind === 'gl' ? tx("اختر الحساب ثم اضغط «عرض»") : tx("لا توجد بيانات")} />;
  if (data && kind === 'tb') {
    const rows = hideZero ? data.rows.filter((r: any) => r.opening || r.debit || r.credit || r.closing) : data.rows;
    body = <Sheet kind="tb" subtitle={periodText}>
      <Table size="small" rowKey="id" pagination={false} dataSource={rows} scroll={{ x: 900 }}
        columns={[
          { title: tx("الرقم"), dataIndex: 'accountCode', width: 90, render: v => <Text style={{ fontFamily: 'monospace' }}>{v}</Text> },
          { title: tx("الحساب"), dataIndex: 'account' },
          { title: tx("النوع"), dataIndex: 'type', width: 100, render: t => <Tag color={ACCOUNT_TYPES[t]?.color}>{ACCOUNT_TYPES[t]?.label ?? t}</Tag> },
          { title: tx("أول المدة"), dataIndex: 'opening', width: 120, render: neg },
          { title: tx("مدين"), dataIndex: 'debit', width: 120, render: num },
          { title: tx("دائن"), dataIndex: 'credit', width: 120, render: num },
          { title: tx("رصيد مدين"), dataIndex: 'closingDebit', width: 120, render: v => Number(v) ? num(v) : '' },
          { title: tx("رصيد دائن"), dataIndex: 'closingCredit', width: 120, render: v => Number(v) ? num(v) : '' },
        ]}
        summary={() => { const t = data.totals ?? {}; const sum = (f: string) => rows.reduce((s: number, r: any) => s + Number(r[f] ?? 0), 0);
          const cd = t.closingDebit ?? sum('closingDebit'), cc = t.closingCredit ?? sum('closingCredit');
          return <Table.Summary.Row style={{ background: '#fafafa' }}>
            <Table.Summary.Cell index={0} colSpan={4}><Space><b>{tx("الإجمالي")}</b>{Math.abs(cd - cc) < 0.01 ? <Tag color="green">{tx("متوازن")}</Tag> : <Tag color="red">{tx("غير متوازن")}</Tag>}</Space></Table.Summary.Cell>
            <Table.Summary.Cell index={4}><b>{num(t.debit ?? sum('debit'))}</b></Table.Summary.Cell>
            <Table.Summary.Cell index={5}><b>{num(t.credit ?? sum('credit'))}</b></Table.Summary.Cell>
            <Table.Summary.Cell index={6}><b>{num(cd)}</b></Table.Summary.Cell>
            <Table.Summary.Cell index={7}><b>{num(cc)}</b></Table.Summary.Cell>
          </Table.Summary.Row>; }} />
    </Sheet>;
  }
  if (data && kind === 'gl') body = <Sheet kind="gl" subtitle={`${data.account?.accountCode ?? ''} ${data.account?.name ?? data.account?.nameAr ?? ''} · ${periodText}`}>
    <Table size="small" rowKey="id" pagination={false} dataSource={data.lines} scroll={{ x: 900 }}
      title={() => <div style={{ display: 'flex', justifyContent: 'space-between' }}><Text type="secondary">{tx("رصيد افتتاحي")}</Text><b>{neg(data.opening)}</b></div>}
      columns={[
        { title: tx("التاريخ"), dataIndex: 'entryDate', width: 100 },
        { title: tx("رقم القيد"), dataIndex: 'journalNo', width: 130, render: v => <Text style={{ fontFamily: 'monospace' }}>{v}</Text> },
        { title: tx("المصدر"), dataIndex: 'sourceType', width: 120, render: v => <Tag>{SOURCE_TYPES[v] ?? v}</Tag> },
        { title: tx("البيان"), dataIndex: 'description' },
        { title: tx("مدين"), dataIndex: 'debit', width: 115, render: v => Number(v) ? num(v) : '' },
        { title: tx("دائن"), dataIndex: 'credit', width: 115, render: v => Number(v) ? num(v) : '' },
        { title: tx("الرصيد"), dataIndex: 'balance', width: 130, render: v => <b>{neg(v)}</b> },
      ]}
      summary={() => <Table.Summary.Row style={{ background: '#fafafa' }}>
        <Table.Summary.Cell index={0} colSpan={4}><b>{tx("رصيد ختامي")}</b></Table.Summary.Cell>
        <Table.Summary.Cell index={4}><b>{num(data.lines.reduce((s: number, l: any) => s + Number(l.debit ?? 0), 0))}</b></Table.Summary.Cell>
        <Table.Summary.Cell index={5}><b>{num(data.lines.reduce((s: number, l: any) => s + Number(l.credit ?? 0), 0))}</b></Table.Summary.Cell>
        <Table.Summary.Cell index={6}><b style={{ color: PRIMARY }}>{neg(data.closing)}</b></Table.Summary.Cell>
      </Table.Summary.Row>} />
  </Sheet>;
  if (data && kind === 'pl') body = <Sheet kind="pl" subtitle={tx("{0} · مقارنة بـ {1} — {2}", [periodText, data.previousFrom, data.previousTo])}>
    <Row gutter={12} style={{ marginBottom: 12 }}>
      <Col xs={12} md={6}><Card size="small"><Statistic title={tx("الإيرادات")} value={num(data.revenue.current)} /></Card></Col>
      <Col xs={12} md={6}><Card size="small"><Statistic title={tx("المصروفات")} value={num(data.expenses.current)} /></Card></Col>
      <Col xs={12} md={6}><Card size="small"><Statistic title={tx("صافي الربح")} value={num(data.netProfit.current)} valueStyle={{ color: data.netProfit.current >= 0 ? PRIMARY : '#cf1322' }} /></Card></Col>
      <Col xs={12} md={6}><Card size="small"><Statistic title={tx("هامش الربح")} value={data.margin == null ? '—' : `${Number(data.margin).toFixed(1)}%`} /></Card></Col>
    </Row>
    {plSection(tx("الإيرادات"), data.revenue)}
    <div style={{ height: 12 }} />
    {plSection(tx("المصروفات"), data.expenses)}
    <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 12px', marginTop: 12, background: '#e8f5e9', borderRadius: 8, fontWeight: 800 }}>
      <span>{tx("صافي الربح / (الخسارة)")}</span><span>{neg(data.netProfit.current)} <Text type="secondary" style={{ fontWeight: 400 }}>{tx("(السابقة")} {num(data.netProfit.previous)})</Text></span>
    </div>
  </Sheet>;
  if (data && kind === 'bs') body = <Sheet kind="bs" subtitle={asOfText}>
    {!data.totals.balanced && <Tag color="red" style={{ marginBottom: 8 }}>{tx("فرق غير متوازن:")} {num(data.totals.difference)}</Tag>}
    <Row gutter={16}>
      <Col xs={24} md={12}>{bsSection(tx("الأصول"), data.assets)}</Col>
      <Col xs={24} md={12}>
        {bsSection(tx("الخصوم"), data.liabilities)}
        <div style={{ height: 12 }} />
        {bsSection(tx("حقوق الملكية"), data.equity, [{ label: tx("أرباح السنة الحالية"), v: data.currentYearProfit }, { label: tx("أرباح سنوات سابقة غير مرحّلة"), v: data.priorYearsProfit }], data.totals.equity)}
      </Col>
    </Row>
    <Row gutter={16} style={{ marginTop: 12, fontWeight: 800 }}>
      <Col xs={24} md={12}><div style={{ background: '#e8f5e9', padding: 10, borderRadius: 8, display: 'flex', justifyContent: 'space-between' }}><span>{tx("إجمالي الأصول")}</span><span>{num(data.totals.assets)}</span></div></Col>
      <Col xs={24} md={12}><div style={{ background: '#e8f5e9', padding: 10, borderRadius: 8, display: 'flex', justifyContent: 'space-between' }}><span>{tx("إجمالي الخصوم وحقوق الملكية")}</span><span>{num(data.totals.liabilitiesAndEquity)}</span></div></Col>
    </Row>
  </Sheet>;
  if (data && kind === 'cf') {
    const section = (k: 'operating' | 'investing' | 'financing') => (
      <Table size="small" rowKey="key" pagination={false} dataSource={data[k].lines} title={() => <b style={{ color: PRIMARY }}>{CF_SECTIONS[k]}</b>}
        locale={{ emptyText: tx("لا توجد حركة") }}
        columns={[{ title: tx("البند"), dataIndex: 'label' }, { title: tx("المبلغ"), dataIndex: 'amount', width: 160, render: neg }]}
        summary={() => <Table.Summary.Row style={{ background: '#fafafa' }}>
          <Table.Summary.Cell index={0}><b>{tx("صافي")} {CF_SECTIONS[k]}</b></Table.Summary.Cell>
          <Table.Summary.Cell index={1}><b>{neg(data[k].total)}</b></Table.Summary.Cell>
        </Table.Summary.Row>} />
    );
    const line = (label: string, v: number, strong = false) => (
      <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 12px', background: strong ? '#e8f5e9' : '#fafafa', borderRadius: 8, fontWeight: strong ? 800 : 600, marginBottom: 8 }}>
        <span>{label}</span><span>{neg(v)}</span></div>);
    body = <Sheet kind="cf" subtitle={tx("{0} · الطريقة المباشرة", [periodText])}>
      {!data.check.balanced && <Tag color="red" style={{ marginBottom: 8 }}>{tx("لا يطابق رصيد النقدية في الدفاتر: فرق")} {num(data.check.difference)}</Tag>}
      {line(tx("رصيد النقدية والبنوك أول المدة"), data.openingCash)}
      {section('operating')}<div style={{ height: 10 }} />{section('investing')}<div style={{ height: 10 }} />{section('financing')}
      <div style={{ height: 12 }} />
      {line(tx("صافي التغير في النقدية"), data.netChange)}
      {line(tx("رصيد النقدية والبنوك آخر المدة"), data.closingCash, true)}
      {Number(data.internalTransfers) > 0 && <Text type="secondary" style={{ fontSize: 12 }}>{tx("تحويلات داخلية بين الصندوق والبنوك (غير محسوبة):")} {num(data.internalTransfers)}</Text>}
    </Sheet>;
  }
  if (data && kind === 'bp') {
    body = <Sheet kind="bp" subtitle={periodText}>
      <Row gutter={12} style={{ marginBottom: 12 }}>
        <Col xs={8}><Card size="small"><Statistic title={tx("الإيرادات")} value={num(data.totals.revenue)} /></Card></Col>
        <Col xs={8}><Card size="small"><Statistic title={tx("المصروفات")} value={num(data.totals.expenses)} /></Card></Col>
        <Col xs={8}><Card size="small"><Statistic title={tx("الربح")} value={num(data.totals.profit)} valueStyle={{ color: data.totals.profit >= 0 ? PRIMARY : '#cf1322' }} /></Card></Col>
      </Row>
      <Table size="small" rowKey={(b: any) => b.buildingId ?? 0} pagination={false} dataSource={data.buildings} scroll={{ x: 700 }}
        onRow={(b: any) => ({ style: { cursor: b.buildingId ? 'pointer' : undefined }, onClick: () => { if (b.buildingId) setBpBuilding(b.buildingId); } })}
        columns={[
          { title: tx("المبنى"), key: 'b', render: (_, b: any) => b.buildingId ? <span>{b.code && <Tag>{b.code}</Tag>} {b.building}</span> : <i style={{ color: '#888' }}>{b.building}</i> },
          { title: tx("الإيرادات"), dataIndex: 'revenue', width: 140, render: num },
          { title: tx("المصروفات"), dataIndex: 'expenses', width: 140, render: num },
          { title: tx("الربح"), dataIndex: 'profit', width: 140, render: v => <b>{neg(v)}</b> },
          { title: tx("الهامش"), dataIndex: 'margin', width: 90, render: v => v == null ? '—' : <Tag color={v >= 0 ? 'green' : 'red'}>{Number(v).toFixed(1)}%</Tag> },
        ]}
        summary={() => <Table.Summary.Row style={{ background: '#fafafa' }}>
          <Table.Summary.Cell index={0}><b>{bpBuilding ? tx("الإجمالي") : tx("الإجمالي (= قائمة الدخل)")}</b></Table.Summary.Cell>
          <Table.Summary.Cell index={1}><b>{num(data.totals.revenue)}</b></Table.Summary.Cell>
          <Table.Summary.Cell index={2}><b>{num(data.totals.expenses)}</b></Table.Summary.Cell>
          <Table.Summary.Cell index={3} colSpan={2}><b style={{ color: PRIMARY }}>{neg(data.totals.profit)}</b></Table.Summary.Cell>
        </Table.Summary.Row>} />
      {data.accounts && <>
        <div style={{ height: 12 }} />
        <Table size="small" rowKey="accountId" pagination={false} dataSource={data.accounts} title={() => <b style={{ color: PRIMARY }}>{tx("الحسابات")}</b>}
          columns={[{ title: tx("الحساب"), key: 'a', render: (_, r: any) => <span><Text style={{ fontFamily: 'monospace' }}>{r.accountCode}</Text> {r.account}</span> },
            { title: tx("النوع"), dataIndex: 'type', width: 100, render: t => <Tag color={t === 'revenue' ? 'green' : 'orange'}>{t === 'revenue' ? tx("إيراد") : tx("مصروف")}</Tag> },
            { title: tx("المبلغ"), dataIndex: 'amount', width: 150, render: num }]} />
        <div style={{ height: 12 }} />
        <Table size="small" rowKey="month" pagination={false} dataSource={data.months} title={() => <b style={{ color: PRIMARY }}>{tx("حسب الشهر")}</b>}
          columns={[{ title: tx("الشهر"), dataIndex: 'month' }, { title: tx("الإيرادات"), dataIndex: 'revenue', render: num },
            { title: tx("المصروفات"), dataIndex: 'expenses', render: num }, { title: tx("الربح"), dataIndex: 'profit', render: neg }]} />
      </>}
    </Sheet>;
  }
  if (data && kind === 'ap') {
    const bucket = (f: string) => ({ title: f === 'current' ? tx("غير مستحق") : f === 'd90_plus' ? '+90' : f.slice(1).replace('_', '-'), dataIndex: f, width: 110, render: (v: number) => Number(v) ? num(v) : '' });
    body = <Sheet kind="ap" subtitle={tx("{0} · حسب تاريخ الاستحقاق", [asOfText])}>
      <Table size="small" rowKey="vendorId" pagination={false} dataSource={data.vendors} scroll={{ x: 900 }}
        expandable={{ expandedRowRender: (v: any) => <Table size="small" rowKey="id" pagination={false} dataSource={data.bills.filter((b: any) => b.vendorId === v.vendorId)}
          columns={[{ title: tx("الفاتورة"), dataIndex: 'billNo' }, { title: tx("التاريخ"), dataIndex: 'billDate' }, { title: tx("الاستحقاق"), dataIndex: 'dueDate' },
            { title: tx("الإجمالي"), dataIndex: 'total', render: num }, { title: tx("المدفوع"), dataIndex: 'paid', render: num }, { title: tx("الرصيد"), dataIndex: 'balance', render: num },
            { title: tx("أيام التأخير"), dataIndex: 'daysPastDue', render: d => d > 0 ? <Tag color={d > 90 ? 'red' : d > 30 ? 'orange' : 'gold'}>{d}</Tag> : '—' }]} /> }}
        columns={[
          { title: tx("المورد"), key: 'v', render: (_, v: any) => <span>{v.vendor} {v.vendorCode && <Tag>{v.vendorCode}</Tag>}</span> },
          { title: tx("عدد"), dataIndex: 'count', width: 60 },
          bucket('current'), bucket('d1_30'), bucket('d31_60'), bucket('d61_90'), bucket('d90_plus'),
          { title: tx("الإجمالي"), dataIndex: 'total', width: 130, render: v => <b>{num(v)}</b> },
          { title: tx("دفعات مقدمة"), dataIndex: 'advance', width: 120, render: v => Number(v) ? <span style={{ color: '#389e0d' }}>({num(v)})</span> : '' },
          { title: tx("الصافي المستحق"), dataIndex: 'net', width: 130, render: v => <b>{neg(Number(v ?? 0))}</b> },
        ]}
        summary={() => <Table.Summary.Row style={{ background: '#fafafa' }}>
          <Table.Summary.Cell index={0} colSpan={3}><b>{tx("الإجمالي")}</b></Table.Summary.Cell>
          {['current', 'd1_30', 'd31_60', 'd61_90', 'd90_plus'].map((f, i) => <Table.Summary.Cell key={f} index={3 + i}><b>{num(data.totals[f])}</b></Table.Summary.Cell>)}
          <Table.Summary.Cell index={8}><b>{num(data.total)}</b></Table.Summary.Cell>
          <Table.Summary.Cell index={9}><b style={{ color: '#389e0d' }}>{Number(data.totals.advance) ? `(${num(data.totals.advance)})` : ''}</b></Table.Summary.Cell>
          <Table.Summary.Cell index={10}><b style={{ color: PRIMARY }}>{neg(Number(data.totals.net ?? data.total))}</b></Table.Summary.Cell>
        </Table.Summary.Row>} />
    </Sheet>;
  }

  return (
    <div>
      <Card size="small" className="no-print" style={{ borderRadius: 12, marginBottom: 12 }}>
        <Space direction="vertical" style={{ width: '100%' }}>
          <Segmented value={kind} onChange={v => setKind(v as Kind)} options={(Object.keys(TITLES) as Kind[]).map(k => ({ value: k, label: TITLES[k].ar.split(' (')[0] }))} />
          <Space wrap>
            {kind === 'bs' || kind === 'ap'
              ? <DatePicker value={asOf} onChange={d => d && setAsOf(d)} allowClear={false} />
              : <DatePicker.RangePicker value={range} onChange={r => r && setRange(r as [Dayjs, Dayjs])} allowClear={false} />}
            {kind === 'gl' && <AccountSelect accounts={accounts} value={accountId} onChange={(v: any) => setAccountId(v)} style={{ width: 300 }} placeholder={tx("اختر الحساب…")} />}
            <BranchSelect allowClear placeholder={tx("كل الفروع")} style={{ width: 180 }} value={branchId} onChange={(v: any) => setBranchId(v)} />
            {kind === 'bp' && <BuildingFilter value={bpBuilding} onChange={setBpBuilding} />}
            {kind === 'tb' && <Checkbox checked={hideZero} onChange={e => setHideZero(e.target.checked)}>{tx("إخفاء الأرصدة الصفرية")}</Checkbox>}
            <Button type="primary" icon={<SearchOutlined />} loading={loading} onClick={() => run()}>{tx("عرض")}</Button>
            <Button icon={<PrinterOutlined />} disabled={!data} onClick={() => window.print()}>{tx("طباعة / PDF")}</Button>
            <Button icon={<DownloadOutlined />} disabled={!data} onClick={exportCsv}>Excel</Button>
          </Space>
        </Space>
      </Card>
      {body}
    </div>
  );
}
