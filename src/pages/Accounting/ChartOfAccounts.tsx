import { useEffect, useMemo, useState } from 'react';
import { Table, Tag, Button, Space, Input, Modal, Form, Select, Switch, Row, Col, Popconfirm, Tooltip, message, Typography, Segmented } from 'antd';
import { PlusOutlined, EditOutlined, DeleteOutlined, FolderOutlined, FileTextOutlined, ReloadOutlined, BookOutlined, DownloadOutlined } from '@ant-design/icons';
import { api, errorMessage } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import { ACCOUNT_TYPES, downloadCsv, flattenTree, loadAccounts } from './shared';
import { arabicTextRule, englishRule } from '../../utils/validators';
import { tx } from '../../utils/tx';

const { Text } = Typography;

interface Node { id: number; accountCode: string; name: string; nameEn?: string; nameAr?: string; type?: string; level?: number; isGroup: boolean; isPostable: boolean; isActive: boolean; children?: Node[] }

export default function ChartOfAccounts({ onOpenLedger }: { onOpenLedger: (accountId: number) => void }) {
  const { can } = useAuth();
  const manage = can('accounting.manage');
  const [tree, setTree] = useState<Node[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [types, setTypes] = useState<{ id: number; code: string; label: string }[]>([]);
  const [editing, setEditing] = useState<any | 'new' | null>(null);
  const [saving, setSaving] = useState(false);
  const [form] = Form.useForm();

  const load = () => {
    setLoading(true);
    api<Node[]>('/accounts/tree').then(t => { setTree(t); loadAccounts(true).catch(() => undefined); })
      .catch(e => message.error(errorMessage(e))).finally(() => setLoading(false));
  };
  useEffect(() => { load(); api<any[]>('/lookups/ACCOUNT_TYPE').then(setTypes).catch(() => setTypes([])); }, []);

  const flat = useMemo(() => flattenTree(tree), [tree]);
  const clean = (nodes: Node[]): Node[] => nodes.map(n => ({ ...n, children: n.children?.length ? clean(n.children) : undefined }));
  const data = useMemo(() => {
    const s = search.trim().toLowerCase();
    if (!s && typeFilter === 'all') return clean(tree);
    return flat.filter(a => (typeFilter === 'all' || a.type === typeFilter) && (!s || a.accountCode.toLowerCase().includes(s) || (a.name ?? '').toLowerCase().includes(s)))
      .map(a => ({ ...a, children: undefined })) as unknown as Node[];
  }, [tree, flat, search, typeFilter]);

  const openNew = (parent?: Node) => {
    form.resetFields();
    const typeId = types.find(t => t.code === (parent?.type ?? 'asset'))?.id;
    const siblings = flat.filter(a => a.parentId === (parent?.id ?? null)).map(a => a.accountCode).sort();
    const last = siblings[siblings.length - 1];
    const suggested = last && /^\d+$/.test(last) ? String(Number(last) + 1) : parent ? `${parent.accountCode}01` : '';
    form.setFieldsValue({ parentAccountId: parent?.id, accountTypeId: typeId, isGroup: false, isActive: true, accountCode: suggested });
    setEditing('new');
  };
  const openEdit = async (n: Node) => {
    try {
      const a = await api<any>(`/accounts/${n.id}`);
      form.setFieldsValue(a);
      setEditing(a);
    } catch (e) { message.error(errorMessage(e)); }
  };
  const save = async () => {
    const v = await form.validateFields();
    setSaving(true);
    try {
      if (editing === 'new') await api('/accounts', { method: 'POST', body: { ...v, isPostable: !v.isGroup } });
      else await api(`/accounts/${editing.id}`, { method: 'PUT', body: { ...editing, ...v, isPostable: !v.isGroup } });
      message.success(tx("تم حفظ الحساب"));
      setEditing(null); load();
    } catch (e) { message.error(errorMessage(e), 6); } finally { setSaving(false); }
  };
  const toggleActive = async (n: Node, isActive: boolean) => {
    try { const a = await api<any>(`/accounts/${n.id}`); await api(`/accounts/${n.id}`, { method: 'PUT', body: { ...a, isActive } }); load(); }
    catch (e) { message.error(errorMessage(e), 6); }
  };
  const remove = async (n: Node) => {
    try { await api(`/accounts/${n.id}`, { method: 'DELETE' }); message.success(tx("تم حذف الحساب")); load(); }
    catch (e) { message.error(errorMessage(e), 6); }
  };

  return (
    <div>
      <Space wrap style={{ marginBottom: 12, width: '100%', justifyContent: 'space-between' }}>
        <Space wrap>
          <Input.Search allowClear placeholder={tx("بحث بالرقم أو الاسم…")} style={{ width: 240 }} onSearch={setSearch} onChange={e => !e.target.value && setSearch('')} />
          <Segmented value={typeFilter} onChange={v => setTypeFilter(v as string)}
            options={[{ value: 'all', label: tx("الكل") }, ...Object.entries(ACCOUNT_TYPES).map(([k, t]) => ({ value: k, label: t.label }))]} />
          <Button icon={<ReloadOutlined />} onClick={load} />
          <Button icon={<DownloadOutlined />} onClick={() => downloadCsv(tx("دليل-الحسابات"), [tx("الرقم"), tx("الاسم"), tx("النوع"), tx("المستوى"), tx("تجميعي"), tx("نشط")],
            flat.map(a => [a.accountCode, a.name, ACCOUNT_TYPES[a.type ?? '']?.label ?? a.type, a.level, a.isGroup ? tx("نعم") : tx("لا"), a.isActive ? tx("نعم") : tx("لا")]))}>Excel</Button>
        </Space>
        {manage && <Button type="primary" icon={<PlusOutlined />} onClick={() => openNew()}>{tx("حساب رئيسي")}</Button>}
      </Space>
      <Table<Node> size="small" rowKey="id" loading={loading} dataSource={data} pagination={false} scroll={{ x: 800 }}
        expandable={{ defaultExpandAllRows: true }} key={search + typeFilter + tree.length}
        columns={[
          { title: tx("رقم الحساب"), dataIndex: 'accountCode', width: 200, render: (v, n) => <Space>{n.isGroup ? <FolderOutlined style={{ color: '#c9a84c' }} /> : <FileTextOutlined style={{ color: '#888' }} />}<Text strong={n.isGroup} style={{ fontFamily: 'monospace' }}>{v}</Text></Space> },
          { title: tx("اسم الحساب"), dataIndex: 'name', render: (v, n) => <Text strong={n.isGroup} type={n.isActive ? undefined : 'secondary'}>{v}</Text> },
          { title: tx("النوع"), dataIndex: 'type', width: 110, render: t => t ? <Tag color={ACCOUNT_TYPES[t]?.color}>{ACCOUNT_TYPES[t]?.label ?? t}</Tag> : '—' },
          // UAT R2-02: fixed-width tag so every switch lines up whatever the label length
          { title: tx("الحالة"), key: 'st', width: 160, render: (_, n) => <Space size={6}>
            <Tag color={n.isGroup ? undefined : 'geekblue'} style={{ width: 96, textAlign: 'center', marginInlineEnd: 0 }}>{n.isGroup ? tx("تجميعي") : tx("قابل للترحيل")}</Tag>
            {manage ? <Switch size="small" checked={n.isActive} onChange={c => toggleActive(n, c)} /> : !n.isActive && <Tag>{tx("موقوف")}</Tag>}</Space> },
          { title: '', key: 'a', width: 150, render: (_, n) => (
            <Space size={2}>
              {!n.isGroup && <Tooltip title={tx("دفتر الأستاذ")}><Button size="small" type="text" icon={<BookOutlined />} onClick={() => onOpenLedger(n.id)} /></Tooltip>}
              {manage && n.isGroup && <Tooltip title={tx("إضافة حساب فرعي")}><Button size="small" type="text" icon={<PlusOutlined />} onClick={() => openNew(n)} /></Tooltip>}
              {manage && <Tooltip title={tx("تعديل")}><Button size="small" type="text" icon={<EditOutlined />} onClick={() => openEdit(n)} /></Tooltip>}
              {manage && !n.children?.length && (
                <Popconfirm title={tx("حذف الحساب؟ (لا يمكن حذف حساب عليه قيود)")} okText={tx("حذف")} cancelText={tx("إلغاء")} onConfirm={() => remove(n)}>
                  <Button size="small" type="text" danger icon={<DeleteOutlined />} />
                </Popconfirm>)}
            </Space>) },
        ]} />

      <Modal open={editing != null} title={editing === 'new' ? tx("حساب جديد") : tx("تعديل الحساب {0}", [editing?.accountCode ?? ''])} okText={tx("حفظ")} cancelText={tx("إلغاء")}
        onOk={save} confirmLoading={saving} onCancel={() => setEditing(null)} destroyOnClose width={620}>
        <Form form={form} layout="vertical">
          <Row gutter={12}>
            <Col span={12}><Form.Item name="parentAccountId" label={tx("الحساب الأب")}>
              <Select allowClear showSearch optionFilterProp="label" placeholder={tx("بدون (حساب رئيسي)")}
                options={flat.filter(a => a.isGroup && (editing === 'new' || a.id !== editing?.id)).map(a => ({ value: a.id, label: `${a.accountCode} — ${a.name}` }))}
                onChange={(pid?: number) => { const p = flat.find(a => a.id === pid); const t = types.find(x => x.code === p?.type); if (t) form.setFieldsValue({ accountTypeId: t.id }); }} />
            </Form.Item></Col>
            <Col span={12}><Form.Item name="accountCode" label={tx("رقم الحساب")} rules={[{ required: true, message: tx("مطلوب") }]}><Input dir="ltr" /></Form.Item></Col>
            <Col span={12}><Form.Item name="nameAr" label={tx("الاسم بالعربية")} rules={[arabicTextRule, { required: true, message: tx("مطلوب") }]}><Input /></Form.Item></Col>
            <Col span={12}><Form.Item name="nameEn" label={tx("الاسم بالإنجليزية")} rules={[englishRule]}><Input dir="ltr" /></Form.Item></Col>
            <Col span={12}><Form.Item name="accountTypeId" label={tx("نوع الحساب")} rules={[{ required: true, message: tx("مطلوب") }]}>
              <Select options={types.map(t => ({ value: t.id, label: ACCOUNT_TYPES[t.code]?.label ?? t.label }))} />
            </Form.Item></Col>
            <Col span={6}><Form.Item name="isGroup" label={tx("حساب تجميعي")} valuePropName="checked"><Switch /></Form.Item></Col>
            <Col span={6}><Form.Item name="isActive" label={tx("نشط")} valuePropName="checked"><Switch /></Form.Item></Col>
          </Row>
          <Text type="secondary" style={{ fontSize: 12 }}>{tx("الحساب التجميعي لا يقبل قيوداً؛ القيود تُرحّل على الحسابات الفرعية فقط.")}</Text>
        </Form>
      </Modal>
    </div>
  );
}
