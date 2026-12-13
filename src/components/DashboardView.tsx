import React, { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  DollarSign,
  Package,
  Receipt,
  Wrench,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { REPAIR_STATUS_LABELS, formatMoney, timestampToDate } from '../types/erp';
import { BackToHomeButton } from './BackToHomeButton';

interface DashboardViewProps {
  onNavigate: (tab: string) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({ onNavigate }) => {
  const { hasPermission } = useAuth();
  const {
    settings,
    activeCurrency,
    products,
    invoices,
    repairs,
    expenses,
    lowStockProducts,
    outOfStockProducts,
  } = useData();

  const metrics = useMemo(() => {
    const completedInvoices = invoices.filter((i) => i.status === 'completed');
    const salesTotalBase = completedInvoices.reduce((sum, i) => sum + i.totalBase, 0);
    const salesCostBase = completedInvoices.reduce((sum, i) => sum + i.totalCostBase, 0);

    const activeRepairs = repairs.filter((r) => !['delivered', 'cancelled'].includes(r.status));
    const readyRepairs = repairs.filter((r) => r.status === 'ready');
    const completedRepairs = repairs.filter((r) => r.status === 'delivered');
    const repairRevenueBase = completedRepairs.reduce((sum, r) => sum + r.totalBase, 0);
    const repairPartsCostBase = completedRepairs.reduce((sum, r) => sum + r.partsCostBase, 0);

    const totalExpensesBase = expenses.reduce((sum, e) => sum + e.amountBase, 0);
    const grossProfit = salesTotalBase + repairRevenueBase - (salesCostBase + repairPartsCostBase);
    const netProfit = grossProfit - totalExpensesBase;

    const inventoryValueBase = products.reduce((sum, p) => sum + p.costPrice * p.stock, 0);

    return {
      salesTotalBase,
      repairRevenueBase,
      netProfit,
      inventoryValueBase,
      activeRepairsCount: activeRepairs.length,
      readyRepairsCount: readyRepairs.length,
      invoiceCount: completedInvoices.length,
    };
  }, [invoices, repairs, expenses, products]);

  const alertProducts = useMemo(
    () => [...outOfStockProducts, ...lowStockProducts].slice(0, 6),
    [outOfStockProducts, lowStockProducts]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <BackToHomeButton onBack={() => onNavigate('home')} />

        <div className="flex flex-wrap items-center gap-2.5">
          {hasPermission('pos_create') && (
            <button
              onClick={() => onNavigate('pos')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#D4AF37] hover:bg-[#E5C158] text-[#09090B] text-xs font-bold transition-colors cursor-pointer"
            >
              <Receipt className="w-4 h-4" />
              <span>فاتورة مبيعات جديدة</span>
            </button>
          )}
        </div>
      </div>

      {/* 4-Column KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="border border-[#E6DFCE] dark:border-[#D4AF37]/25 bg-white dark:bg-[#111115] rounded-2xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
            <span>إجمالي المبيعات</span>
            <DollarSign className="w-4 h-4 text-[#B8860B] dark:text-[#D4AF37]" />
          </div>
          <div className="text-2xl font-bold font-mono-num">
            {formatMoney(metrics.salesTotalBase, activeCurrency, settings.currencies)}
          </div>
          <div className="text-xs text-zinc-500 dark:text-zinc-400">
            {metrics.invoiceCount} فاتورة مكتملة
          </div>
        </div>

        <div className="border border-[#E6DFCE] dark:border-[#D4AF37]/25 bg-white dark:bg-[#111115] rounded-2xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
            <span>قسم الصيانة</span>
            <Wrench className="w-4 h-4 text-[#B8860B] dark:text-[#D4AF37]" />
          </div>
          <div className="text-2xl font-bold font-mono-num">
            {metrics.activeRepairsCount} جهاز نشط
          </div>
          <div className="text-xs text-zinc-500 dark:text-zinc-400">
            {metrics.readyRepairsCount} جاهز للتسليم للعميل
          </div>
        </div>

        <div className="border border-[#E6DFCE] dark:border-[#D4AF37]/25 bg-white dark:bg-[#111115] rounded-2xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
            <span>قيمة المخزون (بالتكلفة)</span>
            <Package className="w-4 h-4 text-[#B8860B] dark:text-[#D4AF37]" />
          </div>
          <div className="text-2xl font-bold font-mono-num">
            {formatMoney(metrics.inventoryValueBase, activeCurrency, settings.currencies)}
          </div>
          <div className="text-xs text-zinc-500 dark:text-zinc-400">
            {products.length} صنف مسجل
          </div>
        </div>

        <div className="border border-[#E6DFCE] dark:border-[#D4AF37]/25 bg-white dark:bg-[#111115] rounded-2xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
            <span>تنبيهات انخفاض المخزون</span>
            <AlertTriangle className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-2xl font-bold font-mono-num">
            {outOfStockProducts.length + lowStockProducts.length} صنف
          </div>
          <div className="text-xs text-zinc-500 dark:text-zinc-400">
            {outOfStockProducts.length} نافذ · {lowStockProducts.length} منخفض
          </div>
        </div>
      </div>

      {/* Main Split: Smart Alerts & Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Low Stock Smart Alerts */}
        <div className="lg:col-span-5 border border-[#E6DFCE] dark:border-[#D4AF37]/20 bg-white dark:bg-[#111115] rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold font-display">تنبيهات المخزون الذكية</h2>
            <button
              onClick={() => onNavigate('inventory')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#B8860B] dark:text-[#D4AF37] hover:underline cursor-pointer"
            >
              <span>إدارة المخزون</span>
              <ArrowLeft className="w-3.5 h-3.5" />
            </button>
          </div>

          {alertProducts.length === 0 ? (
            <div className="py-8 text-center text-sm text-zinc-500 dark:text-zinc-400">
              جميع أصناف المخزون بمستويات آمنة.
            </div>
          ) : (
            <div className="divide-y divide-[#E6DFCE]/60 dark:divide-zinc-800">
              {alertProducts.map((item) => (
                <div key={item.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold truncate">{item.name}</div>
                    <div className="text-xs text-zinc-500 dark:text-zinc-400 font-mono-num">
                      {item.sku} · الحد الأدنى: {item.minStock}
                    </div>
                  </div>
                  <span
                    className={`text-xs font-bold font-mono-num shrink-0 ${
                      item.stock <= 0
                        ? 'text-red-600 dark:text-red-400'
                        : 'text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    {item.stock <= 0 ? 'نافذ (0)' : `متبقي ${item.stock}`}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Active Repairs & Recent Invoices */}
        <div className="lg:col-span-7 border border-[#E6DFCE] dark:border-[#D4AF37]/20 bg-white dark:bg-[#111115] rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold font-display">أحدث تذاكر الصيانة والفواتير</h2>
            <button
              onClick={() => onNavigate('repairs')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#B8860B] dark:text-[#D4AF37] hover:underline cursor-pointer"
            >
              <span>مركز الصيانة</span>
              <ArrowLeft className="w-3.5 h-3.5" />
            </button>
          </div>

          {repairs.length === 0 && invoices.length === 0 ? (
            <div className="py-8 text-center text-sm text-zinc-500 dark:text-zinc-400">
              لم يتم تسجيل فواتير أو تذاكر صيانة بعد.
            </div>
          ) : (
            <div className="space-y-3">
              {repairs.slice(0, 3).map((rep) => (
                <div
                  key={rep.id}
                  className="p-3.5 rounded-xl border border-[#E6DFCE]/70 dark:border-zinc-800 bg-[#FAF8F4] dark:bg-[#09090B] flex items-center justify-between gap-3"
                >
                  <div>
                    <div className="text-sm font-bold">
                      {rep.deviceBrand} {rep.deviceModel} · {rep.customerName}
                    </div>
                    <div className="text-xs text-zinc-500 dark:text-zinc-400">
                      <span className="font-mono-num">{rep.ticketNumber}</span> · {rep.issueDescription}
                    </div>
                  </div>
                  <div className="text-left shrink-0">
                    <div className="text-xs font-bold text-[#B8860B] dark:text-[#D4AF37]">
                      {REPAIR_STATUS_LABELS[rep.status]}
                    </div>
                    <div className="text-xs font-mono-num text-zinc-500">
                      {formatMoney(rep.totalBase, activeCurrency, settings.currencies)}
                    </div>
                  </div>
                </div>
              ))}

              {invoices.slice(0, 3).map((inv) => (
                <div
                  key={inv.id}
                  className="p-3.5 rounded-xl border border-[#E6DFCE]/70 dark:border-zinc-800 bg-[#FAF8F4] dark:bg-[#09090B] flex items-center justify-between gap-3"
                >
                  <div>
                    <div className="text-sm font-bold">
                      فاتورة مبيعات #{inv.invoiceNumber} · {inv.customerName}
                    </div>
                    <div className="text-xs text-zinc-500 dark:text-zinc-400 font-mono-num">
                      {timestampToDate(inv.createdAt).toLocaleDateString('en-GB')} · {inv.items.length} أصناف
                    </div>
                  </div>
                  <div className="text-left shrink-0 font-mono-num text-sm font-bold text-[#B8860B] dark:text-[#D4AF37]">
                    {formatMoney(inv.totalBase, inv.currency, settings.currencies)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
