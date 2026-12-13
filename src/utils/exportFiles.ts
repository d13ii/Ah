import {
  AlignmentType,
  BorderStyle,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import { toPng } from 'html-to-image';
import { jsPDF } from 'jspdf';
import * as XLSX from 'xlsx';
import {
  Customer,
  EXPENSE_CATEGORY_LABELS,
  Expense,
  Invoice,
  PAYMENT_METHOD_LABELS,
  PRODUCT_CATEGORY_LABELS,
  Product,
  REPAIR_STATUS_LABELS,
  RepairTicket,
  StoreSettings,
  Supplier,
  convertFromBase,
  formatMoney,
  timestampToDate,
} from '../types/erp';
import { resolveStoreName } from './storeBrand';

export type SaveMethodPreference = 'auto' | 'download' | 'share';

export interface StoreExportInput {
  settings: StoreSettings;
  activeCurrency: string;
  products: Product[];
  customers: Customer[];
  suppliers: Supplier[];
  invoices: Invoice[];
  repairs: RepairTicket[];
  expenses: Expense[];
}

export interface FinancialReportExportInput {
  settings: StoreSettings;
  activeCurrency: string;
  fromDate: string;
  toDate: string;
  filteredInvoices: Invoice[];
  filteredRepairs: RepairTicket[];
  filteredExpenses: Expense[];
  products: Product[];
  report: {
    salesRevenueBase: number;
    repairRevenueBase: number;
    totalRevenueBase: number;
    totalCogsBase: number;
    grossProfitBase: number;
    totalExpensesBase: number;
    netProfitBase: number;
    marginPct: number;
  };
}

export function sanitizeFileName(name: string): string {
  return (name || 'file')
    .trim()
    .replace(/[\\/:*?"<>|]+/g, '_')
    .replace(/\s+/g, '_');
}

function isTouchOrMobileDevice(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return (
    /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua) ||
    window.matchMedia?.('(pointer: coarse)').matches === true
  );
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 5000);
}

/**
 * Smart cross-platform save:
 * - On mobile / Android WebView / iOS when native file share is supported, shares/saves via OS sheet (or downloads cleanly)
 * - On desktop, immediately triggers clean download
 */
export async function saveFileBestWay(
  blob: Blob,
  filename: string,
  preference: SaveMethodPreference = 'auto'
): Promise<'shared' | 'downloaded'> {
  const nav = navigator as Navigator & {
    canShare?: (data: { files?: File[] }) => boolean;
  };

  const shouldTryShare =
    preference === 'share' || (preference === 'auto' && isTouchOrMobileDevice());

  if (shouldTryShare && typeof nav.share === 'function') {
    try {
      const file = new File([blob], filename, { type: blob.type || 'application/octet-stream' });
      if (!nav.canShare || nav.canShare({ files: [file] })) {
        await nav.share({
          title: filename.replace(/\.[^.]+$/, ''),
          files: [file],
        });
        return 'shared';
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return 'shared';
      }
      // Fall through to direct download
    }
  }

  triggerBlobDownload(blob, filename);
  return 'downloaded';
}

/* ============================================================================
 * 1. EXCEL (.xlsx) — RTL + Auto-Sized Columns + Multi-Sheet
 * ========================================================================== */

function buildRtlWorksheet(rows: Record<string, string | number>[], emptyLabel = 'لا توجد بيانات'): XLSX.WorkSheet {
  const safeRows = rows.length > 0 ? rows : [{ الحالة: emptyLabel }];
  const ws = XLSX.utils.json_to_sheet(safeRows);
  ws['!views'] = [{ rightToLeft: true }];

  const headers = Object.keys(safeRows[0] || {});
  ws['!cols'] = headers.map((key) => {
    let maxLen = key.length;
    for (const r of safeRows) {
      const val = r[key];
      const str = val === undefined || val === null ? '' : String(val);
      if (str.length > maxLen) maxLen = str.length;
    }
    return { wch: Math.min(48, Math.max(12, maxLen + 5)) };
  });

  return ws;
}

export function buildStoreExcelBlob(input: StoreExportInput): { blob: Blob; filename: string } {
  const { settings, activeCurrency, products, customers, suppliers, invoices, repairs, expenses } =
    input;
  const wb = XLSX.utils.book_new();
  wb.Workbook = { Views: [{ RTL: true }] };

  const completedInvoices = invoices.filter((i) => i.status === 'completed');
  const totalSalesBase = completedInvoices.reduce((s, i) => s + i.totalBase, 0);
  const totalExpensesBase = expenses.reduce((s, e) => s + e.amountBase, 0);
  const totalInventoryValue = products.reduce((s, p) => s + p.costPrice * p.stock, 0);

  const summaryRows = [
    { البيان: 'اسم المتجر', القيمة: settings.storeName || 'المتجر' },
    { البيان: 'رقم الهاتف', القيمة: settings.storePhone || '—' },
    { البيان: 'العنوان', القيمة: settings.storeAddress || '—' },
    { البيان: 'تاريخ التصدير', القيمة: new Date().toLocaleDateString('en-GB') },
    { البيان: 'عملة العرض', القيمة: activeCurrency },
    { البيان: 'عدد الأصناف في المخزون', القيمة: products.length },
    {
       البيان: 'قيمة تكلفة المخزون',
      القيمة: convertFromBase(totalInventoryValue, activeCurrency, settings.currencies),
    },
    { البيان: 'عدد فواتير المبيعات', القيمة: completedInvoices.length },
    {
      البيان: 'إجمالي المبيعات',
      القيمة: convertFromBase(totalSalesBase, activeCurrency, settings.currencies),
    },
    { البيان: 'عدد تذاكر الصيانة', القيمة: repairs.length },
    { البيان: 'عدد العملاء', القيمة: customers.length },
    { البيان: 'عدد الموردين', القيمة: suppliers.length },
    {
      البيان: 'إجمالي المصروفات',
      القيمة: convertFromBase(totalExpensesBase, activeCurrency, settings.currencies),
    },
  ];
  XLSX.utils.book_append_sheet(wb, buildRtlWorksheet(summaryRows), 'ملخص المتجر');

  const productRows = products.map((p) => ({
    الباركود: p.sku,
    اسم_المنتج: p.name,
    التصنيف: PRODUCT_CATEGORY_LABELS[p.category],
    الماركة: p.brand,
    IMEI: p.imei || '—',
    التكلفة: convertFromBase(p.costPrice, activeCurrency, settings.currencies),
    سعر_البيع: convertFromBase(p.salePrice, activeCurrency, settings.currencies),
    الكمية: p.stock,
    حد_التنبيه: p.minStock,
    الضمان_شهر: p.warrantyMonths,
  }));
  XLSX.utils.book_append_sheet(wb, buildRtlWorksheet(productRows), 'المخزون');

  const invoiceRows = invoices.map((i) => ({
    رقم_الفاتورة: i.invoiceNumber,
    التاريخ: timestampToDate(i.createdAt).toLocaleDateString('en-GB'),
    العميل: i.customerName,
    الهاتف: i.customerPhone || '—',
    طريقة_الدفع: PAYMENT_METHOD_LABELS[i.paymentMethod],
    الحالة: i.status === 'completed' ? 'مكتملة' : 'ملغاة',
    الإجمالي: convertFromBase(i.totalBase, activeCurrency, settings.currencies),
    المدفوع: convertFromBase(i.paidAmountBase, activeCurrency, settings.currencies),
    الكاشير: i.cashierName,
  }));
  XLSX.utils.book_append_sheet(wb, buildRtlWorksheet(invoiceRows), 'الفواتير');

  const repairRows = repairs.map((r) => ({
    رقم_التذكرة: r.ticketNumber,
    التاريخ: timestampToDate(r.createdAt).toLocaleDateString('en-GB'),
    العميل: r.customerName,
    الهاتف: r.customerPhone || '—',
    الجهاز: `${r.deviceBrand} ${r.deviceModel}`,
    العطل: r.issueDescription,
    الحالة: REPAIR_STATUS_LABELS[r.status],
    التكلفة_الإجمالية: convertFromBase(r.totalBase, activeCurrency, settings.currencies),
    العربون: convertFromBase(r.depositBase, activeCurrency, settings.currencies),
  }));
  XLSX.utils.book_append_sheet(wb, buildRtlWorksheet(repairRows), 'الصيانة');

  const customerRows = customers.map((c) => ({
    الاسم: c.name,
    الهاتف: c.phone,
    العنوان: c.address || '—',
    إجمالي_المشتريات: convertFromBase(c.totalSpentBase, activeCurrency, settings.currencies),
    الرصيد_المستحق: convertFromBase(c.balanceBase, activeCurrency, settings.currencies),
    ملاحظات: c.notes || '—',
  }));
  XLSX.utils.book_append_sheet(wb, buildRtlWorksheet(customerRows), 'العملاء');

  const supplierRows = suppliers.map((s) => ({
    الشركة: s.companyName,
    المسؤول: s.contactName || '—',
    الهاتف: s.phone,
    الفئة: s.category || '—',
    الرصيد_المستحق: convertFromBase(s.balanceBase, activeCurrency, settings.currencies),
  }));
  XLSX.utils.book_append_sheet(wb, buildRtlWorksheet(supplierRows), 'الموردين');

  const expenseRows = expenses.map((e) => ({
    التاريخ: e.expenseDate,
    البند: e.title,
    التصنيف: EXPENSE_CATEGORY_LABELS[e.category],
    المبلغ: convertFromBase(e.amountBase, activeCurrency, settings.currencies),
    المرجع: e.reference || '—',
    ملاحظات: e.notes || '—',
  }));
  XLSX.utils.book_append_sheet(wb, buildRtlWorksheet(expenseRows), 'المصروفات');

  const arrayBuffer = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
  const blob = new Blob([arrayBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const dateStr = new Date().toISOString().slice(0, 10);
  const safeName = sanitizeFileName(settings.storeName || 'store');
  return { blob, filename: `سجل_${safeName}_${dateStr}.xlsx` };
}

export function buildInventoryExcelBlob(
  products: Product[],
  settings: StoreSettings,
  activeCurrency: string
): { blob: Blob; filename: string } {
  const wb = XLSX.utils.book_new();
  wb.Workbook = { Views: [{ RTL: true }] };

  const rows = products.map((p) => ({
    الباركود: p.sku,
    'اسم المنتج': p.name,
    الفئة: PRODUCT_CATEGORY_LABELS[p.category],
    الماركة: p.brand,
    IMEI: p.imei || '',
    'سعر التكلفة': convertFromBase(p.costPrice, activeCurrency, settings.currencies),
    'سعر البيع': convertFromBase(p.salePrice, activeCurrency, settings.currencies),
    الكمية: p.stock,
    'حد التنبيه': p.minStock,
    الضمان: p.warrantyMonths,
  }));
  XLSX.utils.book_append_sheet(wb, buildRtlWorksheet(rows), 'المنتجات');

  const arrayBuffer = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
  const blob = new Blob([arrayBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const safeName = sanitizeFileName(settings.storeName || 'store');
  return { blob, filename: `مخزون_${safeName}_${new Date().toISOString().slice(0, 10)}.xlsx` };
}

export function buildFinancialReportExcelBlob(input: FinancialReportExportInput): {
  blob: Blob;
  filename: string;
} {
  const { settings, activeCurrency, fromDate, toDate, filteredInvoices, filteredRepairs, filteredExpenses, products, report } = input;
  const wb = XLSX.utils.book_new();
  wb.Workbook = { Views: [{ RTL: true }] };

  const summaryRows = [
    { البند: 'إيرادات المبيعات', المبلغ: convertFromBase(report.salesRevenueBase, activeCurrency, settings.currencies), العملة: activeCurrency },
    { البند: 'إيرادات الصيانة المسلمة', المبلغ: convertFromBase(report.repairRevenueBase, activeCurrency, settings.currencies), العملة: activeCurrency },
    { البند: 'إجمالي الإيرادات', المبلغ: convertFromBase(report.totalRevenueBase, activeCurrency, settings.currencies), العملة: activeCurrency },
    { البند: 'تكلفة البضاعة وقطع الغيار', المبلغ: convertFromBase(report.totalCogsBase, activeCurrency, settings.currencies), العملة: activeCurrency },
    { البند: 'إجمالي الربح', المبلغ: convertFromBase(report.grossProfitBase, activeCurrency, settings.currencies), العملة: activeCurrency },
    { البند: 'إجمالي المصروفات التشغيلية', المبلغ: convertFromBase(report.totalExpensesBase, activeCurrency, settings.currencies), العملة: activeCurrency },
    { البند: 'صافي الربح', المبلغ: convertFromBase(report.netProfitBase, activeCurrency, settings.currencies), العملة: activeCurrency },
    { البند: 'هامش الربح (%)', المبلغ: Number(report.marginPct.toFixed(2)), العملة: '%' },
  ];
  XLSX.utils.book_append_sheet(wb, buildRtlWorksheet(summaryRows), 'ملخص الأرباح');

  const invRows = filteredInvoices.map((i) => ({
    رقم_الفاتورة: i.invoiceNumber,
    التاريخ: timestampToDate(i.createdAt).toISOString().slice(0, 10),
    العميل: i.customerName,
    طريقة_الدفع: PAYMENT_METHOD_LABELS[i.paymentMethod],
    العملة: i.currency,
    الإجمالي: convertFromBase(i.totalBase, activeCurrency, settings.currencies),
    التكلفة: convertFromBase(i.totalCostBase, activeCurrency, settings.currencies),
    الكاشير: i.cashierName,
  }));
  XLSX.utils.book_append_sheet(wb, buildRtlWorksheet(invRows), 'المبيعات');

  const expRows = filteredExpenses.map((e) => ({
    التاريخ: e.expenseDate,
    البند: e.title,
    التصنيف: EXPENSE_CATEGORY_LABELS[e.category],
    العملة_الأصلية: e.currency,
    المبلغ_الأصلي: e.amountOriginal,
    المعادل: convertFromBase(e.amountBase, activeCurrency, settings.currencies),
    المرجع: e.reference,
  }));
  XLSX.utils.book_append_sheet(wb, buildRtlWorksheet(expRows), 'المصروفات');

  const repRows = filteredRepairs.map((r) => ({
    رقم_التذكرة: r.ticketNumber,
    العميل: r.customerName,
    الجهاز: `${r.deviceBrand} ${r.deviceModel}`,
    الحالة: REPAIR_STATUS_LABELS[r.status],
    الإجمالي: convertFromBase(r.totalBase, activeCurrency, settings.currencies),
    تكلفة_القطع: convertFromBase(r.partsCostBase, activeCurrency, settings.currencies),
  }));
  XLSX.utils.book_append_sheet(wb, buildRtlWorksheet(repRows), 'الصيانة');

  const invtRows = products.map((p) => ({
    SKU: p.sku,
    الصنف: p.name,
    الماركة: p.brand,
    الكمية: p.stock,
    حد_التنبيه: p.minStock,
    التكلفة: convertFromBase(p.costPrice, activeCurrency, settings.currencies),
    سعر_البيع: convertFromBase(p.salePrice, activeCurrency, settings.currencies),
  }));
  XLSX.utils.book_append_sheet(wb, buildRtlWorksheet(invtRows), 'جرد المخزون');

  const arrayBuffer = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
  const blob = new Blob([arrayBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const safeName = sanitizeFileName(settings.storeName || 'store');
  return { blob, filename: `تقرير_${safeName}_${fromDate}_الى_${toDate}.xlsx` };
}

/* ============================================================================
 * 2. WORD (.docx) — Genuine OOXML Arabic RTL Document Builder
 * ========================================================================== */

function rtlParagraph(
  text: string,
  options: {
    bold?: boolean;
    size?: number;
    color?: string;
    heading?: (typeof HeadingLevel)[keyof typeof HeadingLevel];
    align?: (typeof AlignmentType)[keyof typeof AlignmentType];
    spaceBefore?: number;
    spaceAfter?: number;
  } = {}
): Paragraph {
  return new Paragraph({
    bidirectional: true,
    heading: options.heading,
    alignment: options.align ?? AlignmentType.RIGHT,
    spacing: {
      before: options.spaceBefore ?? 60,
      after: options.spaceAfter ?? 80,
    },
    children: [
      new TextRun({
        text,
        bold: options.bold ?? false,
        size: options.size ?? 22,
        color: options.color ?? '09090B',
        font: 'Arial',
        rightToLeft: true,
      }),
    ],
  });
}

function buildRtlDocxTable(headers: string[], rows: string[][]): Table {
  const cellBorders = {
    top: { style: BorderStyle.SINGLE, size: 4, color: 'E6DFCE' },
    bottom: { style: BorderStyle.SINGLE, size: 4, color: 'E6DFCE' },
    left: { style: BorderStyle.SINGLE, size: 4, color: 'E6DFCE' },
    right: { style: BorderStyle.SINGLE, size: 4, color: 'E6DFCE' },
  };

  const headerRow = new TableRow({
    tableHeader: true,
    children: headers.map(
      (h) =>
        new TableCell({
          borders: cellBorders,
          shading: { type: ShadingType.CLEAR, fill: 'FAF3DE', color: 'auto' },
          margins: { top: 100, bottom: 100, left: 120, right: 120 },
          children: [
            rtlParagraph(h, { bold: true, size: 20, color: '856000', spaceBefore: 0, spaceAfter: 0 }),
          ],
        })
    ),
  });

  const safeDataRows = rows.length > 0 ? rows : [headers.map((_, idx) => (idx === 0 ? 'لا توجد سجلات' : '—'))];

  const dataRows = safeDataRows.map(
    (cells, rowIdx) =>
      new TableRow({
        children: cells.map(
          (val) =>
            new TableCell({
              borders: cellBorders,
              shading:
                rowIdx % 2 === 1
                  ? { type: ShadingType.CLEAR, fill: 'FAF8F4', color: 'auto' }
                  : undefined,
              margins: { top: 80, bottom: 80, left: 120, right: 120 },
              children: [
                rtlParagraph(val || '—', { size: 19, color: '18181B', spaceBefore: 0, spaceAfter: 0 }),
              ],
            })
        ),
      })
  );

  return new Table({
    visuallyRightToLeft: true,
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [headerRow, ...dataRows],
  });
}

export async function buildStoreWordBlob(input: StoreExportInput): Promise<{
  blob: Blob;
  filename: string;
}> {
  const { settings, activeCurrency, products, customers, suppliers, invoices, repairs, expenses } =
    input;
  const storeName = resolveStoreName(settings.storeName);
  const dateStr = new Date().toLocaleDateString('en-GB');

  const completedInvoices = invoices.filter((i) => i.status === 'completed');
  const totalSalesBase = completedInvoices.reduce((s, i) => s + i.totalBase, 0);
  const totalExpensesBase = expenses.reduce((s, e) => s + e.amountBase, 0);

  const doc = new Document({
    sections: [
      {
        properties: {},
        children: [
          rtlParagraph(storeName, {
            bold: true,
            size: 36,
            color: 'B8860B',
            heading: HeadingLevel.TITLE,
            align: AlignmentType.CENTER,
            spaceAfter: 60,
          }),
          rtlParagraph(
            `التقرير والسجل الشامل للمتجر · التاريخ: ${dateStr} · العملة: ${activeCurrency}`,
            { size: 22, color: '52525B', align: AlignmentType.CENTER, spaceAfter: 200 }
          ),
          ...(settings.storePhone || settings.storeAddress
            ? [
                rtlParagraph(
                  `${settings.storeAddress ? `العنوان: ${settings.storeAddress}  ` : ''}${settings.storePhone ? `الهاتف: ${settings.storePhone}` : ''}`,
                  { size: 20, color: '52525B', align: AlignmentType.CENTER, spaceAfter: 200 }
                ),
              ]
            : []),

          rtlParagraph('ملخص بيانات النظام', { bold: true, size: 26, color: '09090B', spaceBefore: 160 }),
          buildRtlDocxTable(
            ['البند', 'القيمة'],
            [
              ['عدد الأصناف بالمخزون', String(products.length)],
              ['إجمالي المبيعات المكتملة', formatMoney(totalSalesBase, activeCurrency, settings.currencies)],
              ['عدد الفواتير', String(completedInvoices.length)],
              ['عدد تذاكر الصيانة', String(repairs.length)],
              ['عدد العملاء', String(customers.length)],
              ['عدد الموردين', String(suppliers.length)],
              ['إجمالي المصروفات', formatMoney(totalExpensesBase, activeCurrency, settings.currencies)],
            ]
          ),

          rtlParagraph(`المخزون والأصناف (${products.length})`, {
            bold: true,
            size: 26,
            color: '09090B',
            spaceBefore: 240,
          }),
          buildRtlDocxTable(
            ['الباركود', 'اسم المنتج', 'الفئة', 'الكمية', 'التكلفة', 'سعر البيع'],
            products.slice(0, 200).map((p) => [
              p.sku,
              p.name,
              PRODUCT_CATEGORY_LABELS[p.category],
              String(p.stock),
              formatMoney(p.costPrice, activeCurrency, settings.currencies),
              formatMoney(p.salePrice, activeCurrency, settings.currencies),
            ])
          ),

          rtlParagraph(`فواتير المبيعات (${invoices.length})`, {
            bold: true,
            size: 26,
            color: '09090B',
            spaceBefore: 240,
          }),
          buildRtlDocxTable(
            ['رقم الفاتورة', 'التاريخ', 'العميل', 'طريقة الدفع', 'الحالة', 'الإجمالي'],
            invoices.slice(0, 150).map((i) => [
              `#${i.invoiceNumber}`,
              timestampToDate(i.createdAt).toLocaleDateString('en-GB'),
              i.customerName,
              PAYMENT_METHOD_LABELS[i.paymentMethod],
              i.status === 'completed' ? 'مكتملة' : 'ملغاة',
              formatMoney(i.totalBase, activeCurrency, settings.currencies),
            ])
          ),

          rtlParagraph(`صيانة الأجهزة (${repairs.length})`, {
            bold: true,
            size: 26,
            color: '09090B',
            spaceBefore: 240,
          }),
          buildRtlDocxTable(
            ['رقم التذكرة', 'العميل', 'الجهاز', 'الحالة', 'الإجمالي'],
            repairs.slice(0, 150).map((r) => [
              r.ticketNumber,
              r.customerName,
              `${r.deviceBrand} ${r.deviceModel}`,
              REPAIR_STATUS_LABELS[r.status],
              formatMoney(r.totalBase, activeCurrency, settings.currencies),
            ])
          ),

          rtlParagraph(`العملاء (${customers.length})`, {
            bold: true,
            size: 26,
            color: '09090B',
            spaceBefore: 240,
          }),
          buildRtlDocxTable(
            ['الاسم', 'الهاتف', 'إجمالي المشتريات', 'الرصيد المتبقي'],
            customers.slice(0, 150).map((c) => [
              c.name,
              c.phone,
              formatMoney(c.totalSpentBase, activeCurrency, settings.currencies),
              formatMoney(c.balanceBase, activeCurrency, settings.currencies),
            ])
          ),

          rtlParagraph(`الموردين (${suppliers.length})`, {
            bold: true,
            size: 26,
            color: '09090B',
            spaceBefore: 240,
          }),
          buildRtlDocxTable(
            ['الشركة', 'المسؤول', 'الهاتف', 'الرصيد المستحق'],
            suppliers.slice(0, 100).map((s) => [
              s.companyName,
              s.contactName || '—',
              s.phone,
              formatMoney(s.balanceBase, activeCurrency, settings.currencies),
            ])
          ),

          rtlParagraph(`المصروفات (${expenses.length})`, {
            bold: true,
            size: 26,
            color: '09090B',
            spaceBefore: 240,
          }),
          buildRtlDocxTable(
            ['التاريخ', 'البند', 'التصنيف', 'القيمة'],
            expenses.slice(0, 150).map((e) => [
              e.expenseDate,
              e.title,
              EXPENSE_CATEGORY_LABELS[e.category],
              formatMoney(e.amountBase, activeCurrency, settings.currencies),
            ])
          ),
        ],
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  const safeName = sanitizeFileName(storeName);
  return { blob, filename: `سجل_${safeName}_${new Date().toISOString().slice(0, 10)}.docx` };
}

export async function buildFinancialReportWordBlob(
  input: FinancialReportExportInput
): Promise<{ blob: Blob; filename: string }> {
  const { settings, activeCurrency, fromDate, toDate, filteredInvoices, filteredExpenses, report } =
    input;
  const storeName = resolveStoreName(settings.storeName);

  const doc = new Document({
    sections: [
      {
        children: [
          rtlParagraph(storeName, {
            bold: true,
            size: 36,
            color: 'B8860B',
            align: AlignmentType.CENTER,
          }),
          rtlParagraph(`التقرير المالي للأرباح والمصروفات (${fromDate} إلى ${toDate})`, {
            size: 22,
            color: '52525B',
            align: AlignmentType.CENTER,
            spaceAfter: 200,
          }),

          rtlParagraph('الملخص المالي', { bold: true, size: 26, spaceBefore: 120 }),
          buildRtlDocxTable(
            ['البيان المالي', `القيمة (${activeCurrency})`],
            [
              ['إيرادات فواتير المبيعات', formatMoney(report.salesRevenueBase, activeCurrency, settings.currencies)],
              ['إيرادات الصيانة المسلمة', formatMoney(report.repairRevenueBase, activeCurrency, settings.currencies)],
              ['إجمالي الإيرادات', formatMoney(report.totalRevenueBase, activeCurrency, settings.currencies)],
              ['تكلفة البضاعة وقطع الغيار', formatMoney(report.totalCogsBase, activeCurrency, settings.currencies)],
              ['إجمالي الربح التشغيلي', formatMoney(report.grossProfitBase, activeCurrency, settings.currencies)],
              ['إجمالي المصروفات التشغيلية', formatMoney(report.totalExpensesBase, activeCurrency, settings.currencies)],
              ['صافي الربح النهائي', formatMoney(report.netProfitBase, activeCurrency, settings.currencies)],
              ['هامش الربح', `${report.marginPct.toFixed(1)}%`],
            ]
          ),

          rtlParagraph(`فواتير الفترة (${filteredInvoices.length})`, {
            bold: true,
            size: 24,
            spaceBefore: 220,
          }),
          buildRtlDocxTable(
            ['رقم الفاتورة', 'التاريخ', 'العميل', 'الدفع', 'الإجمالي'],
            filteredInvoices.map((i) => [
              `#${i.invoiceNumber}`,
              timestampToDate(i.createdAt).toLocaleDateString('en-GB'),
              i.customerName,
              PAYMENT_METHOD_LABELS[i.paymentMethod],
              formatMoney(i.totalBase, activeCurrency, settings.currencies),
            ])
          ),

          rtlParagraph(`مصروفات الفترة (${filteredExpenses.length})`, {
            bold: true,
            size: 24,
            spaceBefore: 220,
          }),
          buildRtlDocxTable(
            ['التاريخ', 'البند', 'التصنيف', 'القيمة'],
            filteredExpenses.map((e) => [
              e.expenseDate,
              e.title,
              EXPENSE_CATEGORY_LABELS[e.category],
              formatMoney(e.amountBase, activeCurrency, settings.currencies),
            ])
          ),
        ],
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  return { blob, filename: `التقرير_المالي_${fromDate}_${toDate}.docx` };
}

export async function buildInventoryWordBlob(
  products: Product[],
  settings: StoreSettings,
  activeCurrency: string
): Promise<{ blob: Blob; filename: string }> {
  const storeName = resolveStoreName(settings.storeName);
  const doc = new Document({
    sections: [
      {
        children: [
          rtlParagraph(storeName, {
            bold: true,
            size: 34,
            color: 'B8860B',
            align: AlignmentType.CENTER,
          }),
          rtlParagraph(
            `جرد المخزون والأصناف (${products.length} منتج) · ${new Date().toLocaleDateString('en-GB')}`,
            { size: 22, color: '52525B', align: AlignmentType.CENTER, spaceAfter: 180 }
          ),
          buildRtlDocxTable(
            ['الباركود', 'الصنف', 'الفئة', 'الكمية', 'التكلفة', 'سعر البيع'],
            products.map((p) => [
              p.sku,
              p.name,
              PRODUCT_CATEGORY_LABELS[p.category],
              String(p.stock),
              formatMoney(p.costPrice, activeCurrency, settings.currencies),
              formatMoney(p.salePrice, activeCurrency, settings.currencies),
            ])
          ),
        ],
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  const safeName = sanitizeFileName(storeName);
  return { blob, filename: `مخزون_${safeName}_${new Date().toISOString().slice(0, 10)}.docx` };
}

export async function buildInvoiceOrRepairWordBlob(
  settings: StoreSettings,
  invoice?: Invoice | null,
  repair?: RepairTicket | null
): Promise<{ blob: Blob; filename: string }> {
  const storeName = resolveStoreName(settings.storeName);
  const children: (Paragraph | Table)[] = [
    rtlParagraph(storeName, {
      bold: true,
      size: 34,
      color: 'B8860B',
      align: AlignmentType.CENTER,
      spaceAfter: 40,
    }),
  ];

  if (settings.storeAddress || settings.storePhone) {
    children.push(
      rtlParagraph(
        `${settings.storeAddress || ''}${settings.storeAddress && settings.storePhone ? ' · ' : ''}${settings.storePhone ? `هاتف: ${settings.storePhone}` : ''}`,
        { size: 19, color: '52525B', align: AlignmentType.CENTER, spaceAfter: 140 }
      )
    );
  }

  let filename = 'document.docx';

  if (invoice) {
    const dt = timestampToDate(invoice.createdAt);
    children.push(
      rtlParagraph(`فاتورة مبيعات #${invoice.invoiceNumber}`, {
        bold: true,
        size: 26,
        align: AlignmentType.CENTER,
      }),
      rtlParagraph(
        `العميل: ${invoice.customerName} · الهاتف: ${invoice.customerPhone || '—'} · الدفع: ${PAYMENT_METHOD_LABELS[invoice.paymentMethod]} (${invoice.currency}) · التاريخ: ${dt.toLocaleDateString('en-GB')}`,
        { size: 20, color: '3F3F46', spaceAfter: 140 }
      ),
      buildRtlDocxTable(
        ['الصنف', 'الكمية', 'السعر', 'الإجمالي'],
        invoice.items.map((item) => [
          item.imei ? `${item.name} (IMEI: ${item.imei})` : item.name,
          String(item.qty),
          formatMoney(item.unitPriceBase, invoice.currency, settings.currencies),
          formatMoney(item.lineTotalBase, invoice.currency, settings.currencies),
        ])
      ),
      rtlParagraph(
        `المجموع الفرعي: ${formatMoney(invoice.subtotalBase, invoice.currency, settings.currencies)}`,
        { size: 21, spaceBefore: 140 }
      ),
      ...(invoice.discountBase > 0
        ? [
            rtlParagraph(
              `الخصم: -${formatMoney(invoice.discountBase, invoice.currency, settings.currencies)}`,
              { size: 21, color: 'B8860B' }
            ),
          ]
        : []),
      rtlParagraph(
        `الإجمالي النهائي: ${formatMoney(invoice.totalBase, invoice.currency, settings.currencies)}`,
        { bold: true, size: 26, color: '09090B' }
      ),
      rtlParagraph(
        `المبلغ المدفوع: ${formatMoney(invoice.paidAmountBase, invoice.currency, settings.currencies)}`,
        { size: 21 }
      )
    );
    const footer =
      (settings.invoiceFooter || '').replace(/تاج موبايل/g, storeName).trim() ||
      `شكراً لتعاملكم مع ${storeName}`;
    children.push(rtlParagraph(footer, { size: 19, color: '52525B', align: AlignmentType.CENTER, spaceBefore: 200 }));
    filename = `invoice_${sanitizeFileName(invoice.invoiceNumber)}.docx`;
  } else if (repair) {
    const dt = timestampToDate(repair.createdAt);
    children.push(
      rtlParagraph(`إيصال استلام وصيانة جهاز #${repair.ticketNumber}`, {
        bold: true,
        size: 26,
        align: AlignmentType.CENTER,
      }),
      rtlParagraph(
        `العميل: ${repair.customerName} · الهاتف: ${repair.customerPhone || '—'} · الجهاز: ${repair.deviceBrand} ${repair.deviceModel} · الحالة: ${REPAIR_STATUS_LABELS[repair.status]} · التاريخ: ${dt.toLocaleDateString('en-GB')}`,
        { size: 20, color: '3F3F46', spaceAfter: 120 }
      ),
      rtlParagraph(`العطل المبلغ عنه: ${repair.issueDescription}`, { size: 21 }),
      ...(repair.partsUsed.length > 0
        ? [
            buildRtlDocxTable(
              ['القطعة', 'الكمية', 'السعر'],
              repair.partsUsed.map((part) => [
                part.name,
                String(part.qty),
                formatMoney(part.salePriceBase * part.qty, repair.currency, settings.currencies),
              ])
            ),
          ]
        : []),
      rtlParagraph(
        `التكلفة الإجمالية: ${formatMoney(repair.totalBase, repair.currency, settings.currencies)} · العربون: ${formatMoney(repair.depositBase, repair.currency, settings.currencies)} · المتبقي: ${formatMoney(Math.max(0, repair.totalBase - repair.depositBase), repair.currency, settings.currencies)}`,
        { bold: true, size: 23, spaceBefore: 160 }
      )
    );
    const footer = (settings.repairTerms || '').replace(/تاج موبايل/g, storeName).trim();
    if (footer) {
      children.push(rtlParagraph(footer, { size: 19, color: '52525B', align: AlignmentType.CENTER, spaceBefore: 180 }));
    }
    filename = `repair_${sanitizeFileName(repair.ticketNumber)}.docx`;
  }

  const doc = new Document({ sections: [{ children }] });
  const blob = await Packer.toBlob(doc);
  return { blob, filename };
}

/* ============================================================================
 * 3. MULTI-PAGE CRISP ARABIC RTL PDF BUILDER
 * ========================================================================== */

async function renderDomToDataUrl(node: HTMLElement): Promise<string> {
  return await toPng(node, {
    backgroundColor: '#ffffff',
    pixelRatio: 2,
    skipFonts: true,
  });
}

/**
 * Renders any DOM element into a crisp, multi-page A4 PDF (slicing cleanly so tall tables never clip).
 */
export async function buildMultiPagePdfFromElement(node: HTMLElement): Promise<jsPDF> {
  const dataUrl = await renderDomToDataUrl(node);

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('تعذر تجهيز ملف PDF'));
    image.src = dataUrl;
  });

  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidthMm = pdf.internal.pageSize.getWidth(); // 210
  const pageHeightMm = pdf.internal.pageSize.getHeight(); // 297
  const marginMm = 8;
  const contentWidthMm = pageWidthMm - marginMm * 2;
  const contentHeightMm = pageHeightMm - marginMm * 2;

  const pxPerMm = img.width / contentWidthMm;
  const pageSliceHeightPx = Math.floor(contentHeightMm * pxPerMm);

  if (img.height <= pageSliceHeightPx) {
    const renderedHeightMm = (img.height * contentWidthMm) / img.width;
    pdf.addImage(dataUrl, 'PNG', marginMm, marginMm, contentWidthMm, renderedHeightMm);
    return pdf;
  }

  let offsetY = 0;
  let pageIndex = 0;
  const sliceCanvas = document.createElement('canvas');
  const sliceCtx = sliceCanvas.getContext('2d');
  if (!sliceCtx) {
    const renderedHeightMm = (img.height * contentWidthMm) / img.width;
    pdf.addImage(dataUrl, 'PNG', marginMm, marginMm, contentWidthMm, renderedHeightMm);
    return pdf;
  }

  while (offsetY < img.height) {
    const currentSliceH = Math.min(pageSliceHeightPx, img.height - offsetY);
    sliceCanvas.width = img.width;
    sliceCanvas.height = currentSliceH;
    sliceCtx.fillStyle = '#FFFFFF';
    sliceCtx.fillRect(0, 0, img.width, currentSliceH);
    sliceCtx.drawImage(img, 0, offsetY, img.width, currentSliceH, 0, 0, img.width, currentSliceH);

    const sliceDataUrl = sliceCanvas.toDataURL('image/png');
    const sliceHeightMm = (currentSliceH * contentWidthMm) / img.width;

    if (pageIndex > 0) pdf.addPage();
    pdf.addImage(sliceDataUrl, 'PNG', marginMm, marginMm, contentWidthMm, sliceHeightMm);

    offsetY += currentSliceH;
    pageIndex += 1;
  }

  return pdf;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildHtmlTable(headers: string[], rows: string[][]): string {
  const ths = headers
    .map(
      (h) =>
        `<th style="text-align:right;padding:8px 10px;background:#FAF3DE;color:#856000;border:1px solid #E6DFCE;font-size:12px;">${escapeHtml(h)}</th>`
    )
    .join('');

  const safeRows = rows.length > 0 ? rows : [headers.map((_, i) => (i === 0 ? 'لا توجد سجلات' : '—'))];
  const trs = safeRows
    .map(
      (r, idx) =>
        `<tr style="background:${idx % 2 === 1 ? '#FAF8F4' : '#FFFFFF'};">${r
          .map(
            (c) =>
              `<td style="padding:7px 10px;border:1px solid #E4E4E7;font-size:11px;color:#18181B;">${escapeHtml(c || '—')}</td>`
          )
          .join('')}</tr>`
    )
    .join('');

  return `<table style="width:100%;border-collapse:collapse;margin-bottom:16px;"><thead><tr>${ths}</tr></thead><tbody>${trs}</tbody></table>`;
}

export async function buildStorePdfBlob(input: StoreExportInput): Promise<{
  blob: Blob;
  filename: string;
}> {
  const { settings, activeCurrency, products, customers, suppliers, invoices, repairs, expenses } =
    input;
  const storeName = resolveStoreName(settings.storeName);
  const dateStr = new Date().toLocaleDateString('en-GB');
  const completedInvoices = invoices.filter((i) => i.status === 'completed');
  const totalSalesBase = completedInvoices.reduce((s, i) => s + i.totalBase, 0);
  const totalExpensesBase = expenses.reduce((s, e) => s + e.amountBase, 0);

  const container = document.createElement('div');
  container.setAttribute('dir', 'rtl');
  container.style.position = 'fixed';
  container.style.left = '-99999px';
  container.style.top = '0';
  container.style.width = '794px';
  container.style.backgroundColor = '#FFFFFF';
  container.style.color = '#09090B';
  container.style.padding = '28px';
  container.style.fontFamily = "'Tajawal', 'Cairo', Arial, sans-serif";

  container.innerHTML = `
    <div style="border-bottom:3px solid #D4AF37;padding-bottom:14px;margin-bottom:18px;display:flex;justify-content:space-between;align-items:center;">
      <div>
        <div style="font-size:22px;font-weight:700;color:#09090B;">${escapeHtml(storeName)}</div>
        <div style="font-size:12px;color:#52525B;margin-top:4px;">السجل الشامل للبيانات والنسخة المحفوظة</div>
      </div>
      <div style="text-align:left;font-size:11px;color:#52525B;">
        <div>التاريخ: ${escapeHtml(dateStr)}</div>
        <div>العملة: ${escapeHtml(activeCurrency)}</div>
      </div>
    </div>

    <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-bottom:18px;">
      <div style="padding:10px;border:1px solid #E6DFCE;border-radius:8px;background:#FAF8F4;">
        <div style="font-size:10px;color:#52525B;">الأصناف</div>
        <div style="font-size:15px;font-weight:700;color:#B8860B;">${products.length}</div>
      </div>
      <div style="padding:10px;border:1px solid #E6DFCE;border-radius:8px;background:#FAF8F4;">
        <div style="font-size:10px;color:#52525B;">إجمالي المبيعات</div>
        <div style="font-size:14px;font-weight:700;color:#09090B;">${escapeHtml(formatMoney(totalSalesBase, activeCurrency, settings.currencies))}</div>
      </div>
      <div style="padding:10px;border:1px solid #E6DFCE;border-radius:8px;background:#FAF8F4;">
        <div style="font-size:10px;color:#52525B;">العملاء / الصيانة</div>
        <div style="font-size:14px;font-weight:700;color:#09090B;">${customers.length} / ${repairs.length}</div>
      </div>
      <div style="padding:10px;border:1px solid #E6DFCE;border-radius:8px;background:#FAF8F4;">
        <div style="font-size:10px;color:#52525B;">المصروفات</div>
        <div style="font-size:14px;font-weight:700;color:#DC2626;">${escapeHtml(formatMoney(totalExpensesBase, activeCurrency, settings.currencies))}</div>
      </div>
    </div>

    <h3 style="font-size:14px;font-weight:700;margin:14px 0 8px;">المخزون والأصناف (${products.length})</h3>
    ${buildHtmlTable(
      ['الباركود', 'الصنف', 'الفئة', 'الكمية', 'التكلفة', 'سعر البيع'],
      products.slice(0, 120).map((p) => [
        p.sku,
        p.name,
        PRODUCT_CATEGORY_LABELS[p.category],
        String(p.stock),
        formatMoney(p.costPrice, activeCurrency, settings.currencies),
        formatMoney(p.salePrice, activeCurrency, settings.currencies),
      ])
    )}

    <h3 style="font-size:14px;font-weight:700;margin:14px 0 8px;">فواتير المبيعات (${invoices.length})</h3>
    ${buildHtmlTable(
      ['رقم الفاتورة', 'التاريخ', 'العميل', 'الدفع', 'الإجمالي'],
      invoices.slice(0, 80).map((i) => [
        `#${i.invoiceNumber}`,
        timestampToDate(i.createdAt).toLocaleDateString('en-GB'),
        i.customerName,
        PAYMENT_METHOD_LABELS[i.paymentMethod],
        formatMoney(i.totalBase, activeCurrency, settings.currencies),
      ])
    )}

    <h3 style="font-size:14px;font-weight:700;margin:14px 0 8px;">صيانة الأجهزة (${repairs.length})</h3>
    ${buildHtmlTable(
      ['التذكرة', 'العميل', 'الجهاز', 'الحالة', 'الإجمالي'],
      repairs.slice(0, 80).map((r) => [
        r.ticketNumber,
        r.customerName,
        `${r.deviceBrand} ${r.deviceModel}`,
        REPAIR_STATUS_LABELS[r.status],
        formatMoney(r.totalBase, activeCurrency, settings.currencies),
      ])
    )}

    <h3 style="font-size:14px;font-weight:700;margin:14px 0 8px;">العملاء والموردين (${customers.length} / ${suppliers.length})</h3>
    ${buildHtmlTable(
      ['الاسم / الشركة', 'النوع', 'الهاتف', 'الرصيد'],
      [
        ...customers.slice(0, 50).map((c) => [
          c.name,
          'عميل',
          c.phone,
          formatMoney(c.balanceBase, activeCurrency, settings.currencies),
        ]),
        ...suppliers.slice(0, 50).map((s) => [
          s.companyName,
          'مورد',
          s.phone,
          formatMoney(s.balanceBase, activeCurrency, settings.currencies),
        ]),
      ]
    )}
  `;

  document.body.appendChild(container);
  try {
    const pdf = await buildMultiPagePdfFromElement(container);
    const blob = pdf.output('blob');
    const safeName = sanitizeFileName(storeName);
    return { blob, filename: `سجل_${safeName}_${new Date().toISOString().slice(0, 10)}.pdf` };
  } finally {
    document.body.removeChild(container);
  }
}

export async function buildInventoryPdfBlob(
  products: Product[],
  settings: StoreSettings,
  activeCurrency: string
): Promise<{ blob: Blob; filename: string }> {
  const storeName = resolveStoreName(settings.storeName);
  const container = document.createElement('div');
  container.setAttribute('dir', 'rtl');
  container.style.position = 'fixed';
  container.style.left = '-99999px';
  container.style.top = '0';
  container.style.width = '794px';
  container.style.backgroundColor = '#FFFFFF';
  container.style.color = '#09090B';
  container.style.padding = '28px';
  container.style.fontFamily = "'Tajawal', 'Cairo', Arial, sans-serif";

  container.innerHTML = `
    <div style="border-bottom:3px solid #D4AF37;padding-bottom:12px;margin-bottom:16px;display:flex;justify-content:space-between;align-items:center;">
      <div>
        <div style="font-size:20px;font-weight:700;">${escapeHtml(storeName)}</div>
        <div style="font-size:12px;color:#52525B;">قائمة جرد المخزون والأصناف (${products.length})</div>
      </div>
      <div style="font-size:11px;color:#52525B;">${new Date().toLocaleDateString('en-GB')} · ${escapeHtml(activeCurrency)}</div>
    </div>
    ${buildHtmlTable(
      ['الباركود', 'اسم المنتج', 'الفئة', 'الكمية', 'التكلفة', 'سعر البيع'],
      products.map((p) => [
        p.sku,
        p.name,
        PRODUCT_CATEGORY_LABELS[p.category],
        String(p.stock),
        formatMoney(p.costPrice, activeCurrency, settings.currencies),
        formatMoney(p.salePrice, activeCurrency, settings.currencies),
      ])
    )}
  `;

  document.body.appendChild(container);
  try {
    const pdf = await buildMultiPagePdfFromElement(container);
    const blob = pdf.output('blob');
    const safeName = sanitizeFileName(storeName);
    return { blob, filename: `مخزون_${safeName}_${new Date().toISOString().slice(0, 10)}.pdf` };
  } finally {
    document.body.removeChild(container);
  }
}
