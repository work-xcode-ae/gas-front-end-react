import React, { useCallback, useEffect, useState } from 'react';
import { Badge, Button, Empty, Popover, Spin, Typography } from 'antd';
import { BellOutlined, CheckOutlined, AlertOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import dayjs from 'dayjs';
import { api } from '../../api/client';
import { tx } from '../../utils/tx';

const { Text } = Typography;

interface Item { id: number; eventCode: string; titleAr?: string; titleEn?: string; bodyAr?: string; bodyEn?: string; link?: string; createdAt: string; readAt?: string | null }

/**
 * UAT-16: the bell shows the signed-in user's own notifications (assignments, refills, low tanks … per Settings → Notifications).
 * Each user reads their own copy. The system alerts (expiring contracts, calibration …) stay one click away in the footer.
 */
const NotificationBell: React.FC<{ isRTL: boolean; alertsCount: number; userId?: number | null }> = ({ isRTL, alertsCount, userId }) => {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(false);

  const loadCount = useCallback(() => {
    api<{ count: number }>('/notifications/unread-count').then(r => setUnread(r.count ?? 0)).catch(() => undefined);
  }, []);
  const loadList = useCallback(() => {
    setLoading(true);
    api<{ unread: number; items: Item[] }>('/notifications', { query: { take: 30 } })
      .then(r => { setItems(r.items ?? []); setUnread(r.unread ?? 0); })
      .catch(() => undefined)
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!userId) { setUnread(0); setItems([]); return; }
    loadCount();
    const t = setInterval(loadCount, 60_000);
    return () => clearInterval(t);
  }, [userId, loadCount]);
  useEffect(() => { if (open) loadList(); }, [open, loadList]);

  const openItem = async (n: Item) => {
    if (!n.readAt) {
      setItems(xs => xs.map(x => (x.id === n.id ? { ...x, readAt: new Date().toISOString() } : x)));
      setUnread(u => Math.max(0, u - 1));
      api(`/notifications/${n.id}/read`, { method: 'POST' }).catch(() => undefined);
    }
    setOpen(false);
    if (n.link) navigate(n.link);
  };
  const readAll = async () => {
    await api('/notifications/read-all', { method: 'POST' }).catch(() => undefined);
    setItems(xs => xs.map(x => ({ ...x, readAt: x.readAt ?? new Date().toISOString() })));
    setUnread(0);
  };

  const content = (
    <div style={{ width: 340, maxWidth: '86vw', direction: isRTL ? 'rtl' : 'ltr' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
        <Text strong>{isRTL ? tx("الإشعارات") : 'Notifications'}</Text>
        {unread > 0 && <Button size="small" type="link" icon={<CheckOutlined />} onClick={readAll}>{isRTL ? tx("تحديد الكل كمقروء") : 'Mark all read'}</Button>}
      </div>
      <Spin spinning={loading}>
        {items.length === 0 ? <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={isRTL ? tx("لا توجد إشعارات") : 'No notifications'} /> : (
          <div style={{ maxHeight: 380, overflowY: 'auto' }}>
            {items.map(n => (
              <div key={n.id} role="button" tabIndex={0} onClick={() => openItem(n)} onKeyDown={e => { if (e.key === 'Enter') openItem(n); }}
                style={{ padding: '8px 10px', borderRadius: 8, cursor: 'pointer', marginBottom: 4, background: n.readAt ? 'transparent' : '#f0f7f0',
                  borderInlineStart: n.readAt ? '3px solid transparent' : '3px solid #1b5e20' }}>
                <div style={{ fontWeight: n.readAt ? 400 : 600, fontSize: 13 }}>{isRTL ? n.titleAr ?? n.titleEn : n.titleEn ?? n.titleAr}</div>
                {(n.bodyAr || n.bodyEn) && <div style={{ fontSize: 12, color: '#666' }}>{isRTL ? n.bodyAr ?? n.bodyEn : n.bodyEn ?? n.bodyAr}</div>}
                <div style={{ fontSize: 11, color: '#999' }}>{dayjs(n.createdAt).format('YYYY-MM-DD HH:mm')}</div>
              </div>
            ))}
          </div>
        )}
      </Spin>
      <div style={{ borderTop: '1px solid #f0f0f0', marginTop: 8, paddingTop: 8 }}>
        <Button size="small" type="link" icon={<AlertOutlined />} onClick={() => { setOpen(false); navigate('/'); }}>
          {isRTL ? tx("تنبيهات النظام خلال 30 يوماً ({0})", [alertsCount]) : `System alerts in 30 days (${alertsCount})`}
        </Button>
      </div>
    </div>
  );

  return (
    <Popover open={open} onOpenChange={setOpen} trigger="click" placement={isRTL ? 'bottomLeft' : 'bottomRight'} content={content} arrow={false}>
      <Badge count={unread} size="small" overflowCount={99} offset={isRTL ? [-2, 2] : [2, 2]}>
        <BellOutlined title={isRTL ? tx("{0} إشعار غير مقروء", [unread]) : `${unread} unread notifications`}
          style={{ fontSize: 20, color: 'rgba(255,255,255,0.85)', cursor: 'pointer' }} />
      </Badge>
    </Popover>
  );
};

export default NotificationBell;
