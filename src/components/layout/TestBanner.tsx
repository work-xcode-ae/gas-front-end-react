import { API_BASE } from '../../api/client';
import { tx } from '../../utils/tx';

/** R2-05: shown on every page of the test portal only (VITE_APP_ENV=uat), so test and live are never confused. */
export default function TestBanner() {
  if (import.meta.env.VITE_APP_ENV !== 'uat') return null;
  return (
    <div style={{ position: 'sticky', top: 0, zIndex: 2000, background: '#d4380d', color: '#fff', textAlign: 'center', fontWeight: 700, fontSize: 13, padding: '5px 12px' }}>
      {tx("نظام الاختبار — البيانات هنا للتجربة فقط ولا تؤثر على النظام الفعلي")} <span dir="ltr" style={{ opacity: 0.75, fontWeight: 400 }}>({API_BASE})</span>
    </div>
  );
}
