import React, { useMemo, useState } from 'react';
import {
  Eye,
  EyeOff,
  LayoutDashboard,
  PackagePlus,
  Settings,
  ShoppingBag,
  Users,
  Wrench,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { useLanguage } from '../context/LanguageContext';
import { formatMoney, timestampToDate } from '../types/erp';

interface HomeViewProps {
  onNavigate: (tab: string) => void;
}

interface QuickSection {
  id: string;
  title: string;
  icon: React.ReactNode;
  visible: boolean;
}

export const HomeView: React.FC<HomeViewProps> = ({ onNavigate }) => {
  const { hasPermission } = useAuth();
  const { settings, activeCurrency, invoices } = useData();
  const { t, isRtl } = useLanguage();
  const [hideAmounts, setHideAmounts] = useState(false);

  const summary = useMemo(() => {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - 30);

    const recentCashInvoices = invoices.filter((inv) => {
      if (inv.status !== 'completed' || inv.paymentMethod !== 'cash') return false;
      return timestampToDate(inv.createdAt) >= cutoff;
    });

    const totalCashSalesBase = recentCashInvoices.reduce((sum, inv) => sum + inv.totalBase, 0);
    const totalCashCostBase = recentCashInvoices.reduce(
      (sum, inv) => sum + inv.totalCostBase,
      0
    );

    return {
      profitBase: totalCashSalesBase - totalCashCostBase,
      salesBase: totalCashSalesBase,
      invoiceCount: recentCashInvoices.length,
    };
  }, [invoices]);

  const sections: QuickSection[] = [
    {
      id: 'inventory_create',
      title: t.addProduct,
      icon: <PackagePlus className="w-6 h-6 sm:w-7 sm:h-7" />,
      visible: hasPermission('inventory_view') || hasPermission('inventory_edit'),
    },
    {
      id: 'contacts',
      title: t.bottomSales === 'Sales' ? 'Customers' : t.bottomHome === 'سەرەکی' ? 'کڕیارەکان' : 'العملاء',
      icon: <Users className="w-6 h-6 sm:w-7 sm:h-7" />,
      visible: hasPermission('customers_manage') || hasPermission('suppliers_manage'),
    },
    {
      id: 'repairs',
      title: t.bottomRepairs,
      icon: <Wrench className="w-6 h-6 sm:w-7 sm:h-7" />,
      visible: hasPermission('repairs_view') || hasPermission('repairs_manage'),
    },
    {
      id: 'pos',
      title: t.bottomSales,
      icon: <ShoppingBag className="w-6 h-6 sm:w-7 sm:h-7" />,
      visible: hasPermission('pos_create'),
    },
    {
      id: 'dashboard',
      title: t.dashboard,
      icon: <LayoutDashboard className="w-6 h-6 sm:w-7 sm:h-7" />,
      visible: true,
    },
    {
      id: 'settings',
      title: t.settings,
      icon: <Settings className="w-6 h-6 sm:w-7 sm:h-7" />,
      visible: hasPermission('users_manage') || hasPermission('settings_manage'),
    },
  ];

  const visibleSections = sections.filter((s) => s.visible);

  return (
    <div className="max-w-4xl mx-auto space-y-5 sm:space-y-6">
      {/* Top 30-Day Cash Sales & Profit Hero Card */}
      <section className="rounded-3xl p-5 sm:p-7 border border-[#D4AF37]/50 dark:border-[#D4AF37]/40 bg-gradient-to-br from-[#FFFDF7] via-[#FAF2DA] to-[#F3E2B0] dark:from-[#0C0C0F] dark:via-[#15120B] dark:to-[#241B08] text-[#09090B] dark:text-white space-y-6 sm:space-y-8">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs sm:text-sm font-medium text-zinc-700 dark:text-zinc-300">
              {t.cashProfit30d}
            </div>
            <div className="text-2xl sm:text-3xl font-bold font-mono-num tabular-nums">
              {hideAmounts
                ? '••••••'
                : formatMoney(summary.profitBase, activeCurrency, settings.currencies)}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="text-xs sm:text-sm font-medium text-zinc-700 dark:text-zinc-300 whitespace-nowrap">
              {t.last30Days}
            </span>
            <button
              type="button"
              onClick={() => setHideAmounts((prev) => !prev)}
              className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-[#B8860B] dark:text-[#D4AF37] hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
              aria-label={hideAmounts ? 'إظهار المبالغ' : 'إخفاء المبالغ'}
            >
              {hideAmounts ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
            </button>
          </div>
        </div>

        <div className="flex items-end justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs sm:text-sm font-medium text-zinc-700 dark:text-zinc-300">
              {t.cashSales30d}
            </div>
            <div className="text-xl sm:text-2xl font-bold font-mono-num tabular-nums">
              {hideAmounts
                ? '••••••'
                : formatMoney(summary.salesBase, activeCurrency, settings.currencies)}
            </div>
          </div>

          <div className={`space-y-1 ${isRtl ? 'text-left' : 'text-right'}`}>
            <div className="text-xs sm:text-sm font-medium text-zinc-700 dark:text-zinc-300">
              {t.invoicesCount}
            </div>
            <div className="text-xl sm:text-2xl font-bold font-mono-num tabular-nums">
              {hideAmounts ? '••' : summary.invoiceCount}
            </div>
          </div>
        </div>
      </section>

      {/* 3x2 Square Shortcuts Container */}
      <section className="rounded-3xl p-3.5 sm:p-5 bg-[#FAF8F4] dark:bg-[#111115] border border-[#E6DFCE] dark:border-[#D4AF37]/20">
        <div className="grid grid-cols-3 gap-2.5 sm:gap-4">
          {visibleSections.map((sec) => (
            <button
              key={sec.id}
              type="button"
              onClick={() => onNavigate(sec.id)}
              className="group aspect-square rounded-2xl bg-white dark:bg-[#18181D] border border-[#E6DFCE]/90 dark:border-[#D4AF37]/25 hover:border-[#D4AF37] p-2.5 sm:p-4 flex flex-col items-center justify-center gap-2 sm:gap-3 transition-colors cursor-pointer"
            >
              <div className="w-12 h-12 sm:w-16 sm:h-16 rounded-full bg-[#FAF8F4] dark:bg-[#09090B] border border-[#D4AF37]/35 flex items-center justify-center text-[#B8860B] dark:text-[#D4AF37] group-hover:bg-[#D4AF37] group-hover:text-[#09090B] transition-colors shrink-0">
                {sec.icon}
              </div>
              <span className="text-xs sm:text-sm font-bold font-display text-[#09090B] dark:text-white leading-tight text-center">
                {sec.title}
              </span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
};
