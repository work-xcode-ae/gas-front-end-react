import { Col, Form, Input, Row } from 'antd';
import { ibanRule } from '../utils/validators';
import { tx } from '../utils/tx';

/** M-08: the tenant's bank account for the final settlement (form fields iban, bankName, accountName). */
export default function SettlementAccountFields({ required }: { required?: boolean }) {
  return (
    <Row gutter={12}>
      <Col span={24}><Form.Item name="iban" label={tx("رقم الآيبان (IBAN) للمستأجر")} normalize={(v?: string) => v?.toUpperCase()}
        rules={[ibanRule, ...(required ? [{ required: true, message: tx("رقم الآيبان مطلوب للتحويل البنكي") }] : [])]}><Input dir="ltr" maxLength={42} placeholder="AE07 0331 2345 6789 0123 456" /></Form.Item></Col>
      <Col xs={24} md={12}><Form.Item name="bankName" label={tx("اسم البنك")}><Input maxLength={150} /></Form.Item></Col>
      <Col xs={24} md={12}><Form.Item name="accountName" label={tx("اسم صاحب الحساب")}><Input maxLength={150} /></Form.Item></Col>
    </Row>
  );
}

/** Values of the fields for the API body. */
export const settlementAccount = (v: { iban?: string; bankName?: string; accountName?: string }) => ({
  iban: v.iban?.replace(/[\s-]/g, '') || null, bankName: v.bankName?.trim() || null, accountName: v.accountName?.trim() || null,
});
