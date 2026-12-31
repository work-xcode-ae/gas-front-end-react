import { DatePicker, Form, InputNumber, Radio, Typography } from 'antd';
import dayjs from 'dayjs';
import { tx } from '../utils/tx';

const { Text } = Typography;

/** End date of a gas supply contract: empty means «unspecified» (active until it is ended explicitly). */
export const endDateText = (v?: string | null) => (v ? String(v).slice(0, 10) : tx("غير محدد"));

/** Form values → body of POST /supply-contracts/{id}/renew */
export const renewBody = (v: any) => ({
  openEnded: v.renewMode === 'open',
  months: v.renewMode === 'months' ? v.months : null,
  newEndDate: v.renewMode === 'date' ? v.newEndDate?.format('YYYY-MM-DD') ?? null : null,
});

/** Renew / reactivate a gas supply contract: unspecified end date, a number of months, or a chosen date. */
export default function ContractRenewFields({ contract }: { contract: { endDate?: string | null; status?: string; isActive?: boolean } }) {
  const ended = !contract.isActive;
  const open = !contract.endDate;
  return (
    <>
      <Text type="secondary" style={{ fontSize: 12, display: 'block', marginBottom: 10 }}>
        {ended ? tx("انتهى العقد في {0} — يعود نشطاً بنفس المستأجر والرسوم والشروط، ويمكن الفوترة وتسجيل الدفعات عليه.", [endDateText(contract.endDate)])
          : open ? tx("العقد بلا تاريخ انتهاء محدد — يمكنك تحديد تاريخ انتهاء له.")
          : tx("ينتهي العقد في {0} — يُمدد بنفس الرسوم والشروط.", [endDateText(contract.endDate)])}
      </Text>
      <Form.Item name="renewMode" label={tx("تاريخ الانتهاء الجديد")} rules={[{ required: true }]}>
        <Radio.Group optionType="button" buttonStyle="solid" options={[
          ...(open && !ended ? [] : [{ value: 'open', label: tx("غير محدد") }]),
          { value: 'months', label: tx("مدة بالأشهر") }, { value: 'date', label: tx("تاريخ محدد") },
        ]} />
      </Form.Item>
      <Form.Item noStyle shouldUpdate={(a, b) => a.renewMode !== b.renewMode}>
        {({ getFieldValue }) => {
          const mode = getFieldValue('renewMode');
          if (mode === 'months') return (
            <Form.Item name="months" label={tx("مدة التجديد (أشهر)")} rules={[{ required: true, message: tx("مطلوب") }]}
              extra={open ? tx("تُحسب من اليوم") : tx("تُحسب من {0}", [endDateText(contract.endDate)])}><InputNumber min={1} max={240} style={{ width: '100%' }} /></Form.Item>);
          if (mode === 'date') return (
            <Form.Item name="newEndDate" label={tx("تاريخ الانتهاء")} rules={[{ required: true, message: tx("مطلوب") }]}>
              <DatePicker style={{ width: '100%' }} disabledDate={x => x.isBefore(dayjs(), 'day')} /></Form.Item>);
          return <Text type="secondary" style={{ fontSize: 12 }}>{tx("يبقى العقد نشطاً حتى يتم إنهاؤه صراحةً.")}</Text>;
        }}
      </Form.Item>
    </>
  );
}
