import React from 'react';
import { AutoComplete } from 'antd';
import { FLOOR_PRESETS, floorName, normalizeFloor } from '../utils/floors';
import { tx } from '../utils/tx';

interface Props {
  value?: string | number | null;
  onChange?: (v: string) => void;
  disabled?: boolean;
  size?: 'small' | 'middle' | 'large';
  style?: React.CSSProperties;
  placeholder?: string;
}

/**
 * Floor box: type any floor name (G, GF, M, P1, B1, 7, PH, R …) or pick one from the list.
 * Lower case is accepted and shown in upper case; 0 → G and −1 → B1 when saved (utils/floors.ts).
 */
const FloorInput: React.FC<Props> = ({ value, onChange, disabled, size, style, placeholder }) => {
  const text = value == null ? '' : String(value);
  const q = text.trim().toUpperCase();
  const options = FLOOR_PRESETS
    .filter(p => !q || p.startsWith(q))
    .map(p => ({ value: p, label: <span><b style={{ fontFamily: 'monospace' }}>{p}</b> <span style={{ color: '#888', fontSize: 12 }}>{floorName(p)}</span></span> }));
  return (
    <AutoComplete
      value={text}
      options={options}
      disabled={disabled}
      size={size}
      style={{ width: '100%', direction: 'ltr', ...style }}
      placeholder={placeholder ?? tx('مثال: G أو M أو 1')}
      maxLength={10}
      onChange={v => onChange?.(String(v ?? '').toUpperCase())}
      onBlur={() => { const n = normalizeFloor(text); if (n != null && n !== text) onChange?.(n); }}
    />
  );
};

export default FloorInput;
