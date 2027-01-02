import React, { useEffect, useMemo, useState } from 'react';
import { Row, Col, Card, Table, Tag, Button, Typography, Space, List, Badge, Spin, Alert, Empty, Segmented, DatePicker, Tooltip, Progress } from 'antd';
import {
  BankOutlined, TeamOutlined, FileDoneOutlined, DollarOutlined, WarningOutlined, DashboardOutlined, ToolOutlined, BellOutlined, FireOutlined,
  DatabaseOutlined, ReloadOutlined, PrinterOutlined, DownloadOutlined, RiseOutlined, FallOutlined, ShoppingCartOutlined, WalletOutlined,
  CheckCircleFilled, ExclamationCircleFilled, CloseCircleFilled, FileSearchOutlined, HomeOutlined, PercentageOutlined,
} from '@ant-design/icons';
import ReactApexChart from 'react-apexcharts';
import { useNavigate } from 'react-router-dom';
import dayjs, { type Dayjs } from 'dayjs';
import { api, errorMessage } from '../api/client';
import { useGlobalFilters } from '../context/GlobalFilters';
import { meterStatusStyle } from './Meters/meterStatus';
import { tx, currentLang } from '../utils/tx';

const { Text, Title } = Typography;
const PRIMARY = '#1a5c2a';
const DARK = '#0b2e18';
const GOLD = '#c9a84c';
const CARD = { borderRadius: 12, boxShadow: '0 2px 8px rgba(0,0,0,0.06)', border: 'none', height: '100%' } as const;
const fmt = (n?: number) => Number(n ?? 0).toLocaleString('en-US', { maximumFractionDigits: 0 });
const aed = (n?: number) => tx("{0} د.إ", [fmt(n)]);
const pctChange = (now: number, before: number) => (before === 0 ? (now > 0 ? 100 : 0) : Math.round(((now - before) / Math.abs(before)) * 1000) / 10);

type Preset = 'month' | 'last_month' | 'quarter' | 'year' | 'custom';
const presetRange = (p: Preset): [Dayjs, Dayjs] => {
  const t = dayjs();
  switch (p) {
    case 'last_month': return [t.subtract(1, 'month').startOf('month'), t.subtract(1, 'month').endOf('month')];
    case 'quarter': return [t.month(Math.floor(t.month() / 3) * 3).startOf('month'), t];
    case 'year': return [t.startOf('year'), t];
    default: return [t.startOf('month'), t];
  }
};

const INV_STATUS: Record<string, { color: string; label: string }> = {
  paid: { color: 'success', label: tx("مسددة") }, pending: { color: 'gold', label: tx("صادرة") }, partial: { color: 'cyan', label: tx("مسددة جزئياً") },
  overdue: { color: 'error', label: tx("متأخرة") }, draft: { color: 'default', label: tx("مسودة") }, cancelled: { color: 'default', label: tx("ملغاة") },
};
const PRIORITY: Record<string, { color: string; label: string }> = {
  low: { color: 'default', label: tx("منخفضة") }, medium: { color: 'blue', label: tx("متوسطة") }, high: { color: 'orange', label: tx("عالية") }, urgent: { color: 'red', label: tx("عاجلة") },
};
const SR_STATUS: Record<string, { color: string; label: string }> = { pending: { color: 'gold', label: tx("معلق") }, in_progress: { color: 'processing', label: tx("قيد التنفيذ") } };
const SEVERITY_COLOR: Record<string, string> = { critical: '#ff4d4f', high: '#fa8c16', medium: '#faad14', low: '#1677ff' };
const SEVERITY_LABEL: Record<string, string> = { critical: tx("حرجة"), high: tx("عالية"), medium: tx("متوسطة"), low: tx("منخفضة") };
const ALERT_LINK: Record<string, string> = {
  cd_certificate: '/buildings', amc_contract: '/buildings', amc_invoice: '/maintenance-contracts', supply_contract: '/gas-contracts', meter_calibration: '/meters', tank_inspection: '/buildings', low_tank: '/buildings',
};

type Level = 'good' | 'warn' | 'bad';
interface Health { level: Level; label: string; detail: string; to?: string }

/** Executive summary text + health indicators + follow-up points, written from the period figures. */
function buildSummary(s: any): { paragraphs: string[]; health: Health[]; actions: { text: string; to: string }[] } {
  const c = s.current, p = s.previous, a = s.aging, o = s.operations, m = s.meters, occ = s.occupancy, dq = s.dataQuality, al = s.alerts;
  const period = `${dayjs(s.period.from).format('DD/MM/YYYY')} – ${dayjs(s.period.to).format('DD/MM/YYYY')}`;
  const ch = (now: number, before: number) => {
    if (!before && !now) return tx("دون تغيير عن الفترة السابقة");
    const v = pctChange(now, before);
    return v === 0 ? tx("دون تغيير عن الفترة السابقة") : tx("{0} {1}% عن الفترة السابقة", [v > 0 ? tx("بارتفاع") : tx("بانخفاض"), Math.abs(v)]);
  };
  const rate = c.invoiced > 0 ? Math.round((c.collected / c.invoiced) * 1000) / 10 : null;
  const overduePct = a.total > 0 ? Math.round((a.overdue / a.total) * 1000) / 10 : 0;
  const occPct = occ.units > 0 ? Math.round((occ.occupied / occ.units) * 1000) / 10 : 0;
  const broken = (m.byStatus ?? []).filter((x: any) => ['fault', 'damaged'].includes(x.status)).reduce((t: number, x: any) => t + x.count, 0);
  const critical = (al.bySeverity?.critical ?? 0) + (al.bySeverity?.high ?? 0);
  const top = s.topDebtors?.[0];
  const noJournal = (dq.invoicesWithoutJournal ?? 0) + (dq.billsWithoutJournal ?? 0);

  const paragraphs: string[] = [
    tx("المبيعات: خلال الفترة {0} تم إصدار {1} فاتورة بقيمة {2} ({3})، وتحصيل {4} عبر {5} سند قبض ({6})", [period, fmt(c.invoiceCount), aed(c.invoiced), ch(c.invoiced, p.invoiced), aed(c.collected), fmt(c.receiptCount), ch(c.collected, p.collected)])
      + (rate != null ? tx("، أي نسبة تحصيل {0}% من فواتير الفترة.", [rate]) : '.')
      + (c.creditNotes > 0 ? tx(" صدرت إشعارات دائنة بقيمة {0}.", [aed(c.creditNotes)]) : ''),
    tx("المستحقات: إجمالي المستحقات المفتوحة على العملاء {0} لدى {1} عميل، منها {2} متأخرة ({3}%)", [aed(a.total), fmt(a.customers), aed(a.overdue), overduePct])
      + (a.d90p > 0 ? tx("، و{0} تجاوزت 90 يوماً", [aed(a.d90p)]) : '') + '.'
      + (top ? tx(" أكبر مديونية لدى «{0}» بمبلغ {1}{2}.", [top.customer, aed(top.amount), top.oldestDays > 0 ? tx(" وأقدم تأخير {0} يوماً", [top.oldestDays]) : '']) : ''),
    tx("المشتريات والنقدية: بلغت المشتريات من الموردين {0} ({1})", [aed(c.purchases), ch(c.purchases, p.purchases)])
      + (c.invoiced || c.purchases ? tx("، والفرق بين المبيعات والمشتريات {0}", [aed(c.invoiced - c.purchases)]) : '')
      + (s.cash != null ? tx(". رصيد النقدية والبنوك في الدفاتر {0}.", [aed(s.cash)]) : '.'),
    tx("التشغيل: استهلك العملاء {0} م³ من الغاز حسب {1} قراءة ({2})، وتم تسليم {3} لتر في {4} عملية تعبئة للخزانات.", [fmt(c.consumptionM3), fmt(c.readings), ch(c.consumptionM3, p.consumptionM3), fmt(c.refillLitres), fmt(c.refills)])
      + (c.newContracts ? tx(" بدأ {0} عقد توريد جديد.", [fmt(c.newContracts)]) : ''),
    tx("الأصول والمتابعة: الإشغال {0}% ({1} من {2} وحدة). لدينا {3} عداداً منها {4} مركّب", [occPct, fmt(occ.occupied), fmt(occ.units), fmt(m.total), fmt(m.installed)])
      + (broken ? tx("، و{0} عداد معطل أو تالف", [fmt(broken)]) : '') + (m.calibrationExpired ? tx("، و{0} عداد انتهت معايرته", [fmt(m.calibrationExpired)]) : '') + '.'
      + tx(" يوجد {0} طلب خدمة مفتوح{1}، و{2} خزان بمستوى منخفض، و{3} تنبيه خلال 30 يوماً{4}.", [fmt(o.openServiceRequests), o.staleServiceRequests ? tx(" ({0} أقدم من أسبوع)", [fmt(o.staleServiceRequests)]) : '', fmt(o.lowTanks), fmt(al.total), critical ? tx(" منها {0} عالية الأهمية", [fmt(critical)]) : '']),
  ];

  const health: Health[] = [
    rate == null ? { level: 'warn', label: tx("نسبة التحصيل"), detail: tx("لا فواتير في الفترة"), to: '/invoices' }
      : { level: rate >= 90 ? 'good' : rate >= 70 ? 'warn' : 'bad', label: tx("نسبة التحصيل"), detail: `${rate}%`, to: '/payments' },
    { level: overduePct <= 15 ? 'good' : overduePct <= 35 ? 'warn' : 'bad', label: tx("المتأخرات من المستحقات"), detail: `${overduePct}%`, to: '/overdue' },
    { level: a.d90p <= 0 ? 'good' : a.d90p < a.total * 0.1 ? 'warn' : 'bad', label: tx("ديون أكثر من 90 يوماً"), detail: aed(a.d90p), to: '/overdue' },
    { level: o.lowTanks === 0 ? 'good' : o.lowTanks <= 2 ? 'warn' : 'bad', label: tx("الخزانات المنخفضة"), detail: fmt(o.lowTanks), to: '/buildings' },
    { level: broken + m.calibrationExpired === 0 ? 'good' : broken + m.calibrationExpired <= 5 ? 'warn' : 'bad', label: tx("العدادات (أعطال + معايرة منتهية)"), detail: `${fmt(broken)} + ${fmt(m.calibrationExpired)}`, to: '/meters' },
    { level: o.staleServiceRequests === 0 ? 'good' : o.staleServiceRequests <= 3 ? 'warn' : 'bad', label: tx("طلبات خدمة أقدم من أسبوع"), detail: fmt(o.staleServiceRequests), to: '/service-requests' },
    { level: noJournal === 0 ? 'good' : 'bad', label: tx("ترحيل القيود المحاسبية"), detail: noJournal === 0 ? tx("مكتمل") : tx("{0} مستند بلا قيد", [fmt(noJournal)]), to: '/accounting' },
  ];

  const actions: { text: string; to: string }[] = [];
  if (a.d90p > 0) actions.push({ text: tx("متابعة تحصيل {0} متأخرة أكثر من 90 يوماً", [aed(a.d90p)]), to: '/overdue' });
  if (top && top.overdue > 0) actions.push({ text: tx("التواصل مع «{0}» بخصوص {1} متأخرة", [top.customer, aed(top.overdue)]), to: '/customers' });
  if (o.lowTanks > 0) actions.push({ text: tx("طلب تعبئة لـ {0} خزان منخفض", [fmt(o.lowTanks)]), to: '/buildings' });
  if (broken > 0) actions.push({ text: tx("صيانة أو استبدال {0} عداد معطل/تالف", [fmt(broken)]), to: '/meters' });
  if (m.calibrationExpired > 0) actions.push({ text: tx("إعادة معايرة {0} عداد", [fmt(m.calibrationExpired)]), to: '/reports?r=meters' });
  if (o.staleServiceRequests > 0) actions.push({ text: tx("إنهاء {0} طلب خدمة مفتوح منذ أكثر من أسبوع", [fmt(o.staleServiceRequests)]), to: '/service-requests' });
  if (dq.invoicesWithoutJournal > 0) actions.push({ text: tx("{0} فاتورة بلا قيد محاسبي — راجع ربط الحسابات والفترات المالية", [fmt(dq.invoicesWithoutJournal)]), to: '/accounting' });
  if (dq.occupiedUnitsWithoutMeter > 0) actions.push({ text: tx("{0} وحدة مشغولة بلا عداد مركّب", [fmt(dq.occupiedUnitsWithoutMeter)]), to: '/apartments' });
  if (dq.activeContractsNoReading45 > 0) actions.push({ text: tx("{0} عقد نشط بلا قراءة عداد منذ 45 يوماً", [fmt(dq.activeContractsNoReading45)]), to: '/meters' });
  if (critical > 0) actions.push({ text: tx("{0} تنبيه عالي الأهمية (شهادات / عقود / معايرة)", [fmt(critical)]), to: '/' });
  return { paragraphs, health, actions };
}

const HEALTH_ICON: Record<Level, React.ReactNode> = {
  good: <CheckCircleFilled style={{ color: '#52c41a' }} />, warn: <ExclamationCircleFilled style={{ color: '#faad14' }} />, bad: <CloseCircleFilled style={{ color: '#ff4d4f' }} />,
};

/** One summary panel: title, a small chart and a one-line caption. */
function Panel({ title, caption, color, children }: { title: string; caption: React.ReactNode; color: string; children: React.ReactNode }) {
  return (
    <div style={{ border: '1px solid #f0f0f0', borderTop: `3px solid ${color}`, borderRadius: 10, padding: '8px 10px', height: '100%', display: 'flex', flexDirection: 'column' }}>
      <div style={{ fontWeight: 700, fontSize: 12.5, color }}>{title}</div>
      <div style={{ flex: 1, minHeight: 120 }}>{children}</div>
      <div style={{ fontSize: 11.5, color: '#666', lineHeight: 1.5 }}>{caption}</div>
    </div>
  );
}

/** Pair of horizontal bars «current vs previous» (or two measures) with values. */
function PairBars({ rows, height = 120 }: { rows: { label: string; a: number; b: number; aName: string; bName: string; colors: [string, string]; unit?: string }[]; height?: number }) {
  const r = rows[0];
  const opts = {
    chart: { type: 'bar', toolbar: { show: false }, fontFamily: 'inherit', sparkline: { enabled: false } },
    plotOptions: { bar: { horizontal: true, barHeight: '70%', borderRadius: 3, distributed: true } },
    colors: r.colors, legend: { show: false }, grid: { show: false, padding: { left: 0, right: 8, top: -10, bottom: -10 } },
    dataLabels: { enabled: true, formatter: (v: number) => fmt(v), style: { fontSize: '10.5px', colors: ['#fff'] } },
    xaxis: { categories: [r.aName, r.bName], labels: { show: false }, axisBorder: { show: false }, axisTicks: { show: false } },
    yaxis: { labels: { style: { fontSize: '11px' } } },
    tooltip: { y: { formatter: (v: number) => `${fmt(v)}${r.unit ? ` ${r.unit}` : ''}` } },
  };
  return <ReactApexChart type="bar" height={height} options={opts as any} series={[{ name: r.label, data: [r.a, r.b] }]} />;
}

function radial(pct: number, color: string, label: string) {
  return {
    series: [Math.max(0, Math.min(100, Math.round(pct)))],
    options: {
      chart: { type: 'radialBar', fontFamily: 'inherit', sparkline: { enabled: true } }, colors: [color],
      plotOptions: { radialBar: { hollow: { size: '58%' }, track: { background: '#f0f0f0' },
        dataLabels: { name: { show: true, fontSize: '10.5px', offsetY: 16, color: '#888' }, value: { fontSize: '17px', fontWeight: 800, offsetY: -8, formatter: (v: number) => `${v}%` } } } },
      labels: [label],
    },
  };
}

/** Executive summary as diagrams: sales & collection, receivables, purchases & cash, operations, assets & follow-up. */
function SummaryVisuals({ s }: { s: any }) {
  const c = s.current, p = s.previous, a = s.aging, o = s.operations, m = s.meters, occ = s.occupancy, al = s.alerts;
  const rate = c.invoiced > 0 ? (c.collected / c.invoiced) * 100 : 0;
  const occPct = occ.units > 0 ? (occ.occupied / occ.units) * 100 : 0;
  const delta = (now: number, before: number) => {
    const v = pctChange(now, before);
    return v === 0 ? <span style={{ color: '#999' }}>{tx("دون تغيير")}</span>
      : <span style={{ color: v > 0 ? '#389e0d' : '#cf1322', fontWeight: 600 }}>{v > 0 ? '▲' : '▼'} {Math.abs(v)}%</span>;
  };
  const buckets = [
    { label: tx("غير مستحق"), v: Number(a.notDue), color: '#52c41a' }, { label: '1–30', v: Number(a.d1_30), color: '#faad14' },
    { label: '31–60', v: Number(a.d31_60), color: '#fa8c16' }, { label: '61–90', v: Number(a.d61_90), color: '#f5222d' }, { label: '+90', v: Number(a.d90p), color: '#820014' },
  ];
  const agingBar = {
    series: buckets.map(b => ({ name: b.label, data: [b.v] })),
    options: {
      chart: { type: 'bar', stacked: true, stackType: '100%', toolbar: { show: false }, fontFamily: 'inherit', sparkline: { enabled: true } },
      plotOptions: { bar: { horizontal: true, barHeight: '60%' } }, colors: buckets.map(b => b.color),
      tooltip: { y: { formatter: (v: number) => aed(v) } }, xaxis: { categories: [tx("المستحقات")] },
    },
  };
  const broken = (m.byStatus ?? []).filter((x: any) => ['fault', 'damaged'].includes(x.status)).reduce((t: number, x: any) => t + x.count, 0);
  const meterBar = {
    series: (m.byStatus ?? []).map((x: any) => ({ name: x.label, data: [x.count] })),
    options: {
      chart: { type: 'bar', stacked: true, stackType: '100%', toolbar: { show: false }, fontFamily: 'inherit', sparkline: { enabled: true } },
      plotOptions: { bar: { horizontal: true, barHeight: '60%' } }, colors: (m.byStatus ?? []).map((x: any) => meterStatusStyle(x.status).color),
      tooltip: { y: { formatter: (v: number) => tx("{0} عداد", [fmt(v)]) } }, xaxis: { categories: [tx("العدادات")] },
    },
  };
  const critical = (al.bySeverity?.critical ?? 0) + (al.bySeverity?.high ?? 0);
  return (
    <Row gutter={[10, 10]}>
      <Col xs={24} md={12} xl={8}>
        <Panel title={tx("المبيعات والتحصيل")} color={PRIMARY}
          caption={<>{tx("مفوتر")} {aed(c.invoiced)} ({delta(c.invoiced, p.invoiced)}{tx(") · محصّل")} {aed(c.collected)} ({delta(c.collected, p.collected)})</>}>
          <Row align="middle" gutter={4}>
            <Col span={10}><ReactApexChart type="radialBar" height={130} {...radial(rate, rate >= 90 ? '#52c41a' : rate >= 70 ? '#faad14' : '#ff4d4f', tx("التحصيل")) as any} /></Col>
            <Col span={14}><PairBars rows={[{ label: tx("الفترة"), a: c.invoiced, b: c.collected, aName: tx("مفوتر"), bName: tx("محصّل"), colors: [GOLD, PRIMARY], unit: tx("د.إ") }]} /></Col>
          </Row>
        </Panel>
      </Col>
      <Col xs={24} md={12} xl={8}>
        <Panel title={tx("المستحقات وأعمار الديون")} color="#c62828"
          caption={<>{tx("مفتوح")} {aed(a.total)} {tx("لدى")} {fmt(a.customers)} {tx("عميل · متأخر")} {aed(a.overdue)}{a.d90p > 0 ? <> · <b style={{ color: '#820014' }}>{tx("+90 يوم")} {aed(a.d90p)}</b></> : null}</>}>
          <div style={{ fontSize: 22, fontWeight: 800, color: '#c62828', marginTop: 6 }}>{aed(a.overdue)} <span style={{ fontSize: 11, color: '#999', fontWeight: 400 }}>{tx("متأخرة")}</span></div>
          {a.total > 0 ? <ReactApexChart type="bar" height={60} options={agingBar.options as any} series={agingBar.series} /> : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={tx("لا مستحقات")} />}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, fontSize: 10.5 }}>
            {buckets.map(b => <span key={b.label}><Badge color={b.color} /> {b.label}</span>)}
          </div>
        </Panel>
      </Col>
      <Col xs={24} md={12} xl={8}>
        <Panel title={tx("المبيعات مقابل المشتريات")} color="#ad4e00"
          caption={<>{tx("الفرق")} {aed(c.invoiced - c.purchases)} {tx("· المشتريات")} {delta(c.purchases, p.purchases)}{s.cash != null ? <> {tx("· النقدية")} {aed(s.cash)}</> : null}</>}>
          <PairBars rows={[{ label: tx("الفترة"), a: c.invoiced, b: c.purchases, aName: tx("مبيعات"), bName: tx("مشتريات"), colors: [PRIMARY, '#d4380d'], unit: tx("د.إ") }]} />
        </Panel>
      </Col>
      <Col xs={24} md={12} xl={8}>
        <Panel title={tx("استهلاك الغاز والتعبئة")} color="#d4380d"
          caption={<>{tx("استهلاك")} {fmt(c.consumptionM3)} {tx("م³ (")}{delta(c.consumptionM3, p.consumptionM3)}{tx(") · تعبئة")} {fmt(c.refillLitres)} {tx("لتر في")} {fmt(c.refills)} {tx("عملية")}{c.newContracts ? tx(" · {0} عقد جديد", [fmt(c.newContracts)]) : ''}</>}>
          <PairBars rows={[{ label: tx("م³"), a: c.consumptionM3, b: p.consumptionM3, aName: tx("الفترة الحالية"), bName: tx("الفترة السابقة"), colors: ['#d4380d', '#ffbb96'], unit: tx("م³") }]} />
        </Panel>
      </Col>
      <Col xs={24} md={12} xl={8}>
        <Panel title={tx("الإشغال والعدادات")} color="#1565c0"
          caption={<>{fmt(occ.occupied)} {tx("من")} {fmt(occ.units)} {tx("وحدة مشغولة ·")} {fmt(broken)} {tx("عداد معطل/تالف ·")} {fmt(m.calibrationExpired)} {tx("معايرة منتهية")}</>}>
          <Row align="middle" gutter={4}>
            <Col span={10}><ReactApexChart type="radialBar" height={130} {...radial(occPct, '#1565c0', tx("الإشغال")) as any} /></Col>
            <Col span={14}>{(m.byStatus ?? []).length ? <ReactApexChart type="bar" height={60} options={meterBar.options as any} series={meterBar.series} /> : <Text type="secondary">{tx("لا عدادات")}</Text>}</Col>
          </Row>
        </Panel>
      </Col>
      <Col xs={24} md={12} xl={8}>
        <Panel title={tx("المتابعة والتنبيهات")} color="#d48806"
          caption={<>{fmt(o.openServiceRequests)} {tx("طلب خدمة مفتوح (")}{fmt(o.staleServiceRequests)} {tx("أقدم من أسبوع) ·")} {fmt(al.total)} {tx("تنبيه")}</>}>
          <Row gutter={[6, 6]} style={{ marginTop: 8 }}>
            {[
              { l: tx("تنبيهات عالية"), v: critical, c: '#ff4d4f' }, { l: tx("خزانات منخفضة"), v: o.lowTanks, c: '#fa8c16' },
              { l: tx("طلبات متأخرة"), v: o.staleServiceRequests, c: '#d48806' }, { l: tx("معايرة منتهية"), v: m.calibrationExpired, c: '#722ed1' },
            ].map(x => (
              <Col span={12} key={x.l}>
                <div style={{ background: x.v ? `${x.c}14` : '#f6ffed', borderRadius: 8, padding: '6px 8px', textAlign: 'center' }}>
                  <div style={{ fontSize: 20, fontWeight: 800, color: x.v ? x.c : '#52c41a' }}>{fmt(x.v)}</div>
                  <div style={{ fontSize: 11, color: '#666' }}>{x.l}</div>
                </div>
              </Col>
            ))}
          </Row>
        </Panel>
      </Col>
    </Row>
  );
}

interface Kpi { title: string; value: string; now: number; before: number; icon: React.ReactNode; color: string; bg: string; to: string; inverse?: boolean; note?: string; points?: boolean; noDelta?: boolean }

const Dashboard: React.FC = () => {
  const nav = useNavigate();
  const { branchId } = useGlobalFilters();
  const [preset, setPreset] = useState<Preset>('month');
  const [range, setRange] = useState<[Dayjs, Dayjs]>(presetRange('month'));
  const [s, setS] = useState<any>(null);
  const [d, setD] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [key, setKey] = useState(0);
  const [showText, setShowText] = useState(false);

  useEffect(() => {
    setLoading(true);
    const query = { branchId, from: range[0].format('YYYY-MM-DD'), to: range[1].format('YYYY-MM-DD') };
    Promise.all([api<any>('/dashboard/summary', { query }), api<any>('/dashboard', { query: { branchId } })])
      .then(([sum, dash]) => { setS(sum); setD(dash); setError(null); })
      .catch(e => setError(errorMessage(e)))
      .finally(() => setLoading(false));
  }, [branchId, range, key]);

  const summary = useMemo(() => (s ? buildSummary(s) : null), [s]);
  const go = (to: string) => () => nav(to);

  if (loading && !s) return <div style={{ padding: 60, textAlign: 'center' }}><Spin size="large" /></div>;
  if (error && !s) return <div style={{ padding: 20 }}><Alert type="error" showIcon message={tx("تعذر تحميل لوحة التحكم")} description={error} action={<Button onClick={() => setKey(k => k + 1)}>{tx("إعادة المحاولة")}</Button>} /></div>;
  if (!s || !summary) return null;

  const c = s.current, p = s.previous, a = s.aging;
  const rate = c.invoiced > 0 ? Math.round((c.collected / c.invoiced) * 1000) / 10 : 0;
  const prevRate = p.invoiced > 0 ? Math.round((p.collected / p.invoiced) * 1000) / 10 : 0;

  const kpis: Kpi[] = [
    { title: tx("المفوتر (المبيعات)"), value: aed(c.invoiced), now: c.invoiced, before: p.invoiced, icon: <FileDoneOutlined />, color: '#a07c1c', bg: '#fdf6e3', to: '/invoices', note: tx("{0} فاتورة", [fmt(c.invoiceCount)]) },
    { title: tx("المحصّل"), value: aed(c.collected), now: c.collected, before: p.collected, icon: <DollarOutlined />, color: '#2e7d32', bg: '#f1f8e9', to: '/payments', note: tx("{0} سند قبض", [fmt(c.receiptCount)]) },
    { title: tx("نسبة التحصيل"), value: `${rate}%`, now: rate, before: prevRate, icon: <PercentageOutlined />, color: '#00695c', bg: '#e0f2f1', to: '/payments', points: true },
    { title: tx("المتأخرات (اليوم)"), value: aed(a.overdue), now: 0, before: 0, noDelta: true, icon: <WarningOutlined />, color: '#c62828', bg: '#ffebee', to: '/overdue', note: tx("{0} عميل · المفتوح {1}", [fmt(a.overdueCustomers), aed(a.total)]) },
    { title: tx("المشتريات"), value: aed(c.purchases), now: c.purchases, before: p.purchases, icon: <ShoppingCartOutlined />, color: '#ad4e00', bg: '#fff7e6', to: '/invoices', inverse: true, note: tx("{0} فاتورة مورد", [fmt(c.billCount)]) },
    { title: tx("استهلاك الغاز"), value: tx("{0} م³", [fmt(c.consumptionM3)]), now: c.consumptionM3, before: p.consumptionM3, icon: <FireOutlined />, color: '#d4380d', bg: '#fff2e8', to: '/reports?r=consumption', note: tx("{0} قراءة", [fmt(c.readings)]) },
    { title: tx("تعبئة الخزانات"), value: tx("{0} لتر", [fmt(c.refillLitres)]), now: c.refillLitres, before: p.refillLitres, icon: <DatabaseOutlined />, color: '#1565c0', bg: '#e3f2fd', to: '/reports?r=refills', note: tx("{0} تعبئة", [fmt(c.refills)]) },
    { title: tx("النقدية والبنوك"), value: s.cash == null ? '—' : aed(s.cash), now: 0, before: 0, noDelta: true, icon: <WalletOutlined />, color: PRIMARY, bg: '#e8f5e9', to: '/accounting', note: tx("الرصيد الدفتري الحالي") },
  ];

  const months: string[] = (s.trend.months as string[]).map(m => dayjs(`${m}-01`).format('MM/YY'));
  const trendChart = {
    series: [
      { name: tx("المفوتر"), type: 'column', data: s.trend.invoiced },
      { name: tx("المحصّل"), type: 'column', data: s.trend.collected },
      { name: tx("المشتريات"), type: 'line', data: s.trend.purchases },
    ],
    options: {
      chart: { toolbar: { show: false }, fontFamily: 'inherit' }, colors: [GOLD, PRIMARY, '#d4380d'], stroke: { width: [0, 0, 3], curve: 'smooth' },
      dataLabels: { enabled: false }, xaxis: { categories: months }, yaxis: { labels: { formatter: (v: number) => fmt(v) } }, legend: { position: 'top' },
      plotOptions: { bar: { borderRadius: 3, columnWidth: '55%' } }, grid: { borderColor: '#f0f0f0' }, tooltip: { shared: true, intersect: false, y: { formatter: (v: number) => aed(v) } },
    },
  };
  const consChart = {
    series: [{ name: tx("الاستهلاك م³"), data: s.trend.consumptionM3 }],
    options: {
      chart: { type: 'area', toolbar: { show: false }, fontFamily: 'inherit' }, colors: ['#d4380d'], stroke: { curve: 'smooth', width: 3 },
      fill: { type: 'gradient', gradient: { opacityFrom: 0.35, opacityTo: 0.05 } }, dataLabels: { enabled: false }, xaxis: { categories: months },
      yaxis: { labels: { formatter: (v: number) => fmt(v) } }, grid: { borderColor: '#f0f0f0' }, tooltip: { y: { formatter: (v: number) => tx("{0} م³", [fmt(v)]) } },
    },
  };
  const agingBuckets = [
    { label: tx("غير مستحقة بعد"), value: Number(a.notDue), color: '#52c41a' }, { label: tx("1–30 يوم"), value: Number(a.d1_30), color: '#faad14' },
    { label: tx("31–60 يوم"), value: Number(a.d31_60), color: '#fa8c16' }, { label: tx("61–90 يوم"), value: Number(a.d61_90), color: '#f5222d' }, { label: tx("أكثر من 90 يوم"), value: Number(a.d90p), color: '#820014' },
  ];
  const agingChart = {
    series: agingBuckets.map(b => b.value),
    options: {
      chart: { type: 'donut', fontFamily: 'inherit' }, labels: agingBuckets.map(b => b.label), colors: agingBuckets.map(b => b.color), legend: { position: 'bottom' },
      dataLabels: { enabled: false }, tooltip: { y: { formatter: (v: number) => aed(v) } },
      plotOptions: { pie: { donut: { size: '68%', labels: { show: true, total: { show: true, label: tx("المستحقات"), formatter: () => fmt(a.total) } } } } },
    },
  };
  const ms: any[] = s.meters.byStatus ?? [];
  const meterChart = {
    series: ms.map(x => x.count),
    options: {
      chart: { type: 'donut', fontFamily: 'inherit' }, labels: ms.map(x => x.label), colors: ms.map(x => meterStatusStyle(x.status).color),
      legend: { position: 'bottom' }, dataLabels: { enabled: false },
      plotOptions: { pie: { donut: { size: '68%', labels: { show: true, total: { show: true, label: tx("العدادات") } } } } },
    },
  };
  const occ = s.occupancy;
  const occPct = occ.units > 0 ? Math.round((occ.occupied / occ.units) * 100) : 0;

  const exportCsv = () => {
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows: unknown[][] = [[tx("التقرير التنفيذي"), `${s.period.from} → ${s.period.to}`, tx("مقارنة"), `${s.period.prevFrom} → ${s.period.prevTo}`], [], [tx("المؤشر"), tx("الفترة الحالية"), tx("الفترة السابقة"), tx("التغير %")]];
    const add = (n: string, k: string) => rows.push([n, c[k], p[k], pctChange(Number(c[k]), Number(p[k]))]);
    add(tx("المفوتر"), 'invoiced'); add(tx("عدد الفواتير"), 'invoiceCount'); add(tx("المحصّل"), 'collected'); add(tx("الإشعارات الدائنة"), 'creditNotes'); add(tx("المشتريات"), 'purchases');
    add(tx("ضريبة المخرجات"), 'outputVat'); add(tx("ضريبة المدخلات"), 'inputVat'); add(tx("استهلاك الغاز م³"), 'consumptionM3'); add(tx("لترات التعبئة"), 'refillLitres'); add(tx("عقود جديدة"), 'newContracts');
    rows.push([], [tx("أعمار الديون"), tx("المبلغ")], ...agingBuckets.map(b => [b.label, b.value]), [tx("الإجمالي"), a.total]);
    rows.push([], [tx("أكبر المدينين"), tx("المستحق"), tx("المتأخر"), tx("أقدم تأخير (يوم)")], ...(s.topDebtors ?? []).map((x: any) => [x.customer, x.amount, x.overdue, x.oldestDays]));
    rows.push([], [tx("أعلى المباني فوترة"), tx("المفوتر"), tx("المستحق")], ...(s.topBuildings ?? []).map((x: any) => [x.building, x.invoiced, x.outstanding]));
    rows.push([], [tx("المؤشر"), tx("الحالة"), tx("القيمة")], ...summary.health.map(h => [h.label, h.level === 'good' ? tx("جيد") : h.level === 'warn' ? tx("يحتاج متابعة") : tx("ضعيف"), h.detail]));
    rows.push([], [tx("الملخص التنفيذي")], ...summary.paragraphs.map(t => [t]), [], [tx("نقاط تحتاج متابعة")], ...summary.actions.map(x => [x.text]));
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob(['﻿' + rows.map(r => r.map(esc).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
    link.download = tx("التقرير-التنفيذي-{0}-{1}.csv", [s.period.from, s.period.to]);
    link.click();
  };

  return (
    <div style={{ padding: 20 }} className="dash">
      <style>{`
        @media print {
          .no-print { display: none !important; }
          .dash { padding: 0 !important; }
          .dash .ant-card { box-shadow: none !important; border: 1px solid #eee !important; break-inside: avoid; }
        }
        .print-only { display: none; }
        @media print { .print-only { display: block; margin-top: 8px; } }
        .kpi-delta { font-size: 11px; font-weight: 600; margin-top: 2px; }
        .sum-p { font-size: 13.5px; line-height: 1.9; color: #333; margin-bottom: 8px; }
        .sum-p b { color: ${PRIMARY}; }
      `}</style>

      {/* header & period */}
      <div style={{ background: `linear-gradient(135deg, ${PRIMARY}, ${DARK})`, borderBottom: `3px solid ${GOLD}`, borderRadius: 14, padding: '14px 20px', marginBottom: 16,
        display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <Title level={4} style={{ color: '#fff', margin: 0 }}>{tx("لوحة التحكم — التقرير التنفيذي")}</Title>
          <div style={{ color: 'rgba(255,255,255,.75)', fontSize: 12.5 }}>
            {tx("الفترة")} {dayjs(s.period.from).format('DD/MM/YYYY')} – {dayjs(s.period.to).format('DD/MM/YYYY')} ({s.period.days} {tx("يوم) · مقارنة بـ")} {dayjs(s.period.prevFrom).format('DD/MM')} – {dayjs(s.period.prevTo).format('DD/MM/YYYY')}
          </div>
        </div>
        <Space wrap className="no-print" style={{ marginInlineStart: 'auto' }}>
          <Segmented value={preset} onChange={v => { const pr = v as Preset; setPreset(pr); if (pr !== 'custom') setRange(presetRange(pr)); }}
            options={[{ value: 'month', label: tx("هذا الشهر") }, { value: 'last_month', label: tx("الشهر السابق") }, { value: 'quarter', label: tx("هذا الربع") }, { value: 'year', label: tx("هذه السنة") }, { value: 'custom', label: tx("مخصص") }]} />
          {preset === 'custom' && <DatePicker.RangePicker value={range} allowClear={false} onChange={r => { if (r?.[0] && r?.[1]) setRange([r[0], r[1]]); }} />}
          <Tooltip title={tx("تحديث")}><Button icon={<ReloadOutlined />} loading={loading} onClick={() => setKey(x => x + 1)} /></Tooltip>
          <Button icon={<PrinterOutlined />} onClick={() => window.print()}>{tx("طباعة / PDF")}</Button>
          <Button icon={<DownloadOutlined />} onClick={exportCsv}>Excel</Button>
        </Space>
      </div>

      {/* executive summary */}
      <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
        <Col xs={24} lg={15}>
          <Card style={CARD} title={<Space><FileSearchOutlined style={{ color: PRIMARY }} /><Text strong>{tx("الملخص التنفيذي")}</Text></Space>}
            extra={<Button size="small" type="link" className="no-print" onClick={() => setShowText(x => !x)}>{showText ? tx("عرض الرسوم") : tx("عرض النص")}</Button>}>
            {showText ? summary.paragraphs.map((t, i) => {
              const [head, ...rest] = t.split(': ');
              return <div key={i} className="sum-p">• <b>{head}:</b> {rest.join(': ')}</div>;
            }) : <SummaryVisuals s={s} />}
            {/* the text version is always printed under the charts */}
            {!showText && <div className="print-only">{summary.paragraphs.map((t, i) => <div key={i} className="sum-p">• {t}</div>)}</div>}
          </Card>
        </Col>
        <Col xs={24} lg={9}>
          <Card style={CARD} title={<Text strong>{tx("مؤشرات الأداء")}</Text>} styles={{ body: { paddingTop: 8 } }}>
            {summary.health.map(h => (
              <div key={h.label} onClick={h.to ? go(h.to) : undefined}
                style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '7px 0', borderBottom: '1px solid #f5f5f5', cursor: h.to ? 'pointer' : undefined }}>
                {HEALTH_ICON[h.level]}<span style={{ flex: 1, fontSize: 13 }}>{h.label}</span><b style={{ fontSize: 13 }}>{h.detail}</b>
              </div>
            ))}
            {summary.actions.length > 0 && (
              <>
                <div style={{ fontWeight: 700, margin: '12px 0 6px', color: '#ad4e00' }}>{tx("نقاط تحتاج متابعة")}</div>
                {summary.actions.slice(0, 7).map((x, i) => (
                  <div key={i} onClick={go(x.to)} style={{ fontSize: 12.5, padding: '3px 0', cursor: 'pointer', color: '#555' }}>{i + 1}. {x.text}</div>
                ))}
              </>
            )}
          </Card>
        </Col>
      </Row>

      {/* KPIs with comparison */}
      <Row gutter={[12, 12]} style={{ marginBottom: 16 }}>
        {kpis.map(k => {
          const ch = pctChange(k.now, k.before);
          const up = ch > 0, good = k.inverse ? !up : up;
          return (
            <Col xs={12} md={8} xl={6} xxl={3} key={k.title}>
              <Card hoverable onClick={go(k.to)} style={CARD} styles={{ body: { padding: 14 } }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                  <span style={{ width: 32, height: 32, borderRadius: 8, background: k.bg, color: k.color, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16 }}>{k.icon}</span>
                  <span style={{ fontSize: 12, color: '#777' }}>{k.title}</span>
                </div>
                <div style={{ fontSize: 19, fontWeight: 800, color: k.color, lineHeight: 1.3 }}>{k.value}</div>
                {!k.noDelta && (
                  <div className="kpi-delta" style={{ color: ch === 0 ? '#999' : good ? '#389e0d' : '#cf1322' }}>
                    {ch === 0 ? tx("— دون تغيير") : <>{up ? <RiseOutlined /> : <FallOutlined />} {k.points ? tx("{0} نقطة", [Math.abs(Math.round((k.now - k.before) * 10) / 10)]) : `${Math.abs(ch)}%`} {tx("عن الفترة السابقة")}</>}
                  </div>
                )}
                {k.note && <div style={{ fontSize: 11, color: '#999' }}>{k.note}</div>}
              </Card>
            </Col>
          );
        })}
      </Row>

      {/* finance */}
      <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
        <Col xs={24} lg={14}>
          <Card style={CARD} title={<Text strong>{tx("المبيعات والتحصيل والمشتريات — آخر 12 شهراً")}</Text>} styles={{ body: { padding: '8px 12px' } }}>
            <ReactApexChart options={trendChart.options as any} series={trendChart.series as any} type="line" height={280} />
          </Card>
        </Col>
        <Col xs={24} md={12} lg={5}>
          <Card style={CARD} title={<Text strong>{tx("أعمار الديون")}</Text>} extra={<Button type="link" size="small" onClick={go('/reports?r=aging')} className="no-print">{tx("التفاصيل")}</Button>} styles={{ body: { padding: 8 } }}>
            {Number(a.total) > 0 ? <ReactApexChart options={agingChart.options as any} series={agingChart.series} type="donut" height={270} /> : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={tx("لا مستحقات مفتوحة")} />}
          </Card>
        </Col>
        <Col xs={24} md={12} lg={5}>
          <Card style={CARD} title={<Text strong>{tx("أكبر المدينين")}</Text>} extra={<Button type="link" size="small" onClick={go('/overdue')} className="no-print">{tx("الكل")}</Button>} styles={{ body: { padding: '4px 12px' } }}>
            {(s.topDebtors ?? []).length === 0 ? <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={tx("لا يوجد")} /> : (s.topDebtors as any[]).map((x, i) => (
              <div key={x.tenantId} style={{ padding: '8px 0', borderBottom: '1px solid #f5f5f5' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 12.5 }}><span>{i + 1}. {x.customer}</span><b>{fmt(x.amount)}</b></div>
                <Progress percent={a.total ? Math.round((x.amount / a.total) * 100) : 0} size="small" showInfo={false} strokeColor={x.overdue > 0 ? '#ff4d4f' : PRIMARY} />
                <div style={{ fontSize: 11, color: '#999' }}>{x.overdue > 0 ? tx("متأخر {0} · {1} يوم", [fmt(x.overdue), x.oldestDays]) : tx("غير متأخر")}</div>
              </div>
            ))}
          </Card>
        </Col>
      </Row>

      {/* consumption, buildings, meters */}
      <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
        <Col xs={24} lg={9}>
          <Card style={CARD} title={<Text strong>{tx("استهلاك الغاز الشهري (م³)")}</Text>} styles={{ body: { padding: '8px 12px' } }}>
            <ReactApexChart options={consChart.options as any} series={consChart.series} type="area" height={240} />
          </Card>
        </Col>
        <Col xs={24} lg={9}>
          <Card style={CARD} title={<Text strong>{tx("أعلى المباني فوترةً في الفترة")}</Text>} styles={{ body: { padding: 0 } }}>
            <Table rowKey="buildingId" size="small" pagination={false} dataSource={s.topBuildings ?? []} locale={{ emptyText: tx("لا توجد فواتير في الفترة") }}
              columns={[
                { title: tx("المبنى"), dataIndex: 'building', render: (v: string, r: any) => <div><b style={{ fontSize: 12.5 }}>{v}</b><div style={{ fontSize: 11, color: '#999' }}>{r.code}</div></div> },
                { title: tx("المفوتر"), dataIndex: 'invoiced', align: 'end', render: (v: number) => fmt(v) },
                { title: tx("المستحق حالياً"), dataIndex: 'outstanding', align: 'end', render: (v: number) => <span style={{ color: v > 0 ? '#cf1322' : '#389e0d' }}>{fmt(v)}</span> },
              ]} />
          </Card>
        </Col>
        <Col xs={24} lg={6}>
          <Card style={CARD} title={<Text strong>{tx("حالة العدادات")}</Text>} extra={<Button type="link" size="small" onClick={go('/reports?r=meters')} className="no-print">{tx("التقرير")}</Button>} styles={{ body: { padding: 8 } }}>
            {ms.length ? <ReactApexChart options={meterChart.options as any} series={meterChart.series} type="donut" height={220} /> : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={tx("لا توجد عدادات")} />}
            <div style={{ fontSize: 12, textAlign: 'center', color: s.meters.calibrationExpired ? '#cf1322' : '#999' }}>{tx("معايرة منتهية:")} {fmt(s.meters.calibrationExpired)} {tx("· بدون تاريخ معايرة:")} {fmt(s.meters.noCalibration)}</div>
          </Card>
        </Col>
      </Row>

      {/* occupancy / tanks / refill pipeline / data quality */}
      <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
        <Col xs={24} md={12} lg={5}>
          <Card style={CARD} title={<Space><HomeOutlined /><Text strong>{tx("الإشغال")}</Text></Space>} onClick={go('/apartments')} hoverable>
            <div style={{ textAlign: 'center' }}><Progress type="dashboard" percent={occPct} strokeColor={PRIMARY} size={130} /></div>
            <div style={{ display: 'flex', justifyContent: 'space-around', fontSize: 12.5 }}>
              <span>{tx("مشغولة")} <b>{fmt(occ.occupied)}</b></span><span>{tx("شاغرة")} <b>{fmt(occ.vacant)}</b></span><span>{tx("بلا عداد")} <b>{fmt(occ.withoutMeter)}</b></span>
            </div>
          </Card>
        </Col>
        <Col xs={24} md={12} lg={6}>
          <Card style={CARD} title={<Space><FireOutlined style={{ color: '#fa8c16' }} /><Text strong>{tx("أدنى مستويات الخزانات")}</Text></Space>} styles={{ body: { paddingTop: 8 } }}>
            {(s.operations.lowestTanks ?? []).length === 0 ? <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={tx("لا توجد خزانات")} /> : (s.operations.lowestTanks as any[]).map(t => (
              <div key={t.id} style={{ marginBottom: 8, cursor: 'pointer' }} onClick={go('/buildings')}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}><span>{t.building} · {t.tankNo}</span><b style={{ color: t.low ? '#cf1322' : '#555' }}>{t.levelPct}%</b></div>
                <Progress percent={Number(t.levelPct)} size="small" showInfo={false} strokeColor={t.levelPct < 25 ? '#ff4d4f' : t.levelPct < 50 ? '#fa8c16' : '#52c41a'} />
              </div>
            ))}
          </Card>
        </Col>
        <Col xs={24} md={12} lg={6}>
          <Card style={CARD} title={<Space><DatabaseOutlined /><Text strong>{tx("طلبات التعبئة الجارية حسب المرحلة")}</Text></Space>}>
            {(s.operations.refillPipeline ?? []).length === 0 ? <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={tx("لا توجد طلبات جارية")} /> : (s.operations.refillPipeline as any[]).map(x => (
              <div key={x.stage ?? 'none'} style={{ display: 'flex', justifyContent: 'space-between', padding: '5px 0', borderBottom: '1px solid #f5f5f5', fontSize: 12.5 }}>
                <span>{x.label ?? '—'}</span><Tag color="orange" style={{ margin: 0 }}>{x.count}</Tag>
              </div>
            ))}
            <div style={{ marginTop: 8, fontSize: 12, color: '#777' }}>
              {tx("طلبات خدمة مفتوحة:")} <b>{fmt(s.operations.openServiceRequests)}</b> {tx("· أقدم من أسبوع:")} <b style={{ color: s.operations.staleServiceRequests ? '#cf1322' : undefined }}>{fmt(s.operations.staleServiceRequests)}</b>
            </div>
          </Card>
        </Col>
        <Col xs={24} md={12} lg={7}>
          <Card style={CARD} title={<Space><ToolOutlined /><Text strong>{tx("جودة البيانات والترحيل")}</Text></Space>}>
            {[
              { l: tx("فواتير بلا قيد محاسبي"), v: s.dataQuality.invoicesWithoutJournal, to: '/accounting' },
              { l: tx("فواتير موردين بلا قيد"), v: s.dataQuality.billsWithoutJournal, to: '/accounting' },
              { l: tx("وحدات مشغولة بلا عداد"), v: s.dataQuality.occupiedUnitsWithoutMeter, to: '/apartments' },
              { l: tx("عقود نشطة بلا قراءة منذ 45 يوماً"), v: s.dataQuality.activeContractsNoReading45, to: '/meters' },
            ].map(x => (
              <div key={x.l} onClick={go(x.to)} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '7px 0', borderBottom: '1px solid #f5f5f5', cursor: 'pointer', fontSize: 12.5 }}>
                <span>{x.v ? HEALTH_ICON.bad : HEALTH_ICON.good} {x.l}</span><b style={{ color: x.v ? '#cf1322' : '#389e0d' }}>{fmt(x.v)}</b>
              </div>
            ))}
          </Card>
        </Col>
      </Row>

      {/* recent activity & alerts */}
      <Row gutter={[16, 16]}>
        <Col xs={24} lg={9}>
          <Card style={CARD} title={<Text strong>{tx("أحدث الفواتير")}</Text>} extra={<Button type="link" size="small" onClick={go('/invoices')} className="no-print">{tx("عرض الكل")}</Button>} styles={{ body: { padding: 0 } }}>
            <Table rowKey="id" dataSource={d?.recentInvoices ?? []} pagination={false} size="small" locale={{ emptyText: tx("لا توجد فواتير") }}
              columns={[
                { title: tx("الفاتورة"), dataIndex: 'no', render: (v: string, r: any) => <div><Text style={{ color: PRIMARY, fontWeight: 600, fontSize: 12 }}>{v}</Text><div style={{ fontSize: 11, color: '#888' }}>{r.customer}</div></div> },
                { title: tx("المبنى"), dataIndex: 'building', ellipsis: true },
                { title: tx("المبلغ"), dataIndex: 'amount', align: 'end', render: (v: number) => <Text strong>{fmt(v)}</Text> },
                { title: tx("الحالة"), dataIndex: 'status', render: (v: string) => <Tag color={INV_STATUS[v]?.color}>{INV_STATUS[v]?.label ?? v}</Tag> },
              ]} />
          </Card>
        </Col>
        <Col xs={24} lg={7}>
          <Card style={CARD} title={<Text strong>{tx("طلبات الخدمة المفتوحة")}</Text>} extra={<Button type="link" size="small" onClick={go('/service-requests')} className="no-print">{tx("عرض الكل")}</Button>} styles={{ body: { padding: 0 } }}>
            <Table rowKey="id" dataSource={d?.serviceRequests ?? []} pagination={false} size="small" locale={{ emptyText: tx("لا توجد طلبات مفتوحة") }}
              columns={[
                { title: tx("الطلب"), dataIndex: 'type', ellipsis: true, render: (v: string, r: any) => <div><Text style={{ fontSize: 12 }}>{v}</Text><div style={{ fontSize: 11, color: '#888' }}>{r.location}</div></div> },
                { title: tx("الأولوية"), dataIndex: 'priority', width: 80, render: (v: string) => <Tag color={PRIORITY[v]?.color} style={{ fontSize: 10 }}>{PRIORITY[v]?.label ?? v}</Tag> },
                { title: tx("الحالة"), dataIndex: 'status', width: 90, render: (v: string) => <Tag color={SR_STATUS[v]?.color} style={{ fontSize: 10 }}>{SR_STATUS[v]?.label ?? v}</Tag> },
              ]} />
          </Card>
        </Col>
        <Col xs={24} lg={8}>
          <Card style={CARD} title={<Space><BellOutlined style={{ color: '#ff4d4f' }} /><Text strong style={{ color: '#ff4d4f' }}>{tx("التنبيهات خلال 30 يوماً (")}{fmt(s.alerts.total)})</Text></Space>}
            extra={<Space size={6}>{Object.entries(s.alerts.bySeverity ?? {}).map(([k, v]) => (
              <Tooltip key={k} title={SEVERITY_LABEL[k] ?? k}><Badge color={SEVERITY_COLOR[k]} text={<span style={{ fontSize: 11 }}>{String(v)}</span>} /></Tooltip>))}</Space>}>
            {(s.alerts.top ?? []).length === 0 ? <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={tx("لا توجد تنبيهات")} /> : (
              <List dataSource={s.alerts.top} renderItem={(item: any) => (
                <List.Item style={{ padding: '7px 0', cursor: 'pointer' }} onClick={go(ALERT_LINK[item.type] ?? '/')}>
                  <Space align="start">
                    <Badge color={SEVERITY_COLOR[item.severity] ?? '#1677ff'} />
                    <div>
                      <Text style={{ fontSize: 12.5 }}>{currentLang() === 'en' ? item.messageEn ?? item.messageAr : item.messageAr ?? item.messageEn}</Text>
                      <div style={{ fontSize: 11, color: '#999' }}>{item.buildingName ?? ''}{item.daysLeft != null ? ` · ${item.daysLeft < 0 ? tx("منذ {0} يوم", [-item.daysLeft]) : tx("خلال {0} يوم", [item.daysLeft])}` : ''}</div>
                    </div>
                  </Space>
                </List.Item>
              )} />
            )}
          </Card>
        </Col>
      </Row>
      <div style={{ textAlign: 'center', fontSize: 11, color: '#aaa', marginTop: 12 }}>
        <TeamOutlined /> {fmt(d?.kpis?.activeCustomers)} {tx("عميل نشط ·")} <BankOutlined /> {fmt(d?.kpis?.buildings)} {tx("مبنى ·")} <DashboardOutlined /> {fmt(s.meters.total)} {tx("عداد · آخر تحديث")} {dayjs(s.generatedAt).format('YYYY-MM-DD HH:mm')}
      </div>
    </div>
  );
};

export default Dashboard;
