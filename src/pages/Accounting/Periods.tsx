import { useEffect, useState } from 'react';
import { Table, Tag, Button, Space, Select, Popconfirm, Alert, Empty, Modal, message } from 'antd';
import { LockOutlined, UnlockOutlined, CalendarOutlined, ReloadOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { api, errorMessage } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import { tx } from '../../utils/tx';

export default function Periods() {
  const { can } = useAuth();
  const canClose = can('accounting.close_period');
  const [year, setYear] = useState(dayjs().year());
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const load = (y = year) => { setLoading(true); api<any>('/fiscal-periods/summary', { query: { year: y } }).then(setData).catch(e => message.error(errorMessage(e))).finally(() => setLoading(false)); };
  useEffect(() => { load(year); }, [year]); // eslint-disable-line react-hooks/exhaustive-deps
  const act = async (path: string, ok: string) => { try { await api(path, { method: 'POST' }); message.success(ok); load(); } catch (e) { message.error(errorMessage(e), 8); } };
  const close = (p: any) => {
    if (p.drafts > 0) {
      Modal.warning({ title: tx("لا يمكن إقفال الفترة"), content: tx("توجد {0} قيود مسودة في هذه الفترة. رحّلها أو احذفها أولاً.", [p.drafts]) });
      return;
    }
    Modal.confirm({ title: tx("إقفال الفترة {0}/{1}؟", [p.year, String(p.periodNo).padStart(2, '0')]), content: tx("لن يُسمح بالترحيل بتاريخ داخل فترة مقفلة حتى يُعاد فتحها."), okText: tx("إقفال"), cancelText: tx("إلغاء"),
      onOk: () => act(`/fiscal-periods/${p.id}/close`, tx("تم إقفال الفترة")) });
  };
  const years = Array.from(new Set([...(data?.years ?? []), dayjs().year(), dayjs().year() + 1, year])).sort();
  const periods: any[] = data?.periods ?? [];

  return (
    <div>
      <Space wrap style={{ marginBottom: 12 }}>
        <Select value={year} onChange={setYear} style={{ width: 120 }} options={years.map(y => ({ value: y, label: String(y) }))} />
        <Button icon={<ReloadOutlined />} onClick={() => load()} />
        {canClose && periods.length < 12 && <Popconfirm title={tx("إنشاء الفترات الشهرية لسنة {0}؟", [year])} okText={tx("إنشاء")} cancelText={tx("إلغاء")} onConfirm={() => act(`/fiscal-periods/generate/${year}`, tx("تم إنشاء الفترات"))}>
          <Button type="primary" icon={<CalendarOutlined />}>{tx("إنشاء فترات")} {year}</Button></Popconfirm>}
      </Space>
      {!canClose && <Alert type="info" showIcon style={{ marginBottom: 12 }} message={tx("إقفال وفتح الفترات يتطلب صلاحية accounting.close_period.")} />}
      {periods.length === 0 && !loading ? <Empty description={tx("لا توجد فترات لسنة {0}", [year])} /> :
        <Table size="small" rowKey="id" loading={loading} dataSource={periods} pagination={false}
          columns={[
            { title: tx("الفترة"), key: 'p', width: 100, render: (_, p: any) => <b>{p.year}/{String(p.periodNo).padStart(2, '0')}</b> },
            { title: tx("من"), dataIndex: 'startDate', width: 110 }, { title: tx("إلى"), dataIndex: 'endDate', width: 110 },
            { title: tx("القيود"), dataIndex: 'journals', width: 80 },
            { title: tx("مسودات"), dataIndex: 'drafts', width: 90, render: v => v ? <Tag color="gold">{v}</Tag> : '—' },
            { title: tx("الحالة"), dataIndex: 'isClosed', width: 100, render: v => v ? <Tag icon={<LockOutlined />} color="red">{tx("مقفلة")}</Tag> : <Tag color="green">{tx("مفتوحة")}</Tag> },
            { title: '', key: 'a', render: (_, p: any) => !canClose ? null : p.isClosed
              ? <Popconfirm title={tx("إعادة فتح الفترة؟ سيُسمح بالترحيل فيها مجدداً.")} okText={tx("فتح")} cancelText={tx("إلغاء")} onConfirm={() => act(`/fiscal-periods/${p.id}/reopen`, tx("تم فتح الفترة"))}>
                  <Button size="small" icon={<UnlockOutlined />}>{tx("إعادة فتح")}</Button></Popconfirm>
              : <Button size="small" danger icon={<LockOutlined />} onClick={() => close(p)}>{tx("إقفال")}</Button> },
          ]} />}
    </div>
  );
}
