import React, { useMemo, useState } from 'react';
import {
  FileDown,
  FileSpreadsheet,
  FileText,
  Plus,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import {
  EXPENSE_CATEGORY_LABELS,
  ExpenseCategory,
  convertToBase,
  formatMoney,
  parseArabicNumber,
  timestampToDate,
} from '../types/erp';
import {
  SaveMethodPreference,
  buildFinancialReportExcelBlob,
  buildFinancialReportWordBlob,
  buildMultiPagePdfFromElement,
  saveFileBestWay,
} from '../utils/exportFiles';
import { BackToHomeButton } from './BackToHomeButton';

interface ReportsAndExpensesViewProps {
  onBack: () => void;
}

export const ReportsAndExpensesView: React.FC<ReportsAndExpensesViewProps> = ({ onBack }) => {
  const { hasPermission } = useAuth();
  const {
    settings,
    activeCurrency,
    setActiveCurrency,
    products,
    invoices,
    repairs,
    expenses,
    suppliers,
    saveExpense,
    deleteExpense,
  } = useData();

  const [tab, setTab] = useState<'summary' | 'expenses'>('summary');
  const [fromDate, setFromDate] = useState(() => {
    const d = new Date();
    d.setDate(1);
    return d.toISOString().slice(0, 10);
  });
  const [toDate, setToDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [exportingPdf, setExportingPdf] = useState(false);
  const [exportingWord, setExportingWord] = useState(false);

  // Add Expense Modal
  const [showExpModal, setShowExpModal] = useState(false);
  const [expTitle, setExpTitle] = useState('');
  const [expCat, setExpCat] = useState<ExpenseCategory>('rent');
  const [expAmount, setExpAmount] = useState('');
  const [expCurr, setExpCurr] = useState(activeCurrency);
  const [expSupplierId, setExpSupplierId] = useState('');
  const [expRef, setExpRef] = useState('');
  const [expNotes, setExpNotes] = useState('');
  const [expDate, setExpDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [savingExp, setSavingExp] = useState(false);
  const [expError, setExpError] = useState<string | null>(null);

  const canExport = hasPermission('reports_export');
  const canManageExpenses = hasPermission('expenses_manage');
  const canViewReports = hasPermission('reports_view');

  const inRange = (dateStr: string) => {
    if (fromDate && dateStr < fromDate) return false;
    if (toDate && dateStr > toDate) return false;
    return true;
  };

  const filteredInvoices = useMemo(
    () =>
      invoices.filter((inv) => {
        if (inv.status !== 'completed') return false;
        const iso = timestampToDate(inv.createdAt).toISOString().slice(0, 10);
        return inRange(iso);
      }),
    [invoices, fromDate, toDate]
  );

  const filteredRepairs = useMemo(
    () =>
      repairs.filter((rep) => {
        if (rep.status === 'cancelled') return false;
        const iso = timestampToDate(rep.createdAt).toISOString().slice(0, 10);
        return inRange(iso);
      }),
    [repairs, fromDate, toDate]
  );

  const filteredExpenses = useMemo(
    () => expenses.filter((exp) => inRange(exp.expenseDate)),
    [expenses, fromDate, toDate]
  );

  const report = useMemo(() => {
    const salesRevenueBase = filteredInvoices.reduce((s, i) => s + i.totalBase, 0);
    const salesCostBase = filteredInvoices.reduce((s, i) => s + i.totalCostBase, 0);

    const completedRepairs = filteredRepairs.filter((r) => r.status === 'delivered');
    const repairRevenueBase = completedRepairs.reduce((s, r) => s + r.totalBase, 0);
    const repairPartsCostBase = completedRepairs.reduce((s, r) => s + r.partsCostBase, 0);

    const totalRevenueBase = salesRevenueBase + repairRevenueBase;
    const totalCogsBase = salesCostBase + repairPartsCostBase;
    const grossProfitBase = totalRevenueBase - totalCogsBase;
    const totalExpensesBase = filteredExpenses.reduce((s, e) => s + e.amountBase, 0);
    const netProfitBase = grossProfitBase - totalExpensesBase;
    const marginPct = totalRevenueBase > 0 ? (netProfitBase / totalRevenueBase) * 100 : 0;

    const expenseByCat = (Object.keys(EXPENSE_CATEGORY_LABELS) as ExpenseCategory[]).map((cat) => ({
      category: cat,
      label: EXPENSE_CATEGORY_LABELS[cat],
      amountBase: filteredExpenses
        .filter((e) => e.category === cat)
        .reduce((s, e) => s + e.amountBase, 0),
    }));

    return {
      salesRevenueBase,
      salesCostBase,
      repairRevenueBase,
      repairPartsCostBase,
      totalRevenueBase,
      totalCogsBase,
      grossProfitBase,
      totalExpensesBase,
      netProfitBase,
      marginPct,
      expenseByCat,
    };
  }, [filteredInvoices, filteredRepairs, filteredExpenses]);

  const getSavedPref = (): SaveMethodPreference => {
    try {
      const p = localStorage.getItem('taj_save_method_pref_v1');
      if (p === 'auto' || p === 'download' || p === 'share') return p;
    } catch {
      // Ignore storage error
    }
    return 'auto';
  };

  const handleExportExcel = async () => {
    if (!canExport) return;
    const { blob, filename } = buildFinancialReportExcelBlob({
      settings,
      activeCurrency,
      fromDate,
      toDate,
      filteredInvoices,
      filteredRepairs,
      filteredExpenses,
      products,
      report,
    });
    await saveFileBestWay(blob, filename, getSavedPref());
  };

  const handleExportWord = async () => {
    if (!canExport) return;
    setExportingWord(true);
    try {
      const { blob, filename } = await buildFinancialReportWordBlob({
        settings,
        activeCurrency,
        fromDate,
        toDate,
        filteredInvoices,
        filteredRepairs,
        filteredExpenses,
        products,
        report,
      });
      await saveFileBestWay(blob, filename, getSavedPref());
    } finally {
      setExportingWord(false);
    }
  };

  const handleExportPdf = async () => {
    if (!canExport) return;
    const node = document.getElementById('financial-pdf-export-sheet');
    if (!node) return;
    setExportingPdf(true);
    try {
      const pdf = await buildMultiPagePdfFromElement(node);
      const blob = pdf.output('blob');
      await saveFileBestWay(blob, `التقرير_المالي_${fromDate}_${toDate}.pdf`, getSavedPref());
    } finally {
      setExportingPdf(false);
    }
  };

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingExp) return;
    setSavingExp(true);
    setExpError(null);
    try {
      const amountOrig = Math.max(0.01, parseArabicNumber(expAmount) || 0);
      const currObj = settings.currencies.find((c) => c.code === expCurr) || settings.currencies[0];
      const amountBase = convertToBase(amountOrig, expCurr, settings.currencies);

      await saveExpense({
        title: expTitle,
        category: expCat,
        amountOriginal: amountOrig,
        currency: expCurr,
        exchangeRate: currObj.rateToBase || 1,
        amountBase,
        supplierId: expSupplierId,
        reference: expRef,
        notes: expNotes,
        expenseDate: expDate,
      });
      setShowExpModal(false);
      setExpTitle('');
      setExpAmount('');
      setExpRef('');
      setExpNotes('');
    } catch (err) {
      setExpError(err instanceof Error ? err.message : 'تعذر حفظ المصروف');
    } finally {
      setSavingExp(false);
    }
  };

  const maxChartVal = Math.max(
    1,
    report.totalRevenueBase,
    report.totalCogsBase,
    report.totalExpensesBase,
    Math.abs(report.netProfitBase)
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <BackToHomeButton onBack={onBack} />

        <div className="flex flex-wrap items-center gap-2">
          {canViewReports && (
            <div className="flex items-center gap-1 p-1 rounded-xl border border-[#E6DFCE] dark:border-[#D4AF37]/20 bg-[#FAF8F4] dark:bg-[#111115]">
              <button
                onClick={() => setTab('summary')}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                  tab === 'summary' ? 'bg-[#D4AF37] text-[#09090B]' : 'text-zinc-700 dark:text-zinc-300'
                }`}
              >
                تقارير الأرباح
              </button>
              <button
                onClick={() => setTab('expenses')}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                  tab === 'expenses' ? 'bg-[#D4AF37] text-[#09090B]' : 'text-zinc-700 dark:text-zinc-300'
                }`}
              >
                سجل المصروفات ({filteredExpenses.length})
              </button>
            </div>
          )}

          {canManageExpenses && (
            <button
              onClick={() => {
                setExpCurr(activeCurrency);
                setShowExpModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#D4AF37] hover:bg-[#E5C158] text-[#09090B] text-xs font-bold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>تسجيل مصروف</span>
            </button>
          )}
        </div>
      </div>

      {/* Date Filter + Currency + Export Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl border border-[#E6DFCE] dark:border-[#D4AF37]/20 bg-[#FAF8F4] dark:bg-[#111115]">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-zinc-600 dark:text-zinc-400">من:</span>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-[#E6DFCE] dark:border-zinc-700 bg-white dark:bg-[#09090B] font-mono-num"
            />
          </div>
          <div className="flex items-center gap-2">
            <span className="font-semibold text-zinc-600 dark:text-zinc-400">إلى:</span>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-[#E6DFCE] dark:border-zinc-700 bg-white dark:bg-[#09090B] font-mono-num"
            />
          </div>
          <select
            value={activeCurrency}
            onChange={(e) => setActiveCurrency(e.target.value)}
            className="px-3 py-1.5 rounded-lg border border-[#E6DFCE] dark:border-zinc-700 bg-white dark:bg-[#09090B] font-semibold"
          >
            {settings.currencies.map((c) => (
              <option key={c.code} value={c.code}>
                عرض بعملة: {c.code}
              </option>
            ))}
          </select>
        </div>

        {canExport && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => void handleExportExcel()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#D4AF37]/50 text-[#B8860B] dark:text-[#D4AF37] hover:bg-[#D4AF37]/10 text-xs font-bold cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>تصدير Excel</span>
            </button>
            <button
              onClick={() => void handleExportWord()}
              disabled={exportingWord}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#D4AF37] hover:bg-[#E5C158] text-[#09090B] text-xs font-bold cursor-pointer"
            >
              <FileText className="w-4 h-4" />
              <span>{exportingWord ? 'جاري التصدير...' : 'تصدير Word'}</span>
            </button>
            <button
              onClick={() => void handleExportPdf()}
              disabled={exportingPdf}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#09090B] dark:bg-white text-white dark:text-[#09090B] text-xs font-bold cursor-pointer"
            >
              <FileDown className="w-4 h-4" />
              <span>{exportingPdf ? 'جاري التصدير...' : 'تصدير PDF'}</span>
            </button>
          </div>
        )}
      </div>

      {tab === 'summary' && canViewReports ? (
        <div className="space-y-6">
          {/* 5 KPI Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="border border-[#E6DFCE] dark:border-[#D4AF37]/25 bg-white dark:bg-[#111115] rounded-2xl p-5 space-y-1.5">
              <div className="text-xs text-zinc-500 dark:text-zinc-400">إجمالي الإيرادات (مبيعات + صيانة)</div>
              <div className="text-xl font-bold font-mono-num">
                {formatMoney(report.totalRevenueBase, activeCurrency, settings.currencies)}
              </div>
              <div className="text-xs text-zinc-500 font-mono-num">
                مبيعات: {formatMoney(report.salesRevenueBase, activeCurrency, settings.currencies)}
              </div>
            </div>

            <div className="border border-[#E6DFCE] dark:border-[#D4AF37]/25 bg-white dark:bg-[#111115] rounded-2xl p-5 space-y-1.5">
              <div className="text-xs text-zinc-500 dark:text-zinc-400">تكلفة المبيعات وقطع الغيار</div>
              <div className="text-xl font-bold font-mono-num">
                {formatMoney(report.totalCogsBase, activeCurrency, settings.currencies)}
              </div>
              <div className="text-xs text-zinc-500 font-mono-num">
                إجمالي الربح: {formatMoney(report.grossProfitBase, activeCurrency, settings.currencies)}
              </div>
            </div>

            <div className="border border-[#E6DFCE] dark:border-[#D4AF37]/25 bg-white dark:bg-[#111115] rounded-2xl p-5 space-y-1.5">
              <div className="text-xs text-zinc-500 dark:text-zinc-400">المصروفات التشغيلية</div>
              <div className="text-xl font-bold font-mono-num text-red-600 dark:text-red-400">
                {formatMoney(report.totalExpensesBase, activeCurrency, settings.currencies)}
              </div>
              <div className="text-xs text-zinc-500">
                {filteredExpenses.length} حركة مصروف
              </div>
            </div>

            <div className="border border-[#D4AF37]/50 bg-[#FAF8F4] dark:bg-[#161510] rounded-2xl p-5 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-[#B8860B] dark:text-[#D4AF37] font-semibold">
                <span>صافي الربح النهائي</span>
                <TrendingUp className="w-4 h-4" />
              </div>
              <div className="text-2xl font-bold font-mono-num text-[#B8860B] dark:text-[#D4AF37]">
                {formatMoney(report.netProfitBase, activeCurrency, settings.currencies)}
              </div>
              <div className="text-xs font-mono-num text-zinc-600 dark:text-zinc-300">
                هامش الربح: {report.marginPct.toFixed(1)}%
              </div>
            </div>
          </div>

          {/* Visual Breakdown + Category Table */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-6 border border-[#E6DFCE] dark:border-[#D4AF37]/20 bg-white dark:bg-[#111115] rounded-2xl p-6 space-y-5">
              <h2 className="text-base font-bold font-display">المؤشر المالي للفترة المحددة</h2>
              <div className="space-y-4">
                {[
                  { label: 'إجمالي الإيرادات', val: report.totalRevenueBase, color: '#D4AF37' },
                  { label: 'التكلفة المباشرة', val: report.totalCogsBase, color: '#71717A' },
                  { label: 'المصروفات التشغيلية', val: report.totalExpensesBase, color: '#DC2626' },
                  { label: 'صافي الربح', val: Math.max(0, report.netProfitBase), color: '#16A34A' },
                ].map((bar) => {
                  const pct = Math.min(100, Math.round((bar.val / maxChartVal) * 100));
                  return (
                    <div key={bar.label} className="space-y-1.5">
                      <div className="flex justify-between text-xs">
                        <span className="font-semibold">{bar.label}</span>
                        <span className="font-mono-num font-bold">
                          {formatMoney(bar.val, activeCurrency, settings.currencies)}
                        </span>
                      </div>
                      <div className="h-3 rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{ width: `${pct}%`, backgroundColor: bar.color }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="lg:col-span-6 border border-[#E6DFCE] dark:border-[#D4AF37]/20 bg-white dark:bg-[#111115] rounded-2xl p-6 space-y-4">
              <h2 className="text-base font-bold font-display">توزيع المصروفات حسب الفئة</h2>
              <div className="divide-y divide-[#E6DFCE]/60 dark:divide-zinc-800">
                {report.expenseByCat.map((row) => (
                  <div key={row.category} className="py-2.5 flex items-center justify-between text-sm">
                    <span className="text-zinc-700 dark:text-zinc-300">{row.label}</span>
                    <span className="font-mono-num font-bold">
                      {formatMoney(row.amountBase, activeCurrency, settings.currencies)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Dedicated Hex-Styled Financial Report Preview for Clean PDF Export */}
          <div className="overflow-hidden rounded-2xl border border-[#E6DFCE] dark:border-[#D4AF37]/20">
            <div
              id="financial-pdf-export-sheet"
              dir="rtl"
              style={{
                backgroundColor: '#FFFFFF',
                color: '#09090B',
                padding: '28px',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '2px solid #B8860B', paddingBottom: '12px', marginBottom: '16px' }}>
                <div>
                  <div style={{ fontSize: '18px', fontWeight: 700 }}>{settings.storeName}</div>
                  <div style={{ fontSize: '12px', color: '#52525B' }}>التقرير المالي الشامل للأرباح والمصروفات</div>
                </div>
                <div className="font-mono-num" style={{ fontSize: '12px', textAlign: 'left', color: '#52525B' }}>
                  <div>الفترة: {fromDate} إلى {toDate}</div>
                  <div>العملة: {activeCurrency}</div>
                </div>
              </div>

              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px', marginBottom: '16px' }}>
                <thead>
                  <tr style={{ backgroundColor: '#FAF8F4', borderBottom: '1px solid #E6DFCE' }}>
                    <th style={{ textAlign: 'right', padding: '10px' }}>البيان المالي</th>
                    <th style={{ textAlign: 'left', padding: '10px' }}>القيمة ({activeCurrency})</th>
                  </tr>
                </thead>
                <tbody>
                  <tr style={{ borderBottom: '1px solid #E4E4E7' }}>
                    <td style={{ padding: '8px 10px' }}>إيرادات فواتير المبيعات ({filteredInvoices.length})</td>
                    <td className="font-mono-num" style={{ padding: '8px 10px', textAlign: 'left' }}>{formatMoney(report.salesRevenueBase, activeCurrency, settings.currencies)}</td>
                  </tr>
                  <tr style={{ borderBottom: '1px solid #E4E4E7' }}>
                    <td style={{ padding: '8px 10px' }}>إيرادات تذاكر الصيانة المسلمة</td>
                    <td className="font-mono-num" style={{ padding: '8px 10px', textAlign: 'left' }}>{formatMoney(report.repairRevenueBase, activeCurrency, settings.currencies)}</td>
                  </tr>
                  <tr style={{ borderBottom: '1px solid #E4E4E7' }}>
                    <td style={{ padding: '8px 10px' }}>تكلفة البضائع وقطع الغيار</td>
                    <td className="font-mono-num" style={{ padding: '8px 10px', textAlign: 'left' }}>-{formatMoney(report.totalCogsBase, activeCurrency, settings.currencies)}</td>
                  </tr>
                  <tr style={{ borderBottom: '1px solid #E4E4E7' }}>
                    <td style={{ padding: '8px 10px' }}>إجمالي الربح التشغيلي</td>
                    <td className="font-mono-num" style={{ padding: '8px 10px', textAlign: 'left', fontWeight: 600 }}>{formatMoney(report.grossProfitBase, activeCurrency, settings.currencies)}</td>
                  </tr>
                  <tr style={{ borderBottom: '1px solid #E4E4E7' }}>
                    <td style={{ padding: '8px 10px' }}>إجمالي المصروفات التشغيلية</td>
                    <td className="font-mono-num" style={{ padding: '8px 10px', textAlign: 'left', color: '#DC2626' }}>-{formatMoney(report.totalExpensesBase, activeCurrency, settings.currencies)}</td>
                  </tr>
                  <tr style={{ backgroundColor: '#FAF8F4', fontWeight: 700 }}>
                    <td style={{ padding: '10px' }}>صافي الربح النهائي</td>
                    <td className="font-mono-num" style={{ padding: '10px', textAlign: 'left', color: '#B8860B', fontSize: '15px' }}>{formatMoney(report.netProfitBase, activeCurrency, settings.currencies)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        /* Expenses Ledger */
        <div className="border border-[#E6DFCE] dark:border-[#D4AF37]/20 bg-white dark:bg-[#111115] rounded-2xl overflow-hidden">
          {filteredExpenses.length === 0 ? (
            <div className="p-12 text-center text-sm text-zinc-500">
              لا توجد مصروفات مسجلة في هذه الفترة.
            </div>
          ) : (
            <div className="w-full">
              {/* Mobile & Tablet Full-Info List (Zero Horizontal Scroll) */}
              <div className="lg:hidden divide-y divide-[#E6DFCE]/60 dark:divide-zinc-800/80">
                {filteredExpenses.map((exp) => (
                  <div key={exp.id} className="p-4 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-bold break-words">{exp.title}</div>
                        {exp.notes && <div className="text-xs text-zinc-500 break-words">{exp.notes}</div>}
                      </div>
                      <div className="font-mono-num text-sm font-bold text-red-600 dark:text-red-400 shrink-0">
                        {formatMoney(exp.amountBase, activeCurrency, settings.currencies)}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-600 dark:text-zinc-400">
                      <div>
                        <span className="font-mono-num">{exp.expenseDate}</span>
                        {' · '}
                        <span>{EXPENSE_CATEGORY_LABELS[exp.category]}</span>
                        {exp.reference ? ` · ${exp.reference}` : ''}
                      </div>
                      {canManageExpenses && (
                        <button
                          onClick={() => void deleteExpense(exp.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-red-300 dark:border-red-500/30 text-red-600 dark:text-red-400 text-xs cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>حذف</span>
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Full-Width Table */}
              <table className="hidden lg:table w-full text-sm">
                <thead>
                  <tr className="border-b border-[#E6DFCE] dark:border-zinc-800 bg-[#FAF8F4] dark:bg-[#16161B] text-xs text-zinc-500 dark:text-zinc-400">
                    <th className="text-right py-3 px-4 font-semibold">التاريخ</th>
                    <th className="text-right py-3 px-3 font-semibold">البند</th>
                    <th className="text-right py-3 px-3 font-semibold">التصنيف</th>
                    <th className="text-right py-3 px-3 font-semibold">المرجع</th>
                    <th className="text-left py-3 px-3 font-semibold">القيمة</th>
                    {canManageExpenses && <th className="text-left py-3 px-4 font-semibold">حذف</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6DFCE]/60 dark:divide-zinc-800/80">
                  {filteredExpenses.map((exp) => (
                    <tr key={exp.id} className="hover:bg-[#FAF8F4] dark:hover:bg-zinc-900/50">
                      <td className="py-3 px-4 font-mono-num text-xs whitespace-nowrap">{exp.expenseDate}</td>
                      <td className="py-3 px-3">
                        <div className="font-bold">{exp.title}</div>
                        {exp.notes && <div className="text-xs text-zinc-500">{exp.notes}</div>}
                      </td>
                      <td className="py-3 px-3 text-xs">{EXPENSE_CATEGORY_LABELS[exp.category]}</td>
                      <td className="py-3 px-3 font-mono-num text-xs text-zinc-500">{exp.reference || '—'}</td>
                      <td className="py-3 px-3 text-left font-mono-num font-bold text-red-600 dark:text-red-400 whitespace-nowrap">
                        {formatMoney(exp.amountBase, activeCurrency, settings.currencies)}
                      </td>
                      {canManageExpenses && (
                        <td className="py-3 px-4 text-left whitespace-nowrap">
                          <button
                            onClick={() => void deleteExpense(exp.id)}
                            className="p-1.5 rounded-lg border border-red-300 dark:border-red-500/30 text-red-600 dark:text-red-400 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Add Expense Modal */}
      {showExpModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md rounded-2xl border border-[#E6DFCE] dark:border-[#D4AF37]/30 bg-white dark:bg-[#111115] p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#E6DFCE] dark:border-zinc-800">
              <h2 className="text-base font-bold font-display">تسجيل مصروف جديد</h2>
              <button onClick={() => setShowExpModal(false)} className="p-1 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={(e) => void handleAddExpense(e)} className="space-y-3 text-sm">
              <input
                type="text"
                required
                value={expTitle}
                onChange={(e) => setExpTitle(e.target.value)}
                placeholder="عنوان المصروف *"
                className="w-full px-3.5 py-2 rounded-xl border border-[#E6DFCE] dark:border-zinc-700 bg-[#FAF8F4] dark:bg-[#09090B]"
              />
              <select
                value={expCat}
                onChange={(e) => setExpCat(e.target.value as ExpenseCategory)}
                className="w-full px-3.5 py-2 rounded-xl border border-[#E6DFCE] dark:border-zinc-700 bg-[#FAF8F4] dark:bg-[#09090B]"
              >
                {(Object.keys(EXPENSE_CATEGORY_LABELS) as ExpenseCategory[]).map((k) => (
                  <option key={k} value={k}>
                    {EXPENSE_CATEGORY_LABELS[k]}
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  min="0.01"
                  step="any"
                  required
                  value={expAmount}
                  onChange={(e) => setExpAmount(e.target.value)}
                  placeholder="المبلغ *"
                  className="px-3.5 py-2 rounded-xl border border-[#E6DFCE] dark:border-zinc-700 bg-[#FAF8F4] dark:bg-[#09090B] font-mono-num"
                />
                <select
                  value={expCurr}
                  onChange={(e) => setExpCurr(e.target.value)}
                  className="px-3.5 py-2 rounded-xl border border-[#E6DFCE] dark:border-zinc-700 bg-[#FAF8F4] dark:bg-[#09090B]"
                >
                  {settings.currencies.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code}
                    </option>
                  ))}
                </select>
              </div>
              <input
                type="date"
                required
                value={expDate}
                onChange={(e) => setExpDate(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl border border-[#E6DFCE] dark:border-zinc-700 bg-[#FAF8F4] dark:bg-[#09090B] font-mono-num"
              />
              <select
                value={expSupplierId}
                onChange={(e) => setExpSupplierId(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl border border-[#E6DFCE] dark:border-zinc-700 bg-[#FAF8F4] dark:bg-[#09090B]"
              >
                <option value="">بدون مورد مرتبط</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.companyName}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={expRef}
                onChange={(e) => setExpRef(e.target.value)}
                placeholder="رقم الفاتورة / الإيصال المرجعي"
                className="w-full px-3.5 py-2 rounded-xl border border-[#E6DFCE] dark:border-zinc-700 bg-[#FAF8F4] dark:bg-[#09090B]"
              />
              <input
                type="text"
                value={expNotes}
                onChange={(e) => setExpNotes(e.target.value)}
                placeholder="ملاحظات إضافية"
                className="w-full px-3.5 py-2 rounded-xl border border-[#E6DFCE] dark:border-zinc-700 bg-[#FAF8F4] dark:bg-[#09090B]"
              />
              {expError && (
                <div className="p-2.5 rounded-xl border border-red-300 dark:border-red-500/40 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300">
                  {expError}
                </div>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowExpModal(false)} className="px-4 py-2 rounded-xl border border-[#E6DFCE] dark:border-zinc-700 text-xs cursor-pointer">
                  إلغاء
                </button>
                <button type="submit" disabled={savingExp} className="px-5 py-2 rounded-xl bg-[#D4AF37] text-[#09090B] text-xs font-bold cursor-pointer">
                  {savingExp ? 'جاري الحفظ...' : 'حفظ المصروف'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
