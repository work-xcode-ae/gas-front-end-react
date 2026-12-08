import React, { useState, useEffect } from 'react';
import {
  Modal, Form, Select, Input, DatePicker, Upload, Button,
  Row, Col, Tag, Alert, Divider, Switch, Radio, Typography, Space,
} from 'antd';
import {
  DisconnectOutlined, ThunderboltOutlined, WarningOutlined,
  SwapOutlined, UploadOutlined, UserOutlined, ToolOutlined,
  CheckCircleOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import type { MeterRecord } from './meterTypes';
import { tx } from '../../utils/tx';

const { Text, Title } = Typography;
const { TextArea } = Input;
const { Option } = Select;

const PRIMARY = '#1a5c2a';

export type ServiceType = 'disconnect' | 'connect' | 'report_issue' | 'replace';

interface Props {
  open: boolean;
  meter: MeterRecord | null;
  serviceType: ServiceType | null;
  onClose: () => void;
  onSave: (data: Record<string, unknown>) => void;
}

const SERVICE_META: Record<ServiceType, { icon: React.ReactNode; title: string; color: string; tag: string }> = {
  disconnect: { icon: <DisconnectOutlined />, title: tx("طلب قطع الغاز"),        color: '#ff4d4f', tag: tx("قطع") },
  connect:    { icon: <ThunderboltOutlined />, title: tx("طلب وصل الغاز"),        color: PRIMARY,  tag: tx("وصل") },
  report_issue:{ icon: <WarningOutlined />,   title: tx("الإبلاغ عن عطل / مشكلة"), color: '#fa8c16', tag: tx("بلاغ") },
  replace:    { icon: <SwapOutlined />,        title: tx("طلب استبدال العداد"),   color: '#722ed1', tag: tx("استبدال") },
};

const MeterServiceModal: React.FC<Props> = ({ open, meter, serviceType, onClose, onSave }) => {
  const [form] = Form.useForm();
  const [source, setSource] = useState<'tenant' | 'admin'>('admin');
  const [urgent, setUrgent] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      form.resetFields();
      setSource('admin');
      setUrgent(false);
      form.setFieldsValue({ requestDate: dayjs() });
    }
  }, [open, serviceType]);

  if (!meter || !serviceType) return null;

  const meta = SERVICE_META[serviceType];

  const handleSave = async () => {
    try {
      const vals = await form.validateFields();
      setSubmitting(true);
      setTimeout(() => {
        onSave({ serviceType, meterId: meter.id, source, urgent, ...vals });
        setSubmitting(false);
      }, 600);
    } catch {}
  };

  /* ── Disconnect-specific fields ── */
  const DisconnectFields = () => (
    <>
      <Form.Item name="reason" label={tx("سبب القطع")} rules={[{ required: true, message: tx("اختر السبب") }]}>
        <Select placeholder={tx("اختر السبب")}>
          <Option value="nonpayment">{tx("عدم السداد")}</Option>
          <Option value="tenant_request">{tx("طلب المستأجر")}</Option>
          <Option value="maintenance">{tx("أعمال صيانة")}</Option>
          <Option value="safety">{tx("أسباب أمنية")}</Option>
          <Option value="other">{tx("أخرى")}</Option>
        </Select>
      </Form.Item>
      <Form.Item name="requestDate" label={tx("تاريخ التنفيذ المطلوب")}>
        <DatePicker style={{ width: '100%' }} minDate={dayjs()} format="YYYY-MM-DD" />
      </Form.Item>
      <Form.Item name="notifyTenant" label={tx("إشعار المستأجر")} valuePropName="checked" initialValue={true}>
        <Switch checkedChildren={tx("نعم")} unCheckedChildren={tx("لا")} />
      </Form.Item>
    </>
  );

  /* ── Connect-specific fields ── */
  const ConnectFields = () => (
    <>
      <Form.Item name="reason" label={tx("سبب الوصل")} rules={[{ required: true, message: tx("اختر السبب") }]}>
        <Select placeholder={tx("اختر السبب")}>
          <Option value="payment_cleared">{tx("تسوية المديونية")}</Option>
          <Option value="new_tenant">{tx("مستأجر جديد")}</Option>
          <Option value="maintenance_done">{tx("انتهاء أعمال الصيانة")}</Option>
          <Option value="new_install">{tx("تركيب جديد")}</Option>
          <Option value="other">{tx("أخرى")}</Option>
        </Select>
      </Form.Item>
      <Form.Item name="requestDate" label={tx("تاريخ التنفيذ المطلوب")}>
        <DatePicker style={{ width: '100%' }} minDate={dayjs()} format="YYYY-MM-DD" />
      </Form.Item>
      <Form.Item name="safetyCheck" label={tx("فحص السلامة قبل الوصل")} valuePropName="checked" initialValue={true}>
        <Switch checkedChildren={tx("مطلوب")} unCheckedChildren={tx("غير مطلوب")} />
      </Form.Item>
    </>
  );

  /* ── Report Issue-specific fields ── */
  const ReportIssueFields = () => (
    <>
      <Form.Item name="issueType" label={tx("نوع العطل / المشكلة")} rules={[{ required: true, message: tx("اختر النوع") }]}>
        <Select placeholder={tx("اختر نوع المشكلة")}>
          <Option value="gas_leak">{tx("تسريب غاز")}</Option>
          <Option value="smell">{tx("رائحة غاز")}</Option>
          <Option value="low_pressure">{tx("ضغط منخفض")}</Option>
          <Option value="meter_fault">{tx("عطل في العداد")}</Option>
          <Option value="display_fault">{tx("شاشة العداد معطلة")}</Option>
          <Option value="valve_fault">{tx("عطل في الصمام")}</Option>
          <Option value="other">{tx("أخرى")}</Option>
        </Select>
      </Form.Item>
      <Row gutter={12}>
        <Col span={12}>
          <Form.Item label={tx("عاجل")} style={{ marginBottom: 0 }}>
            <Switch
              checked={urgent}
              onChange={setUrgent}
              checkedChildren={tx("عاجل 🚨")}
              unCheckedChildren={tx("عادي")}
              style={urgent ? { background: '#ff4d4f' } : {}}
            />
          </Form.Item>
        </Col>
        <Col span={12}>
          <Form.Item name="priority" label={tx("الأولوية")} initialValue="medium">
            <Select>
              <Option value="high">{tx("عالية")}</Option>
              <Option value="medium">{tx("متوسطة")}</Option>
              <Option value="low">{tx("منخفضة")}</Option>
            </Select>
          </Form.Item>
        </Col>
      </Row>
      {urgent && (
        <Alert
          type="error"
          showIcon
          message={tx("بلاغ عاجل — سيتم إرسال إشعار فوري لفريق الصيانة")}
          style={{ marginBottom: 12 }}
        />
      )}
    </>
  );

  /* ── Replace-specific fields ── */
  const ReplaceFields = () => (
    <>
      <Form.Item name="reason" label={tx("سبب الاستبدال")} rules={[{ required: true, message: tx("اختر السبب") }]}>
        <Select placeholder={tx("اختر السبب")}>
          <Option value="damaged">{tx("تلف / كسر")}</Option>
          <Option value="expired">{tx("انتهاء صلاحية العداد")}</Option>
          <Option value="upgrade">{tx("ترقية إلى عداد ذكي")}</Option>
          <Option value="calibration_fail">{tx("فشل في معايرة")}</Option>
          <Option value="tamper">{tx("تلاعب / فك غير مصرح")}</Option>
          <Option value="other">{tx("أخرى")}</Option>
        </Select>
      </Form.Item>
      <Form.Item name="newMeterType" label={tx("نوع العداد البديل")} rules={[{ required: true, message: tx("اختر النوع") }]}>
        <Select placeholder={tx("اختر نوع العداد")}>
          <Option value="smart">{tx("ذكي (Smart)")}</Option>
          <Option value="standard">{tx("قياسي")}</Option>
          <Option value="prepaid">{tx("مدفوع مسبقاً (Prepaid)")}</Option>
        </Select>
      </Form.Item>
      <Form.Item name="requestDate" label={tx("التاريخ المفضل للتنفيذ")}>
        <DatePicker style={{ width: '100%' }} minDate={dayjs()} format="YYYY-MM-DD" />
      </Form.Item>
    </>
  );

  return (
    <Modal
      open={open}
      onCancel={onClose}
      width={560}
      title={null}
      footer={null}
      destroyOnClose
      styles={{ body: { padding: 0 } }}
    >
      {/* Header */}
      <div style={{
        background: `linear-gradient(135deg, ${meta.color}15, ${meta.color}05)`,
        borderBottom: `3px solid ${meta.color}`,
        padding: '20px 24px 16px',
        borderRadius: '8px 8px 0 0',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{
            width: 44, height: 44, borderRadius: 10,
            background: meta.color, display: 'flex', alignItems: 'center', justifyContent: 'center',
            color: '#fff', fontSize: 20,
          }}>
            {meta.icon}
          </div>
          <div>
            <Title level={5} style={{ margin: 0, color: meta.color }}>{meta.title}</Title>
            <Space size={6}>
              <Text type="secondary" style={{ fontSize: 12 }}>{meter.id}</Text>
              <Text type="secondary" style={{ fontSize: 12 }}>·</Text>
              <Text type="secondary" style={{ fontSize: 12 }}>{meter.unit}</Text>
              {meter.tenant && (
                <>
                  <Text type="secondary" style={{ fontSize: 12 }}>·</Text>
                  <Text style={{ fontSize: 12 }}><UserOutlined style={{ fontSize: 10 }} /> {meter.tenant}</Text>
                </>
              )}
            </Space>
          </div>
          <div style={{ marginInlineStart: 'auto' }}>
            <Tag color={meta.color} style={{ margin: 0 }}>{meta.tag}</Tag>
          </div>
        </div>
      </div>

      {/* Form */}
      <div style={{ padding: '20px 24px 8px' }}>
        <Form form={form} layout="vertical" size="middle">

          {/* Source */}
          <Form.Item label={tx("مصدر الطلب")} style={{ marginBottom: 16 }}>
            <Radio.Group
              value={source}
              onChange={e => setSource(e.target.value)}
              style={{ display: 'flex', gap: 8 }}
            >
              <Radio.Button value="admin" style={{ flex: 1, textAlign: 'center' }}>
                <ToolOutlined style={{ marginInlineEnd: 6 }} />{tx("إداري (مباشر)")}
              </Radio.Button>
              <Radio.Button value="tenant" style={{ flex: 1, textAlign: 'center' }}>
                <UserOutlined style={{ marginInlineEnd: 6 }} />{tx("مستأجر")}
              </Radio.Button>
            </Radio.Group>
          </Form.Item>

          {source === 'tenant' && (
            <Row gutter={12}>
              <Col span={12}>
                <Form.Item name="tenantName" label={tx("اسم المستأجر")} initialValue={meter.tenant ?? ''}>
                  <Input placeholder={tx("اسم المستأجر")} />
                </Form.Item>
              </Col>
              <Col span={12}>
                <Form.Item name="tenantPhone" label={tx("رقم الجوال")}>
                  <Input placeholder="05xxxxxxxx" />
                </Form.Item>
              </Col>
            </Row>
          )}

          <Divider style={{ margin: '4px 0 16px' }} />

          {/* Type-specific fields */}
          {serviceType === 'disconnect'   && <DisconnectFields />}
          {serviceType === 'connect'      && <ConnectFields />}
          {serviceType === 'report_issue' && <ReportIssueFields />}
          {serviceType === 'replace'      && <ReplaceFields />}

          {/* Common: Description */}
          <Form.Item name="description" label={tx("وصف / ملاحظات")}>
            <TextArea
              rows={3}
              placeholder={tx("أي تفاصيل إضافية...")}
              showCount
              maxLength={400}
            />
          </Form.Item>

          {/* Common: Photos */}
          <Form.Item name="photos" label={tx("صور داعمة (اختياري)")}>
            <Upload listType="picture" accept="image/*" beforeUpload={() => false} maxCount={4}>
              <Button icon={<UploadOutlined />} size="small">{tx("رفع صورة")}</Button>
            </Upload>
          </Form.Item>

        </Form>
      </div>

      {/* Footer */}
      <div style={{
        padding: '12px 24px 20px',
        borderTop: '1px solid #f0f0f0',
        display: 'flex',
        gap: 8,
        justifyContent: 'flex-end',
      }}>
        <Button onClick={onClose}>{tx("إلغاء")}</Button>
        <Button
          type="primary"
          icon={<CheckCircleOutlined />}
          loading={submitting}
          onClick={handleSave}
          style={{ background: meta.color, borderColor: meta.color }}
        >
          {serviceType === 'report_issue' ? tx("إرسال البلاغ") : tx("إرسال الطلب")}
        </Button>
      </div>
    </Modal>
  );
};

export default MeterServiceModal;
export type { ServiceType as MeterServiceType };
