import { DEFAULT_STORE_FALLBACK_NAME } from '../utils/storeBrand';

export type UserRole = 'admin' | 'manager' | 'cashier' | 'technician' | 'accountant' | 'pending';

export type PermissionKey =
  | 'pos_create'
  | 'pos_discount'
  | 'pos_void'
  | 'inventory_view'
  | 'inventory_edit'
  | 'repairs_view'
  | 'repairs_manage'
  | 'customers_manage'
  | 'suppliers_manage'
  | 'expenses_manage'
  | 'reports_view'
  | 'reports_export'
  | 'settings_manage'
  | 'users_manage';

export type PermissionsMap = Record<PermissionKey, boolean>;

export const PERMISSION_LABELS: Record<PermissionKey, { title: string; group: string }> = {
  pos_create: { title: 'إنشاء فواتير المبيعات', group: 'نقطة البيع' },
  pos_discount: { title: 'منح خصومات على الفواتير', group: 'نقطة البيع' },
  pos_void: { title: 'إلغاء وتعديل الفواتير', group: 'نقطة البيع' },
  inventory_view: { title: 'الاطلاع على المخزون والكميات', group: 'المخزون' },
  inventory_edit: { title: 'إضافة وتعديل وحذف الأصناف', group: 'المخزون' },
  repairs_view: { title: 'عرض تذاكر وأجهزة الصيانة', group: 'الصيانة' },
  repairs_manage: { title: 'استلام وتحديث حالات الصيانة', group: 'الصيانة' },
  customers_manage: { title: 'إدارة بيانات وذمم العملاء', group: 'العلاقات' },
  suppliers_manage: { title: 'إدارة الموردين وأوامر التوريد', group: 'العلاقات' },
  expenses_manage: { title: 'تسجيل وتعديل المصروفات', group: 'المالية' },
  reports_view: { title: 'عرض تقارير الأرباح والمصروفات', group: 'التقارير' },
  reports_export: { title: 'تصدير التقارير (Excel / PDF)', group: 'التقارير' },
  settings_manage: { title: 'إدارة إعدادات المتجر والعملات', group: 'النظام' },
  users_manage: { title: 'إدارة المستخدمين والصلاحيات', group: 'النظام' },
};

export const ROLE_LABELS: Record<UserRole, string> = {
  admin: 'مدير عام',
  manager: 'مدير فرع',
  cashier: 'موظف مبيعات (كاشير)',
  technician: 'فني صيانة',
  accountant: 'محاسب مالي',
  pending: 'بانتظار التفعيل',
};

export function createEmptyPermissions(): PermissionsMap {
  return {
    pos_create: false,
    pos_discount: false,
    pos_void: false,
    inventory_view: false,
    inventory_edit: false,
    repairs_view: false,
    repairs_manage: false,
    customers_manage: false,
    suppliers_manage: false,
    expenses_manage: false,
    reports_view: false,
    reports_export: false,
    settings_manage: false,
    users_manage: false,
  };
}

export function getPresetPermissions(role: UserRole): PermissionsMap {
  switch (role) {
    case 'admin':
      return {
        pos_create: true,
        pos_discount: true,
        pos_void: true,
        inventory_view: true,
        inventory_edit: true,
        repairs_view: true,
        repairs_manage: true,
        customers_manage: true,
        suppliers_manage: true,
        expenses_manage: true,
        reports_view: true,
        reports_export: true,
        settings_manage: true,
        users_manage: true,
      };
    case 'manager':
      return {
        pos_create: true,
        pos_discount: true,
        pos_void: true,
        inventory_view: true,
        inventory_edit: true,
        repairs_view: true,
        repairs_manage: true,
        customers_manage: true,
        suppliers_manage: true,
        expenses_manage: true,
        reports_view: true,
        reports_export: true,
        settings_manage: false,
        users_manage: false,
      };
    case 'cashier':
      return {
        pos_create: true,
        pos_discount: false,
        pos_void: false,
        inventory_view: true,
        inventory_edit: false,
        repairs_view: true,
        repairs_manage: false,
        customers_manage: true,
        suppliers_manage: false,
        expenses_manage: false,
        reports_view: false,
        reports_export: false,
        settings_manage: false,
        users_manage: false,
      };
    case 'technician':
      return {
        pos_create: false,
        pos_discount: false,
        pos_void: false,
        inventory_view: true,
        inventory_edit: false,
        repairs_view: true,
        repairs_manage: true,
        customers_manage: false,
        suppliers_manage: false,
        expenses_manage: false,
        reports_view: false,
        reports_export: false,
        settings_manage: false,
        users_manage: false,
      };
    case 'accountant':
      return {
        pos_create: false,
        pos_discount: false,
        pos_void: false,
        inventory_view: true,
        inventory_edit: false,
        repairs_view: true,
        repairs_manage: false,
        customers_manage: true,
        suppliers_manage: true,
        expenses_manage: true,
        reports_view: true,
        reports_export: true,
        settings_manage: false,
        users_manage: false,
      };
    default:
      return createEmptyPermissions();
  }
}

export interface CurrencyConfig {
  code: string;
  nameAr: string;
  symbol: string;
  rateToBase: number; // 1 unit of this currency = rateToBase units of baseCurrency
}

export interface StoreSettings {
  id: string;
  storeName: string;
  storePhone: string;
  storeAddress: string;
  taxNumber: string;
  taxRate: number;
  baseCurrency: string;
  currencies: CurrencyConfig[];
  invoiceFooter: string;
  repairTerms: string;
  updatedBy: string;
  updatedAt?: unknown;
}

export const DEFAULT_STORE_SETTINGS: Omit<StoreSettings, 'id' | 'updatedBy' | 'updatedAt'> = {
  storeName: DEFAULT_STORE_FALLBACK_NAME,
  storePhone: '',
  storeAddress: '',
  taxNumber: '',
  taxRate: 0,
  baseCurrency: 'IQD',
  currencies: [
    { code: 'IQD', nameAr: 'دينار عراقي', symbol: 'د.ع', rateToBase: 1 },
    { code: 'USD', nameAr: 'دولار أمريكي', symbol: '$', rateToBase: 1500 },
  ],
  invoiceFooter: 'شكراً لتعاملكم معنا — الضمان ساري وفق الفاتورة الأصلية.',
  repairTerms: 'لا يتحمل المركز مسؤولية البيانات غير المنسوخة احتياطياً، ويتم تسليم الجهاز خلال 30 يوماً من تاريخ الإشعار.',
};

export interface AppUser {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  role: UserRole;
  isActive: boolean;
  permissions: PermissionsMap;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface StaffInvite {
  id: string;
  email: string;
  displayName: string;
  role: Exclude<UserRole, 'pending'>;
  permissions: PermissionsMap;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type ProductCategory = 'phones' | 'accessories' | 'parts' | 'used_phones';

export const PRODUCT_CATEGORY_LABELS: Record<ProductCategory, string> = {
  phones: 'هواتف جديدة',
  used_phones: 'هواتف مستعملة',
  accessories: 'إكسسوارات',
  parts: 'قطع غيار صيانة',
};

export interface Product {
  id: string;
  sku: string;
  name: string;
  brand: string;
  category: ProductCategory;
  imei: string;
  costPrice: number;
  salePrice: number;
  stock: number;
  minStock: number;
  warrantyMonths: number;
  supplierId: string;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  email: string;
  address: string;
  notes: string;
  totalSpentBase: number;
  balanceBase: number;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Supplier {
  id: string;
  companyName: string;
  contactName: string;
  phone: string;
  email: string;
  category: string;
  balanceBase: number;
  notes: string;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface InvoiceItem {
  productId: string;
  name: string;
  sku: string;
  imei: string;
  qty: number;
  unitPriceBase: number;
  costPriceBase: number;
  lineTotalBase: number;
}

export type PaymentMethod = 'cash' | 'card' | 'transfer' | 'credit';

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: 'نقدي',
  card: 'بطاقة / شبكة',
  transfer: 'تحويل بنكي',
  credit: 'آجل (ذمة عميل)',
};

export interface Invoice {
  id: string;
  invoiceNumber: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  currency: string;
  exchangeRate: number;
  items: InvoiceItem[];
  subtotalBase: number;
  discountBase: number;
  taxBase: number;
  totalBase: number;
  totalCostBase: number;
  paidAmountBase: number;
  paymentMethod: PaymentMethod;
  status: 'completed' | 'voided';
  notes: string;
  cashierId: string;
  cashierName: string;
  createdAt?: unknown;
  updatedAt?: unknown;
  hasPendingWrites?: boolean;
}

export type RepairStatus =
  | 'received'
  | 'diagnosing'
  | 'waiting_parts'
  | 'repairing'
  | 'ready'
  | 'delivered'
  | 'cancelled';

export const REPAIR_STATUS_LABELS: Record<RepairStatus, string> = {
  received: 'تم الاستلام',
  diagnosing: 'قيد الفحص',
  waiting_parts: 'بانتظار قطع غيار',
  repairing: 'قيد الصيانة',
  ready: 'جاهز للتسليم',
  delivered: 'تم التسليم',
  cancelled: 'ملغي',
};

export interface RepairPartItem {
  productId: string;
  name: string;
  qty: number;
  costPriceBase: number;
  salePriceBase: number;
}

export interface RepairTicket {
  id: string;
  ticketNumber: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  deviceBrand: string;
  deviceModel: string;
  imei: string;
  passcode: string;
  issueDescription: string;
  diagnosisNotes: string;
  status: RepairStatus;
  currency: string;
  exchangeRate: number;
  partsUsed: RepairPartItem[];
  partsCostBase: number;
  laborFeeBase: number;
  totalBase: number;
  depositBase: number;
  technicianId: string;
  technicianName: string;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
  hasPendingWrites?: boolean;
}

export type ExpenseCategory =
  | 'rent'
  | 'salaries'
  | 'utilities'
  | 'inventory_purchase'
  | 'marketing'
  | 'maintenance'
  | 'other';

export const EXPENSE_CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  rent: 'إيجار ومرافق',
  salaries: 'رواتب وأجور',
  utilities: 'كهرباء وإنترنت واتصالات',
  inventory_purchase: 'مشتريات أجهزة وقطع غيار',
  marketing: 'تسويق وإعلانات',
  maintenance: 'صيانة وتجهيز المحل',
  other: 'مصروفات تشغيلية أخرى',
};

export interface Expense {
  id: string;
  title: string;
  category: ExpenseCategory;
  amountOriginal: number;
  currency: string;
  exchangeRate: number;
  amountBase: number;
  supplierId: string;
  reference: string;
  notes: string;
  expenseDate: string; // YYYY-MM-DD
  createdBy: string;
  createdByName: string;
  createdAt?: unknown;
  updatedAt?: unknown;
  hasPendingWrites?: boolean;
}

// Validation helpers synchronized with firebase-blueprint.json
export const FIELD_LIMITS = {
  idMax: 128,
  skuMax: 60,
  nameMax: 120,
  brandMax: 60,
  imeiMax: 60,
  phoneMax: 30,
  emailMax: 160,
  addressMax: 200,
  notesMax: 300,
  issueMax: 500,
  titleMax: 120,
  referenceMax: 80,
};

export function clampStr(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen);
}

export function parseArabicNumber(value: string | number): number {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  const normalized = value
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/٬/g, '')
    .replace(/،/g, '.')
    .trim();
  const num = Number(normalized);
  return Number.isFinite(num) ? num : 0;
}

export function generateSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '_');
}

export function emailToInviteId(email: string): string {
  return email.trim().toLowerCase().replace(/[^a-z0-9]/g, '_');
}

export function formatMoney(
  amountInBase: number,
  currencyCode: string,
  currencies: CurrencyConfig[]
): string {
  const curr = currencies.find((c) => c.code === currencyCode) || currencies[0];
  const rate = curr?.rateToBase && curr.rateToBase > 0 ? curr.rateToBase : 1;
  const converted = amountInBase / rate;
  const decimals = curr?.code === 'IQD' ? 0 : 2;
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(Number.isFinite(converted) ? converted : 0);
  return `${formatted} ${curr?.symbol || currencyCode}`;
}

export function convertFromBase(
  amountInBase: number,
  currencyCode: string,
  currencies: CurrencyConfig[]
): number {
  const curr = currencies.find((c) => c.code === currencyCode) || currencies[0];
  const rate = curr?.rateToBase && curr.rateToBase > 0 ? curr.rateToBase : 1;
  return Number((amountInBase / rate).toFixed(2));
}

export function convertToBase(
  amountInCurrency: number,
  currencyCode: string,
  currencies: CurrencyConfig[]
): number {
  const curr = currencies.find((c) => c.code === currencyCode) || currencies[0];
  const rate = curr?.rateToBase && curr.rateToBase > 0 ? curr.rateToBase : 1;
  return Number((amountInCurrency * rate).toFixed(2));
}

export function timestampToDate(ts: unknown): Date {
  if (!ts) return new Date();
  if (ts instanceof Date) return ts;
  if (typeof ts === 'object' && ts !== null && 'toDate' in ts && typeof (ts as { toDate: () => Date }).toDate === 'function') {
    return (ts as { toDate: () => Date }).toDate();
  }
  if (typeof ts === 'number' || typeof ts === 'string') {
    const d = new Date(ts);
    return Number.isNaN(d.getTime()) ? new Date() : d;
  }
  return new Date();
}
