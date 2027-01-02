import { useEffect, useState } from 'react';
import { Modal, Form, InputNumber, Select, DatePicker, Switch, Row, Col, Checkbox, Radio, Typography, Tag, Input, Alert, message } from 'antd';
import { ToolOutlined } from '@ant-design/icons';
import dayjs, { type Dayjs } from 'dayjs';
import ContractTermsPicker from '../../components/ContractTermsPicker';
import { toTermInputs, type ContractTermItem } from '../../api/terms';
import { api, errorMessage } from '../../api/client';
import { PRIMARY } from './forms';
import AmcPlanTable from '../Buildings/AmcPlanTable';
import { amcPlan, amcPlanProblem, type AmcPlanLine } from '../../utils/amcPlan';
import { tx } from '../../utils/tx';

const { Text } = Typography;

/**
 * Service & maintenance contract (AMC) of a villa / restaurant — the essentials of the building AMC wizard
 * (AddAmcContractModal) on one card: period, value + payment plan, visits, response time, services, terms.
 * Saved with POST /amc-contracts { buildingId, premisesId } — a restaurant's AMC is linked to the restaurant itself.
 */

// same choices as AddAmcContractModal (copied so the building component stays untouched)
export const AMC_SERVICES = [
  { id: 'pipe_inspect', label: tx("فحص مواسير الغاز وكشف التسريبات"), recommended: true },
  { id: 'tank_inspect', label: tx("فحص سلامة الخزانات والصمامات"), recommended: true },
  { id: 'meter_connect', label: tx("فحص نقاط الاتصال بالعدادات"), recommended: true },
  { id: 'safety_report', label: tx("إصدار تقرير سلامة سنوي"), recommended: true },
  { id: 'meter_calib', label: tx("معايرة العدادات الذكية"), recommended: false },
  { id: 'pressure_test', label: tx("اختبارات ضغط المواسير"), recommended: false },
  { id: 'regulator', label: tx("صيانة منظمات الضغط"), recommended: false },
  { id: 'emergency_kit', label: tx("توفير معدات طوارئ في الموقع"), recommended: false },
  { id: 'training', label: tx("تدريب الموظفين على السلامة"), recommended: false },
  { id: 'cctv_gas', label: tx("مراقبة أنظمة الاستشعار الذكية"), recommended: false },
];
const AMC_EXCLUDED = [tx("الإصلاحات الهيكلية للمبنى"), tx("استبدال الخزانات بالكامل"), tx("أعمال الكهرباء غير المتعلقة بالغاز")];
export const VISIT_FREQ = [
  { value: 'monthly', label: tx("شهري"), count: 12 },
  { value: 'bimonthly', label: tx("كل شهرين"), count: 6 },
  { value: 'quarterly', label: tx("ربع سنوي"), count: 4 },
  { value: 'semi_annual', label: tx("نصف سنوي"), count: 2 },
  { value: 'annual', label: tx("سنوي"), count: 1 },
];
const PAYMENT_FREQ = [
  { value: 'annual', label: tx("دفعة واحدة سنوياً"), n: 1 },
  { value: 'semi', label: tx("نصف سنوي — دفعتان"), n: 2 },
  { value: 'quarterly', label: tx("ربع سنوي — 4 دفعات"), n: 4 },
  { value: 'monthly', label: tx("شهري — 12 دفعة"), n: 12 },
];
const RESPONSE = [{ value: 2, label: tx("2 ساعة") }, { value: 4, label: tx("4 ساعات") }, { value: 8, label: tx("8 ساعات") }, { value: 24, label: tx("24 ساعة") }];

export const amcDefaults = () => ({
  startDate: dayjs(), endDate: dayjs().add(1, 'year').subtract(1, 'day'), paymentFreq: 'annual', visitFrequency: 'quarterly',
  responseTimeHours: 4, emergencyIncluded: true, services: AMC_SERVICES.filter(s => s.recommended).map(s => s.id),
});

/** Payments of all the contract years. */
export function amcSchedule(start: Dayjs, end: Dayjs, annual: number, freq: string) {
  return amcPlan(start, end, annual, (PAYMENT_FREQ.find(o => o.value === freq) ?? PAYMENT_FREQ[0]).n);
}

/** Form values under `prefix` + chosen terms → POST /amc-contracts body (without buildingId / premisesId). */
export function amcBody(v: any, terms: ContractTermItem[] | undefined) {
  const start: Dayjs = v.startDate;
  const end: Dayjs = v.endDate ?? start.add(1, 'year').subtract(1, 'day');
  const visit = VISIT_FREQ.find(o => o.value === v.visitFrequency) ?? VISIT_FREQ[2];
  const annual = Number(v.annualValue);
  const plan: AmcPlanLine[] = v.plan?.length ? v.plan : amcSchedule(start, end, annual, v.paymentFreq ?? 'annual');
  const problem = amcPlanProblem(plan, start, end, annual);
  if (problem) throw new Error(problem);
  return {
    vendorId: null, ownerPartyId: null,
    startDate: start.format('YYYY-MM-DD'), endDate: end.format('YYYY-MM-DD'), annualValue: Number(v.annualValue),
    visitFrequency: visit.value, visitsTotal: null, responseTimeHours: v.responseTimeHours ?? null, emergencyIncluded: !!v.emergencyIncluded,
    notes: v.notes?.trim() || null,
    scope: AMC_SERVICES.filter(s => (v.services ?? []).includes(s.id)).map(s => s.label), excludedScope: AMC_EXCLUDED,
    terms: toTermInputs(terms ?? []).map(t => ({ type: t.category, text: t.text, templateId: t.templateId })),
    paymentSchedule: plan,
    generateVisits: true, autoPaymentSchedule: false,
  };
}

/** The AMC fields under form path `prefix` (e.g. ['amc']). */
export function AmcFields({ prefix, terms, onTermsChange }: { prefix: string[]; terms?: ContractTermItem[]; onTermsChange: (t: ContractTermItem[]) => void }) {
  const form = Form.useFormInstance();
  const p = (n: string) => [...prefix, n];
  const start = Form.useWatch(p('startDate'), form) as Dayjs | undefined;
  const annual = Form.useWatch(p('annualValue'), form) as number | undefined;
  const freq = Form.useWatch(p('paymentFreq'), form) as string | undefined;
  const end = Form.useWatch(p('endDate'), form) as Dayjs | undefined;
  // rebuilt when start / end / value / frequency change, so what the user edited is kept until then
  const key = start && end && annual ? `${start.format('YYYY-MM-DD')}|${end.format('YYYY-MM-DD')}|${annual}|${freq ?? 'annual'}` : '';
  useEffect(() => {
    form.setFieldValue(p('plan'), key ? amcSchedule(start!, end!, Number(annual), freq ?? 'annual') : []);
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <Row gutter={12}>
        <Col xs={12} md={6}><Form.Item name={p('startDate')} label={tx("بداية العقد")} rules={[{ required: true, message: tx("التاريخ") }]}><DatePicker style={{ width: '100%' }} /></Form.Item></Col>
        <Col xs={12} md={6}><Form.Item name={p('endDate')} label={tx("نهاية العقد")} dependencies={[p('startDate')]}
          rules={[{ required: true, message: tx("التاريخ") }, ({ getFieldValue }) => ({ validator: (_, v) => (!v || !getFieldValue(p('startDate')) || v.isAfter(getFieldValue(p('startDate')), 'day') ? Promise.resolve() : Promise.reject(new Error(tx("بعد تاريخ البداية")))) })]}>
          <DatePicker style={{ width: '100%' }} /></Form.Item></Col>
        <Col xs={12} md={6}><Form.Item name={p('annualValue')} label={tx("القيمة السنوية (قبل الضريبة)")} rules={[{ required: true, message: tx("القيمة مطلوبة") }]}>
          <InputNumber min={1} style={{ width: '100%' }} addonAfter={tx("د.إ")} /></Form.Item></Col>
        <Col xs={12} md={6}><Form.Item name={p('paymentFreq')} label={tx("خطة الدفع")}><Select options={PAYMENT_FREQ.map(o => ({ value: o.value, label: o.label }))} /></Form.Item></Col>
      </Row>
      <Form.Item name={p('visitFrequency')} label={tx("تكرار زيارات الصيانة")} rules={[{ required: true }]}>
        <Radio.Group optionType="button" buttonStyle="solid" options={VISIT_FREQ.map(o => ({ value: o.value, label: `${o.label} (${o.count})` }))} />
      </Form.Item>
      <Row gutter={12}>
        <Col xs={12} md={6}><Form.Item name={p('responseTimeHours')} label={tx("زمن الاستجابة")}><Select options={RESPONSE} /></Form.Item></Col>
        <Col xs={12} md={6}><Form.Item name={p('emergencyIncluded')} label={tx("يشمل الطوارئ")} valuePropName="checked"><Switch /></Form.Item></Col>
        <Col xs={24} md={12}><Form.Item name={p('notes')} label={tx("ملاحظات العقد")}><Input /></Form.Item></Col>
      </Row>
      <Form.Item name={p('services')} label={tx("نطاق الخدمات")} rules={[{ required: true, type: 'array', min: 1, message: tx("اختر خدمة واحدة على الأقل") }]}>
        <Checkbox.Group style={{ width: '100%' }}>
          <Row gutter={[8, 6]}>{AMC_SERVICES.map(s => <Col xs={24} md={12} key={s.id}><Checkbox value={s.id}>{s.label}{s.recommended && <Tag color="green" style={{ marginInlineStart: 6, fontSize: 10 }}>{tx("موصى")}</Tag>}</Checkbox></Col>)}</Row>
        </Checkbox.Group>
      </Form.Item>
      <Form.Item name={p('plan')} label={tx("خطة الدفعات لكل سنوات العقد")} valuePropName="plan" hidden={!key}
        rules={[{ validator: (_, x: AmcPlanLine[] | undefined) => {
          const problem = x?.length && start && end ? amcPlanProblem(x, start, end, Number(annual)) : null;
          return problem ? Promise.reject(new Error(problem)) : Promise.resolve();
        } }]}>
        <AmcPlanTable start={start} end={end} />
      </Form.Item>
      <Text strong style={{ display: 'block', marginBottom: 8 }}>{tx("الشروط والأحكام")}</Text>
      <ContractTermsPicker contractType="amc" value={terms} onChange={onTermsChange} />
    </>
  );
}

/** «عقد صيانة جديد» on a restaurant / villa profile. site = GET /premises/{id}. */
export function PremisesAmcModal({ site, open, onClose, onSaved }: { site: any; open: boolean; onClose: () => void; onSaved: () => void }) {
  const [form] = Form.useForm();
  const [terms, setTerms] = useState<ContractTermItem[] | undefined>(undefined);
  const [saving, setSaving] = useState(false);
  useEffect(() => { if (open) { form.resetFields(); form.setFieldsValue({ amc: amcDefaults() }); setTerms(undefined); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const submit = async () => {
    const v = await form.validateFields().catch(e => { message.warning(e?.errorFields?.[0]?.errors?.[0] ?? tx("أكمل الحقول المطلوبة")); return null; });
    if (!v) return;
    setSaving(true);
    try {
      const r = await api<{ id: number; contractNo: string; invoiceWarning?: string }>('/amc-contracts', { body: { ...amcBody(v.amc, terms), buildingId: site.building?.id, premisesId: site.id } });
      message.success(tx("تم إنشاء عقد الصيانة {0}", [r.contractNo]));
      if (r.invoiceWarning) message.warning(r.invoiceWarning, 8);
      onSaved();
    } catch (e) { message.error(errorMessage(e), 7); }
    finally { setSaving(false); }
  };
  return (
    <Modal open={open} onCancel={onClose} onOk={submit} confirmLoading={saving} width={Math.min(window.innerWidth - 24, 900)} destroyOnHidden centered
      title={<span><ToolOutlined style={{ color: PRIMARY }} /> {tx("عقد صيانة جديد —")} {site?.code}</span>} okText={tx("حفظ العقد")} cancelText={tx("إلغاء")} okButtonProps={{ style: { background: PRIMARY } }}>
      <Alert type="info" showIcon style={{ margin: '8px 0 12px', borderRadius: 8 }}
        message={site?.type === 'restaurant' ? tx("عقد الصيانة خاص بهذا المطعم فقط — لا يُحسب كعقد للمبنى الذي يقع فيه.") : tx("عقد الصيانة للفيلا (المالك هو الطرف الأول).")} />
      <Form form={form} layout="vertical">
        <AmcFields prefix={['amc']} terms={terms} onTermsChange={setTerms} />
      </Form>
    </Modal>
  );
}
