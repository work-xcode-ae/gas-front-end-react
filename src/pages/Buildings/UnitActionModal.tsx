import React, { useEffect, useState } from 'react';
import { Alert, Button, Checkbox, Col, DatePicker, Form, Input, InputNumber, Radio, Row, Select, Steps, Switch, Typography, message } from 'antd';
import {
  CalendarOutlined, CheckCircleOutlined, DatabaseOutlined, DollarOutlined, FileTextOutlined, FireOutlined, HomeOutlined,
  IdcardOutlined, InboxOutlined, MailOutlined, PhoneOutlined, PlusCircleOutlined, SafetyCertificateOutlined, TeamOutlined,
  ToolOutlined, UserAddOutlined, UserOutlined, PrinterOutlined, StopOutlined, WalletOutlined, OrderedListOutlined, WarningOutlined,
  ArrowRightOutlined, AlertOutlined, UnorderedListOutlined, UserSwitchOutlined, SearchOutlined, DashboardOutlined, PoweroffOutlined, SwapOutlined, EllipsisOutlined, ClockCircleOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import { useTranslation } from 'react-i18next';
import { api, errorMessage, type Paged } from '../../api/client';
import { postReceipt } from '../../api/receipts';
import NoTankWarning from '../../components/NoTankWarning';
import { useReference } from '../../api/reference';
import type { UnitDto } from '../../api/units';
import { openPrintWindow, printInvoice, printReceipt, printSupplyContract } from '../../utils/printDocs';
import ContractTermsPicker from '../../components/ContractTermsPicker';
import { serviceTypeOptions, toTermInputs, usageTypeOptions, type ContractTermItem } from '../../api/terms';
import ServiceRequestTracker, { AssigneePicker, PRIORITY_STYLE, SR_FLOW_CSS, SrFlow, useAssignees } from './ServiceRequestTracker';
import { phoneRule, emiratesIdRule, dupContactRule, arabicRule, englishRule } from '../../utils/validators';
import DepositBeforeSystemModal, { DEPOSIT_METHODS } from '../../components/DepositBeforeSystem';
import { endDateText } from '../../components/ContractRenew';
import SettlementAccountFields, { settlementAccount } from '../../components/SettlementAccountFields';
import { tx } from '../../utils/tx';
import { floorName } from '../../utils/floors';

const { Text } = Typography;
const PRIMARY = '#1a5c2a';
const DARK = '#0b2e18';
const GOLD = '#c9a84c';

/** Set when the user is sent from «add tenant» to «install meter»: after the meter is installed the tenant form opens. */
let tenantAfterMeter = false;

/** Actions that can be started from a unit's details drawer. */
/** 'service' opens the service panel on «new request», 'services' on «track requests». */
export type UnitAction = 'tenant' | 'meter' | 'reading' | 'service' | 'services' | 'payment' | 'terminate' | 'invoice';

interface Props {
  action: UnitAction | null;
  unit: UnitDto;
  onClose: () => void;
  /** called after a successful save so the drawer and the building drawing reload; `next` opens another action */
  onDone: (next?: UnitAction) => void;
  /** a change that keeps the panel open (service request created / moved) — reload the drawer behind it */
  onSaved?: () => void;
  tenantPhone?: string;
}

interface TenantOption { id: number; code?: string; name?: string; phone?: string }
interface MeterOption { id: number; meterNo: string; serial?: string; typeLabel?: string; status?: string; statusLabel?: string; brand?: string | null }
interface OpenInvoice { id: number; no: string; dueDate: string; total: number; paid: number; balance: number }
interface ContractInfo { contract: { id: number; depositAmount?: number | null; depositPaid?: boolean; contractNo: string; startDate: string; endDate?: string | null; balanceAmount?: number; overdueAmount?: number } }

const dateStr = (v?: dayjs.Dayjs | null) => (v ? v.format('YYYY-MM-DD') : undefined);
const d = (v?: string | null) => (v ? String(v).slice(0, 10) : '—');
const money = (v?: number | null) => (v == null || v === 0 ? '—' : tx("{0} د.إ", [Number(v).toLocaleString()]));
const floorLabel = (f?: string | number | null) => floorName(f, '');

const META: Record<UnitAction, { icon: React.ReactNode; title: string; ok: string; color: string }> = {
  tenant:  { icon: <UserAddOutlined />, title: tx("إضافة مستأجر وعقد توريد غاز"), ok: tx("حفظ المستأجر والعقد"), color: PRIMARY },
  meter:   { icon: <FireOutlined />, title: tx("تركيب عداد غاز"), ok: tx("تركيب العداد"), color: '#d46b08' },
  reading: { icon: <DatabaseOutlined />, title: tx("تسجيل قراءة عداد"), ok: tx("حفظ القراءة"), color: '#1565c0' },
  service: { icon: <ToolOutlined />, title: tx("طلب خدمة جديد"), ok: tx("إرسال الطلب"), color: PRIMARY },
  services: { icon: <UnorderedListOutlined />, title: tx("متابعة طلبات الخدمة"), ok: tx("إرسال الطلب"), color: PRIMARY },
  payment: { icon: <WalletOutlined />, title: tx("تسجيل دفعة من العميل"), ok: tx("حفظ الدفعة"), color: PRIMARY },
  terminate: { icon: <StopOutlined />, title: tx("إنهاء عقد المستأجر الحالي"), ok: tx("إنهاء العقد"), color: '#c62828' },
  invoice: { icon: <FileTextOutlined />, title: tx("إصدار فاتورة استهلاك غاز"), ok: tx("إصدار الفاتورة"), color: PRIMARY },
};

/** Common service request types: label, icon and the priority they suggest. */
const SR_TYPES = [
  { value: 'leak', label: tx("تسريب / رائحة غاز"), icon: <AlertOutlined />, priority: 'urgent', color: '#c62828' },
  { value: 'outage', label: tx("انقطاع الغاز"), icon: <PoweroffOutlined />, priority: 'high', color: '#d46b08' },
  { value: 'meter', label: tx("صيانة / عطل عداد"), icon: <DashboardOutlined />, priority: 'medium', color: '#1565c0' },
  { value: 'inspection', label: tx("فحص دوري"), icon: <SearchOutlined />, priority: 'low', color: PRIMARY },
  { value: 'install', label: tx("تركيب / نقل"), icon: <SwapOutlined />, priority: 'medium', color: '#6d4c41' },
  { value: 'other', label: tx("أخرى"), icon: <EllipsisOutlined />, priority: 'medium', color: '#555' },
];
const VISIT_SLOTS = [
  { value: 'morning', label: tx("صباحاً (8 – 12)") },
  { value: 'afternoon', label: tx("ظهراً (12 – 4)") },
  { value: 'evening', label: tx("مساءً (4 – 8)") },
  { value: 'any', label: tx("أي وقت") },
];

/** Service request type cards (form control: value = type code). */
const SrTypeCards: React.FC<{ value?: string; onChange?: (v: string) => void; onPick?: (t: typeof SR_TYPES[number]) => void }> = ({ value, onChange, onPick }) => (
  <div className="ua-types" role="radiogroup">
    {SR_TYPES.map(t => {
      const on = value === t.value;
      const pick = () => { onChange?.(t.value); onPick?.(t); };
      return (
        <div key={t.value} role="radio" aria-checked={on} tabIndex={0} className={`ua-type${on ? ' on' : ''}`}
          style={on ? { borderColor: t.color, background: `${t.color}0f` } : undefined}
          onClick={pick} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') pick(); }}>
          <span className="ua-type-icon" style={{ color: t.color, background: `${t.color}14` }}>{t.icon}</span>
          <span className="ua-type-label">{t.label}</span>
          {on && <CheckCircleOutlined className="ua-type-check" style={{ color: t.color }} />}
        </div>
      );
    })}
  </div>
);

/** Coloured priority selector (low / medium / high / urgent). */
const PriorityPills: React.FC<{ value?: string; onChange?: (v: string) => void }> = ({ value, onChange }) => (
  <div className="ua-pills" role="radiogroup">
    {Object.entries(PRIORITY_STYLE).map(([k, p]) => (
      <span key={k} role="radio" aria-checked={value === k} tabIndex={0} className={`ua-pill${value === k ? ' on' : ''}`}
        style={value === k ? { background: p.color, borderColor: p.color, color: '#fff' } : { color: p.color, background: p.bg, borderColor: `${p.color}33` }}
        onClick={() => onChange?.(k)} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') onChange?.(k); }}>
        {k === 'urgent' && <AlertOutlined />} {p.label}
      </span>
    ))}
  </div>
);

/** Titled card that groups related fields. */
const Section: React.FC<{ icon: React.ReactNode; title: string; hint?: string; children: React.ReactNode; tone?: string }> = ({ icon, title, hint, children, tone = PRIMARY }) => (
  <div className="ua-section">
    <div className="ua-section-head">
      <span className="ua-section-icon" style={{ background: `${tone}14`, color: tone }}>{icon}</span>
      <div>
        <div className="ua-section-title" style={{ color: tone }}>{title}</div>
        {hint && <div className="ua-section-hint">{hint}</div>}
      </div>
    </div>
    {children}
  </div>
);

/** Two big selectable cards (e.g. new tenant / existing tenant). */
const ChoiceCards: React.FC<{ value?: string; onChange?: (v: string) => void; options: { value: string; icon: React.ReactNode; title: string; desc: string }[] }> = ({ value, onChange, options }) => (
  <div className="ua-choices">
    {options.map(o => (
      <div key={o.value} role="radio" aria-checked={value === o.value} tabIndex={0}
        className={`ua-choice${value === o.value ? ' on' : ''}`}
        onClick={() => onChange?.(o.value)} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') onChange?.(o.value); }}>
        <span className="ua-choice-icon">{o.icon}</span>
        <div>
          <div className="ua-choice-title">{o.title}</div>
          <div className="ua-choice-desc">{o.desc}</div>
        </div>
        <span className="ua-choice-check">{value === o.value && <CheckCircleOutlined />}</span>
      </div>
    ))}
  </div>
);

/** Quick contract-length picker: months, or 0 = unspecified (no end date). Controlled by Form.Item (value / onChange); onPick recalculates the end date. */
const DurationPills: React.FC<{ value?: number; onChange?: (v?: number) => void; onPick: (months: number) => void }> = ({ value, onChange, onPick }) => (
  <div className="ua-pills">
    {[6, 12, 24, 36, 0].map(m => {
      const on = value === m;
      return (
        <button type="button" key={m} className="ua-pill" onClick={() => { onChange?.(m); onPick(m); }}
          style={{ borderColor: on ? PRIMARY : '#dfe6df', background: on ? PRIMARY : '#fff', color: on ? '#fff' : '#3d4a40' }}>
          {m === 0 ? tx("غير محدد") : m === 6 ? tx("6 أشهر") : m === 12 ? tx("سنة") : m === 24 ? tx("سنتان") : tx("3 سنوات")}
        </button>
      );
    })}
  </div>
);

const UnitActionModal: React.FC<Props> = ({ action, unit, onClose, onDone, onSaved, tenantPhone }) => {
  const { i18n } = useTranslation();
  const { data: ref } = useReference(i18n.language);
  const lk = (t: string) => (ref?.lookups?.[t] ?? []).map(v => ({ value: v.code, label: v.label }));
  const [form] = Form.useForm();
  const [saving, setSaving] = useState(false);
  const [step, setStep] = useState(0);
  const [tenants, setTenants] = useState<TenantOption[]>([]);
  const [meters, setMeters] = useState<MeterOption[]>([]);
  const [openInvoices, setOpenInvoices] = useState<OpenInvoice[]>([]);
  const [credit, setCredit] = useState(0);
  const [contractInfo, setContractInfo] = useState<ContractInfo['contract'] | null>(null);
  /** fiscal period on the contract start date (null = not checked) */
  const [period, setPeriod] = useState<{ open: boolean; firstOpen?: string | null } | null>(null);
  const [depositOpen, setDepositOpen] = useState(false);
  const [reload, setReload] = useState(0);
  const startDate = Form.useWatch('startDate', form) as dayjs.Dayjs | undefined;
  const startStr = action === 'tenant' && startDate ? startDate.format('YYYY-MM-DD') : null;
  useEffect(() => {
    setPeriod(null);
    if (!startStr) return;
    let alive = true;
    api<{ open: boolean; firstOpen?: string | null }>('/supply-contracts/period-check', { query: { unitId: unit.id, date: startStr } })
      .then(r => { if (alive) setPeriod(r); }).catch(() => undefined);
    return () => { alive = false; };
  }, [startStr, unit.id]);
  /** Last reading of the unit's meter — the opening / closing reading cannot be lower. */
  const [lastRead, setLastRead] = useState<{ value: number; date?: string | null } | null>(null);
  /** terms & conditions of the new tenant contract (undefined → the Settings defaults are pre-selected) */
  const [contractTerms, setContractTerms] = useState<ContractTermItem[] | undefined>(undefined);
  // service requests: «new» form or «track» list, optional assignment on creation
  const isService = action === 'service' || action === 'services';
  const [srTab, setSrTab] = useState<'new' | 'track'>('new');
  const [srHighlight, setSrHighlight] = useState<number | null>(null);
  const [srCounts, setSrCounts] = useState<{ open: number; total: number } | null>(null);
  const [srAssignKind, setSrAssignKind] = useState<'none' | 'user' | 'vendor'>('none');
  const [srAssignId, setSrAssignId] = useState<number | undefined>();
  const assignees = useAssignees(isService);

  // defaults + dropdown data whenever a form opens
  useEffect(() => {
    if (!action) return;
    if (action !== 'meter') tenantAfterMeter = false;
    form.resetFields();
    setStep(0);
    if (action === 'tenant') {
      setContractTerms(undefined);
      form.setFieldsValue({ mode: 'new', nationality: 'AE', startDate: dayjs(), duration: 12, endDate: dayjs().add(12, 'month').subtract(1, 'day'), status: 'active', depositPaid: false, existing: false, autoRenew: false, issueInitialInvoice: true, printContract: true, usageType: 'residential', billDelivery: ['email'], billingCycleMonths: 1 });
      api<Paged<TenantOption>>('/tenants', { query: { pageSize: 0 } }).then(r => setTenants(r.items)).catch(() => setTenants([]));
    }
    setLastRead(null);
    if ((action === 'tenant' || action === 'terminate') && unit.meterId) {
      api<{ meter: { lastReadValue?: number; lastRead?: string | null } }>(`/meters/${unit.meterId}`)
        .then(r => {
          const lr = { value: Number(r.meter?.lastReadValue ?? 0), date: r.meter?.lastRead };
          setLastRead(lr);
          form.setFieldsValue(action === 'tenant' ? { openingReading: lr.value } : { closingReading: undefined });
        })
        .catch(() => setLastRead(null));
    }
    if (action === 'meter') {
      form.setFieldsValue({ mode: 'new', type: 'smart', installDate: dayjs(), initialReading: 0, addTenantNext: tenantAfterMeter && !unit.contractId });
      // stock = meters not installed anywhere; faulty / maintenance / disconnected ones cannot be installed
      api<Paged<MeterOption>>('/meters', { query: { unassigned: true, pageSize: 0 } })
        .then(r => {
          const stock = r.items.filter(m => !m.status || m.status === 'in_stock' || m.status === 'active');
          setMeters(stock);
          if (stock.length) form.setFieldsValue({ mode: 'existing' }); // stock first
        })
        .catch(() => setMeters([]));
    }
    if (action === 'reading') form.setFieldsValue({ readingDate: dayjs(), method: 'manual', allowReset: false, issueInvoice: !!unit.contractId, printInvoice: false });
    if (action === 'service' || action === 'services') {
      form.setFieldsValue({ srType: undefined, priority: 'medium', visitSlot: 'any' });
      setSrTab(action === 'services' ? 'track' : 'new'); setSrHighlight(null); setSrAssignKind('none'); setSrAssignId(undefined);
      api<Paged<{ status?: string }>>('/service-requests', { query: { unitId: unit.id, pageSize: 100 } })
        .then(r => setSrCounts({ open: r.items.filter(x => x.status === 'pending' || x.status === 'in_progress').length, total: r.items.length }))
        .catch(() => setSrCounts(null));
    }
    if (action === 'payment' && unit.tenantId) {
      form.setFieldsValue({ alloc: 'auto', date: dayjs(), method: 'cash', print: true });
      api<{ invoices: OpenInvoice[]; credit: number }>('/payments/open-invoices', { query: { tenantId: unit.tenantId } })
        .then(r => {
          setOpenInvoices(r.invoices); setCredit(r.credit ?? 0);
          const due = r.invoices.reduce((t, i) => t + i.balance, 0);
          if (due > 0) form.setFieldsValue({ amount: Math.round(due * 100) / 100 });
        })
        .catch(() => setOpenInvoices([]));
    }
    setContractInfo(null); setDepositOpen(false);
    if (action === 'payment' && unit.contractId) api<ContractInfo>(`/supply-contracts/${unit.contractId}`).then(r => setContractInfo(r.contract)).catch(() => setContractInfo(null));
    if (action === 'terminate' && unit.contractId) {
      form.setFieldsValue({ date: dayjs(), addNext: true, confirm: false, finalInvoice: true, print: true });
      api<ContractInfo>(`/supply-contracts/${unit.contractId}`).then(r => setContractInfo(r.contract)).catch(() => setContractInfo(null));
    }
    if (action === 'invoice') form.setFieldsValue({ periodStart: dayjs().startOf('month'), periodEnd: dayjs(), issue: true, print: true });
  }, [action, form, unit.id, unit.tenantId, unit.contractId, unit.meterId, reload]);

  const save = async () => {
    if (!action) return;
    try { await form.validateFields(); } catch { return; }
    const v = form.getFieldsValue(true);
    // pop-up blockers only allow window.open directly inside the click → open it now, fill it after saving
    const printWin = (action === 'tenant' && v.printContract) || ((action === 'payment' || action === 'invoice') && v.print) || (action === 'terminate' && v.finalInvoice && v.print) || (action === 'reading' && v.issueInvoice && v.printInvoice && unit.contractId) ? openPrintWindow() : null;
    const ctx = { unitNo: unit.no, buildingName: unit.buildingName, tenantPhone };
    let next: UnitAction | undefined;
    setSaving(true);
    try {
      if (action === 'tenant') {
        const fees = [
          v.gasPrice != null ? { type: 'gas_price', cycle: 'per_m3', amount: v.gasPrice, effectiveFrom: dateStr(v.startDate) } : null,
          v.monthlyFee ? { type: 'service', cycle: 'monthly', amount: v.monthlyFee, effectiveFrom: dateStr(v.startDate) } : null,
          v.maintenanceFee ? { type: 'maintenance', cycle: 'monthly', amount: v.maintenanceFee, effectiveFrom: dateStr(v.startDate) } : null,
          v.adminFee ? { type: 'admin', cycle: 'one_time', amount: v.adminFee, effectiveFrom: dateStr(v.startDate) } : null,
          v.connectionFee ? { type: 'connection', cycle: 'one_time', amount: v.connectionFee, effectiveFrom: dateStr(v.startDate) } : null,
          v.disconnectionFee ? { type: 'disconnection', cycle: 'one_time', amount: v.disconnectionFee, effectiveFrom: dateStr(v.startDate) } : null,
        ].filter(Boolean);
        const contract = {
          unitId: unit.id,
          startDate: dateStr(v.startDate), endDate: v.duration === 0 ? undefined : dateStr(v.endDate), status: v.status, existingContract: !!v.existing,
          openingReading: v.status === 'active' ? v.openingReading : undefined,
          depositAmount: v.depositAmount ?? null, depositPaid: !!v.depositPaid, depositDate: v.depositPaid && v.depositDate ? dateStr(v.depositDate) : undefined,
          depositMethod: v.depositPaid ? (v.depositMethod ?? 'cash') : undefined, depositReference: v.depositPaid ? (v.depositReference || undefined) : undefined,
          autoRenew: v.duration !== 0 && !!v.autoRenew, renewalPeriodMonths: v.duration !== 0 && v.autoRenew ? (v.duration || 12) : undefined,
          issueInitialInvoice: !v.existing && !!v.issueInitialInvoice, fees,
          termItems: toTermInputs(contractTerms ?? []),
          serviceType: v.serviceType || undefined, usageType: v.usageType || undefined,
          billByEmail: (v.billDelivery ?? []).includes('email'), billByPost: (v.billDelivery ?? []).includes('post'),
          billingCycleMonths: v.billingCycleMonths ?? undefined,
        };
        let contractId: number | undefined;
        if (v.mode === 'new') {
          const r = await api<{ contractId?: number }>('/tenants', { body: {
            nameAr: v.nameAr?.trim(), nameEn: v.nameEn?.trim() || undefined, phone: v.phone?.trim(), email: v.email?.trim() || undefined,
            emiratesId: v.emiratesId?.trim() || undefined, nationality: v.nationality, unitId: unit.id, contract,
          } });
          contractId = r?.contractId;
        } else {
          const r = await api<{ id?: number }>('/supply-contracts', { body: { ...contract, tenantId: v.tenantId } });
          contractId = r?.id;
        }
        if (printWin) { if (contractId) printSupplyContract(printWin, contractId); else printWin.close(); }
        message.success(tx("تم ربط المستأجر بالوحدة {0}", [unit.no]));
      }
      if (action === 'meter') {
        if (v.mode === 'new') {
          await api('/meters', { body: {
            unitId: unit.id, serial: v.serial?.trim(), meterNo: v.meterNo?.trim() || undefined, type: v.type, brand: v.brand?.trim() || undefined,
            installDate: dateStr(v.installDate), initialReading: v.initialReading ?? 0, calibrationDate: dateStr(v.calibrationDate),
            location: v.location?.trim() || undefined,
          } });
        } else {
          await api(`/meters/${v.meterId}/assign`, { body: { unitId: unit.id, fromDate: dateStr(v.installDate) } });
        }
        message.success(v.mode === 'new'
          ? tx("تم تسجيل العداد في المخزون ثم تركيبه في الوحدة {0}", [unit.no])
          : tx("تم تركيب العداد من المخزون في الوحدة {0}", [unit.no]));
        if (v.addTenantNext && !unit.contractId) next = 'tenant';
      }
      if (action === 'reading') {
        const picked = v.readingDate as dayjs.Dayjs;
        // today → the current time (a later hour would be in the future); a past day → noon of that day
        const date = picked.isSame(dayjs(), 'day') ? dayjs() : picked.hour(12).minute(0).second(0);
        const r = await api<{ consumption?: number; invoice?: { id: number; invoiceNo: string; totalAmount: number } | null; invoiceWarning?: string | null }>(`/meters/${unit.meterId}/readings`, { body: {
          readingValue: v.readingValue, readingDate: date.toISOString(), method: v.method, notes: v.notes?.trim() || undefined, allowReset: !!v.allowReset,
          issueInvoice: !!(unit.contractId && v.issueInvoice),
        } });
        const used = r?.consumption != null ? tx(" — استهلاك {0} م³", [r.consumption]) : '';
        if (r?.invoice) {
          message.success(tx("تم تسجيل القراءة{0} وإصدار الفاتورة {1} — {2} د.إ", [used, r.invoice.invoiceNo, Number(r.invoice.totalAmount).toLocaleString()]), 6);
          if (v.printInvoice && printWin) printInvoice(printWin, r.invoice.id, ctx);
          else printWin?.close();
        } else {
          message.success(tx("تم تسجيل القراءة{0}", [used]));
          if (r?.invoiceWarning) message.warning(r.invoiceWarning, 6);
          printWin?.close();
        }
      }
      if (action === 'service' || action === 'services') {
        if (srAssignKind !== 'none' && !srAssignId) { message.warning(tx("اختر الفني / المقاول أو «بدون إسناد الآن»")); setSaving(false); return; }
        const r = await api<{ id: number; requestNo: string }>('/service-requests', { body: {
          buildingId: unit.buildingId, unitId: unit.id, tenantId: unit.tenantId ?? undefined, meterId: unit.meterId ?? undefined,
          description: [SR_TYPES.find(t => t.value === v.srType)?.label, v.description?.trim()].filter(Boolean).join(' — '),
          priority: v.priority,
          notes: [
            v.visitDate ? `الموعد المفضل: ${dateStr(v.visitDate)} — ${VISIT_SLOTS.find(x => x.value === v.visitSlot)?.label ?? ''}` : null,
            v.contactPhone?.trim() ? `هاتف التواصل: ${v.contactPhone.trim()}` : null,
            v.notes?.trim() || null,
          ].filter(Boolean).join('\n') || undefined,
          assignedTo: srAssignKind === 'user' ? srAssignId : undefined,
          assignedVendorId: srAssignKind === 'vendor' ? srAssignId : undefined,
        } });
        message.success(tx("تم إنشاء طلب الخدمة {0}{1}", [r.requestNo, srAssignId ? tx(" وإسناده — الحالة: قيد التنفيذ") : tx(" — الحالة: معلق")]));
        // stay in the panel and show the new request in the tracker
        onSaved?.();
        form.resetFields();
        form.setFieldsValue({ srType: undefined, priority: 'medium', visitSlot: 'any' });
        setSrAssignKind('none'); setSrAssignId(undefined);
        setSrHighlight(r.id); setSrTab('track');
        return;
      }
      if (action === 'payment') {
        const r = await postReceipt<{ id: number; receiptNo: string; unallocated?: number }>({ body: {
          tenantId: unit.tenantId, amount: v.amount, date: dateStr(v.date), method: v.method, reference: v.reference?.trim() || undefined,
          notes: v.notes?.trim() || undefined, invoiceId: v.alloc === 'invoice' ? v.invoiceId : undefined,
        } });
        message.success(tx("تم تسجيل الدفعة — إيصال {0}", [r.receiptNo]));
        if (printWin) printReceipt(printWin, r.id, ctx);
      }
      if (action === 'terminate') {
        const r = await api<{ invoiceId?: number | null }>(`/supply-contracts/${unit.contractId}/terminate`, { body: {
          date: dateStr(v.date), reason: v.reason?.trim(), closingReading: unit.meterId ? v.closingReading : undefined, issueFinalInvoice: !!v.finalInvoice, ...settlementAccount(v),
        } });
        message.success(tx("تم إنهاء العقد {0} — الوحدة {1} أصبحت شاغرة", [unit.contractNo ?? '', unit.no]));
        if (r?.invoiceId) { if (printWin) printInvoice(printWin, r.invoiceId, ctx); }
        else { printWin?.close(); if (v.finalInvoice) message.info(tx("لا يوجد استهلاك غير مفوتر — لم تُصدر فاتورة نهائية."), 5); }
        if (v.addNext) next = 'tenant';
      }
      if (action === 'invoice') {
        const r = await api<{ created: boolean; id?: number; invoiceNo?: string; totalAmount?: number; message?: string }>(
          `/supply-contracts/${unit.contractId}/generate-invoice`, { body: { periodStart: dateStr(v.periodStart), periodEnd: dateStr(v.periodEnd), issue: !!v.issue } });
        if (!r.created) {
          printWin?.close();
          message.info(tx("لا يوجد استهلاك أو رسوم غير مفوترة في هذه الفترة."), 5);
          setSaving(false);
          return;
        }
        message.success(tx("تم إصدار الفاتورة {0} — {1} د.إ", [r.invoiceNo, Number(r.totalAmount ?? 0).toLocaleString()]));
        if (printWin && r.id) printInvoice(printWin, r.id, ctx);
      }
      onDone(next);
      onClose();
    } catch (e) {
      printWin?.close();
      message.error(errorMessage(e), 6);
    } finally {
      setSaving(false);
    }
  };

  if (!action) return null;
  const meta = META[action];
  const isTenant = action === 'tenant';
  const lastStep = isTenant ? 1 : 0;
  const noMeter = isTenant && !unit.meterId;
  const blocked = (action === 'tenant' && (!!unit.contractId || !unit.meterId)) || (action === 'meter' && !!unit.meterId) || (action === 'reading' && !unit.meterId)
    || ((action === 'payment' || action === 'terminate' || action === 'invoice') && !unit.contractId && !unit.tenantId);
  const totalDue = openInvoices.reduce((t, i) => t + i.balance, 0);

  const next = async () => {
    if (noMeter) return;
    const fields = form.getFieldValue('mode') === 'existing' ? ['tenantId'] : ['nameAr', 'phone', 'email'];
    try { await form.validateFields(fields); setStep(1); } catch { /* shown inline */ }
  };

  const unitLine = [unit.buildingName, floorLabel(unit.floor), unit.typeLabel].filter(Boolean).join(' · ');
  const amount = (name: string, label: string, extra?: string) => (
    <Form.Item name={name} label={label} extra={extra}>
      <InputNumber min={0} style={{ width: '100%' }} placeholder="0" addonAfter={tx("د.إ")}
        formatter={x => `${x ?? ''}`.replace(/\B(?=(\d{3})+(?!\d))/g, ',')} parser={x => (x ? Number(x.replace(/,/g, '')) : (null as any))} />
    </Form.Item>
  );

  return (
    <div className="ua-panel">
      <style>{`
        .ua-panel { border-radius: 14px; overflow: hidden; border: 1px solid #e3e8e3; background: #f7f8fa; box-shadow: 0 1px 6px rgba(0,0,0,.06); }
        .ua-back { display: inline-flex; align-items: center; gap: 6px; margin-bottom: 12px; color: rgba(255,255,255,.85); cursor: pointer; font-size: 13px;
          background: rgba(255,255,255,.12); border: none; border-radius: 8px; padding: 4px 12px; font-family: inherit; }
        .ua-back:hover { background: rgba(255,255,255,.2); color: #fff; }
        .ua-head { background: linear-gradient(135deg, ${PRIMARY} 0%, ${DARK} 100%); padding: 18px 22px; border-bottom: 3px solid ${GOLD}; }
        .ua-head-row { display: flex; align-items: center; gap: 12px; }
        .ua-head-icon { width: 44px; height: 44px; border-radius: 12px; background: rgba(201,168,76,.18); color: ${GOLD}; font-size: 20px; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
        .ua-head-title { color: #fff; font-weight: 700; font-size: 16px; }
        .ua-head-sub { color: rgba(255,255,255,.7); font-size: 12px; }
        .ua-unit-chip { margin-inline-start: auto; background: rgba(255,255,255,.12); color: #fff; border-radius: 10px; padding: 4px 12px; font-family: monospace; font-weight: 700; font-size: 15px; }
        .ua-steps { margin-top: 14px; }
        .ua-steps .ant-steps-item-title { color: rgba(255,255,255,.85) !important; font-size: 13px; }
        .ua-steps .ant-steps-item-wait .ant-steps-item-icon { background: rgba(255,255,255,.15); border-color: transparent; }
        .ua-steps .ant-steps-item-wait .ant-steps-icon { color: rgba(255,255,255,.7) !important; }
        .ua-steps .ant-steps-item-process .ant-steps-item-icon, .ua-steps .ant-steps-item-finish .ant-steps-item-icon { background: ${GOLD}; border-color: ${GOLD}; }
        .ua-steps .ant-steps-item-process .ant-steps-icon, .ua-steps .ant-steps-item-finish .ant-steps-icon { color: ${DARK} !important; }
        .ua-steps .ant-steps-item-tail::after { background: rgba(255,255,255,.25) !important; }
        .ua-body { padding: 16px 16px 4px; background: #f7f8fa; }
        .ua-body .ant-form-item { margin-bottom: 14px; }
        .ua-body .ant-form-item-label > label { font-weight: 600; color: #444; font-size: 13px; }
        .ua-section { background: #fff; border: 1px solid #e8ece8; border-radius: 12px; padding: 14px 16px 2px; margin-bottom: 14px; box-shadow: 0 1px 3px rgba(0,0,0,.03); }
        .ua-section-head { display: flex; align-items: center; gap: 10px; margin-bottom: 14px; }
        .ua-section-icon { width: 32px; height: 32px; border-radius: 9px; display: flex; align-items: center; justify-content: center; font-size: 15px; }
        .ua-section-title { font-weight: 700; font-size: 14px; }
        .ua-section-hint { color: #999; font-size: 11.5px; }
        .ua-choices { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-bottom: 14px; }
        .ua-choice { display: flex; align-items: center; gap: 12px; padding: 12px 14px; border-radius: 12px; border: 2px solid #e6e8e6; background: #fff; cursor: pointer; transition: all .15s; outline: none; }
        .ua-choice:hover, .ua-choice:focus-visible { border-color: #a5d6a7; }
        .ua-choice.on { border-color: ${PRIMARY}; background: #f3faf3; box-shadow: 0 2px 8px rgba(26,92,42,.12); }
        .ua-choice-icon { width: 38px; height: 38px; border-radius: 10px; background: #eef5ee; color: ${PRIMARY}; display: flex; align-items: center; justify-content: center; font-size: 18px; flex-shrink: 0; }
        .ua-choice.on .ua-choice-icon { background: ${PRIMARY}; color: ${GOLD}; }
        .ua-choice-title { font-weight: 700; font-size: 13.5px; color: #222; }
        .ua-choice-desc { font-size: 11.5px; color: #888; }
        .ua-choice-check { margin-inline-start: auto; color: ${PRIMARY}; font-size: 18px; }
        .ua-toggle { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 10px 12px; border-radius: 10px; background: #f7f8fa; border: 1px solid #eef0ee; margin-bottom: 14px; }
        .ua-toggle-title { font-weight: 600; font-size: 13px; color: #333; }
        .ua-toggle-desc { font-size: 11.5px; color: #999; }
        .ua-summary { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; background: linear-gradient(135deg, #f3faf3, #fbf6e8); border: 1px dashed #c9d8c9; border-radius: 12px; padding: 12px; margin-bottom: 14px; }
        .ua-summary div { text-align: center; }
        .ua-summary .k { font-size: 11px; color: #888; }
        .ua-summary .v { font-size: 14px; font-weight: 700; color: ${PRIMARY}; }
        .ua-types { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
        .ua-type { position: relative; display: flex; flex-direction: column; align-items: center; gap: 8px; padding: 14px 8px 12px; border: 2px solid #e8ece8;
          border-radius: 12px; background: #fff; cursor: pointer; transition: all .15s; outline: none; text-align: center; }
        .ua-type:hover, .ua-type:focus-visible { border-color: #b7d3b9; transform: translateY(-1px); }
        .ua-type-icon { width: 40px; height: 40px; border-radius: 12px; display: flex; align-items: center; justify-content: center; font-size: 19px; }
        .ua-type-label { font-size: 12.5px; font-weight: 600; color: #333; }
        .ua-type-check { position: absolute; top: 6px; inset-inline-start: 6px; font-size: 15px; }
        .ua-pills { display: flex; flex-wrap: wrap; gap: 8px; }
        .ua-pill { padding: 6px 16px; border-radius: 20px; border: 1.5px solid; font-size: 13px; font-weight: 600; cursor: pointer; user-select: none; transition: all .15s; outline: none; }
        .ua-pill:hover { filter: brightness(.97); }
        .ua-foot { position: sticky; bottom: -24px; z-index: 3; display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 12px 16px; background: #fff; border-top: 1px solid #eee; box-shadow: 0 -4px 12px rgba(0,0,0,.05); }
        .ua-dots { display: flex; gap: 5px; }
        .ua-nometer { text-align: center; padding: 34px 24px 30px; background: linear-gradient(180deg, #fffaf0 0%, #fff 100%); border: 1.5px dashed ${GOLD}; border-radius: 14px; margin-bottom: 14px; }
        .ua-nometer-icon { width: 64px; height: 64px; margin: 0 auto 14px; border-radius: 50%; background: #fff3d6; color: #b8860b; display: flex; align-items: center; justify-content: center; font-size: 30px; }
        .ua-nometer-title { font-size: 16px; font-weight: 700; color: ${DARK}; margin-bottom: 6px; }
        .ua-nometer-desc { font-size: 13px; color: #6b7a6e; line-height: 1.9; margin-bottom: 18px; }
        .ua-nometer-steps { display: flex; justify-content: center; gap: 8px; flex-wrap: wrap; margin-bottom: 20px; }
        .ua-nometer-steps > span { display: inline-flex; align-items: center; gap: 6px; padding: 5px 12px; border-radius: 20px; background: #f3f5f3; color: #6b7a6e; font-size: 12px; font-weight: 600; }
        .ua-nometer-steps > span > span { width: 18px; height: 18px; border-radius: 50%; background: #dfe6df; color: #fff; display: inline-flex; align-items: center; justify-content: center; font-size: 11px; }
        .ua-nometer-steps > span.on { background: #e8f5e9; color: ${PRIMARY}; }
        .ua-nometer-steps > span.on > span { background: ${PRIMARY}; }
        .ua-lastread { background: #f5f8fc; border: 1px solid #dbe6f3; border-radius: 10px; padding: 10px 14px; }
        .ua-lastread .k { font-size: 11px; color: #6b7a8e; }
        .ua-lastread .v { font-size: 18px; font-weight: 700; color: #1565c0; direction: ltr; text-align: right; }
        .ua-lastread .d { font-size: 11px; color: #9aa6b4; }
        .ua-note { margin-top: 10px; padding: 8px 12px; border-radius: 8px; background: #f5f0e8; color: #5b5240; font-size: 12px; display: flex; gap: 8px; align-items: center; }
        .ua-dots span { height: 6px; width: 6px; border-radius: 3px; background: #dfe6df; transition: all .2s; }
        .ua-dots span.on { width: 20px; background: ${PRIMARY}; }
        ${SR_FLOW_CSS}
        .ua-srtabs { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; background: #eef1ee; padding: 4px; border-radius: 12px; margin-bottom: 14px; }
        .ua-srtab { border: none; background: transparent; border-radius: 9px; padding: 8px 10px; font-family: inherit; font-size: 13.5px; font-weight: 600; color: #5d6b60; cursor: pointer;
          display: flex; align-items: center; justify-content: center; gap: 6px; transition: all .15s; }
        .ua-srtab.on { background: #fff; color: ${PRIMARY}; box-shadow: 0 1px 4px rgba(0,0,0,.08); }
        .ua-srtab .cnt { min-width: 20px; height: 20px; padding: 0 6px; border-radius: 10px; background: #d46b08; color: #fff; font-size: 11px; display: inline-flex; align-items: center; justify-content: center; }
        .ua-srtab .cnt.zero { background: #c5ccc6; }
        .ua-flowcard { background: #fff; border: 1px solid #e8ece8; border-radius: 12px; padding: 8px 12px 10px; margin-bottom: 14px; }
        .ua-flowcard-head { display: flex; justify-content: space-between; align-items: center; font-size: 12px; color: #7a857c; }
      `}</style>

      {/* header */}
      <div className="ua-head" style={action === 'terminate' ? { background: 'linear-gradient(135deg, #8e1c1c 0%, #4a0e0e 100%)' } : undefined}>
        <button type="button" className="ua-back" onClick={onClose} disabled={saving}><ArrowRightOutlined /> {tx("رجوع لتفاصيل الوحدة")}</button>
        <div className="ua-head-row">
          <span className="ua-head-icon">{meta.icon}</span>
          <div>
            <div className="ua-head-title">{isService ? (srTab === 'track' ? tx("متابعة طلبات الخدمة") : tx("طلب خدمة جديد")) : meta.title}</div>
            <div className="ua-head-sub">{unitLine}</div>
          </div>
          <span className="ua-unit-chip"><HomeOutlined style={{ marginInlineEnd: 6, color: GOLD }} />{unit.no}</span>
        </div>
        {isTenant && !noMeter && (
          <Steps className="ua-steps" size="small" current={step}
            items={[{ title: tx("بيانات المستأجر"), icon: <UserOutlined /> }, { title: tx("العقد والرسوم"), icon: <SafetyCertificateOutlined /> }]} />
        )}
      </div>

      <Form form={form} layout="vertical">
        <div className="ua-body">
          {/* ───────── add tenant + contract ───────── */}
          {noMeter && (
            <div className="ua-nometer">
              <div className="ua-nometer-icon"><DashboardOutlined /></div>
              <div className="ua-nometer-title">{tx("لا يوجد عداد غاز في الوحدة")} {unit.no}</div>
              <div className="ua-nometer-desc">
                {tx("العداد يتبع الوحدة وليس المستأجر، ويجب تركيبه قبل تسجيل أي مستأجر.")}<br />
                {tx("بعد التركيب يُفتح نموذج المستأجر مباشرة لتسجيل العقد والقراءة الافتتاحية.")}
              </div>
              <div className="ua-nometer-steps">
                <span className="on"><span>1</span>{tx("تركيب العداد")}</span>
                <span><span>2</span>{tx("المستأجر والعقد")}</span>
                <span><span>3</span>{tx("القراءة الافتتاحية")}</span>
              </div>
              <Button type="primary" size="large" icon={<FireOutlined />} onClick={() => { tenantAfterMeter = true; onDone('meter'); }}
                style={{ background: PRIMARY, borderColor: PRIMARY, borderRadius: 10, fontWeight: 600, minWidth: 200 }}>{tx("تركيب عداد أولاً")}</Button>
            </div>
          )}
          {isTenant && !noMeter && (
            <>
              {unit.contractId && <Alert type="warning" showIcon style={{ marginBottom: 14, borderRadius: 10 }} message={tx("الوحدة عليها عقد نشط ({0}) — أنهِ العقد الحالي أولاً.", [unit.contractNo])} />}
              <div style={{ display: step === 0 ? 'block' : 'none' }}>
                <Form.Item name="mode" noStyle>
                  <ChoiceCards options={[
                    { value: 'new', icon: <UserAddOutlined />, title: tx("مستأجر جديد"), desc: tx("تسجيل بيانات مستأجر لأول مرة") },
                    { value: 'existing', icon: <TeamOutlined />, title: tx("مستأجر موجود"), desc: tx("اختيار مستأجر مسجّل في النظام") },
                  ]} />
                </Form.Item>
                <Form.Item noStyle shouldUpdate={(a, b) => a.mode !== b.mode}>
                  {({ getFieldValue }) => getFieldValue('mode') === 'existing' ? (
                    <Section icon={<TeamOutlined />} title={tx("اختيار المستأجر")} hint={tx("ابحث بالاسم أو رمز المستأجر أو رقم الهاتف")}>
                      <Form.Item name="tenantId" rules={[{ required: true, message: tx("اختر المستأجر") }]}>
                        <Select size="large" showSearch optionFilterProp="label" placeholder={tx("ابحث عن مستأجر…")} suffixIcon={<UserOutlined />}
                          notFoundContent={<Text type="secondary">{tx("لا يوجد مستأجرون — اختر «مستأجر جديد»")}</Text>}
                          options={tenants.map(x => ({ value: x.id, label: `${x.name ?? ''} — ${x.code ?? ''}${x.phone ? ` — ${x.phone}` : ''}` }))} />
                      </Form.Item>
                    </Section>
                  ) : (
                    <>
                      <Section icon={<UserOutlined />} title={tx("البيانات الشخصية")}>
                        <Row gutter={12}>
                          <Col xs={24} md={12}><Form.Item name="nameAr" label={tx("الاسم الكامل (عربي)")} rules={[arabicRule, { required: true, whitespace: true, message: tx("الرجاء إدخال الاسم") }]}><Input prefix={<UserOutlined style={{ color: '#bbb' }} />} placeholder={tx("مثال: أحمد علي محمد")} /></Form.Item></Col>
                          <Col xs={24} md={12}><Form.Item name="nameEn" label="Full name (English)" rules={[englishRule]}><Input prefix={<UserOutlined style={{ color: '#bbb' }} />} placeholder="e.g. Ahmed Ali" style={{ direction: 'ltr' }} /></Form.Item></Col>
                          <Col xs={24} md={12}><Form.Item name="emiratesId" label={tx("رقم الهوية الإماراتية")} rules={[emiratesIdRule]}><Input prefix={<IdcardOutlined style={{ color: '#bbb' }} />} placeholder="784-YYYY-XXXXXXX-X" style={{ direction: 'ltr' }} /></Form.Item></Col>
                          <Col xs={24} md={12}><Form.Item name="nationality" label={tx("الجنسية")}><Select showSearch optionFilterProp="label" options={lk('NATIONALITY')} /></Form.Item></Col>
                        </Row>
                      </Section>
                      <Section icon={<PhoneOutlined />} title={tx("بيانات التواصل")}>
                        <Row gutter={12}>
                          <Col xs={24} md={12}><Form.Item name="phone" label={tx("رقم الهاتف")} rules={[{ required: true, whitespace: true, message: tx("الرجاء إدخال رقم الهاتف") }, phoneRule, dupContactRule('phone')]}><Input prefix={<PhoneOutlined style={{ color: '#bbb' }} />} placeholder="+971 50 000 0000" style={{ direction: 'ltr' }} /></Form.Item></Col>
                          <Col xs={24} md={12}><Form.Item name="email" label={tx("البريد الإلكتروني")} rules={[{ type: 'email', message: tx("بريد غير صالح") }, dupContactRule('email')]}><Input prefix={<MailOutlined style={{ color: '#bbb' }} />} placeholder="name@email.com" style={{ direction: 'ltr' }} /></Form.Item></Col>
                        </Row>
                      </Section>
                    </>
                  )}
                </Form.Item>
              </div>

              <div style={{ display: step === 1 ? 'block' : 'none' }}>
                <NoTankWarning buildingId={unit.buildingId} />
                <Section icon={<CalendarOutlined />} title={tx("مدة العقد")} hint={tx("العقد «النشط» يجعل الوحدة مؤجرة فوراً")}>
                  <div className="ua-toggle">
                    <div><div className="ua-toggle-title">{tx("عقد قائم قبل النظام")}</div><div className="ua-toggle-desc">{tx("لعقد بدأ قبل استخدام هذا النظام: يُحفظ بتواريخه الأصلية، بدون فاتورة أولية ولا سند قبض")}</div></div>
                    <Form.Item name="existing" valuePropName="checked" noStyle><Switch /></Form.Item>
                  </div>
                  <Form.Item name="duration" label={tx("المدة")} style={{ marginBottom: 12 }}>
                    <DurationPills onPick={months => {
                      const start = form.getFieldValue('startDate') ?? dayjs();
                      form.setFieldsValue(months ? { endDate: dayjs(start).add(months, 'month').subtract(1, 'day') } : { endDate: undefined, autoRenew: false });
                      form.validateFields(['endDate']).catch(() => undefined);
                    }} />
                  </Form.Item>
                  <Row gutter={12}>
                    <Col xs={24} md={8}><Form.Item name="startDate" label={tx("تاريخ البداية")} rules={[{ required: true, message: tx("مطلوب") }]}>
                      <DatePicker style={{ width: '100%' }} onChange={d => {
                        const months = form.getFieldValue('duration');
                        if (d && months) form.setFieldsValue({ endDate: d.add(months, 'month').subtract(1, 'day') });
                      }} /></Form.Item></Col>
                    <Col xs={24} md={8}>
                      <Form.Item noStyle shouldUpdate={(a, b) => a.duration !== b.duration}>
                        {({ getFieldValue: gv }) => (
                          <Form.Item name="endDate" label={tx("تاريخ الانتهاء")} dependencies={['startDate', 'status', 'autoRenew']}
                            extra={gv('duration') === 0 ? tx("يبقى العقد نشطاً حتى يتم إنهاؤه صراحةً.") : undefined}
                            rules={[({ getFieldValue }) => ({ validator: (_, v) => {
                              if (!v) return getFieldValue('duration') === 0 ? Promise.resolve() : Promise.reject(new Error(tx("حدد تاريخ الانتهاء أو اختر «غير محدد»")));
                              const start = getFieldValue('startDate');
                              if (start && !v.isAfter(start, 'day')) return Promise.reject(new Error(tx("يجب أن يكون بعد تاريخ البداية")));
                              if (getFieldValue('status') === 'active' && !getFieldValue('autoRenew') && v.isBefore(dayjs(), 'day')) return Promise.reject(new Error(tx("هذا التاريخ مضى وسيظهر العقد منتهياً. إذا كان المستأجر ما زال في الوحدة فاختر «غير محدد».")));
                              return Promise.resolve();
                            } })]}>
                            <DatePicker style={{ width: '100%' }} placeholder={gv('duration') === 0 ? tx("غير محدد") : undefined} onChange={() => form.setFieldsValue({ duration: undefined })} /></Form.Item>
                        )}
                      </Form.Item></Col>
                    <Col xs={24} md={8}><Form.Item name="status" label={tx("حالة العقد")}><Select options={[{ value: 'active', label: tx("نشط — تفعيل الآن") }, { value: 'draft', label: tx("مسودة") }]} /></Form.Item></Col>
                  </Row>
                  <Form.Item noStyle shouldUpdate={(a, b) => a.existing !== b.existing || a.issueInitialInvoice !== b.issueInitialInvoice || a.depositPaid !== b.depositPaid}>
                    {({ getFieldValue }) => period && !period.open && !getFieldValue('existing') && (getFieldValue('issueInitialInvoice') || getFieldValue('depositPaid')) ? (
                      <Alert type="warning" showIcon style={{ marginBottom: 12, borderRadius: 10 }}
                        message={tx("لا توجد فترة مالية مفتوحة بتاريخ بداية العقد {0}{1}", [startStr, period.firstOpen ? tx(" (الفترات مفتوحة من {0})", [d(period.firstOpen)]) : ''])}
                        description={tx("لا يمكن إصدار فاتورة أولية أو سند قبض بهذا التاريخ. إذا كان العقد قائماً قبل النظام فعّل «عقد قائم قبل النظام».")}
                        action={<Button size="small" type="primary" onClick={() => form.setFieldsValue({ existing: true })}>{tx("عقد قائم")}</Button>} />
                    ) : null}
                  </Form.Item>
                  <Form.Item noStyle shouldUpdate={(a, b) => a.duration !== b.duration}>
                    {({ getFieldValue }) => getFieldValue('duration') !== 0 && (
                      <div className="ua-toggle">
                        <div><div className="ua-toggle-title">{tx("تجديد تلقائي")}</div><div className="ua-toggle-desc">{tx("يُجدَّد العقد تلقائياً عند انتهائه")}</div></div>
                        <Form.Item name="autoRenew" valuePropName="checked" noStyle><Switch /></Form.Item>
                      </div>
                    )}
                  </Form.Item>
                </Section>

                <Form.Item noStyle shouldUpdate={(a, b) => a.status !== b.status || a.existing !== b.existing}>
                  {({ getFieldValue }) => getFieldValue('status') === 'active' ? (
                    <Section icon={<DashboardOutlined />} title={tx("القراءة الافتتاحية — العداد {0}", [unit.meter ?? ''])} tone="#1565c0"
                      hint={getFieldValue('existing') ? tx("قراءة العداد اليوم — يُحتسب الاستهلاك في النظام من هذه القراءة") : tx("قراءة العداد يوم استلام الوحدة — بداية احتساب استهلاك هذا المستأجر")}>
                      <Row gutter={12} align="middle" style={{ paddingBottom: 16 }}>
                        <Col xs={24} md={12}>
                          <Form.Item name="openingReading" label={tx("قراءة العداد عند الاستلام")} style={{ marginBottom: 0 }}
                            rules={[{ required: true, message: tx("القراءة الافتتاحية مطلوبة") },
                              { validator: (_, val) => (val == null || !lastRead || val >= lastRead.value ? Promise.resolve() : Promise.reject(new Error(tx("لا يمكن أن تكون أقل من آخر قراءة ({0})", [lastRead.value.toLocaleString()])))) }]}>
                            <InputNumber min={0} size="large" style={{ width: '100%' }} addonAfter={tx("م³")} />
                          </Form.Item>
                        </Col>
                        <Col xs={24} md={12}>
                          <div className="ua-lastread">
                            <div className="k">{tx("آخر قراءة مسجّلة للعداد")}</div>
                            <div className="v">{lastRead ? tx("{0} م³", [lastRead.value.toLocaleString()]) : '—'}</div>
                            <div className="d">{lastRead?.date ? dayjs(lastRead.date).format('YYYY-MM-DD') : tx("لا توجد قراءات بعد")}</div>
                          </div>
                        </Col>
                      </Row>
                    </Section>
                  ) : (
                    <Alert type="info" showIcon style={{ marginBottom: 14, borderRadius: 10 }} message={tx("العقد كمسودة — تُسجَّل القراءة الافتتاحية عند تفعيل العقد.")} />
                  )}
                </Form.Item>

                <Section icon={<DollarOutlined />} title={tx("الرسوم")} hint={tx("اترك الحقل فارغاً إذا لم تنطبق الرسوم")} tone="#8a6d1f">
                  <Row gutter={12}>
                    <Col xs={24} md={12}>
                      <Form.Item name="gasPrice" label={tx("سعر الغاز")} dependencies={['status']}
                        rules={[({ getFieldValue }) => ({ validator: (_, v) => (getFieldValue('status') !== 'active' || (v != null && v > 0) ? Promise.resolve() : Promise.reject(new Error(tx("سعر الغاز مطلوب للعقد النشط")))) })]}>
                        <InputNumber min={0} step={0.1} style={{ width: '100%' }} placeholder="0.00" addonAfter={tx("د.إ / م³")} />
                      </Form.Item>
                    </Col>
                    <Col xs={24} md={12}>{amount('monthlyFee', tx("رسوم الخدمة الشهرية"), 'Monthly service charges')}</Col>
                    <Col xs={24} md={12}>{amount('maintenanceFee', tx("رسوم صيانة شهرية"))}</Col>
                    <Col xs={24} md={12}>{amount('connectionFee', tx("رسوم التوصيل / التسجيل"), tx("مرة واحدة — في الفاتورة الأولية"))}</Col>
                    <Col xs={24} md={12}>{amount('disconnectionFee', tx("رسوم القطع"), tx("مرة واحدة — في الفاتورة الأولية"))}</Col>
                    <Col xs={24} md={12}>{amount('adminFee', tx("رسوم إدارية"), tx("مرة واحدة — في الفاتورة الأولية"))}</Col>
                  </Row>
                </Section>

                <Section icon={<IdcardOutlined />} title={tx("تفاصيل العقد")} hint={tx("تظهر في نموذج العقد المطبوع")} tone="#6a1b9a">
                  <Row gutter={12}>
                    <Col xs={24} md={12}><Form.Item name="serviceType" label={tx("نوع الخدمة")}>
                      <Radio.Group optionType="button" buttonStyle="solid" options={serviceTypeOptions(ref?.lookups?.CONTRACT_SERVICE_TYPE)} />
                    </Form.Item></Col>
                    <Col xs={24} md={12}><Form.Item name="usageType" label={tx("نوع العقد")}>
                      <Radio.Group optionType="button" buttonStyle="solid" options={usageTypeOptions(ref?.lookups?.CONTRACT_USAGE_TYPE)} />
                    </Form.Item></Col>
                    <Col xs={24} md={12}><Form.Item name="billDelivery" label={tx("طريقة استلام الفاتورة")}>
                      <Checkbox.Group options={[{ value: 'email', label: tx("البريد الإلكتروني") }, { value: 'post', label: tx("صندوق البريد") }]} />
                    </Form.Item></Col>
                    <Col xs={24} md={12}><Form.Item name="billingCycleMonths" label={tx("فاتورة واحدة كل")}>
                      <Select options={[1, 2, 3, 6, 12].map(m => ({ value: m, label: m === 1 ? tx("شهر (شهرياً)") : m === 3 ? tx("3 أشهر (ربع سنوي)") : m === 12 ? tx("12 شهراً (سنوي)") : tx("{0} أشهر", [m]) }))} />
                    </Form.Item></Col>
                  </Row>
                </Section>

                <Section icon={<FileTextOutlined />} title={tx("الشروط والأحكام")} tone={PRIMARY}
                  hint={tx("من إعدادات الشروط لعقود توريد الغاز — يمكنك تعديل أي بند أو إضافة بنود خاصة بهذا المستأجر")}>
                  <div style={{ marginBottom: 12 }}>
                    <ContractTermsPicker contractType="supply" value={contractTerms} onChange={setContractTerms} />
                  </div>
                </Section>

                <Section icon={<SafetyCertificateOutlined />} title={tx("الوديعة والفوترة")} tone="#1565c0">
                  <Row gutter={12} align="bottom">
                    <Col xs={24} md={12}>{amount('depositAmount', tx("مبلغ الوديعة"))}</Col>
                    <Col xs={24} md={12}>
                      <div className="ua-toggle">
                        <div><div className="ua-toggle-title">{tx("الوديعة مسددة")}</div><div className="ua-toggle-desc">{tx("تم استلام مبلغ الوديعة")}</div></div>
                        <Form.Item name="depositPaid" valuePropName="checked" noStyle><Switch /></Form.Item>
                      </div>
                    </Col>
                  </Row>
                  <Form.Item noStyle shouldUpdate={(a, b) => a.depositPaid !== b.depositPaid || a.existing !== b.existing || a.depositAmount !== b.depositAmount}>
                    {({ getFieldValue }) => getFieldValue('depositPaid') && Number(getFieldValue('depositAmount') ?? 0) > 0 ? (
                      <Row gutter={12}>
                        <Col xs={24} md={8}>
                          <Form.Item name="depositMethod" label={tx("طريقة استلام الوديعة")} initialValue="cash" rules={[{ required: true }]}>
                            <Select options={DEPOSIT_METHODS} />
                          </Form.Item>
                        </Col>
                        <Col xs={24} md={8}>
                          <Form.Item name="depositDate" label={tx("تاريخ الاستلام")}>
                            <DatePicker style={{ width: '100%' }} format="DD-MM-YYYY" disabledDate={d => d.isAfter(dayjs(), 'day')} placeholder={tx("تاريخ بداية العقد")} />
                          </Form.Item>
                        </Col>
                        <Col xs={24} md={8}>
                          <Form.Item name="depositReference" label={tx("المرجع (رقم الشيك / التحويل)")}>
                            <Input />
                          </Form.Item>
                        </Col>
                        <Col span={24}>
                          <Alert type="info" showIcon style={{ marginBottom: 12 }}
                            message={getFieldValue('existing')
                              ? tx("وديعة مستلمة قبل النظام: تُحفظ بتفاصيلها الأصلية وتُرحّل مرة واحدة كرصيد افتتاحي، بدون سند قبض جديد.")
                              : tx("يُسجَّل سند قبض بالوديعة تلقائياً عند الحفظ (مدين الصندوق / البنك، دائن تأمينات العملاء)")} />
                        </Col>
                      </Row>
                    ) : null}
                  </Form.Item>
                  <Form.Item noStyle shouldUpdate={(a, b) => a.existing !== b.existing}>
                    {({ getFieldValue }) => !getFieldValue('existing') && (
                      <div className="ua-toggle">
                        <div><div className="ua-toggle-title"><FileTextOutlined style={{ marginInlineEnd: 6, color: PRIMARY }} />{tx("إصدار فاتورة أولية")}</div><div className="ua-toggle-desc">{tx("برسوم التوصيل ورسوم القطع والوديعة غير المسددة")}</div></div>
                        <Form.Item name="issueInitialInvoice" valuePropName="checked" noStyle><Switch /></Form.Item>
                      </div>
                    )}
                  </Form.Item>
                  <div className="ua-toggle">
                    <div><div className="ua-toggle-title"><PrinterOutlined style={{ marginInlineEnd: 6, color: PRIMARY }} />{tx("طباعة العقد بعد الحفظ")}</div><div className="ua-toggle-desc">{tx("يفتح عقد توريد الغاز جاهزاً للطباعة والتوقيع")}</div></div>
                    <Form.Item name="printContract" valuePropName="checked" noStyle><Switch /></Form.Item>
                  </div>
                </Section>

                <Form.Item noStyle shouldUpdate>
                  {({ getFieldsValue }) => {
                    const v = getFieldsValue(true);
                    const tenantName = v.mode === 'existing' ? tenants.find(t => t.id === v.tenantId)?.name : v.nameAr;
                    return (
                      <div className="ua-summary">
                        <div><div className="k">{tx("المستأجر")}</div><div className="v">{tenantName || '—'}</div></div>
                        <div><div className="k">{tx("من")}</div><div className="v">{v.startDate ? dayjs(v.startDate).format('YYYY-MM-DD') : '—'}</div></div>
                        <div><div className="k">{tx("إلى")}</div><div className="v">{v.duration === 0 ? endDateText(null) : v.endDate ? dayjs(v.endDate).format('YYYY-MM-DD') : '—'}</div></div>
                        <div><div className="k">{tx("القراءة الافتتاحية")}</div><div className="v">{v.status === 'active' && v.openingReading != null ? tx("{0} م³", [Number(v.openingReading).toLocaleString()]) : '—'}</div></div>
                      </div>
                    );
                  }}
                </Form.Item>
              </div>
            </>
          )}

          {/* ───────── install meter ───────── */}
          {action === 'meter' && (
            <>
              {unit.meterId && <Alert type="warning" showIcon style={{ marginBottom: 14, borderRadius: 10 }} message={tx("الوحدة بها عداد مركّب ({0}) — فك العداد الحالي أولاً.", [unit.meter])} />}
              <Form.Item name="mode" noStyle>
                <ChoiceCards options={[
                  { value: 'existing', icon: <InboxOutlined />, title: tx("من المخزون{0}", [meters.length ? ` (${meters.length})` : '']), desc: tx("اختيار عداد متوفر في المخزون") },
                  { value: 'new', icon: <PlusCircleOutlined />, title: tx("عداد جديد"), desc: tx("يُسجَّل في المخزون ثم يُركّب هنا مباشرة") },
                ]} />
              </Form.Item>
              <Form.Item noStyle shouldUpdate={(a, b) => a.mode !== b.mode}>
                {({ getFieldValue }) => getFieldValue('mode') === 'existing' ? (
                  <Section icon={<InboxOutlined />} title={tx("اختيار العداد")} tone="#d46b08">
                    <Form.Item name="meterId" rules={[{ required: true, message: tx("اختر العداد") }]} extra={meters.length ? undefined : tx("لا توجد عدادات غير مركّبة — اختر «عداد جديد»")}>
                      <Select size="large" showSearch optionFilterProp="label" placeholder={tx("اختر عداداً…")}
                        options={meters.map(x => ({ value: x.id, label: `${x.meterNo}${x.serial ? ` — ${x.serial}` : ''}${x.typeLabel ? ` — ${x.typeLabel}` : ''}${x.brand ? ` — ${x.brand}` : ''}` }))} />
                    </Form.Item>
                  </Section>
                ) : (
                  <Section icon={<FireOutlined />} title={tx("بيانات العداد")} tone="#d46b08">
                    <Row gutter={12}>
                      <Col xs={24} md={12}><Form.Item name="serial" label={tx("الرقم التسلسلي")} rules={[{ required: true, whitespace: true, message: tx("الرجاء إدخال الرقم التسلسلي") }]}><Input placeholder="SN-XXXXXXXX" style={{ direction: 'ltr' }} /></Form.Item></Col>
                      <Col xs={24} md={12}><Form.Item name="meterNo" label={tx("رقم العداد")} extra={tx("فارغ = ترقيم تلقائي (M-0001)")}><Input placeholder={tx("تلقائي")} style={{ direction: 'ltr' }} /></Form.Item></Col>
                      <Col xs={24} md={12}><Form.Item name="type" label={tx("نوع العداد")}><Select options={lk('METER_TYPE')} /></Form.Item></Col>
                      <Col xs={24} md={12}><Form.Item name="brand" label={tx("الشركة المصنعة")}><Input placeholder={tx("مثال: Itron")} /></Form.Item></Col>
                      <Col xs={24} md={12}><Form.Item name="initialReading" label={tx("القراءة الابتدائية")}><InputNumber min={0} style={{ width: '100%' }} addonAfter={tx("م³")} /></Form.Item></Col>
                      <Col xs={24} md={12}><Form.Item name="calibrationDate" label={tx("تاريخ المعايرة")}><DatePicker style={{ width: '100%' }} /></Form.Item></Col>
                      <Col span={24}><Form.Item name="location" label={tx("موقع العداد")}><Input placeholder={tx("مثال: غرفة الغاز — الطابق 1")} /></Form.Item></Col>
                    </Row>
                  </Section>
                )}
              </Form.Item>
              <Section icon={<CalendarOutlined />} title={tx("التركيب")} tone="#d46b08">
                <Row gutter={12} align="bottom">
                  <Col xs={24} md={12}><Form.Item name="installDate" label={tx("تاريخ التركيب")} rules={[{ required: true, message: tx("مطلوب") }]}><DatePicker style={{ width: '100%' }} /></Form.Item></Col>
                  {!unit.contractId && (
                    <Col xs={24} md={12}>
                      <div className="ua-toggle">
                        <div><div className="ua-toggle-title"><UserAddOutlined style={{ marginInlineEnd: 6, color: PRIMARY }} />{tx("إضافة مستأجر بعد التركيب")}</div><div className="ua-toggle-desc">{tx("يُفتح نموذج المستأجر والعقد مباشرة")}</div></div>
                        <Form.Item name="addTenantNext" valuePropName="checked" noStyle><Switch /></Form.Item>
                      </div>
                    </Col>
                  )}
                </Row>
                <div className="ua-note"><HomeOutlined style={{ color: PRIMARY }} /> {tx("العداد يُركّب في الوحدة")} {unit.no} {tx("ويبقى فيها عند تغيير المستأجر — كل مستأجر له قراءة افتتاحية وختامية خاصة به.")}</div>
              </Section>
            </>
          )}

          {/* ───────── record reading ───────── */}
          {action === 'reading' && (
            unit.meterId ? (
              <Section icon={<DatabaseOutlined />} title={tx("العداد {0}", [unit.meter])} hint={tx("الاستهلاك يُحسب تلقائياً = القراءة − القراءة السابقة")} tone="#1565c0">
                <Row gutter={12}>
                  <Col xs={24} md={12}><Form.Item name="readingValue" label={tx("القراءة الحالية")} rules={[{ required: true, message: tx("الرجاء إدخال القراءة") }]}><InputNumber min={0} size="large" style={{ width: '100%' }} addonAfter={tx("م³")} autoFocus /></Form.Item></Col>
                  <Col xs={24} md={12}><Form.Item name="readingDate" label={tx("تاريخ القراءة")} rules={[{ required: true, message: tx("مطلوب") }]}><DatePicker size="large" style={{ width: '100%' }} disabledDate={x => x.isAfter(dayjs(), 'day')} /></Form.Item></Col>
                  <Col xs={24} md={12}><Form.Item name="method" label={tx("طريقة القراءة")}><Select options={lk('READING_METHOD')} /></Form.Item></Col>
                  <Col xs={24} md={12}>
                    <div className="ua-toggle" style={{ marginTop: 30 }}>
                      <div><div className="ua-toggle-title">{tx("عداد جديد / تصفير")}</div><div className="ua-toggle-desc">{tx("فقط إذا كانت القراءة أقل من السابقة")}</div></div>
                      <Form.Item name="allowReset" valuePropName="checked" noStyle><Switch /></Form.Item>
                    </div>
                  </Col>
                  <Col span={24}><Form.Item name="notes" label={tx("ملاحظات")}><Input.TextArea rows={2} placeholder={tx("اختياري")} /></Form.Item></Col>
                  {unit.contractId ? (<>
                    <Col xs={24} md={12}>
                      <div className="ua-toggle">
                        <div><div className="ua-toggle-title">{tx("إصدار فاتورة الاستهلاك مباشرة")}</div><div className="ua-toggle-desc">{tx("تُفوتر كل القراءات غير المفوترة للعقد حتى هذه القراءة × سعر الغاز")}</div></div>
                        <Form.Item name="issueInvoice" valuePropName="checked" noStyle><Switch /></Form.Item>
                      </div>
                    </Col>
                    <Col xs={24} md={12}>
                      <Form.Item noStyle shouldUpdate={(a, b) => a.issueInvoice !== b.issueInvoice}>
                        {({ getFieldValue }) => getFieldValue('issueInvoice') && (
                          <div className="ua-toggle">
                            <div><div className="ua-toggle-title">{tx("طباعة الفاتورة بعد الإصدار")}</div><div className="ua-toggle-desc">{tx("فاتورة ضريبية جاهزة للعميل")}</div></div>
                            <Form.Item name="printInvoice" valuePropName="checked" noStyle><Switch /></Form.Item>
                          </div>)}
                      </Form.Item>
                    </Col>
                  </>) : (
                    <Col span={24}><Alert type="info" showIcon style={{ borderRadius: 10 }} message={tx("لا يوجد عقد نشط على الوحدة — تُسجل القراءة بدون فاتورة.")} /></Col>
                  )}
                </Row>
              </Section>
            ) : <Alert type="warning" showIcon style={{ marginBottom: 14, borderRadius: 10 }} message={tx("لا يوجد عداد مركّب في هذه الوحدة — قم بتركيب عداد أولاً.")} />
          )}

          {/* ───────── service requests: new / track ───────── */}
          {isService && (
            <div className="ua-srtabs" role="tablist">
              <button type="button" role="tab" aria-selected={srTab === 'new'} className={`ua-srtab${srTab === 'new' ? ' on' : ''}`} onClick={() => setSrTab('new')}>
                <ToolOutlined /> {tx("طلب جديد")}
              </button>
              <button type="button" role="tab" aria-selected={srTab === 'track'} className={`ua-srtab${srTab === 'track' ? ' on' : ''}`} onClick={() => setSrTab('track')}>
                <UnorderedListOutlined /> {tx("متابعة الطلبات")}
                {srCounts && <span className={`cnt${srCounts.open ? '' : ' zero'}`} title={tx("الطلبات المفتوحة")}>{srCounts.open}</span>}
              </button>
            </div>
          )}
          {isService && srTab === 'track' && (
            <ServiceRequestTracker unitId={unit.id} highlightId={srHighlight} onChanged={onSaved}
              onNew={() => { setSrHighlight(null); setSrTab('new'); }} onCounts={(open, total) => setSrCounts({ open, total })} />
          )}
          {isService && srTab === 'new' && (
            <>
              <div className="ua-flowcard">
                <div className="ua-flowcard-head">
                  <span>{tx("مسار الطلب")}</span>
                  <span>{tx("يبدأ بحالة:")} <b style={{ color: srAssignId ? '#1565c0' : '#d46b08' }}>{srAssignId ? tx("قيد التنفيذ") : tx("معلق")}</b></span>
                </div>
                <SrFlow status={srAssignId ? 'in_progress' : 'pending'} preview />
              </div>
              <div className="ua-summary" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
                <div><div className="k">{tx("الوحدة")}</div><div className="v">{unit.no}</div></div>
                <div><div className="k">{tx("المستأجر")}</div><div className="v">{unit.tenant ?? '—'}</div></div>
                <div><div className="k">{tx("العداد")}</div><div className="v" style={{ fontFamily: 'monospace' }}>{unit.meter ?? '—'}</div></div>
              </div>

              <Section icon={<ToolOutlined />} title={tx("نوع الطلب")} hint={tx("اختر النوع — تُضبط الأولوية تلقائياً ويمكنك تغييرها")}>
                <Form.Item name="srType" rules={[{ required: true, message: tx("اختر نوع الطلب") }]}>
                  <SrTypeCards onPick={t => form.setFieldsValue({ priority: t.priority })} />
                </Form.Item>
              </Section>

              <Section icon={<FileTextOutlined />} title={tx("التفاصيل")}>
                <Form.Item name="description" label={tx("وصف المشكلة")}
                  dependencies={['srType']}
                  rules={[({ getFieldValue }) => ({ validator: (_, v) => (getFieldValue('srType') !== 'other' || (v && v.trim()) ? Promise.resolve() : Promise.reject(new Error(tx("الرجاء وصف الطلب")))) })]}>
                  <Input.TextArea rows={3} placeholder={tx("اكتب تفاصيل المشكلة أو الخدمة المطلوبة…")} showCount maxLength={500} />
                </Form.Item>
                <Form.Item label={tx("الأولوية")} style={{ marginBottom: 14 }}>
                  <Form.Item name="priority" noStyle>
                    <PriorityPills />
                  </Form.Item>
                </Form.Item>
              </Section>

              <Section icon={<ClockCircleOutlined />} title={tx("الموعد المفضل للزيارة")} hint={tx("اختياري — يظهر لفريق الصيانة في ملاحظات الطلب")}>
                <Row gutter={12}>
                  <Col xs={24} md={8}><Form.Item name="visitDate" label={tx("التاريخ")}><DatePicker style={{ width: '100%' }} disabledDate={x => x.isBefore(dayjs(), 'day')} /></Form.Item></Col>
                  <Col xs={24} md={8}><Form.Item name="visitSlot" label={tx("الوقت")}><Select options={VISIT_SLOTS} /></Form.Item></Col>
                  <Col xs={24} md={8}><Form.Item name="contactPhone" label={tx("هاتف التواصل")}><Input prefix={<PhoneOutlined style={{ color: '#bbb' }} />} placeholder="+971 50 000 0000" style={{ direction: 'ltr' }} /></Form.Item></Col>
                  <Col span={24}><Form.Item name="notes" label={tx("ملاحظات إضافية")}><Input.TextArea rows={2} placeholder={tx("مثال: الاتصال قبل الحضور / المفتاح لدى الحارس")} /></Form.Item></Col>
                </Row>
              </Section>

              <Section icon={<UserSwitchOutlined />} title={tx("الإسناد")} hint={tx("اختياري — إسناد الطلب الآن ينقله مباشرة إلى «قيد التنفيذ»، ويمكن إسناده لاحقاً من «متابعة الطلبات»")} tone="#1565c0">
                <div style={{ marginBottom: 14 }}>
                  <AssigneePicker allowNone assignees={assignees} kind={srAssignKind} onKind={setSrAssignKind} value={srAssignId} onChange={setSrAssignId} />
                </div>
              </Section>
            </>
          )}

          {/* ───────── record payment ───────── */}
          {action === 'payment' && (
            !unit.tenantId ? <Alert type="warning" showIcon style={{ marginBottom: 14, borderRadius: 10 }} message={tx("لا يوجد مستأجر في هذه الوحدة.")} /> : (
            <>
              <div className="ua-summary" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
                <div><div className="k">{tx("العميل")}</div><div className="v">{unit.tenant}</div></div>
                <div><div className="k">{tx("الفواتير المفتوحة")}</div><div className="v">{openInvoices.length}</div></div>
                <div><div className="k">{tx("إجمالي المستحق")}</div><div className="v" style={{ color: totalDue > 0 ? '#c62828' : PRIMARY }}>{tx("{0} د.إ", [totalDue.toLocaleString()])}</div></div>
              </div>
              {credit > 0 && <Alert type="info" showIcon style={{ marginBottom: 14, borderRadius: 10 }} message={tx("للعميل رصيد دائن غير مخصص: {0}", [money(credit)])} />}
              {contractInfo && !contractInfo.depositPaid && Number(contractInfo.depositAmount ?? 0) > 0 && (
                <Alert type="warning" showIcon style={{ marginBottom: 14, borderRadius: 10 }}
                  message={tx("الوديعة {0} غير مسددة", [money(contractInfo.depositAmount)])}
                  description={tx("إذا استُلمت قبل استخدام هذا النظام فلا تسجلها كدفعة جديدة.")}
                  action={<Button size="small" onClick={() => setDepositOpen(true)}>{tx("استُلمت قبل النظام")}</Button>} />
              )}
              <DepositBeforeSystemModal open={depositOpen} contract={contractInfo} onClose={() => setDepositOpen(false)} onSaved={() => { setReload(k => k + 1); onSaved?.(); }} />
              <Form.Item name="alloc" noStyle>
                <ChoiceCards options={[
                  { value: 'auto', icon: <OrderedListOutlined />, title: tx("سداد تلقائي"), desc: tx("تُسدَّد الفواتير الأقدم أولاً") },
                  { value: 'invoice', icon: <FileTextOutlined />, title: tx("فاتورة محددة"), desc: tx("اختيار الفاتورة التي تُسدَّد") },
                ]} />
              </Form.Item>
              <Section icon={<WalletOutlined />} title={tx("بيانات الدفعة")}>
                <Row gutter={12}>
                  <Form.Item noStyle shouldUpdate={(a, b) => a.alloc !== b.alloc}>
                    {({ getFieldValue }) => getFieldValue('alloc') === 'invoice' && (
                      <Col span={24}>
                        <Form.Item name="invoiceId" label={tx("الفاتورة")} rules={[{ required: true, message: tx("اختر الفاتورة") }]}>
                          <Select placeholder={openInvoices.length ? tx("اختر فاتورة مفتوحة") : tx("لا توجد فواتير مفتوحة")}
                            onChange={(id: number) => { const inv = openInvoices.find(i => i.id === id); if (inv) form.setFieldsValue({ amount: inv.balance }); }}
                            options={openInvoices.map(i => ({ value: i.id, label: tx("{0} — مستحق {1} — يستحق {2}", [i.no, money(i.balance), d(i.dueDate)]) }))} />
                        </Form.Item>
                      </Col>
                    )}
                  </Form.Item>
                  <Col xs={24} md={12}>
                    <Form.Item name="amount" label={tx("المبلغ المستلم")} rules={[{ required: true, message: tx("أدخل المبلغ") }, { type: 'number', min: 0.01, message: tx("المبلغ يجب أن يكون أكبر من صفر") }]}>
                      <InputNumber min={0} size="large" style={{ width: '100%' }} addonAfter={tx("د.إ")} autoFocus
                        formatter={x => `${x ?? ''}`.replace(/\B(?=(\d{3})+(?!\d))/g, ',')} parser={x => (x ? Number(x.replace(/,/g, '')) : (null as any))} />
                    </Form.Item>
                  </Col>
                  <Col xs={24} md={12}><Form.Item name="date" label={tx("تاريخ الدفع")} rules={[{ required: true, message: tx("مطلوب") }]}><DatePicker size="large" style={{ width: '100%' }} disabledDate={x => x.isAfter(dayjs(), 'day')} /></Form.Item></Col>
                  <Col xs={24} md={12}><Form.Item name="method" label={tx("طريقة الدفع")}><Select options={lk('PAYMENT_METHOD')} /></Form.Item></Col>
                  <Col xs={24} md={12}><Form.Item name="reference" label={tx("المرجع")} extra={tx("رقم الشيك / التحويل")}><Input style={{ direction: 'ltr' }} /></Form.Item></Col>
                  <Col span={24}><Form.Item name="notes" label={tx("ملاحظات")}><Input.TextArea rows={2} placeholder={tx("اختياري")} /></Form.Item></Col>
                </Row>
                <div className="ua-toggle">
                  <div><div className="ua-toggle-title"><PrinterOutlined style={{ marginInlineEnd: 6, color: PRIMARY }} />{tx("طباعة سند القبض بعد الحفظ")}</div><div className="ua-toggle-desc">{tx("يُفتح الإيصال جاهزاً للطباعة")}</div></div>
                  <Form.Item name="print" valuePropName="checked" noStyle><Switch /></Form.Item>
                </div>
              </Section>
            </>
          ))}

          {/* ───────── terminate contract ───────── */}
          {action === 'terminate' && (
            !unit.contractId ? <Alert type="info" showIcon style={{ marginBottom: 14, borderRadius: 10 }} message={tx("لا يوجد عقد نشط لهذه الوحدة.")} /> : (
            <>
              <div className="ua-summary" style={{ gridTemplateColumns: 'repeat(3, 1fr)', background: '#fff5f5', borderColor: '#ffccc7' }}>
                <div><div className="k">{tx("المستأجر")}</div><div className="v">{unit.tenant ?? '—'}</div></div>
                <div><div className="k">{tx("العقد")}</div><div className="v">{unit.contractNo}</div></div>
                <div><div className="k">{tx("الرصيد المستحق")}</div><div className="v" style={{ color: (contractInfo?.balanceAmount ?? 0) > 0 ? '#c62828' : PRIMARY }}>{contractInfo ? tx("{0} د.إ", [Number(contractInfo.balanceAmount ?? 0).toLocaleString()]) : '…'}</div></div>
              </div>
              {(contractInfo?.balanceAmount ?? 0) > 0 && (
                <Alert type="warning" showIcon icon={<WarningOutlined />} style={{ marginBottom: 14, borderRadius: 10 }}
                  message={tx("على المستأجر رصيد مستحق {0} — يبقى الرصيد على حسابه بعد إنهاء العقد.", [money(contractInfo!.balanceAmount)])} />
              )}
              {unit.meterId && (
                <Section icon={<DashboardOutlined />} title={tx("القراءة الختامية — العداد {0}", [unit.meter ?? ''])} tone="#1565c0"
                  hint={tx("قراءة العداد يوم تسليم الوحدة — نهاية احتساب استهلاك المستأجر")}>
                  <Row gutter={12} align="middle">
                    <Col xs={24} md={12}>
                      <Form.Item name="closingReading" label={tx("قراءة العداد عند التسليم")} style={{ marginBottom: 0 }}
                        rules={[{ required: true, message: tx("القراءة الختامية مطلوبة") },
                          { validator: (_, val) => (val == null || !lastRead || val >= lastRead.value ? Promise.resolve() : Promise.reject(new Error(tx("لا يمكن أن تكون أقل من آخر قراءة ({0})", [lastRead.value.toLocaleString()])))) }]}>
                        <InputNumber min={0} size="large" style={{ width: '100%' }} addonAfter={tx("م³")} />
                      </Form.Item>
                    </Col>
                    <Col xs={24} md={12}>
                      <Form.Item noStyle shouldUpdate={(a, b) => a.closingReading !== b.closingReading}>
                        {({ getFieldValue }) => {
                          const cr = getFieldValue('closingReading');
                          const diff = cr != null && lastRead ? Math.max(0, cr - lastRead.value) : null;
                          return (
                            <div className="ua-lastread">
                              <div className="k">{tx("آخر قراءة:")} {lastRead ? tx("{0} م³", [lastRead.value.toLocaleString()]) : '—'}</div>
                              <div className="v">{diff != null ? tx("+{0} م³", [diff.toLocaleString()]) : '—'}</div>
                              <div className="d">{tx("استهلاك منذ آخر قراءة")}</div>
                            </div>
                          );
                        }}
                      </Form.Item>
                    </Col>
                  </Row>
                  <div className="ua-toggle" style={{ marginTop: 12 }}>
                    <div><div className="ua-toggle-title"><FileTextOutlined style={{ marginInlineEnd: 6, color: PRIMARY }} />{tx("إصدار الفاتورة النهائية")}</div><div className="ua-toggle-desc">{tx("فوترة كل الاستهلاك غير المفوتر حتى القراءة الختامية")}</div></div>
                    <Form.Item name="finalInvoice" valuePropName="checked" noStyle><Switch /></Form.Item>
                  </div>
                  <Form.Item noStyle shouldUpdate={(a, b) => a.finalInvoice !== b.finalInvoice}>
                    {({ getFieldValue }) => getFieldValue('finalInvoice') && (
                      <div className="ua-toggle">
                        <div><div className="ua-toggle-title"><PrinterOutlined style={{ marginInlineEnd: 6, color: PRIMARY }} />{tx("طباعة الفاتورة النهائية")}</div><div className="ua-toggle-desc">{tx("تُفتح جاهزة للطباعة بعد الإنهاء")}</div></div>
                        <Form.Item name="print" valuePropName="checked" noStyle><Switch /></Form.Item>
                      </div>
                    )}
                  </Form.Item>
                </Section>
              )}
              <Section icon={<DollarOutlined />} title={tx("حساب المستأجر للتسوية")} tone="#1565c0"
                hint={tx("رقم الآيبان لإعادة باقي التأمين — اختياري هنا، ومطلوب عند التسوية بتحويل بنكي")}>
                <SettlementAccountFields />
              </Section>
              <Section icon={<StopOutlined />} title={tx("بيانات الإنهاء")} hint={tx("تصبح الوحدة شاغرة ويبقى العداد مركّباً فيها")} tone="#c62828">
                <Row gutter={12}>
                  <Col xs={24} md={12}><Form.Item name="date" label={tx("تاريخ الإنهاء")} rules={[{ required: true, message: tx("مطلوب") }]}><DatePicker style={{ width: '100%' }} /></Form.Item></Col>
                  <Col span={24}><Form.Item name="reason" label={tx("سبب الإنهاء")} rules={[{ required: true, whitespace: true, message: tx("الرجاء ذكر السبب") }]}><Input.TextArea rows={2} placeholder={tx("مثال: انتقال المستأجر / انتهاء الإيجار")} /></Form.Item></Col>
                </Row>
                <div className="ua-toggle">
                  <div><div className="ua-toggle-title"><UserAddOutlined style={{ marginInlineEnd: 6, color: PRIMARY }} />{tx("إضافة مستأجر جديد بعد الإنهاء")}</div><div className="ua-toggle-desc">{tx("يُفتح نموذج المستأجر الجديد مباشرة")}</div></div>
                  <Form.Item name="addNext" valuePropName="checked" noStyle><Switch /></Form.Item>
                </div>
                <Form.Item name="confirm" valuePropName="checked" rules={[{ validator: (_, v) => (v ? Promise.resolve() : Promise.reject(new Error(tx("يجب تأكيد الإنهاء")))) }]}>
                  <Checkbox>{tx("أؤكد إنهاء عقد")} {unit.contractNo} {tx("للمستأجر")} {unit.tenant}</Checkbox>
                </Form.Item>
              </Section>
            </>
          ))}

          {/* ───────── consumption invoice ───────── */}
          {action === 'invoice' && (
            !unit.contractId ? <Alert type="info" showIcon style={{ marginBottom: 14, borderRadius: 10 }} message={tx("لا يوجد عقد نشط — لا يمكن إصدار فاتورة.")} /> : (
            <Section icon={<FileTextOutlined />} title={tx("فترة الفوترة")} hint={tx("تُفوتر القراءات غير المفوترة × سعر الغاز + الرسوم الشهرية للفترة")}>
              <Row gutter={12}>
                <Col xs={24} md={12}><Form.Item name="periodStart" label={tx("من")} rules={[{ required: true, message: tx("مطلوب") }]}><DatePicker style={{ width: '100%' }} /></Form.Item></Col>
                <Col xs={24} md={12}><Form.Item name="periodEnd" label={tx("إلى")} dependencies={['periodStart']}
                  rules={[{ required: true, message: tx("مطلوب") }, ({ getFieldValue }) => ({ validator: (_, v) => (!v || !getFieldValue('periodStart') || !v.isBefore(getFieldValue('periodStart'), 'day') ? Promise.resolve() : Promise.reject(new Error(tx("يجب أن تكون بعد تاريخ البداية")))) })]}>
                  <DatePicker style={{ width: '100%' }} /></Form.Item></Col>
              </Row>
              <div className="ua-toggle">
                <div><div className="ua-toggle-title">{tx("إصدار الفاتورة مباشرة")}</div><div className="ua-toggle-desc">{tx("إيقافها يحفظ الفاتورة كمسودة")}</div></div>
                <Form.Item name="issue" valuePropName="checked" noStyle><Switch /></Form.Item>
              </div>
              <div className="ua-toggle">
                <div><div className="ua-toggle-title"><PrinterOutlined style={{ marginInlineEnd: 6, color: PRIMARY }} />{tx("طباعة الفاتورة بعد الإصدار")}</div><div className="ua-toggle-desc">{tx("فاتورة ضريبية جاهزة للعميل")}</div></div>
                <Form.Item name="print" valuePropName="checked" noStyle><Switch /></Form.Item>
              </div>
            </Section>
          ))}
        </div>
      </Form>

      {/* footer */}
      <div className="ua-foot">
        <Button onClick={onClose} disabled={saving} style={{ borderRadius: 8 }}>{isService && srTab === 'track' ? tx("رجوع لتفاصيل الوحدة") : tx("إلغاء")}</Button>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {isTenant && !noMeter && <div className="ua-dots"><span className={step === 0 ? 'on' : ''} /><span className={step === 1 ? 'on' : ''} /></div>}
          {isTenant && step > 0 && <Button onClick={() => setStep(0)} disabled={saving} style={{ borderRadius: 8 }}>{tx("السابق")}</Button>}
          {isService && srTab === 'track' ? null : noMeter ? null : step < lastStep
            ? <Button type="primary" onClick={next} style={{ background: PRIMARY, borderColor: PRIMARY, borderRadius: 8, minWidth: 110, fontWeight: 600 }}>{tx("التالي")}</Button>
            : <Button type="primary" icon={<CheckCircleOutlined />} loading={saving} disabled={blocked} onClick={save}
                danger={action === 'terminate'}
                style={{ background: blocked ? undefined : action === 'terminate' ? '#c62828' : PRIMARY, borderColor: blocked ? undefined : action === 'terminate' ? '#c62828' : PRIMARY, borderRadius: 8, minWidth: 140, fontWeight: 600 }}>{meta.ok}</Button>}
        </div>
      </div>
    </div>
  );
};

export default UnitActionModal;
