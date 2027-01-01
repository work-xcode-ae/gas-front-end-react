import { useEffect, useState } from 'react';

/**
 * Date and live time (with seconds) in the side menu.
 * Kept in its own component so that only this block re-renders every second, not the whole layout.
 */
export default function SidebarClock({ isRTL }: { isRTL: boolean }) {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    // wait for the start of the next second each time, so the clock never drifts or skips a second
    const tick = () => {
      setNow(new Date());
      timer = setTimeout(tick, 1000 - (Date.now() % 1000));
    };
    tick();
    return () => clearTimeout(timer);
  }, []);

  const locale = isRTL ? 'ar-AE' : 'en-AE';
  const dateStr = now.toLocaleDateString(locale, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
  // the locale already adds ص / م (am / pm in English)
  const timeStr = now.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit', second: '2-digit' });

  return (
    <>
      <div style={{ color: 'rgba(255,255,255,0.8)', fontSize: 12, fontWeight: 500 }}>{dateStr}</div>
      <div style={{ color: '#c9a84c', fontSize: 16, fontWeight: 700, marginTop: 2, fontVariantNumeric: 'tabular-nums' }}>{timeStr}</div>
    </>
  );
}
