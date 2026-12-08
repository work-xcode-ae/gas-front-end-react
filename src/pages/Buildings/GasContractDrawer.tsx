import React, { useRef } from 'react';
import { openPrintWindow, printSupplyContract } from '../../utils/printDocs';
import {
  Drawer, Button, Tag, Divider, Row, Col,
  Typography, Space, Progress, Alert, 
} from 'antd';
import {
  PrinterOutlined, EditOutlined, FireOutlined, HomeOutlined,
  UserOutlined, CalendarOutlined, DollarOutlined, SafetyCertificateOutlined,
  CheckCircleOutlined, CloseCircleOutlined, SyncOutlined, FileTextOutlined,
  WarningOutlined,
} from '@ant-design/icons';
import { tx } from '../../utils/tx';

const { Text, Title } = Typography;
const PRIMARY = '#1a5c2a';
const GOLD    = '#c9a84c';

export interface SupplyContractRecord {
  id: string; contractNo: string; tenant: string; tenantId?: string;
  unit: string; floor?: number; meter: string; startDate: string; endDate: string;
  status: string; monthlyFee: number; currency: string;
  gasUnitPrice?: number; connectionFee?: number; connectionFeePaid?: boolean;
  disconnectionFee?: number; depositAmount?: number; depositPaid?: boolean; depositDate?: string;
  lastReading?: number; lastReadDate?: string; balanceM3?: number;
  balanceAmount: number; overdueAmount?: number; paymentStatus: string;
  autoRenew?: boolean; renewalPeriod?: number;
  terms?: string;
  [key: string]: unknown;
}

const STATUS_MAP: Record<string, { label: string; color: string; icon: React.ReactNode }> = {
  active:  { label: tx("نشط"),   color: 'success', icon: <CheckCircleOutlined /> },
  expired: { label: tx("منتهي"), color: 'error',   icon: <CloseCircleOutlined /> },
  pending: { label: tx("معلق"),  color: 'warning', icon: <SyncOutlined spin /> },
};
const PAY_MAP: Record<string, { label: string; color: string }> = {
  paid:    { label: tx("مسدد"),  color: 'success' },
  pending: { label: tx("معلق"),  color: 'warning' },
  overdue: { label: tx("متأخر"), color: 'error'   },
};

interface Props {
  open: boolean;
  contract: SupplyContractRecord | null;
  buildingName?: string;
  onClose: () => void;
  onEdit?: () => void;
}

const InfoRow = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '6px 0', borderBottom: '1px solid #f5f5f5' }}>
    <Text type="secondary" style={{ fontSize: 12, minWidth: 130 }}>{label}</Text>
    <div style={{ fontSize: 12, fontWeight: 500, textAlign: 'left' }}>{children}</div>
  </div>
);

const GasContractDrawer: React.FC<Props> = ({ open, contract, buildingName, onClose, onEdit }) => {
  const printRef = useRef<HTMLDivElement>(null);

  if (!contract) return null;

  const status   = STATUS_MAP[contract.status]  ?? { label: contract.status, color: 'default', icon: null };
  const payStatus = PAY_MAP[contract.paymentStatus] ?? { label: contract.paymentStatus, color: 'default' };

  const daysLeft = contract.endDate
    ? Math.ceil((new Date(contract.endDate).getTime() - Date.now()) / 86400000) : null;
  const expiringSoon = daysLeft !== null && daysLeft > 0 && daysLeft <= 60;
  const isExpired = contract.status === 'expired';

  const balancePct = contract.balanceM3 != null && contract.lastReading != null
    ? Math.min(100, Math.round((contract.balanceM3 / (contract.lastReading + contract.balanceM3)) * 100))
    : null;

  const handlePrint = () => {
    // contracts saved in the system: the full printable contract (parties, fees, terms, signatures)
    if (Number.isFinite(Number(contract.id))) { printSupplyContract(openPrintWindow(), Number(contract.id)); return; }
    const w = window.open('', '_blank');
    if (!w || !printRef.current) return;
    w.document.write(tx("\n      <html dir=\"rtl\"><head>\n      <title>عقد توريد غاز — {0}</title>\n      <style>\n        * { box-sizing: border-box; font-family: 'Segoe UI', Arial, sans-serif; }\n        body { margin: 0; padding: 24px; color: #222; font-size: 13px; }\n        h1 { color: #1a5c2a; font-size: 18px; margin: 0 0 4px; }\n        .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 3px solid #1a5c2a; padding-bottom: 12px; margin-bottom: 18px; }\n        .badge { display: inline-block; padding: 2px 10px; border-radius: 20px; font-size: 11px; font-weight: 600; }\n        .active  { background: #d9f7be; color: #237804; }\n        .expired { background: #ffe7e7; color: #a8071a; }\n        .section { margin-bottom: 16px; }\n        .section-title { font-weight: 700; font-size: 13px; color: #1a5c2a; border-bottom: 1px solid #d9f7be; padding-bottom: 4px; margin-bottom: 8px; }\n        table { width: 100%; border-collapse: collapse; }\n        th, td { border: 1px solid #ddd; padding: 5px 8px; font-size: 12px; text-align: right; }\n        th { background: #f6ffed; font-weight: 600; color: #1a5c2a; }\n        .kpi { display: inline-block; background: #f0f9f0; border-radius: 6px; padding: 6px 12px; margin: 0 4px 6px; text-align: center; min-width: 90px; }\n        .kpi-val { font-size: 16px; font-weight: 700; color: #1a5c2a; }\n        .kpi-lbl { font-size: 11px; color: #666; }\n        .terms { white-space: pre-line; background: #f9f9f9; border: 1px solid #eee; padding: 10px; border-radius: 4px; font-size: 12px; line-height: 1.8; }\n        .footer { margin-top: 32px; display: flex; justify-content: space-between; }\n        .sig { border-top: 1px solid #333; padding-top: 4px; min-width: 160px; text-align: center; font-size: 11px; color: #555; }\n        @media print { body { padding: 12px; } }\n      </style></head><body>\n      <div class=\"header\">\n        <div>\n          <div style=\"font-size:11px;color:#888;margin-bottom:4px\">بن سدرة للغاز — Gas Supply Contract</div>\n          <h1>عقد توريد الغاز</h1>\n          <div style=\"font-size:12px;color:#555;margin-top:4px\">رقم العقد: <strong style=\"font-family:monospace\">{1}</strong></div>\n        </div>\n        <div style=\"text-align:left\">\n          <span class=\"badge {2}\">{3}</span>\n          <div style=\"font-size:11px;color:#888;margin-top:6px\">تاريخ الطباعة: {4}</div>\n        </div>\n      </div>\n\n      <div style=\"display:flex;gap:16px;flex-wrap:wrap;margin-bottom:18px\">\n        <div class=\"kpi\"><div class=\"kpi-val\">{5}</div><div class=\"kpi-lbl\">الرصيد (د.إ)</div></div>\n        <div class=\"kpi\"><div class=\"kpi-val\">{6}</div><div class=\"kpi-lbl\">رسوم شهرية (د.إ)</div></div>\n        <div class=\"kpi\"><div class=\"kpi-val\">{7}</div><div class=\"kpi-lbl\">الوديعة (د.إ)</div></div>\n        {8}\n      </div>\n\n      <div class=\"section\">\n        <div class=\"section-title\">أطراف العقد</div>\n        <table>\n          <tr><th>المستأجر</th><td>{9}</td><th>المبنى</th><td>{10}</td></tr>\n          <tr><th>رقم الوحدة</th><td>{11}</td><th>رقم العداد</th><td>{12}</td></tr>\n        </table>\n      </div>\n\n      <div class=\"section\">\n        <div class=\"section-title\">مدة العقد</div>\n        <table>\n          <tr><th>تاريخ البداية</th><td>{13}</td><th>تاريخ الانتهاء</th><td>{14}</td></tr>\n          <tr><th>التجديد التلقائي</th><td>{15}</td><th>الحالة</th><td>{16}</td></tr>\n        </table>\n      </div>\n\n      <div class=\"section\">\n        <div class=\"section-title\">الرسوم والأسعار</div>\n        <table>\n          <tr><th>الرسوم الشهرية</th><td>{17} {18}</td><th>سعر م³ الغاز</th><td>{19} {20}</td></tr>\n          <tr><th>رسوم الوصل</th><td>{21} {22}</td><th>رسوم القطع</th><td>{23} {24}</td></tr>\n        </table>\n      </div>\n\n      <div class=\"section\">\n        <div class=\"section-title\">الوديعة والمدفوعات</div>\n        <table>\n          <tr><th>مبلغ الوديعة</th><td>{25} {26}</td><th>حالة الوديعة</th><td>{27}{28}</td></tr>\n          <tr><th>حالة الدفع</th><td>{29}</td><th>المتأخرات</th><td style=\"color:{30}\">{31} {32}</td></tr>\n        </table>\n      </div>\n\n      {33}\n\n      <div class=\"footer\">\n        <div class=\"sig\">توقيع المستأجر<br/><br/>{34}</div>\n        <div class=\"sig\">توقيع الشركة<br/><br/>بن سدرة للغاز</div>\n      </div>\n      </body></html>", [contract.contractNo, contract.contractNo, contract.status, status.label, new Date().toLocaleDateString('ar-AE'), contract.balanceAmount.toLocaleString(), contract.monthlyFee, contract.depositAmount ?? '—', contract.balanceM3 != null ? tx("<div class=\"kpi\"><div class=\"kpi-val\">{0}</div><div class=\"kpi-lbl\">رصيد م³</div></div>", [contract.balanceM3]) : '', contract.tenant, buildingName ?? '—', contract.unit, contract.meter, contract.startDate, contract.endDate, contract.autoRenew ? tx("نعم — كل {0} شهر", [contract.renewalPeriod ?? 12]) : tx("لا"), status.label, contract.monthlyFee, contract.currency, contract.gasUnitPrice ?? '—', contract.currency, contract.connectionFee ?? '—', contract.currency, contract.disconnectionFee ?? '—', contract.currency, contract.depositAmount ?? '—', contract.currency, contract.depositPaid ? tx("مسددة") : tx("غير مسددة"), contract.depositDate ? ' — ' + contract.depositDate : '', payStatus.label, (contract.overdueAmount ?? 0) > 0 ? '#a8071a' : '#237804', contract.overdueAmount ?? 0, contract.currency, contract.terms ? tx("\n      <div class=\"section\">\n        <div class=\"section-title\">الشروط والأحكام</div>\n        <div class=\"terms\">{0}</div>\n      </div>", [contract.terms]) : '', contract.tenant]));
    w.document.close();
    setTimeout(() => { w.focus(); w.print(); }, 400);
  };

  return (
    <Drawer
      open={open}
      onClose={onClose}
      width={520}
      placement="left"
      title={null}
      styles={{ body: { padding: 0 }, header: { display: 'none' } }}
    >
      {/* Header */}
      <div style={{ background: `linear-gradient(135deg, ${GOLD}20, ${GOLD}08)`, borderBottom: `3px solid ${GOLD}`, padding: '18px 20px 14px' }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            <div style={{ width: 40, height: 40, borderRadius: 10, background: GOLD, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontSize: 18 }}>
              <FireOutlined />
            </div>
            <div>
              <Title level={5} style={{ margin: 0, color: '#7a5c00' }}>{tx("عقد توريد الغاز")}</Title>
              <Text style={{ fontFamily: 'monospace', fontSize: 12, color: '#888' }}>{contract.contractNo}</Text>
            </div>
          </div>
          <Space>
            <Button size="small" icon={<PrinterOutlined />} onClick={handlePrint}>{tx("طباعة")}</Button>
            {onEdit && <Button size="small" icon={<EditOutlined />} onClick={onEdit}>{tx("تعديل")}</Button>}
            <Button size="small" onClick={onClose}>✕</Button>
          </Space>
        </div>

        {/* Status badges */}
        <div style={{ marginTop: 12, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <Tag color={status.color} icon={status.icon} style={{ fontWeight: 600 }}>{status.label}</Tag>
          <Tag color={payStatus.color}>{payStatus.label}</Tag>
          {contract.autoRenew && <Tag color="blue" icon={<SyncOutlined />}>{tx("تجديد تلقائي")}</Tag>}
          {expiringSoon && <Tag color="warning" icon={<WarningOutlined />}>{tx("ينتهي خلال")} {daysLeft} {tx("يوم")}</Tag>}
          {isExpired && <Tag color="error">{tx("منتهي")}</Tag>}
        </div>
      </div>

      {/* Alerts */}
      {(contract.overdueAmount ?? 0) > 0 && (
        <Alert type="error" showIcon banner message={tx("متأخرات غير مسددة: {0} {1}", [contract.overdueAmount?.toLocaleString(), contract.currency])} style={{ fontSize: 12 }} />
      )}
      {expiringSoon && !isExpired && (
        <Alert type="warning" showIcon banner message={tx("العقد ينتهي خلال {0} يوم — يُنصح بالتجديد المبكر", [daysLeft])} style={{ fontSize: 12 }} />
      )}

      <div style={{ padding: '16px 20px', overflowY: 'auto', height: 'calc(100vh - 180px)' }} ref={printRef}>

        {/* KPI Strip */}
        <Row gutter={8} style={{ marginBottom: 16 }}>
          {[
            { label: tx("الرصيد المالي"), val: tx("{0} د.إ", [contract.balanceAmount.toLocaleString()]), color: contract.balanceAmount > 0 ? PRIMARY : '#ff4d4f' },
            { label: tx("الرسوم الشهرية"), val: `${contract.monthlyFee} ${contract.currency}`, color: GOLD },
            { label: tx("رصيد م³"), val: contract.balanceM3 != null ? tx("{0} م³", [contract.balanceM3]) : '—', color: '#1677ff' },
          ].map((k, i) => (
            <Col span={8} key={i}>
              <div style={{ background: '#fafafa', borderRadius: 8, padding: '8px 6px', textAlign: 'center', border: '1px solid #f0f0f0' }}>
                <div style={{ fontSize: 14, fontWeight: 700, color: k.color }}>{k.val}</div>
                <div style={{ fontSize: 10, color: '#888' }}>{k.label}</div>
              </div>
            </Col>
          ))}
        </Row>

        {/* Parties */}
        <Divider titlePlacement="right" style={{ fontSize: 12, color: '#888', margin: '0 0 10px' }}>
          <UserOutlined style={{ marginInlineEnd: 4 }} />{tx("أطراف العقد")}
        </Divider>
        <InfoRow label={tx("المستأجر")}><Text strong>{contract.tenant}</Text></InfoRow>
        <InfoRow label={tx("المبنى")}><Text>{buildingName ?? '—'}</Text></InfoRow>
        <InfoRow label={tx("الوحدة")}><Text><HomeOutlined style={{ marginInlineEnd: 4, color: PRIMARY }} />{contract.unit}</Text></InfoRow>
        <InfoRow label={tx("رقم العداد")}><Text style={{ fontFamily: 'monospace' }}>{contract.meter}</Text></InfoRow>

        {/* Duration */}
        <Divider titlePlacement="right" style={{ fontSize: 12, color: '#888', margin: '14px 0 10px' }}>
          <CalendarOutlined style={{ marginInlineEnd: 4 }} />{tx("مدة العقد")}
        </Divider>
        <InfoRow label={tx("تاريخ البداية")}><Text>{contract.startDate}</Text></InfoRow>
        <InfoRow label={tx("تاريخ الانتهاء")}>
          <Text style={{ color: isExpired ? '#ff4d4f' : expiringSoon ? '#fa8c16' : undefined }}>{contract.endDate}</Text>
        </InfoRow>
        {daysLeft !== null && !isExpired && (
          <InfoRow label={tx("المتبقي")}>
            <Progress
              percent={Math.max(0, Math.min(100, Math.round((daysLeft / 365) * 100)))}
              size="small" strokeColor={expiringSoon ? '#fa8c16' : PRIMARY}
              format={() => tx("{0} يوم", [daysLeft])}
              style={{ margin: 0, width: 180 }}
            />
          </InfoRow>
        )}
        <InfoRow label={tx("التجديد التلقائي")}>
          {contract.autoRenew
            ? <Tag color="success">{tx("نعم — كل")} {contract.renewalPeriod ?? 12} {tx("شهر")}</Tag>
            : <Tag color="default">{tx("لا")}</Tag>}
        </InfoRow>

        {/* Fees */}
        <Divider titlePlacement="right" style={{ fontSize: 12, color: '#888', margin: '14px 0 10px' }}>
          <DollarOutlined style={{ marginInlineEnd: 4 }} />{tx("الرسوم والأسعار")}
        </Divider>
        <InfoRow label={tx("الرسوم الشهرية")}><Text strong style={{ color: GOLD }}>{contract.monthlyFee} {contract.currency}</Text></InfoRow>
        {contract.gasUnitPrice != null && <InfoRow label={tx("سعر م³ الغاز")}><Text>{contract.gasUnitPrice} {contract.currency}</Text></InfoRow>}
        {contract.connectionFee != null && (
          <InfoRow label={tx("رسوم الوصل")}>
            <Space>
              <Text>{contract.connectionFee} {contract.currency}</Text>
              {contract.connectionFeePaid ? <Tag color="success" style={{ fontSize: 10 }}>{tx("مسددة")}</Tag> : <Tag color="warning" style={{ fontSize: 10 }}>{tx("معلقة")}</Tag>}
            </Space>
          </InfoRow>
        )}
        {contract.disconnectionFee != null && <InfoRow label={tx("رسوم القطع")}><Text>{contract.disconnectionFee} {contract.currency}</Text></InfoRow>}

        {/* Deposit */}
        <Divider titlePlacement="right" style={{ fontSize: 12, color: '#888', margin: '14px 0 10px' }}>
          <SafetyCertificateOutlined style={{ marginInlineEnd: 4 }} />{tx("الوديعة")}
        </Divider>
        <InfoRow label={tx("مبلغ الوديعة")}><Text strong>{contract.depositAmount ?? '—'} {contract.currency}</Text></InfoRow>
        <InfoRow label={tx("حالة الوديعة")}>
          {contract.depositPaid
            ? <Tag color="success">{tx("مسددة")} {contract.depositDate ? `(${contract.depositDate})` : ''}</Tag>
            : <Tag color="error">{tx("غير مسددة")}</Tag>}
        </InfoRow>

        {/* Meter / Balance */}
        {(contract.lastReading != null || contract.balanceM3 != null) && (
          <>
            <Divider titlePlacement="right" style={{ fontSize: 12, color: '#888', margin: '14px 0 10px' }}>
              {tx("قراءة العداد والرصيد")}
            </Divider>
            {contract.lastReading != null && <InfoRow label={tx("آخر قراءة")}><Text>{contract.lastReading} {tx("م³")} {contract.lastReadDate ? `(${contract.lastReadDate})` : ''}</Text></InfoRow>}
            {contract.balanceM3 != null && (
              <InfoRow label={tx("رصيد م³")}>
                <Space>
                  <Text strong style={{ color: contract.balanceM3 > 0 ? PRIMARY : '#ff4d4f' }}>{contract.balanceM3} {tx("م³")}</Text>
                  {balancePct != null && <Progress percent={balancePct} size="small" strokeColor={PRIMARY} style={{ width: 80, margin: 0 }} showInfo={false} />}
                </Space>
              </InfoRow>
            )}
            <InfoRow label={tx("الرصيد المالي")}><Text strong style={{ color: contract.balanceAmount > 0 ? PRIMARY : '#ff4d4f' }}>{contract.balanceAmount.toLocaleString()} {contract.currency}</Text></InfoRow>
            {(contract.overdueAmount ?? 0) > 0 && (
              <InfoRow label={tx("المتأخرات")}><Text strong style={{ color: '#ff4d4f' }}>{contract.overdueAmount?.toLocaleString()} {contract.currency}</Text></InfoRow>
            )}
          </>
        )}

        {/* Terms */}
        {contract.terms && (
          <>
            <Divider titlePlacement="right" style={{ fontSize: 12, color: '#888', margin: '14px 0 10px' }}>
              <FileTextOutlined style={{ marginInlineEnd: 4 }} />{tx("الشروط والأحكام")}
            </Divider>
            <div style={{ background: '#f9f9f9', borderRadius: 8, padding: '10px 14px', border: '1px solid #f0f0f0', fontSize: 12, whiteSpace: 'pre-line', lineHeight: 1.9, color: '#444' }}>
              {contract.terms}
            </div>
          </>
        )}

        {/* Signature area */}
        <div style={{ marginTop: 24, display: 'flex', justifyContent: 'space-between', padding: '0 8px' }}>
          {[tx("توقيع المستأجر"), tx("توقيع الشركة")].map(s => (
            <div key={s} style={{ textAlign: 'center', minWidth: 140 }}>
              <div style={{ borderTop: '1px solid #d9d9d9', paddingTop: 6, marginTop: 40 }}>
                <Text type="secondary" style={{ fontSize: 11 }}>{s}</Text>
              </div>
            </div>
          ))}
        </div>

      </div>

      {/* Footer actions */}
      {isExpired && (
        <div style={{ padding: '12px 20px', borderTop: '1px solid #f0f0f0', display: 'flex', gap: 8 }}>
          <Button type="primary" icon={<SyncOutlined />} style={{ flex: 1, background: GOLD, borderColor: GOLD }}>{tx("تجديد العقد")}</Button>
          <Button icon={<FileTextOutlined />} style={{ flex: 1 }}>{tx("عقد جديد")}</Button>
        </div>
      )}
    </Drawer>
  );
};

export default GasContractDrawer;
