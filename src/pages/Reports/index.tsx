import React, { useEffect, useMemo, useState } from 'react';
import { Card, Row, Col, Select, DatePicker, Button, Table, Typography, Space, Segmented, Empty, Statistic, message, Tag, Spin } from 'antd';
import {
  BarChartOutlined, FireOutlined, DollarOutlined, WarningOutlined, HomeOutlined, DatabaseOutlined, ShopOutlined, PercentageOutlined,
  DownloadOutlined, PrinterOutlined, ReloadOutlined, DashboardOutlined, InboxOutlined,
} from '@ant-design/icons';
import ReactApexChart from 'react-apexcharts';
import dayjs, { type Dayjs } from 'dayjs';
import { useSearchParams } from 'react-router-dom';
import { api, errorMessage, type Paged } from '../../api/client';
import { useGlobalFilters } from '../../context/GlobalFilters';
import { MeterStatusTag, CalibrationTag, CALIBRATION_STATE, meterStatusStyle } from '../Meters/meterStatus';
import { tx } from '../../utils/tx';

const { Text } = Typography;
const PRIMARY = '#1a5c2a';
const GOLD = '#c9a84c';
const n0 = (v?: number) => Number(v ?? 0).toLocaleString(undefined, { maximumFractionDigits: 0 });
const n2 = (v?: number) => Number(v ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

type ReportKey = 'consumption' | 'collections' | 'aging' | 'occupancy' | 'meters' | 'meter-stock' | 'refills' | 'vendor-balances' | 'vat';
interface Col { key: string; title: string; money?: boolean; num?: boolean; render?: (r: any) => React.ReactNode; csv?: (r: any) => string | number }

const REPORTS: { key: ReportKey; title: string; icon: React.ReactNode; desc: string; dates?: boolean; building?: boolean; groups?: { value: string; label: string }[] }[] = [
  { key: 'consumption', title: tx("استهلاك الغاز"), icon: <FireOutlined />, desc: tx("استهلاك عدادات المستأجرين (م³)"), dates: true, building: true,
    groups: [{ value: 'building', label: tx("حسب المبنى") }, { value: 'month', label: tx("حسب الشهر") }, { value: 'unit', label: tx("حسب الوحدة") }] },
  { key: 'collections', title: tx("التحصيل"), icon: <DollarOutlined />, desc: tx("المدفوعات المستلمة من العملاء"), dates: true,
    groups: [{ value: 'month', label: tx("حسب الشهر") }, { value: 'method', label: tx("حسب طريقة الدفع") }, { value: 'building', label: tx("حسب المبنى") }] },
  { key: 'aging', title: tx("أعمار الديون"), icon: <WarningOutlined />, desc: tx("المستحقات حسب أيام التأخير لكل عميل"), building: true },
  { key: 'occupancy', title: tx("الإشغال"), icon: <HomeOutlined />, desc: tx("الوحدات المشغولة والشاغرة لكل مبنى") },
  { key: 'meters', title: tx("حالة العدادات"), icon: <DashboardOutlined />, desc: tx("العدادات حسب الحالة (سليم، عطل، تالف…) وصلاحية المعايرة لكل مبنى"), building: true,
    groups: [{ value: 'building', label: tx("حسب المبنى") }, { value: 'list', label: tx("قائمة العدادات") }, { value: 'attention', label: tx("تحتاج متابعة") }] },
  { key: 'meter-stock', title: tx("مخزون العدادات"), icon: <InboxOutlined />, desc: tx("قيمة العدادات في المخزون والمركّبة حسب الموديل، ومطابقتها مع حساب المخزون") },
  { key: 'refills', title: tx("تعبئة الخزانات"), icon: <DatabaseOutlined />, desc: tx("الكميات المسلّمة وتكلفة الشراء لكل مبنى"), dates: true },
  { key: 'vendor-balances', title: tx("أرصدة الموردين"), icon: <ShopOutlined />, desc: tx("المفوتر والمدفوع والمستحق لكل مورد") },
  { key: 'vat', title: tx("ضريبة القيمة المضافة"), icon: <PercentageOutlined />, desc: tx("ضريبة المخرجات مقابل المدخلات للفترة"), dates: true },
];

const METHOD: Record<string, string> = { cash: tx("نقداً"), bank_transfer: tx("تحويل بنكي"), cheque: tx("شيك"), online: tx("إلكتروني"), card: tx("بطاقة") };

/** rows, columns, totals and chart for each report */
function shape(key: ReportKey, groupBy: string, data: any): { rows: any[]; cols: Col[]; totals?: { label: string; value: number; money?: boolean; color?: string }[]; chart?: { labels: string[]; series: { name: string; data: number[] }[]; type: 'bar' | 'area' | 'donut' } } {
  if (!data) return { rows: [], cols: [] };
  switch (key) {
    case 'consumption': {
      const rows = data.rows ?? [];
      const cols: Col[] = groupBy === 'month'
        ? [{ key: 'month', title: tx("الشهر") }, { key: 'readings', title: tx("عدد القراءات"), num: true }, { key: 'm3', title: tx("الاستهلاك م³"), num: true }]
        : groupBy === 'unit'
          ? [{ key: 'code', title: tx("المبنى") }, { key: 'unitNo', title: tx("الوحدة") }, { key: 'readings', title: tx("عدد القراءات"), num: true }, { key: 'm3', title: tx("الاستهلاك م³"), num: true, render: r => n2(r.m3 ?? r.M3), csv: r => r.m3 ?? r.M3 }]
          : [{ key: 'code', title: tx("الرمز") }, { key: 'building', title: tx("المبنى") }, { key: 'readings', title: tx("عدد القراءات"), num: true }, { key: 'm3', title: tx("الاستهلاك م³"), num: true }];
      const lbl = (r: any) => (groupBy === 'month' ? r.month : groupBy === 'unit' ? `${r.code} / ${r.unitNo}` : r.code ?? r.building);
      return { rows, cols, totals: [{ label: tx("إجمالي الاستهلاك م³"), value: data.total }, { label: tx("عدد البنود"), value: rows.length }],
        chart: { labels: rows.slice(0, 20).map(lbl), series: [{ name: tx("م³"), data: rows.slice(0, 20).map((r: any) => Number(r.m3 ?? r.M3 ?? 0)) }], type: groupBy === 'month' ? 'area' : 'bar' } };
    }
    case 'collections': {
      const rows = data.rows ?? [];
      const cols: Col[] = groupBy === 'method'
        ? [{ key: 'label', title: tx("طريقة الدفع"), render: r => r.label ?? METHOD[r.method] ?? r.method, csv: r => r.label ?? METHOD[r.method] ?? r.method }, { key: 'count', title: tx("عدد السندات"), num: true }, { key: 'amount', title: tx("المبلغ"), money: true }]
        : groupBy === 'building'
          ? [{ key: 'code', title: tx("الرمز") }, { key: 'building', title: tx("المبنى") }, { key: 'amount', title: tx("المبلغ المحصّل"), money: true }]
          : [{ key: 'month', title: tx("الشهر") }, { key: 'count', title: tx("عدد السندات"), num: true }, { key: 'amount', title: tx("المبلغ"), money: true }];
      const lbl = (r: any) => (groupBy === 'method' ? r.label ?? METHOD[r.method] ?? r.method : groupBy === 'building' ? r.code ?? r.building : r.month);
      return { rows, cols, totals: [{ label: tx("إجمالي المحصّل"), value: data.total, money: true, color: '#52c41a' }],
        chart: { labels: rows.map(lbl), series: [{ name: tx("المحصّل"), data: rows.map((r: any) => Number(r.amount ?? 0)) }], type: groupBy === 'method' ? 'donut' : groupBy === 'month' ? 'area' : 'bar' } };
    }
    case 'aging': {
      const rows = data.rows ?? [];
      const t = data.totals ?? {};
      return {
        rows,
        cols: [{ key: 'tenant', title: tx("العميل") }, { key: 'phone', title: tx("الهاتف") }, { key: 'current', title: tx("غير مستحق بعد"), money: true }, { key: 'd30', title: tx("1-30 يوم"), money: true },
          { key: 'd60', title: tx("31-60 يوم"), money: true }, { key: 'd90', title: tx("61-90 يوم"), money: true }, { key: 'over90', title: tx("أكثر من 90"), money: true }, { key: 'total', title: tx("إجمالي الفواتير"), money: true },
          { key: 'credit', title: tx("رصيد دائن غير مخصص"), money: true, render: r => (Number(r.credit ?? 0) ? <span style={{ color: '#389e0d' }}>({n2(r.credit)})</span> : '—'), csv: r => -Number(r.credit ?? 0) },
          { key: 'net', title: tx("الصافي المستحق"), money: true, render: r => <b style={{ color: Number(r.net) < 0 ? '#389e0d' : undefined }}>{n2(r.net)}</b>, csv: r => r.net }],
        totals: [{ label: tx("إجمالي الفواتير المستحقة"), value: t.total, money: true, color: '#d4380d' }, { label: tx("1-30 يوم"), value: t.d30, money: true }, { label: tx("31-60 يوم"), value: t.d60, money: true },
          { label: tx("61-90 يوم"), value: t.d90, money: true }, { label: tx("أكثر من 90 يوم"), value: t.over90, money: true, color: '#ff4d4f' },
          { label: tx("دفعات / إشعارات دائنة غير مخصصة"), value: t.credit, money: true, color: '#389e0d' }, { label: tx("الصافي (= حساب العملاء)"), value: t.net, money: true, color: PRIMARY }],
        chart: { labels: [tx("غير مستحق"), '1-30', '31-60', '61-90', '+90'], series: [{ name: tx("المبلغ"), data: [t.current, t.d30, t.d60, t.d90, t.over90].map(Number) }], type: 'bar' },
      };
    }
    case 'occupancy': {
      const rows = Array.isArray(data) ? data : [];
      const units = rows.reduce((s: number, r: any) => s + r.units, 0), occ = rows.reduce((s: number, r: any) => s + r.occupied, 0);
      return {
        rows,
        cols: [{ key: 'code', title: tx("الرمز") }, { key: 'building', title: tx("المبنى") }, { key: 'branch', title: tx("الفرع") }, { key: 'units', title: tx("الوحدات"), num: true },
          { key: 'occupied', title: tx("مشغولة"), num: true }, { key: 'vacant', title: tx("شاغرة"), num: true }, { key: 'rate', title: tx("نسبة الإشغال %"), render: r => <Tag color={r.rate >= 80 ? 'success' : r.rate >= 50 ? 'gold' : 'error'}>{r.rate}%</Tag>, csv: r => r.rate }],
        totals: [{ label: tx("إجمالي الوحدات"), value: units }, { label: tx("مشغولة"), value: occ, color: '#52c41a' }, { label: tx("شاغرة"), value: units - occ, color: '#ff4d4f' },
          { label: tx("نسبة الإشغال %"), value: units ? Math.round(occ * 1000 / units) / 10 : 0 }],
        chart: { labels: rows.map((r: any) => r.code), series: [{ name: tx("مشغولة"), data: rows.map((r: any) => r.occupied) }, { name: tx("شاغرة"), data: rows.map((r: any) => r.vacant) }], type: 'bar' },
      };
    }
    case 'meters': {
      const st: any[] = (data.statuses ?? []).filter((x: any) => x.count > 0);
      const t = data.totals ?? {};
      const totals = [{ label: tx("إجمالي العدادات"), value: t.total }, { label: tx("مركّبة"), value: t.installed }, { label: tx("في المخزون"), value: t.inStock },
        ...st.map(x => ({ label: x.label, value: x.count, color: meterStatusStyle(x.status).color })),
        { label: CALIBRATION_STATE.valid.label, value: t.calibrationValid, color: '#52c41a' }, { label: CALIBRATION_STATE.due_soon.label, value: t.calibrationDueSoon, color: '#d48806' },
        { label: CALIBRATION_STATE.expired.label, value: t.calibrationExpired, color: '#cf1322' }];
      const chart = { labels: st.map(x => x.label), series: [{ name: tx("العدادات"), data: st.map(x => x.count) }], type: 'donut' as const };
      if (groupBy === 'building') {
        const rows = data.byBuilding ?? [];
        const cols: Col[] = [{ key: 'code', title: tx("الرمز") }, { key: 'building', title: tx("المبنى") }, { key: 'total', title: tx("العدادات"), num: true },
          ...st.map(x => ({ key: `s_${x.status}`, title: x.label, num: true, render: (r: any) => r.counts?.[x.status] ?? 0, csv: (r: any) => r.counts?.[x.status] ?? 0 })),
          { key: 'calibrationDueSoon', title: tx("معايرة قريبة"), num: true }, { key: 'calibrationExpired', title: tx("معايرة منتهية"), num: true }];
        return { rows, cols, totals, chart };
      }
      const all: any[] = data.rows ?? [];
      const rows = groupBy === 'attention'
        ? all.filter(r => ['fault', 'damaged', 'maintenance', 'disconnected', 'lost'].includes(r.status) || (r.status !== 'retired' && r.status !== 'lost' && (r.calibrationState === 'expired' || r.calibrationState === 'due_soon')))
        : all;
      const cols: Col[] = [{ key: 'meterNo', title: tx("رقم العداد") }, { key: 'serial', title: tx("التسلسلي") }, { key: 'buildingCode', title: tx("المبنى"), render: r => r.building ? `${r.buildingCode ?? ''} — ${r.building}` : tx("في المخزون"), csv: r => r.building ?? 'in stock' },
        { key: 'unit', title: tx("الوحدة"), render: r => r.unit ?? '—', csv: r => r.unit ?? '' },
        { key: 'status', title: tx("الحالة"), render: r => <MeterStatusTag status={r.status} label={r.statusLabel} />, csv: r => r.statusLabel },
        { key: 'calibrationDate', title: tx("تاريخ المعايرة"), render: r => r.calibrationDate ?? '—', csv: r => r.calibrationDate ?? '' },
        { key: 'calibrationState', title: tx("صلاحية المعايرة"), render: r => <CalibrationTag state={r.calibrationState} expiry={r.calibrationExpiry} />, csv: r => CALIBRATION_STATE[r.calibrationState]?.label ?? '' },
        { key: 'calibrationExpiry', title: tx("تنتهي في"), render: r => r.calibrationExpiry ?? '—', csv: r => r.calibrationExpiry ?? '' },
        { key: 'lastRead', title: tx("آخر قراءة"), render: r => (r.lastRead ? dayjs(r.lastRead).format('YYYY-MM-DD') : '—'), csv: r => (r.lastRead ? dayjs(r.lastRead).format('YYYY-MM-DD') : '') }];
      return { rows, cols, totals, chart };
    }
    case 'refills': {
      const rows = data.rows ?? [];
      const t = data.totals ?? {};
      return {
        rows,
        cols: [{ key: 'code', title: tx("الرمز") }, { key: 'building', title: tx("المبنى") }, { key: 'refills', title: tx("عدد التعبئات"), num: true }, { key: 'litres', title: tx("اللترات المسلّمة"), num: true }, { key: 'cost', title: tx("تكلفة الشراء"), money: true }],
        totals: [{ label: tx("عدد التعبئات"), value: t.refills }, { label: tx("اللترات المسلّمة"), value: t.litres }, { label: tx("تكلفة الشراء"), value: t.cost, money: true }],
        chart: { labels: rows.map((r: any) => r.code), series: [{ name: tx("لتر"), data: rows.map((r: any) => Number(r.litres)) }], type: 'bar' },
      };
    }
    case 'vendor-balances': {
      const rows = Array.isArray(data) ? data : [];
      const sum = (f: string) => rows.reduce((s: number, r: any) => s + Number(r[f] ?? 0), 0);
      return {
        rows,
        cols: [{ key: 'vendor', title: tx("المورد") }, { key: 'billed', title: tx("المفوتر"), money: true }, { key: 'paid', title: tx("المدفوع"), money: true },
          { key: 'advance', title: tx("دفعات مقدمة غير مخصصة"), money: true, render: r => (Number(r.advance ?? 0) ? <span style={{ color: '#389e0d' }}>({n2(r.advance)})</span> : '—'), csv: r => -Number(r.advance ?? 0) },
          { key: 'outstanding', title: tx("الصافي المستحق"), money: true }],
        totals: [{ label: tx("المفوتر"), value: sum('billed'), money: true }, { label: tx("المدفوع"), value: sum('paid'), money: true, color: '#52c41a' },
          { label: tx("دفعات مقدمة"), value: sum('advance'), money: true, color: '#389e0d' }, { label: tx("الصافي المستحق (= حساب الموردين)"), value: sum('outstanding'), money: true, color: '#d4380d' }],
        chart: { labels: rows.slice(0, 15).map((r: any) => r.vendor), series: [{ name: tx("المستحق"), data: rows.slice(0, 15).map((r: any) => Number(r.outstanding)) }], type: 'bar' },
      };
    }
    case 'meter-stock': {
      const rows = data.byModel ?? [];
      const loc = (l: string) => (data.byLocation ?? []).find((x: any) => x.location === l) ?? { count: 0, value: 0 };
      const lg = data.ledger ?? {};
      return {
        rows,
        cols: [{ key: 'brand', title: tx("الشركة المصنعة"), render: r => r.brand ?? '—', csv: r => r.brand ?? '' }, { key: 'model', title: tx("الموديل"), render: r => r.model ?? '—', csv: r => r.model ?? '' },
          { key: 'total', title: tx("العدادات"), num: true }, { key: 'inStock', title: tx("في المخزون"), num: true }, { key: 'installed', title: tx("مركّبة"), num: true },
          { key: 'stockValue', title: tx("قيمة المخزون"), money: true }, { key: 'installedValue', title: tx("قيمة المركّبة"), money: true }],
        totals: [
          { label: tx("في المخزون ({0})", [loc('stock').count]), value: loc('stock').value, money: true },
          { label: tx("مركّبة ({0})", [loc('installed').count]), value: loc('installed').value, money: true, color: '#1677ff' },
          { label: tx("مشطوبة ({0})", [loc('written_off').count]), value: loc('written_off').value, money: true, color: '#8c8c8c' },
          { label: tx("عدادات بدون تكلفة (تُسجَّل من الأرصدة الافتتاحية)"), value: loc('untracked').count, color: '#8c8c8c' },
          { label: tx("مشتراة ولم تُسجَّل بعد"), value: lg.boughtNotRegistered, money: true, color: GOLD },
          { label: tx("رصيد حساب المخزون"), value: lg.stockAccountBalance, money: true },
          { label: Number(lg.difference ?? 0) === 0 ? tx("الفرق مع الدفاتر ✓") : tx("الفرق مع الدفاتر"), value: lg.difference, money: true, color: Number(lg.difference ?? 0) === 0 ? '#389e0d' : '#ff4d4f' },
        ],
        chart: { labels: [tx("في المخزون"), tx("مركّبة"), tx("مشطوبة")], series: [{ name: tx("القيمة"), data: [loc('stock').value, loc('installed').value, loc('written_off').value].map(Number) }], type: 'donut' },
      };
    }
    case 'vat': {
      const rows = [
        { item: tx("المبيعات (فواتير العملاء)"), net: data.sales?.net, vat: data.sales?.vat },
        { item: tx("المشتريات (فواتير الموردين)"), net: data.purchases?.net, vat: data.purchases?.vat },
        { item: tx("صافي الضريبة المستحقة"), net: null, vat: data.payable },
      ];
      return {
        rows,
        cols: [{ key: 'item', title: tx("البند") }, { key: 'net', title: tx("المبلغ قبل الضريبة"), money: true }, { key: 'vat', title: tx("الضريبة"), money: true }],
        totals: [{ label: tx("ضريبة المخرجات"), value: data.sales?.vat, money: true }, { label: tx("ضريبة المدخلات"), value: data.purchases?.vat, money: true },
          { label: data.payable >= 0 ? tx("ضريبة مستحقة الدفع") : tx("ضريبة مستردة"), value: Math.abs(data.payable ?? 0), money: true, color: data.payable >= 0 ? '#d4380d' : '#52c41a' }],
      };
    }
  }
}

function toCsv(cols: Col[], rows: any[]) {
  const esc = (v: unknown) => { const s = v == null ? '' : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const lines = [cols.map(c => esc(c.title)).join(',')];
  rows.forEach(r => lines.push(cols.map(c => esc(c.csv ? c.csv(r) : r[c.key] ?? r[c.key.charAt(0).toUpperCase() + c.key.slice(1)])).join(',')));
  return '﻿' + lines.join('\r\n'); // BOM so Excel opens Arabic correctly
}

const ReportsPage: React.FC = () => {
  const [params, setParams] = useSearchParams();
  const { branchId } = useGlobalFilters();
  const initial = (params.get('r') as ReportKey) || 'consumption';
  const [report, setReport] = useState<ReportKey>(REPORTS.some(r => r.key === initial) ? initial : 'consumption');
  const [range, setRange] = useState<[Dayjs, Dayjs]>([dayjs().startOf('year'), dayjs()]);
  const [groupBy, setGroupBy] = useState<string>('building');
  const [buildingId, setBuildingId] = useState<number | undefined>();
  const [buildings, setBuildings] = useState<{ id: number; code: string; name?: string }[]>([]);
  // result tagged with its report: right after switching, the old report's data must never be shaped by the new report
  const [res, setRes] = useState<{ report: ReportKey; data: any } | null>(null);
  const data = res && res.report === report ? res.data : null;
  const [loading, setLoading] = useState(false);
  const [key, setKey] = useState(0);
  const def = REPORTS.find(r => r.key === report)!;

  useEffect(() => {
    api<Paged<any>>('/buildings', { query: { pageSize: 0 } }).then(r => setBuildings(r.items.map((b: any) => ({ id: b.id, code: b.code ?? b.no, name: b.name })))).catch(() => setBuildings([]));
  }, []);
  useEffect(() => { setGroupBy(def.groups?.[0].value ?? ''); setRes(null); setParams({ r: report }, { replace: true }); }, [report]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (def.groups && !def.groups.some(g => g.value === groupBy)) return;
    setLoading(true);
    const query: Record<string, any> = { branchId };
    if (def.dates) { query.from = range[0].format('YYYY-MM-DD'); query.to = range[1].format('YYYY-MM-DD'); }
    if (def.groups) query.groupBy = groupBy;
    if (def.building && buildingId) query.buildingId = buildingId;
    api<any>(`/reports/${report}`, { query })
      .then(d => setRes({ report, data: d }))
      .catch(e => { setRes(null); message.error(errorMessage(e)); })
      .finally(() => setLoading(false));
  }, [report, groupBy, range, buildingId, branchId, key]); // eslint-disable-line react-hooks/exhaustive-deps

  const s = useMemo(() => shape(report, groupBy, data), [report, groupBy, data]);

  const exportCsv = () => {
    if (!s.rows.length) { message.info(tx("لا توجد بيانات للتصدير")); return; }
    const blob = new Blob([toCsv(s.cols, s.rows)], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${def.title}${def.dates ? ` ${range[0].format('YYYY-MM-DD')}_${range[1].format('YYYY-MM-DD')}` : ''}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30_000);
  };

  const columns = s.cols.map(c => ({
    title: c.title, key: c.key, align: (c.money || c.num ? 'end' : 'start') as any,
    sorter: c.money || c.num ? (a: any, b: any) => Number(a[c.key] ?? 0) - Number(b[c.key] ?? 0) : undefined,
    render: (_: any, r: any) => c.render ? c.render(r) : c.money ? (r[c.key] == null ? '—' : n2(r[c.key])) : c.num ? n0(r[c.key] ?? r[c.key.charAt(0).toUpperCase() + c.key.slice(1)]) : (r[c.key] ?? r[c.key.charAt(0).toUpperCase() + c.key.slice(1)] ?? '—'),
  }));

  const chart = s.chart && s.chart.labels.length > 0 && (
    s.chart.type === 'donut'
      ? <ReactApexChart type="donut" height={280} series={s.chart.series[0].data} options={{ labels: s.chart.labels, colors: [PRIMARY, GOLD, '#1677ff', '#fa8c16', '#722ed1'], legend: { position: 'bottom' }, chart: { fontFamily: 'inherit' } }} />
      : <ReactApexChart type={s.chart.type} height={280} series={s.chart.series}
          options={{ chart: { toolbar: { show: false }, fontFamily: 'inherit', stacked: report === 'occupancy' }, colors: [PRIMARY, '#ff4d4f', GOLD], dataLabels: { enabled: false },
            xaxis: { categories: s.chart.labels }, yaxis: { labels: { formatter: (v: number) => n0(v) } }, plotOptions: { bar: { borderRadius: 4, columnWidth: '55%' } },
            stroke: { curve: 'smooth', width: s.chart.type === 'area' ? 3 : 0 }, legend: { position: 'top' }, grid: { borderColor: '#f0f0f0' } }} />
  );

  return (
    <div style={{ padding: 20 }} className="reports-page">
      <style>{`@media print { .reports-no-print { display: none !important; } .reports-page { padding: 0 !important; } }`}</style>
      <div className="reports-no-print" style={{ background: `linear-gradient(135deg, ${PRIMARY} 0%, #0b2e18 100%)`, borderBottom: `3px solid ${GOLD}`, borderRadius: 14, padding: '16px 20px', marginBottom: 14, display: 'flex', alignItems: 'center', gap: 14 }}>
        <span style={{ width: 46, height: 46, borderRadius: 12, background: 'rgba(201,168,76,.18)', color: GOLD, fontSize: 22, display: 'flex', alignItems: 'center', justifyContent: 'center' }}><BarChartOutlined /></span>
        <div>
          <div style={{ color: '#fff', fontWeight: 700, fontSize: 18 }}>{tx("التقارير")}</div>
          <div style={{ color: 'rgba(255,255,255,.7)', fontSize: 12.5 }}>{tx("تقارير الاستهلاك والتحصيل والمستحقات والإشغال والتعبئة والضريبة")}</div>
        </div>
      </div>

      <Row gutter={[12, 12]} className="reports-no-print" style={{ marginBottom: 14 }}>
        {REPORTS.map(r => (
          <Col key={r.key} style={{ flex: '1 1 150px', maxWidth: 'none' }}>
            <Card size="small" hoverable onClick={() => setReport(r.key)}
              style={{ borderRadius: 10, height: '100%', border: report === r.key ? `2px solid ${PRIMARY}` : '1px solid #f0f0f0', background: report === r.key ? '#f0f7f2' : '#fff' }}>
              <div style={{ fontSize: 20, color: report === r.key ? PRIMARY : '#999' }}>{r.icon}</div>
              <Text strong style={{ fontSize: 13, color: report === r.key ? PRIMARY : undefined }}>{r.title}</Text>
              <div style={{ fontSize: 11, color: '#999' }}>{r.desc}</div>
            </Card>
          </Col>
        ))}
      </Row>

      <Card bordered={false} style={{ borderRadius: 12, marginBottom: 14 }} className="reports-no-print">
        <Space wrap>
          {def.dates && <DatePicker.RangePicker allowClear={false} value={range} onChange={v => v && v[0] && v[1] && setRange([v[0], v[1]])} />}
          {def.groups && <Segmented value={groupBy} onChange={v => setGroupBy(String(v))} options={def.groups} />}
          {def.building && (
            <Select allowClear showSearch optionFilterProp="label" placeholder={tx("كل المباني")} style={{ width: 220 }} value={buildingId} onChange={setBuildingId}
              options={buildings.map(b => ({ value: b.id, label: `${b.code} — ${b.name ?? ''}` }))} />
          )}
          <Button icon={<ReloadOutlined />} onClick={() => setKey(x => x + 1)}>{tx("تحديث")}</Button>
          <Button icon={<DownloadOutlined />} onClick={exportCsv}>{tx("تصدير Excel (CSV)")}</Button>
          <Button icon={<PrinterOutlined />} onClick={() => window.print()}>{tx("طباعة")}</Button>
        </Space>
      </Card>

      <div style={{ marginBottom: 10 }}>
        <Text strong style={{ fontSize: 16, color: PRIMARY }}>{def.title}</Text>
        <Text type="secondary" style={{ fontSize: 12, marginInlineStart: 8 }}>
          {def.dates ? `${range[0].format('YYYY-MM-DD')} → ${range[1].format('YYYY-MM-DD')}` : report === 'aging' && data?.asOf ? tx("حتى {0}", [data.asOf]) : ''}
          {def.groups ? ` · ${def.groups.find(g => g.value === groupBy)?.label ?? ''}` : ''}
          {buildingId && def.building ? ` · ${buildings.find(b => b.id === buildingId)?.code ?? ''}` : ''}
        </Text>
      </div>

      <Spin spinning={loading}>
        {s.totals && (
          <Row gutter={[12, 12]} style={{ marginBottom: 14 }}>
            {s.totals.map(t => (
              <Col key={t.label} xs={12} md={8} xl={Math.max(4, Math.floor(24 / s.totals!.length))}>
                <Card size="small" bordered={false} style={{ borderRadius: 10, background: '#fafafa' }}>
                  <Statistic title={<span style={{ fontSize: 12 }}>{t.label}</span>} value={Number(t.value ?? 0)} precision={t.money ? 2 : 0}
                    valueStyle={{ color: t.color ?? PRIMARY, fontSize: 20, fontWeight: 700 }} suffix={t.money ? <span style={{ fontSize: 12 }}>{tx("د.إ")}</span> : undefined} />
                </Card>
              </Col>
            ))}
          </Row>
        )}
        {chart && <Card bordered={false} style={{ borderRadius: 12, marginBottom: 14 }}>{chart}</Card>}
        <Card bordered={false} style={{ borderRadius: 12 }} styles={{ body: { padding: 0 } }}>
          <Table size="small" rowKey={(_, i) => String(i)} dataSource={s.rows} columns={columns} scroll={{ x: 700 }}
            pagination={s.rows.length > 50 ? { pageSize: 50, showSizeChanger: false } : false}
            locale={{ emptyText: <Empty description={tx("لا توجد بيانات للفترة / الفلاتر المحددة")} /> }} />
        </Card>
      </Spin>
    </div>
  );
};

export default ReportsPage;
