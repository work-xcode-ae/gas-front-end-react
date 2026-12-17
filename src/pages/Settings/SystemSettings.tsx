import { useCallback, useEffect, useState, type ReactNode } from 'react';
import {
  Card, Row, Col, Form, Input, InputNumber, Select, Switch, Button, Table, Modal, Tag, Typography, Upload, Space, Popconfirm, Empty, Spin,
  message, Tabs, Alert, Image,
} from 'antd';
import {
  BankOutlined, ApartmentOutlined, DollarOutlined, FireOutlined, NumberOutlined, UnorderedListOutlined, SaveOutlined, UploadOutlined,
  PlusOutlined, EditOutlined, DeleteOutlined,
} from '@ant-design/icons';
import { API_BASE, api, apiUpload, errorMessage, type Paged } from '../../api/client';
import { refreshBranding } from '../../api/branding';
import { clearReferenceCache, locName, useReference } from '../../api/reference';
import { useAuth } from '../../auth/AuthContext';
import LookupListSettings from './LookupListSettings';
import { phoneRule, arabicRule, englishRule } from '../../utils/validators';
import { tx } from '../../utils/tx';

/** Lookup lists hidden from settings for now (not relevant to gas/petrol work). Still in the API. */
const HIDDEN_LOOKUP_TYPES = ['KITCHEN_TYPE'];

const { Text } = Typography;

// ═════════════ company profile + branding ═════════════
function CompanySection({ canManage }: { canManage: boolean }) {
  const { data: ref } = useReference('ar');
  const [company, setCompany] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [form] = Form.useForm();
  const load = useCallback(() => {
    setLoading(true);
    api<Paged<any>>('/companies', { query: { pageSize: 0 } })
      .then(r => { const c = r.items[0] ?? null; setCompany(c); if (c) form.setFieldsValue(c); })
      .catch(e => message.error(errorMessage(e))).finally(() => setLoading(false));
  }, [form]);
  useEffect(() => { load(); }, [load]);

  const save = async () => {
    const v = await form.validateFields();
    setSaving(true);
    try {
      if (company) await api(`/companies/${company.id}`, { method: 'PUT', body: { ...company, ...v } });
      else await api('/companies', { method: 'POST', body: { ...v, isActive: true } });
      message.success(tx("تم حفظ بيانات الشركة")); load(); refreshBranding();
    } catch (e) { message.error(errorMessage(e), 6); } finally { setSaving(false); }
  };
  const upload = async (kind: 'logo' | 'logo_dark' | 'stamp' | 'letterhead', file: File) => {
    if (!company) { message.warning(tx("احفظ بيانات الشركة أولاً")); return; }
    const fd = new FormData(); fd.append('file', file);
    try { await apiUpload(`/companies/${company.id}/branding/${kind}`, fd); message.success(tx("تم رفع الصورة")); load(); refreshBranding(); }
    catch (e) { message.error(errorMessage(e), 6); }
  };
  const img = (path?: string | null) => (path ? `${API_BASE}/files/${path}` : undefined);

  if (loading) return <Spin />;
  return (
    <Row gutter={[16, 16]}>
      <Col xs={24} lg={15}>
        <Card size="small" bordered={false} style={{ borderRadius: 10 }} title={<Text strong>{tx("بيانات الشركة")}</Text>}
          extra={canManage && <Button type="primary" icon={<SaveOutlined />} loading={saving} onClick={save}>{tx("حفظ")}</Button>}>
          <Form form={form} layout="vertical" disabled={!canManage}>
            <Row gutter={12}>
              <Col span={12}><Form.Item name="nameAr" label={tx("اسم الشركة بالعربية")} rules={[arabicRule, { required: true, message: tx("مطلوب") }]}><Input /></Form.Item></Col>
              <Col span={12}><Form.Item name="nameEn" label={tx("اسم الشركة بالإنجليزية")} rules={[englishRule, { required: true, message: tx("مطلوب") }]}><Input dir="ltr" /></Form.Item></Col>
              <Col span={8}><Form.Item name="code" label={tx("الرمز")} rules={[{ required: true, message: tx("مطلوب") }]}><Input dir="ltr" /></Form.Item></Col>
              <Col span={8}><Form.Item name="trn" label={tx("الرقم الضريبي (TRN)")}><Input dir="ltr" /></Form.Item></Col>
              <Col span={8}><Form.Item name="baseCurrencyId" label={tx("العملة الأساسية")}>
                <Select allowClear options={(ref?.currencies ?? []).map(c => ({ value: c.id, label: `${c.code} — ${locName(c, true)}` }))} /></Form.Item></Col>
              <Col span={8}><Form.Item name="phone" label={tx("الهاتف")} rules={[phoneRule]}><Input dir="ltr" /></Form.Item></Col>
              <Col span={8}><Form.Item name="email" label={tx("البريد")}><Input dir="ltr" /></Form.Item></Col>
              <Col span={8}><Form.Item name="website" label={tx("الموقع الإلكتروني")}><Input dir="ltr" /></Form.Item></Col>
              <Col span={24}><Form.Item name="address" label={tx("العنوان")}><Input.TextArea rows={2} /></Form.Item></Col>
            </Row>
            <Text strong style={{ display: 'block', margin: '4px 0 10px', color: '#1a5c2a' }}>{tx("بيانات الفاتورة والعقود المطبوعة")}</Text>
            <Row gutter={12}>
              <Col span={8}><Form.Item name="poBox" label={tx("صندوق البريد")}><Input dir="ltr" /></Form.Item></Col>
              <Col span={8}><Form.Item name="fax" label={tx("الفاكس")}><Input dir="ltr" /></Form.Item></Col>
              <Col span={8}><Form.Item name="customerCarePhone" label={tx("خدمة العملاء (Contact us)")}><Input dir="ltr" /></Form.Item></Col>
              <Col span={12}><Form.Item name="cashContactName" label={tx("مسؤول التحصيل النقدي — الاسم")} extra={tx("يظهر في الفاتورة: For paying your invoice by Cash please contact")}><Input dir="ltr" /></Form.Item></Col>
              <Col span={12}><Form.Item name="cashContactMobile" label={tx("مسؤول التحصيل النقدي — الجوال")}><Input dir="ltr" /></Form.Item></Col>
              <Col span={24}><Form.Item name="invoicePaymentNote" label={tx("طرق الدفع (Mode of Payment)")}><Input.TextArea rows={2} dir="ltr" /></Form.Item></Col>
              <Col span={12}><Form.Item name="signatoryNameEn" label={tx("المفوض بالتوقيع (إنجليزي)")} rules={[englishRule]}><Input dir="ltr" /></Form.Item></Col>
              <Col span={12}><Form.Item name="signatoryNameAr" label={tx("المفوض بالتوقيع (عربي)")} rules={[arabicRule]}><Input /></Form.Item></Col>
              <Col span={12}><Form.Item name="signatoryTitleEn" label={tx("صفته (إنجليزي)")} rules={[englishRule]}><Input dir="ltr" placeholder="General Manager" /></Form.Item></Col>
              <Col span={12}><Form.Item name="signatoryTitleAr" label={tx("صفته (عربي)")} rules={[arabicRule]}><Input placeholder={tx("مدير عام المؤسسة")} /></Form.Item></Col>
            </Row>
          </Form>
        </Card>
      </Col>
      <Col xs={24} lg={9}>
        <Card size="small" bordered={false} style={{ borderRadius: 10 }} title={<Text strong>{tx("الهوية والختم")}</Text>}>
          <Text type="secondary" style={{ fontSize: 12, display: 'block', marginBottom: 10 }}>{tx("الشعار واسم الشركة يظهران في رأس النظام وأيقونة المتصفح وصفحة الدخول والفواتير المطبوعة.")}</Text>
          {([['logo', tx("الشعار"), company?.logoPath], ['logo_dark', tx("الشعار (خلفية داكنة)"), company?.logoDarkPath], ['stamp', tx("الختم"), company?.stampPath], ['letterhead', tx("ورق الفاتورة الرسمي (صورة A4 كاملة)"), company?.letterheadPath]] as const).map(([kind, label, path]) => (
            <div key={kind} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '8px 0', borderBottom: '1px dashed #f0f0f0' }}>
              <div style={{ width: 90, height: 60, borderRadius: 8, background: kind === 'logo_dark' ? '#0b2e18' : '#fafafa', border: '1px solid #f0f0f0',
                display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
                {path ? <Image src={img(path)} height={52} style={{ objectFit: 'contain' }} preview /> : <Text type="secondary" style={{ fontSize: 11 }}>{tx("لا يوجد")}</Text>}
              </div>
              <div style={{ flex: 1 }}><Text style={{ fontSize: 13 }}>{label}</Text></div>
              {canManage && (
                <Upload accept="image/*" showUploadList={false} beforeUpload={f => { upload(kind, f); return false; }}>
                  <Button size="small" icon={<UploadOutlined />}>{path ? tx("تغيير") : tx("رفع")}</Button>
                </Upload>
              )}
            </div>
          ))}
        </Card>
      </Col>
    </Row>
  );
}

// ═════════════ generic CRUD table for small master tables ═════════════
interface Field { name: string; label: string; required?: boolean; type?: 'text' | 'ltr' | 'number' | 'switch' | 'select'; options?: { value: unknown; label: string }[]; span?: number; render?: (v: any, r: any) => ReactNode; hideInTable?: boolean; readOnlyOnEdit?: boolean }

function CrudSection({ path, title, fields, canManage, defaults, onSaved, allowAdd = true, allowDelete = true, hint }: {
  path: string; title: string; fields: Field[]; canManage: boolean; defaults?: Record<string, unknown>; onSaved?: () => void;
  allowAdd?: boolean; allowDelete?: boolean; hint?: string;
}) {
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<any | 'new' | null>(null);
  const [saving, setSaving] = useState(false);
  const [form] = Form.useForm();
  const load = useCallback(() => {
    setLoading(true);
    api<Paged<any>>(path, { query: { pageSize: 0 } }).then(r => setRows(r.items)).catch(e => message.error(errorMessage(e))).finally(() => setLoading(false));
  }, [path]);
  useEffect(() => { load(); }, [load]);

  const open = (r: any | 'new') => { form.resetFields(); form.setFieldsValue(r === 'new' ? { ...defaults } : r); setEditing(r); };
  const save = async () => {
    const v = await form.validateFields();
    setSaving(true);
    try {
      if (editing === 'new') await api(path, { method: 'POST', body: { ...defaults, ...v } });
      else await api(`${path}/${editing.id}`, { method: 'PUT', body: { ...editing, ...v } });
      message.success(tx("تم الحفظ")); setEditing(null); load(); clearReferenceCache(); onSaved?.();
    } catch (e) { message.error(errorMessage(e), 6); } finally { setSaving(false); }
  };
  const toggle = async (r: any, isActive: boolean) => {
    try { await api(`${path}/${r.id}`, { method: 'PUT', body: { ...r, isActive } }); load(); clearReferenceCache(); } catch (e) { message.error(errorMessage(e), 6); }
  };
  const remove = async (r: any) => {
    try { await api(`${path}/${r.id}`, { method: 'DELETE' }); message.success(tx("تم الحذف")); load(); clearReferenceCache(); } catch (e) { message.error(errorMessage(e), 6); }
  };
  const input = (f: Field, disabled = false) => f.type === 'number' ? <InputNumber style={{ width: '100%' }} disabled={disabled} />
    : f.type === 'switch' ? <Switch disabled={disabled} /> : f.type === 'select' ? <Select allowClear showSearch optionFilterProp="label" options={f.options as any} disabled={disabled} />
      : <Input dir={f.type === 'ltr' ? 'ltr' : undefined} disabled={disabled} />;
  const hasActive = fields.some(f => f.name === 'isActive');

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, gap: 8, flexWrap: 'wrap' }}>
        <div><Text strong style={{ fontSize: 14 }}>{title}</Text>{hint && <div style={{ fontSize: 12, color: '#888' }}>{hint}</div>}</div>
        {canManage && allowAdd && <Button type="primary" icon={<PlusOutlined />} onClick={() => open('new')}>{tx("إضافة")}</Button>}
      </div>
      <Table size="small" rowKey="id" loading={loading} dataSource={rows} pagination={{ pageSize: 15, hideOnSinglePage: true }} scroll={{ x: 600 }}
        locale={{ emptyText: <Empty description={tx("لا توجد سجلات")} /> }}
        columns={[
          ...fields.filter(f => !f.hideInTable && f.name !== 'isActive').map(f => ({
            title: f.label, dataIndex: f.name, render: (v: any, r: any) => f.render ? f.render(v, r)
              : f.type === 'select' ? (f.options?.find(o => o.value === v)?.label ?? (v ?? '—'))
                : v === null || v === undefined || v === '' ? <Text type="secondary">—</Text> : <span dir={f.type === 'ltr' ? 'ltr' : undefined}>{String(v)}</span>,
          })),
          ...(hasActive ? [{ title: tx("الحالة"), key: 'act', width: 100, render: (_: unknown, r: any) => canManage
            ? <Switch size="small" checked={r.isActive} onChange={c => toggle(r, c)} checkedChildren={tx("نشط")} unCheckedChildren={tx("موقوف")} />
            : <Tag color={r.isActive ? 'success' : 'default'}>{r.isActive ? tx("نشط") : tx("موقوف")}</Tag> }] : []),
          ...(canManage ? [{ title: '', key: 'a', width: 90, render: (_: unknown, r: any) => (
            <Space size={2}>
              <Button size="small" type="text" icon={<EditOutlined />} onClick={() => open(r)} />
              {allowDelete && <Popconfirm title={tx("حذف السجل؟")} okText={tx("حذف")} cancelText={tx("إلغاء")} onConfirm={() => remove(r)}><Button size="small" type="text" danger icon={<DeleteOutlined />} /></Popconfirm>}
            </Space>) }] : []),
        ]} />
      <Modal open={editing != null} title={editing === 'new' ? tx("إضافة — {0}", [title]) : tx("تعديل — {0}", [title])} okText={tx("حفظ")} cancelText={tx("إلغاء")} onOk={save}
        confirmLoading={saving} onCancel={() => setEditing(null)} destroyOnClose width={620}>
        <Form form={form} layout="vertical">
          <Row gutter={12}>
            {fields.map(f => (
              <Col span={f.span ?? 12} key={f.name}>
                <Form.Item name={f.name} label={f.label} valuePropName={f.type === 'switch' ? 'checked' : 'value'} rules={f.required ? [{ required: true, message: tx("مطلوب") }] : undefined}>
                  {input(f, !!f.readOnlyOnEdit && editing !== 'new')}
                </Form.Item>
              </Col>
            ))}
          </Row>
        </Form>
      </Modal>
    </div>
  );
}

// ═════════════ lookup lists (any type) ═════════════
function LookupsSection() {
  const [types, setTypes] = useState<any[]>([]);
  const [code, setCode] = useState<string | undefined>();
  useEffect(() => {
    api<Paged<any>>('/lookup-types', { query: { pageSize: 0 } })
      .then(r => { const t = r.items.filter((x: any) => !HIDDEN_LOOKUP_TYPES.includes(x.code)).sort((a, b) => String(a.nameAr ?? a.code).localeCompare(String(b.nameAr ?? b.code), 'ar')); setTypes(t); })
      .catch(e => message.error(errorMessage(e)));
  }, []);
  const cur = types.find(t => t.code === code);
  return (
    <div>
      <Space wrap style={{ marginBottom: 8 }}>
        <Text strong>{tx("القائمة:")}</Text>
        <Select showSearch optionFilterProp="label" style={{ width: 320 }} placeholder={tx("اختر قائمة لتعديل قيمها…")} value={code} onChange={setCode}
          options={types.map(t => ({ value: t.code, label: `${t.nameAr ?? t.nameEn ?? t.code} (${t.code})` }))} />
      </Space>
      <Alert type="info" showIcon style={{ marginBottom: 10, fontSize: 12 }}
        message={tx("قيم القوائم تظهر في القوائم المنسدلة في النظام. القيم الأساسية التي يعتمد عليها النظام لا يمكن حذفها — يمكن إيقافها أو تعديل أسمائها.")} />
      {code ? <LookupListSettings key={code} typeCode={code} title={cur?.nameAr ?? cur?.nameEn ?? code} hint={cur?.description ?? undefined} />
        : <Empty description={tx("اختر قائمة")} />}
    </div>
  );
}

// ═════════════ page section ═════════════
export default function SystemSettings() {
  const { can } = useAuth();
  const canManage = can('settings.manage');
  const { data: ref } = useReference('ar');
  const [companyId, setCompanyId] = useState<number | null>(null);
  const [tab, setTab] = useState('company');
  useEffect(() => { api<Paged<any>>('/companies', { query: { pageSize: 0 } }).then(r => setCompanyId(r.items[0]?.id ?? null)).catch(() => undefined); }, []);
  const cities = (ref?.cities ?? []).map(c => ({ value: c.id, label: locName(c, true) || String(c.code ?? c.id) }));
  const branches = [{ value: null, label: tx("كل الفروع") }, ...(ref?.branches ?? []).map(b => ({ value: b.id, label: `${b.code} — ${locName(b, true)}` }))];

  return (
    <Tabs tabPosition="top" activeKey={tab} onChange={setTab} type="card" size="small" style={{ marginTop: 8 }} items={[
      { key: 'company', label: <span><BankOutlined /> {tx("الشركة")}</span>, children: <CompanySection canManage={canManage} /> },
      { key: 'branches', label: <span><ApartmentOutlined /> {tx("الفروع")}</span>, children: (
        <CrudSection path="/branches" title={tx("الفروع")} canManage={canManage} defaults={{ companyId, isActive: true }}
          hint={tx("كل مبنى ومستخدم مرتبط بفرع؛ صلاحيات المستخدم تُقيد بالفروع المسموح بها.")}
          fields={[
            { name: 'code', label: tx("الرمز"), required: true, type: 'ltr', span: 8 },
            { name: 'nameAr', label: tx("الاسم بالعربية"), required: true, span: 8 },
            { name: 'nameEn', label: tx("الاسم بالإنجليزية"), type: 'ltr', span: 8 },
            { name: 'cityId', label: tx("المدينة"), type: 'select', options: cities },
            { name: 'phone', label: tx("الهاتف"), type: 'ltr' },
            { name: 'email', label: tx("البريد"), type: 'ltr', hideInTable: true },
            { name: 'address', label: tx("العنوان"), span: 24, hideInTable: true },
            { name: 'isActive', label: tx("نشط"), type: 'switch' },
          ]} />
      ) },
      { key: 'gas', label: <span><FireOutlined /> {tx("أنواع الغاز")}</span>, children: (
        <CrudSection path="/gas-types" title={tx("أنواع الغاز")} canManage={canManage} defaults={{ isActive: true }}
          hint={tx("معامل التحويل يُستخدم لتحويل استهلاك العدادات (م³) إلى لترات في الخزانات وتوقع التعبئة.")}
          fields={[
            { name: 'code', label: tx("الرمز"), required: true, type: 'ltr', span: 8 },
            { name: 'nameAr', label: tx("الاسم بالعربية"), required: true, span: 8 },
            { name: 'nameEn', label: tx("الاسم بالإنجليزية"), type: 'ltr', span: 8 },
            { name: 'litreToM3', label: tx("م³ لكل لتر (معامل التحويل)"), type: 'number', required: true, render: v => <Tag color="blue">{v}</Tag> },
            { name: 'isActive', label: tx("نشط"), type: 'switch' },
          ]} />
      ) },
      { key: 'currencies', label: <span><DollarOutlined /> {tx("العملات")}</span>, children: (
        <CrudSection path="/currencies" title={tx("العملات")} canManage={canManage} defaults={{ isActive: true, decimalPlaces: 2 }}
          fields={[
            { name: 'code', label: tx("الرمز (ISO)"), required: true, type: 'ltr', span: 8 },
            { name: 'nameAr', label: tx("الاسم بالعربية"), span: 8 },
            { name: 'nameEn', label: tx("الاسم بالإنجليزية"), type: 'ltr', span: 8 },
            { name: 'symbol', label: tx("الرمز المختصر"), span: 8 },
            { name: 'decimalPlaces', label: tx("المنازل العشرية"), type: 'number', span: 8 },
            { name: 'isActive', label: tx("نشطة"), type: 'switch', span: 8 },
          ]} />
      ) },
      { key: 'numbering', label: <span><NumberOutlined /> {tx("الترقيم")}</span>, children: (
        <CrudSection path="/number-sequences" title={tx("تسلسل الأرقام")} canManage={canManage} allowAdd={false} allowDelete={false}
          hint={tx("ترقيم المستندات تلقائياً (الفواتير، العقود، الطلبات…). تعديل «آخر رقم» يغيّر الرقم التالي — استخدمه بحذر.")}
          fields={[
            { name: 'prefix', label: tx("البادئة"), required: true, type: 'ltr', readOnlyOnEdit: true, span: 8, render: v => <Tag style={{ fontFamily: 'monospace' }}>{v}</Tag> },
            { name: 'branchId', label: tx("الفرع"), type: 'select', options: branches as any, span: 8, readOnlyOnEdit: true },
            { name: 'year', label: tx("السنة"), type: 'number', span: 8, readOnlyOnEdit: true, render: v => v ?? tx("مستمر") },
            { name: 'lastValue', label: tx("آخر رقم"), type: 'number', span: 12 },
            { name: 'padding', label: tx("عدد الخانات (الرقم التالي)"), type: 'number', span: 12,
              render: (v, r) => <span dir="ltr" style={{ fontFamily: 'monospace' }}>{`${r.prefix}-${r.year ? `${r.year}-` : ''}${String((r.lastValue ?? 0) + 1).padStart(v ?? 4, '0')}`}</span> },
          ]} />
      ) },
      { key: 'lookups', label: <span><UnorderedListOutlined /> {tx("القوائم")}</span>, children: <LookupsSection /> },
    ]} />
  );
}

