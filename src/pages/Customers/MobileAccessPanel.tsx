import { useCallback, useEffect, useState } from 'react';
import { Alert, Button, Descriptions, Popconfirm, Space, Spin, Switch, Tag, Typography, message } from 'antd';
import { MobileOutlined, SendOutlined, LogoutOutlined, ReloadOutlined } from '@ant-design/icons';
import { api, errorMessage } from '../../api/client';
import { tx } from '../../utils/tx';

const { Text, Paragraph } = Typography;

interface Access {
  enabled: boolean;
  passwordSet: boolean;
  lastLoginAt: string | null;
  changedAt: string | null;
  activeDevices: number;
  email: string | null;
  /** customer_inactive | no_email | email_shared */
  problem: string | null;
  testMode: boolean;
}

const PROBLEM: Record<string, string> = {
  customer_inactive: 'العميل موقوف، لذلك لا يستطيع الدخول إلى التطبيق.',
  no_email: 'لا يوجد بريد إلكتروني للعميل. أضف بريده من «تعديل» أولاً، فهو اسم الدخول إلى التطبيق.',
  email_shared: 'البريد الإلكتروني نفسه مسجل لعميل آخر نشط، لذلك لا يستطيع أي منهما الدخول. اجعل لكل عميل بريداً خاصاً.',
};

const dt = (v: string | null) => (v ? new Date(v).toLocaleString() : '—');

/**
 * Staff side of the customer mobile app: switch app access on/off, send a sign-in code, sign out every device.
 * Calls only the staff endpoints /api/tenants/{id}/mobile-access (portal token); the app itself uses /api/mobile/v1.
 */
export default function MobileAccessPanel({ tenantId, canManage }: { tenantId: number; canManage: boolean }) {
  const [a, setA] = useState<Access | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    api<Access>(`/tenants/${tenantId}/mobile-access`).then(setA).catch(e => message.error(errorMessage(e)));
  }, [tenantId]);
  useEffect(() => { setA(null); load(); }, [load]);

  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setBusy(true);
    try { await fn(); message.success(ok); load(); }
    catch (e) { message.error(errorMessage(e), 6); }
    finally { setBusy(false); }
  };

  if (!a) return <div style={{ textAlign: 'center', padding: 40 }}><Spin /></div>;

  return (
    <div>
      {a.testMode && (
        <Alert type="warning" showIcon style={{ marginBottom: 12 }}
          message={tx('وضع الاختبار: رمز الدخول ثابت 123456 ولا تُرسل رسائل بريد. يجب إيقافه قبل التشغيل الفعلي.')} />
      )}
      {a.problem && <Alert type="error" showIcon style={{ marginBottom: 12 }} message={tx(PROBLEM[a.problem] ?? a.problem)} />}

      <Descriptions bordered size="small" column={{ xs: 1, md: 2 }} labelStyle={{ width: 170, background: '#fafafa' }}>
        <Descriptions.Item label={<><MobileOutlined /> {tx('دخول التطبيق')}</>}>
          <Space>
            <Switch checked={a.enabled} loading={busy} disabled={!canManage}
              onChange={v => run(() => api(`/tenants/${tenantId}/mobile-access`, { method: 'PUT', body: { enabled: v } }),
                v ? tx('تم تفعيل دخول التطبيق') : tx('تم إيقاف دخول التطبيق وتسجيل الخروج من كل الأجهزة'))} />
            {a.enabled ? <Tag color="success">{tx('مفعّل')}</Tag> : <Tag>{tx('غير مفعّل')}</Tag>}
          </Space>
        </Descriptions.Item>
        <Descriptions.Item label={tx('اسم الدخول (البريد)')}><span dir="ltr">{a.email ?? '—'}</span></Descriptions.Item>
        <Descriptions.Item label={tx('كلمة المرور')}>{a.passwordSet ? <Tag color="blue">{tx('تم تعيينها')}</Tag> : <Tag>{tx('لم تُعيَّن بعد')}</Tag>}</Descriptions.Item>
        <Descriptions.Item label={tx('آخر دخول')}>{dt(a.lastLoginAt)}</Descriptions.Item>
        <Descriptions.Item label={tx('الأجهزة المسجّلة')}>{a.activeDevices}</Descriptions.Item>
        <Descriptions.Item label={tx('آخر تغيير للدخول')}>{dt(a.changedAt)}</Descriptions.Item>
      </Descriptions>

      {canManage && (
        <Space wrap style={{ marginTop: 12 }}>
          <Button icon={<SendOutlined />} disabled={!a.enabled || !!a.problem} loading={busy}
            onClick={() => run(() => api(`/tenants/${tenantId}/mobile-access/send-code`, { method: 'POST' }),
              a.testMode ? tx('وضع الاختبار: الرمز هو 123456') : tx('تم إرسال الرمز إلى بريد العميل'))}>
            {tx('إرسال رمز الدخول')}
          </Button>
          <Popconfirm title={tx('تسجيل خروج العميل من كل الأجهزة؟')} okText={tx('نعم')} cancelText={tx('إلغاء')}
            onConfirm={() => run(() => api(`/tenants/${tenantId}/mobile-access/sign-out`, { method: 'POST' }), tx('تم تسجيل الخروج من كل الأجهزة'))}>
            <Button icon={<LogoutOutlined />} disabled={a.activeDevices === 0} loading={busy}>{tx('تسجيل الخروج من كل الأجهزة')}</Button>
          </Popconfirm>
          <Button icon={<ReloadOutlined />} onClick={load} />
        </Space>
      )}

      <Paragraph type="secondary" style={{ marginTop: 14, fontSize: 12 }}>
        <Text strong>{tx('كيف يدخل العميل:')}</Text>{' '}
        {tx('بعد تفعيل الدخول، يفتح العميل التطبيق ويختار «أول دخول / نسيت كلمة المرور» ويكتب بريده، فيصله رمز من 6 أرقام. يدخل الرمز ويختار كلمة مرور، ثم يدخل بعدها بالبريد وكلمة المرور. العميل لا يستطيع الدخول إلى البوابة، وحسابه منفصل عن مستخدمي الشركة.')}
      </Paragraph>
    </div>
  );
}
