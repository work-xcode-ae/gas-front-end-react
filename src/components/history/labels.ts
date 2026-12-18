import { tx } from '../../utils/tx';
/** Arabic names of record types (CLR entity names) and common fields, for the history views. */
export const ENTITY_LABELS: Record<string, string> = {
  Building: tx("مبنى"), Unit: tx("وحدة"), Meter: tx("عداد"), MeterReading: tx("قراءة عداد"), MeterAssignment: tx("تركيب عداد"), MeterService: tx("خدمة عداد"), MeterTopup: tx("شحن عداد"),
  Tenant: tx("عميل"), SupplyContract: tx("عقد غاز"), ContractFee: tx("رسوم عقد"), ContractTerm: tx("بند عقد"), Party: tx("مالك / طرف"), PartyContact: tx("جهة اتصال"), BuildingOwner: tx("مالك مبنى"),
  Invoice: tx("فاتورة"), InvoiceItem: tx("بند فاتورة"), InvoiceInstallment: tx("قسط فاتورة"), Payment: tx("سند قبض"), PaymentAllocation: tx("تخصيص دفعة"),
  CreditNote: tx("إشعار دائن"), CreditNoteLine: tx("بند إشعار دائن"), CreditNoteAllocation: tx("تطبيق إشعار دائن"), CustomerRefund: tx("استرداد عميل"), CustomerRefundSource: tx("مصدر استرداد"),
  Vendor: tx("مورد"), VendorContact: tx("جهة اتصال مورد"), VendorBill: tx("فاتورة مورد"), VendorBillItem: tx("بند فاتورة مورد"), VendorPayment: tx("سند صرف مورد"), VendorPaymentAllocation: tx("تخصيص سند صرف"),
  Voucher: tx("سند"), JournalEntry: tx("قيد"), JournalLine: tx("سطر قيد"), JournalApproval: tx("اعتماد قيد"), Account: tx("حساب"), AccountMapping: tx("ربط حساب"), FiscalPeriod: tx("فترة مالية"),
  AccountingSetting: tx("إعدادات المحاسبة"), TaxRate: tx("ضريبة"), BankAccount: tx("حساب بنكي"), BankTransfer: tx("تحويل بنكي"), BankStatementLine: tx("سطر كشف بنك"), BankReconciliation: tx("مطابقة بنكية"),
  CashflowItem: tx("بند تدفق نقدي"), Tank: tx("خزان"), TankRefill: tx("تعبئة خزان"), TankLevelHistory: tx("قراءة مستوى خزان"), RefillRequest: tx("طلب تعبئة"), PurchaseOrder: tx("أمر شراء"),
  RefillPurchaseInvoice: tx("فاتورة شراء تعبئة"), AmcContract: tx("عقد صيانة"), AmcPaymentSchedule: tx("دفعة عقد صيانة"), AmcScopeItem: tx("نطاق عقد صيانة"), MaintenanceVisit: tx("زيارة صيانة"),
  VisitChecklistItem: tx("بند فحص زيارة"), ServiceRequest: tx("طلب خدمة"), CdCertificate: tx("شهادة دفاع مدني"), CdRenewal: tx("تجديد دفاع مدني"), Document: tx("وثيقة"), DocumentLink: tx("ربط وثيقة"),
  AppUser: tx("مستخدم"), Role: tx("دور"), UserRole: tx("دور مستخدم"), RolePermission: tx("صلاحية دور"), UserBranch: tx("فرع مستخدم"), Employee: tx("موظف"), Asset: tx("أصل"), Vehicle: tx("مركبة"),
  LookupValue: tx("قيمة قائمة"), Branch: tx("فرع"), Company: tx("شركة"), SystemSetting: tx("إعداد نظام"),
};
export const entityLabel = (t?: string | null) => (t ? ENTITY_LABELS[t] ?? t : '—');

const FIELD_LABELS: Record<string, string> = {
  StatusId: tx("الحالة"), Status: tx("الحالة"), Amount: tx("المبلغ"), TotalAmount: tx("الإجمالي"), Subtotal: tx("قبل الضريبة"), VatAmount: tx("الضريبة"), VatRate: tx("نسبة الضريبة"), TaxRateId: tx("رمز الضريبة"),
  Description: tx("البيان"), Notes: tx("ملاحظات"), Reason: tx("السبب"), NameAr: tx("الاسم (عربي)"), NameEn: tx("الاسم (إنجليزي)"), Code: tx("الرمز"), Phone: tx("الهاتف"), Email: tx("البريد"), Mobile: tx("الجوال"),
  BuildingId: tx("المبنى"), UnitId: tx("الوحدة"), TenantId: tx("العميل"), VendorId: tx("المورد"), MeterId: tx("العداد"), ContractId: tx("العقد"), InvoiceId: tx("الفاتورة"), AccountId: tx("الحساب"), BranchId: tx("الفرع"),
  IssueDate: tx("تاريخ الإصدار"), DueDate: tx("تاريخ الاستحقاق"), StartDate: tx("تاريخ البداية"), EndDate: tx("تاريخ النهاية"), PaymentDate: tx("تاريخ الدفع"), BillDate: tx("تاريخ الفاتورة"), EntryDate: tx("تاريخ القيد"),
  ValidFrom: tx("ساري من"), ValidTo: tx("ساري إلى"), IsActive: tx("فعّال"), IsDeleted: tx("محذوف"), IsDefault: tx("افتراضي"), Rate: tx("النسبة"), Quantity: tx("الكمية"), UnitPrice: tx("سعر الوحدة"),
  ReadingValue: tx("القراءة"), ReadingDate: tx("تاريخ القراءة"), Consumption: tx("الاستهلاك"), MeterNo: tx("رقم العداد"), SerialNo: tx("الرقم التسلسلي"), CalibrationDate: tx("تاريخ المعايرة"), InstallDate: tx("تاريخ التركيب"),
  FromDate: tx("من تاريخ"), ToDate: tx("إلى تاريخ"), UnitNo: tx("رقم الوحدة"), FloorNo: tx("الطابق"), FloorLabel: tx("اسم الطابق"), FloorSort: tx("ترتيب الطابق"), InvoiceNo: tx("رقم الفاتورة"), ReceiptNo: tx("رقم السند"), ContractNo: tx("رقم العقد"), BillNo: tx("رقم فاتورة المورد"),
  VoucherNo: tx("رقم السند"), JournalNo: tx("رقم القيد"), PaymentMethodId: tx("طريقة الدفع"), ReferenceNo: tx("المرجع"), ChequeNo: tx("رقم الشيك"), BankName: tx("البنك"), Debit: tx("مدين"), Credit: tx("دائن"),
  CancelReason: tx("سبب الإلغاء"), CancelledAt: tx("تاريخ الإلغاء"), PostedAt: tx("تاريخ الترحيل"), ApprovedAt: tx("تاريخ الاعتماد"), JournalEntryId: tx("القيد"), DepositAmount: tx("الوديعة"), RentAmount: tx("الإيجار"),
  CapacityLitres: tx("السعة (لتر)"), CurrentLevelPct: tx("المستوى %"), DeliveredQtyLitres: tx("الكمية المسلمة"), ScheduledDate: tx("الموعد"), VisitDate: tx("تاريخ الزيارة"), AnnualValue: tx("القيمة السنوية"),
  CertificateNo: tx("رقم الشهادة"), ExpiryDate: tx("تاريخ الانتهاء"), title: tx("الصفحة"), path: tx("المسار"), details: tx("التفاصيل"), OwnerPartyId: tx("المالك"), MeterTypeId: tx("نوع العداد"), UnitTypeId: tx("نوع الوحدة"),
  InvoiceTypeId: tx("نوع الفاتورة"), ItemTypeId: tx("نوع البند"), ExpenseAccountId: tx("حساب المصروف"), Balance: tx("الرصيد"), CreditLimit: tx("حد الائتمان"), PasswordHash: tx("كلمة المرور"),
};
/** «StatusId» → «الحالة»; unknown fields are split into words: «DeliveryNoteNo» → «Delivery Note No». */
export const fieldLabel = (f: string) => FIELD_LABELS[f] ?? f.replace(/Id$/, '').replace(/([a-z])([A-Z])/g, '$1 $2');

export const ACTION_STYLE: Record<string, { label: string; color: string }> = {
  insert: { label: tx("إضافة"), color: '#389e0d' }, update: { label: tx("تعديل"), color: '#1677ff' }, delete: { label: tx("حذف"), color: '#cf1322' }, hard_delete: { label: tx("حذف نهائي"), color: '#a8071a' },
  view: { label: tx("فتح / عرض"), color: '#8c8c8c' }, print: { label: tx("طباعة"), color: '#722ed1' }, export: { label: tx("تصدير"), color: '#13c2c2' }, download: { label: tx("تحميل"), color: '#13c2c2' },
  logout: { label: tx("تسجيل خروج"), color: '#8c8c8c' }, login: { label: tx("تسجيل دخول"), color: '#389e0d' }, login_failed: { label: tx("محاولة دخول فاشلة"), color: '#cf1322' },
  event: { label: tx("حدث"), color: '#d48806' },
  rejected: { label: tx("عملية مرفوضة"), color: '#ad2102' },
};
