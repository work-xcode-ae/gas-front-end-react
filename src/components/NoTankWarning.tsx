import React, { useEffect, useState } from 'react';
import { Alert } from 'antd';
import { api, type Paged } from '../api/client';
import { tx } from '../utils/tx';

/**
 * UAT-13: a gas supply contract can be activated on a building with no registered tank, but the user is warned.
 * Readings and billing stay allowed (they are real consumption). Shows nothing while loading or when a tank exists.
 */
const NoTankWarning: React.FC<{ buildingId?: number | null; style?: React.CSSProperties }> = ({ buildingId, style }) => {
  const [noTank, setNoTank] = useState(false);
  useEffect(() => {
    setNoTank(false);
    if (!buildingId) return;
    let alive = true;
    api<Paged<unknown>>('/tanks', { query: { buildingId, pageSize: 1 } })
      .then(r => { if (alive) setNoTank((r.total ?? r.items?.length ?? 0) === 0); })
      .catch(() => undefined);
    return () => { alive = false; };
  }, [buildingId]);
  if (!noTank) return null;
  return (
    <Alert type="warning" showIcon style={{ marginBottom: 12, ...style }}
      message={tx("لا يوجد خزان غاز مسجّل في هذا المبنى")}
      description={tx("يمكنك المتابعة وتفعيل العقد، لكن تأكد من مصدر التوريد (خزان مشترك أو بديل) — لن يُخصم استهلاك العدادات من أي خزان حتى يُسجَّل خزان للمبنى.")} />
  );
};

export default NoTankWarning;
