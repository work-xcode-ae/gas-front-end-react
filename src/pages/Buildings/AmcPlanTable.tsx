import { DatePicker, InputNumber, Table, Tag, Typography } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import type { AmcPlanLine } from '../../utils/amcPlan';
import { tx } from '../../utils/tx';

const { Text } = Typography;

/** The planned payments of a new maintenance contract (all years): dates and amounts can be edited before saving. */
export default function AmcPlanTable({ plan = [], start, end, onChange }: { plan?: AmcPlanLine[]; start?: Dayjs; end?: Dayjs; onChange?: (p: AmcPlanLine[]) => void }) {
  const set = (i: number, patch: Partial<AmcPlanLine>) => onChange?.(plan.map((p, j) => (j === i ? { ...p, ...patch } : p)));
  const total = plan.reduce((s, p) => s + Number(p.amount || 0), 0);
  return (
    <>
      <Table<AmcPlanLine> size="small" pagination={false} dataSource={plan} rowKey="periodStart" scroll={plan.length > 8 ? { y: 300 } : undefined}
        columns={[
          { title: tx("الدفعة"), dataIndex: 'label', render: (v: string, _r, i) => (
            <div><Text style={{ fontSize: 12 }}>{v}</Text>
              <div><Tag color={i === 0 ? 'green' : 'gold'} style={{ fontSize: 10 }}>{i === 0 ? tx("تصدر تلقائياً") : tx("تصدر بعد تنبيه الموظف")}</Tag></div></div>) },
          { title: tx("تاريخ الفاتورة"), dataIndex: 'dueDate', render: (v: string, _r, i) => (
            <DatePicker size="small" allowClear={false} format="DD/MM/YYYY" value={dayjs(v)} style={{ width: 130 }}
              disabledDate={d => (!!start && d.isBefore(start, 'day')) || (!!end && d.isAfter(end, 'day'))}
              onChange={d => d && set(i, { dueDate: d.format('YYYY-MM-DD') })} />) },
          { title: tx("فترة الخدمة"), key: 'p', responsive: ['md'], render: (_v, r) => <Text type="secondary" style={{ fontSize: 11 }}><bdi dir="ltr">{r.periodStart} → {r.periodEnd}</bdi></Text> },
          { title: tx("المبلغ قبل الضريبة"), dataIndex: 'amount', render: (v: number, _r, i) => (
            <InputNumber size="small" min={0} value={v} style={{ width: 110 }} onChange={x => set(i, { amount: Number(x ?? 0) })} />) },
        ]} />
      <div style={{ marginTop: 8, fontSize: 12 }}>
        <Text type="secondary">{tx("إجمالي العقد قبل الضريبة:")}</Text> <Text strong>{tx("{0} د.إ", [total.toLocaleString()])}</Text>
        <Text type="secondary"> — {tx("يمكن أن يختلف سعر السنوات التالية")}</Text>
      </div>
    </>
  );
}
