import React, { useEffect, useState } from 'react';
import { Alert, Select, Spin, Table, Typography, message } from 'antd';
import { useTranslation } from 'react-i18next';
import { api, errorMessage } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import { tx } from '../../utils/tx';

const { Text } = Typography;

interface Role { id: number; code: string; name: string; nameEn: string }
interface EventRow { code: string; nameAr: string; nameEn: string; directAr?: string; directEn?: string; roleIds: number[] }

/**
 * UAT-16: Settings → Notifications. For each event choose the roles (groups of employees) that receive it.
 * Every user of a chosen role gets their own copy and reads it independently.
 */
const NotificationSettings: React.FC = () => {
  const { i18n } = useTranslation();
  const isRTL = i18n.language === 'ar';
  const { can } = useAuth();
  const canEdit = can('settings.manage');
  const [roles, setRoles] = useState<Role[]>([]);
  const [events, setEvents] = useState<EventRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null);

  useEffect(() => {
    api<{ roles: Role[]; events: EventRow[] }>('/notification-rules')
      .then(r => { setRoles(r.roles); setEvents(r.events); })
      .catch(e => message.error(errorMessage(e)))
      .finally(() => setLoading(false));
  }, []);

  const save = async (code: string, roleIds: number[]) => {
    const before = events;
    setEvents(xs => xs.map(x => (x.code === code ? { ...x, roleIds } : x)));
    setSaving(code);
    try { await api(`/notification-rules/${encodeURIComponent(code)}`, { method: 'PUT', body: { roleIds } }); message.success(isRTL ? tx("تم الحفظ") : 'Saved'); }
    catch (e) { setEvents(before); message.error(errorMessage(e)); }
    finally { setSaving(null); }
  };

  return (
    <Spin spinning={loading}>
      <Alert type="info" showIcon style={{ marginBottom: 12 }}
        message={isRTL ? tx("اختر الأدوار (مجموعات الموظفين) التي تستلم كل إشعار") : 'Choose the roles (groups of employees) that receive each notification'}
        description={isRTL ? tx("يصل الإشعار إلى كل مستخدم في الدور المختار ضمن فرعه، ويقرؤه كل موظف بشكل مستقل من جرس الإشعارات. المستخدم الذي قام بالإجراء لا يُبلَّغ.")
          : 'Every user of a chosen role (with access to the branch) gets the notification and reads it on their own from the bell. The user who did the action is not notified.'} />
      <Table rowKey="code" size="middle" pagination={false} dataSource={events}
        columns={[
          { title: isRTL ? tx("الحدث") : 'Event', width: 280, render: (_: unknown, e: EventRow) => (
            <div>
              <Text strong>{isRTL ? e.nameAr : e.nameEn}</Text>
              {(e.directAr || e.directEn) && <div><Text type="secondary" style={{ fontSize: 12 }}>{isRTL ? e.directAr : e.directEn}</Text></div>}
            </div>) },
          { title: isRTL ? tx("الأدوار المستلمة") : 'Receiving roles', render: (_: unknown, e: EventRow) => (
            <Select mode="multiple" allowClear style={{ width: '100%' }} disabled={!canEdit} loading={saving === e.code}
              placeholder={isRTL ? tx("لا أحد (إلا المستلم المباشر)") : 'Nobody (direct recipient only)'}
              value={e.roleIds} onChange={(ids: number[]) => save(e.code, ids)} optionFilterProp="label"
              options={roles.map(r => ({ value: r.id, label: isRTL ? r.name : r.nameEn }))} />) },
        ]} />
    </Spin>
  );
};

export default NotificationSettings;
