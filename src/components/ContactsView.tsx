import React, { useMemo, useState } from 'react';
import {
  ArrowDownAZ,
  ArrowUpZA,
  CheckCircle2,
  ChevronRight,
  Edit3,
  Printer,
  Search,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { resolveStoreName } from '../utils/storeBrand';
import { Customer, Supplier, formatMoney, parseArabicNumber } from '../types/erp';
import { printElementById } from '../utils/printReceipt';

interface ContactsViewProps {
  onBack: () => void;
}

type SortMode = 'az' | 'za' | 'balance';

const EmptyFolderIllustration: React.FC = () => (
  <svg
    viewBox="0 0 240 165"
    className="w-52 h-36 mx-auto"
    fill="none"
    aria-hidden="true"
  >
    <ellipse cx="120" cy="92" rx="92" ry="62" className="fill-[#FAF3DE] dark:fill-[#1A160B]" />
    {/* Back folder */}
    <path
      d="M52 54C52 47.3726 57.3726 42 64 42H96L106 54H168C174.627 54 180 59.3726 180 66V132C180 137.523 175.523 142 170 142H62C56.4772 142 52 137.523 52 132V54Z"
      className="fill-[#262010] dark:fill-[#2B220B]"
    />
    {/* Front tilted folder flap */}
    <path
      d="M42 66C42 60.4772 46.4772 56 52 56H152C157.523 56 162 60.4772 162 66L176 134C176.9 138.3 173.6 142 169.2 142H56C50.4772 142 46 137.523 46 132L42 66Z"
      className="fill-[#D4AF37]"
    />
    {/* Folder handle slot */}
    <rect x="92" y="70" width="38" height="6" rx="3" className="fill-[#09090B]/20" />
    {/* Cross emblem on folder */}
    <circle cx="108" cy="112" r="14" className="stroke-[#09090B]/70" strokeWidth="2.5" />
    <path d="M102 106L114 118M114 106L102 118" className="stroke-[#09090B]/70" strokeWidth="2.5" strokeLinecap="round" />
    {/* Question badge */}
    <circle cx="62" cy="40" r="15" className="fill-white dark:fill-[#111115] stroke-[#D4AF37]" strokeWidth="2" />
    <text
      x="62"
      y="46"
      textAnchor="middle"
      className="fill-[#B8860B] dark:fill-[#D4AF37] font-bold"
      fontSize="16"
    >
      ؟
    </text>
    {/* Magnifying glass */}
    <circle cx="152" cy="46" r="18" className="fill-white/90 dark:fill-[#09090B]/90 stroke-[#B8860B] dark:stroke-[#D4AF37]" strokeWidth="4" />
    <path d="M165 59L182 76" className="stroke-[#B8860B] dark:stroke-[#D4AF37]" strokeWidth="5" strokeLinecap="round" />
  </svg>
);

export const ContactsView: React.FC<ContactsViewProps> = ({ onBack }) => {
  const { hasPermission } = useAuth();
  const {
    settings,
    activeCurrency,
    customers,
    suppliers,
    saveCustomer,
    deleteCustomer,
    settleCustomerBalance,
    saveSupplier,
    deleteSupplier,
    settleSupplierBalance,
  } = useData();

  const [tab, setTab] = useState<'customers' | 'suppliers'>('customers');
  const [search, setSearch] = useState('');
  const [sortMode, setSortMode] = useState<SortMode>('az');
  const [showPrintModal, setShowPrintModal] = useState(false);

  // Customer Modal
  const [custModal, setCustModal] = useState(false);
  const [editCust, setEditCust] = useState<Customer | null>(null);
  const [cName, setCName] = useState('');
  const [cPhone, setCPhone] = useState('');
  const [cEmail, setCEmail] = useState('');
  const [cAddress, setCAddress] = useState('');
  const [cNotes, setCNotes] = useState('');

  // Supplier Modal
  const [supModal, setSupModal] = useState(false);
  const [editSup, setEditSup] = useState<Supplier | null>(null);
  const [sCompany, setSCompany] = useState('');
  const [sContact, setSContact] = useState('');
  const [sPhone, setSPhone] = useState('');
  const [sEmail, setSEmail] = useState('');
  const [sCategory, setSCategory] = useState('');
  const [sBalance, setSBalance] = useState('0');
  const [sNotes, setSNotes] = useState('');

  // Payment settlement
  const [settlingTarget, setSettlingTarget] = useState<{
    type: 'customer' | 'supplier';
    item: Customer | Supplier;
  } | null>(null);
  const [settleAmount, setSettleAmount] = useState('0');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const canCustomers = hasPermission('customers_manage');
  const canSuppliers = hasPermission('suppliers_manage');

  const cycleSortMode = () => {
    setSortMode((prev) => (prev === 'az' ? 'za' : prev === 'za' ? 'balance' : 'az'));
  };

  const sortLabel =
    sortMode === 'az'
      ? 'أ - ي'
      : sortMode === 'za'
        ? 'ي - أ'
        : 'الأعلى رصيداً';

  const filteredCustomers = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = !q
      ? [...customers]
      : customers.filter(
          (c) =>
            c.name.toLowerCase().includes(q) ||
            c.phone.toLowerCase().includes(q) ||
            c.address.toLowerCase().includes(q)
        );

    list.sort((a, b) => {
      if (sortMode === 'balance') return b.balanceBase - a.balanceBase;
      const cmp = a.name.localeCompare(b.name, 'ar');
      return sortMode === 'az' ? cmp : -cmp;
    });
    return list;
  }, [customers, search, sortMode]);

  const filteredSuppliers = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = !q
      ? [...suppliers]
      : suppliers.filter(
          (s) =>
            s.companyName.toLowerCase().includes(q) ||
            s.contactName.toLowerCase().includes(q) ||
            s.phone.toLowerCase().includes(q)
        );

    list.sort((a, b) => {
      if (sortMode === 'balance') return b.balanceBase - a.balanceBase;
      const cmp = a.companyName.localeCompare(b.companyName, 'ar');
      return sortMode === 'az' ? cmp : -cmp;
    });
    return list;
  }, [suppliers, search, sortMode]);

  const openCustCreate = () => {
    setFormError(null);
    setEditCust(null);
    setCName('');
    setCPhone('');
    setCEmail('');
    setCAddress('');
    setCNotes('');
    setCustModal(true);
  };

  const openCustEdit = (c: Customer) => {
    setFormError(null);
    setEditCust(c);
    setCName(c.name);
    setCPhone(c.phone);
    setCEmail(c.email);
    setCAddress(c.address);
    setCNotes(c.notes);
    setCustModal(true);
  };

  const handleSaveCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setFormError(null);
    try {
      await saveCustomer(
        {
          name: cName,
          phone: cPhone,
          email: cEmail,
          address: cAddress,
          notes: cNotes,
          totalSpentBase: editCust?.totalSpentBase || 0,
          balanceBase: editCust?.balanceBase || 0,
        },
        editCust?.id
      );
      setCustModal(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'تعذر حفظ بيانات العميل');
    } finally {
      setSaving(false);
    }
  };

  const openSupCreate = () => {
    setFormError(null);
    setEditSup(null);
    setSCompany('');
    setSContact('');
    setSPhone('');
    setSEmail('');
    setSCategory('هواتف وإكسسوارات');
    setSBalance('0');
    setSNotes('');
    setSupModal(true);
  };

  const openSupEdit = (s: Supplier) => {
    setFormError(null);
    setEditSup(s);
    setSCompany(s.companyName);
    setSContact(s.contactName);
    setSPhone(s.phone);
    setSEmail(s.email);
    setSCategory(s.category);
    setSBalance(String(s.balanceBase));
    setSNotes(s.notes);
    setSupModal(true);
  };

  const handleSaveSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setFormError(null);
    try {
      await saveSupplier(
        {
          companyName: sCompany,
          contactName: sContact,
          phone: sPhone,
          email: sEmail,
          category: sCategory,
          balanceBase: parseArabicNumber(sBalance) || 0,
          notes: sNotes,
        },
        editSup?.id
      );
      setSupModal(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'تعذر حفظ بيانات المورد');
    } finally {
      setSaving(false);
    }
  };

  const handleSettle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settlingTarget || saving) return;
    const amt = Math.max(0, parseArabicNumber(settleAmount) || 0);
    if (amt <= 0) return;
    setSaving(true);
    setFormError(null);
    try {
      if (settlingTarget.type === 'customer') {
        await settleCustomerBalance(settlingTarget.item as Customer, amt);
      } else {
        await settleSupplierBalance(settlingTarget.item as Supplier, amt);
      }
      setSettlingTarget(null);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'تعذر تأكيد العملية');
    } finally {
      setSaving(false);
    }
  };

  const totalCustomersBalance = useMemo(
    () => filteredCustomers.reduce((sum, c) => sum + c.balanceBase, 0),
    [filteredCustomers]
  );
  const totalSuppliersBalance = useMemo(
    () => filteredSuppliers.reduce((sum, s) => sum + s.balanceBase, 0),
    [filteredSuppliers]
  );

  return (
    <div className="min-h-[calc(100dvh-11rem)] flex flex-col justify-between gap-5">
      <div className="space-y-4">
        {/* Top Bar matching reference: Back chevron + Title + Tab Switcher */}
        <div className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-2xl border border-[#E6DFCE] dark:border-[#D4AF37]/25 bg-[#FAF8F4] dark:bg-[#111115]">
          <button
            type="button"
            onClick={onBack}
            className="w-10 h-10 rounded-xl border border-[#E6DFCE] dark:border-zinc-700 bg-white dark:bg-[#18181D] hover:border-[#D4AF37] flex items-center justify-center shrink-0 cursor-pointer"
            aria-label="رجوع إلى الصفحة الرئيسية"
          >
            <ChevronRight className="w-5 h-5" />
          </button>

          <h1 className="text-base sm:text-lg font-bold font-display truncate">
            {tab === 'customers' ? 'العملاء' : 'الموردين'}
          </h1>

          <div className="flex items-center gap-1 p-1 rounded-xl border border-[#E6DFCE] dark:border-[#D4AF37]/20 bg-white dark:bg-[#09090B] shrink-0">
            <button
              type="button"
              onClick={() => setTab('customers')}
              className={`px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                tab === 'customers'
                  ? 'bg-[#D4AF37] text-[#09090B]'
                  : 'text-zinc-700 dark:text-zinc-300'
              }`}
            >
              العملاء ({customers.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('suppliers')}
              className={`px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                tab === 'suppliers'
                  ? 'bg-[#D4AF37] text-[#09090B]'
                  : 'text-zinc-700 dark:text-zinc-300'
              }`}
            >
              الموردين ({suppliers.length})
            </button>
          </div>
        </div>

        {/* Search + Sort (AZ) + Print Row matching reference */}
        <div className="flex items-center gap-2.5">
          <div className="flex-1 min-w-0 flex items-center gap-2.5 px-3.5 py-2.5 rounded-2xl border border-[#E6DFCE] dark:border-[#D4AF37]/25 bg-white dark:bg-[#111115]">
            <Search className="w-4 h-4 text-[#B8860B] dark:text-[#D4AF37] shrink-0" />
            <span className="h-4 w-px bg-[#E6DFCE] dark:bg-zinc-700 shrink-0" aria-hidden="true" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={tab === 'customers' ? 'بحث عن عميل' : 'بحث عن مورد'}
              className="flex-1 min-w-0 bg-transparent text-sm outline-none placeholder:text-zinc-400"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
                aria-label="مسح البحث"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={cycleSortMode}
            title={`الترتيب الحالي: ${sortLabel} (اضغط للتبديل)`}
            aria-label={`ترتيب حسب ${sortLabel}`}
            className={`w-11 h-11 rounded-2xl border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
              sortMode === 'balance'
                ? 'border-[#D4AF37] bg-[#D4AF37] text-[#09090B]'
                : 'border-[#E6DFCE] dark:border-[#D4AF37]/25 bg-white dark:bg-[#111115] text-[#B8860B] dark:text-[#D4AF37] hover:border-[#D4AF37]'
            }`}
          >
            {sortMode === 'za' ? (
              <ArrowUpZA className="w-5 h-5" />
            ) : (
              <ArrowDownAZ className="w-5 h-5" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setShowPrintModal(true)}
            title="طباعة الكشف"
            aria-label="طباعة الكشف"
            className="w-11 h-11 rounded-2xl border border-[#E6DFCE] dark:border-[#D4AF37]/25 bg-white dark:bg-[#111115] text-[#B8860B] dark:text-[#D4AF37] hover:border-[#D4AF37] flex items-center justify-center shrink-0 transition-colors cursor-pointer"
          >
            <Printer className="w-5 h-5" />
          </button>
        </div>

        {/* Quiet Sort Indicator Metadata */}
        <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400 px-1">
          <span>
            الترتيب: <strong className="text-[#09090B] dark:text-white">{sortLabel}</strong>
          </span>
          <span className="font-mono-num">
            {tab === 'customers'
              ? `إجمالي الذمم: ${formatMoney(totalCustomersBalance, activeCurrency, settings.currencies)}`
              : `إجمالي المستحقات: ${formatMoney(totalSuppliersBalance, activeCurrency, settings.currencies)}`}
          </span>
        </div>

        {/* Content List / Empty State */}
        {tab === 'customers' ? (
          filteredCustomers.length === 0 ? (
            <div className="py-12 px-4 flex flex-col items-center justify-center text-center space-y-4">
              <EmptyFolderIllustration />
              <p className="text-base sm:text-lg font-bold font-display text-[#09090B] dark:text-white">
                لم يتم العثور على عميل
              </p>
            </div>
          ) : (
            <div className="border border-[#E6DFCE] dark:border-[#D4AF37]/20 bg-white dark:bg-[#111115] rounded-2xl overflow-hidden">
              <div className="w-full">
                {/* Mobile & Tablet Full-Info List (Zero Horizontal Scroll) */}
                <div className="lg:hidden divide-y divide-[#E6DFCE]/60 dark:divide-zinc-800/80">
                  {filteredCustomers.map((c) => (
                    <div key={c.id} className="p-4 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-bold break-words">{c.name}</div>
                          <div className="text-xs font-mono-num text-zinc-600 dark:text-zinc-400">
                            {c.phone}
                          </div>
                        </div>
                        <div className="text-left shrink-0">
                          <div className="text-[11px] text-zinc-500">الرصيد المتبقي</div>
                          <div
                            className={`text-xs font-mono-num font-bold ${
                              c.balanceBase > 0
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-emerald-600 dark:text-emerald-400'
                            }`}
                          >
                            {formatMoney(c.balanceBase, activeCurrency, settings.currencies)}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-600 dark:text-zinc-400">
                        <span className="break-words">{c.address || c.notes || '—'}</span>
                        <span className="font-mono-num font-semibold text-[#09090B] dark:text-zinc-200">
                          المشتريات: {formatMoney(c.totalSpentBase, activeCurrency, settings.currencies)}
                        </span>
                      </div>

                      {canCustomers && (
                        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                          {c.balanceBase > 0 && (
                            <button
                              onClick={() => {
                                setSettlingTarget({ type: 'customer', item: c });
                                setSettleAmount(String(c.balanceBase));
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#D4AF37]/40 text-[#B8860B] dark:text-[#D4AF37] text-xs font-semibold cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>تحصيل</span>
                            </button>
                          )}
                          <button
                            onClick={() => openCustEdit(c)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E6DFCE] dark:border-zinc-700 text-xs cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>تعديل</span>
                          </button>
                          <button
                            onClick={() => void deleteCustomer(c.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-300 dark:border-red-500/30 text-red-600 dark:text-red-400 text-xs cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>حذف</span>
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                {/* Desktop Full-Width Table */}
                <table className="hidden lg:table w-full text-sm">
                  <thead>
                    <tr className="border-b border-[#E6DFCE] dark:border-zinc-800 bg-[#FAF8F4] dark:bg-[#16161B] text-xs text-zinc-500 dark:text-zinc-400">
                      <th className="text-right py-3 px-4 font-semibold">العميل</th>
                      <th className="text-right py-3 px-3 font-semibold">الجوال</th>
                      <th className="text-right py-3 px-3 font-semibold">العنوان / ملاحظات</th>
                      <th className="text-left py-3 px-3 font-semibold">إجمالي المشتريات</th>
                      <th className="text-left py-3 px-3 font-semibold">الرصيد المتبقي (ذمة)</th>
                      {canCustomers && <th className="text-left py-3 px-4 font-semibold">إجراءات</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E6DFCE]/60 dark:divide-zinc-800/80">
                    {filteredCustomers.map((c) => (
                      <tr key={c.id} className="hover:bg-[#FAF8F4] dark:hover:bg-zinc-900/50">
                        <td className="py-3 px-4 font-bold">{c.name}</td>
                        <td className="py-3 px-3 font-mono-num text-xs whitespace-nowrap">{c.phone}</td>
                        <td className="py-3 px-3 text-xs text-zinc-600 dark:text-zinc-400">
                          {c.address || c.notes || '—'}
                        </td>
                        <td className="py-3 px-3 text-left font-mono-num text-xs font-semibold whitespace-nowrap">
                          {formatMoney(c.totalSpentBase, activeCurrency, settings.currencies)}
                        </td>
                        <td className="py-3 px-3 text-left font-mono-num text-xs font-bold whitespace-nowrap">
                          <span className={c.balanceBase > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'}>
                            {formatMoney(c.balanceBase, activeCurrency, settings.currencies)}
                          </span>
                        </td>
                        {canCustomers && (
                          <td className="py-3 px-4 text-left whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              {c.balanceBase > 0 && (
                                <button
                                  onClick={() => {
                                    setSettlingTarget({ type: 'customer', item: c });
                                    setSettleAmount(String(c.balanceBase));
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#D4AF37]/40 text-[#B8860B] dark:text-[#D4AF37] text-xs font-semibold cursor-pointer"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  <span>تحصيل</span>
                                </button>
                              )}
                              <button
                                onClick={() => openCustEdit(c)}
                                className="p-1.5 rounded-lg border border-[#E6DFCE] dark:border-zinc-700 cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => void deleteCustomer(c.id)}
                                className="p-1.5 rounded-lg border border-red-300 dark:border-red-500/30 text-red-600 dark:text-red-400 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )
        ) : filteredSuppliers.length === 0 ? (
          <div className="py-12 px-4 flex flex-col items-center justify-center text-center space-y-4">
            <EmptyFolderIllustration />
            <p className="text-base sm:text-lg font-bold font-display text-[#09090B] dark:text-white">
              لم يتم العثور على مورد
            </p>
          </div>
        ) : (
          <div className="border border-[#E6DFCE] dark:border-[#D4AF37]/20 bg-white dark:bg-[#111115] rounded-2xl overflow-hidden">
            <div className="w-full">
              {/* Mobile & Tablet Full-Info List (Zero Horizontal Scroll) */}
              <div className="lg:hidden divide-y divide-[#E6DFCE]/60 dark:divide-zinc-800/80">
                {filteredSuppliers.map((s) => (
                  <div key={s.id} className="p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-bold break-words">{s.companyName}</div>
                        <div className="text-xs text-zinc-600 dark:text-zinc-400">
                          {s.contactName || '—'} · <span className="font-mono-num">{s.phone}</span>
                        </div>
                      </div>
                      <div className="text-left shrink-0">
                        <div className="text-[11px] text-zinc-500">المستحق</div>
                        <div className="text-xs font-mono-num font-bold text-[#B8860B] dark:text-[#D4AF37]">
                          {formatMoney(s.balanceBase, activeCurrency, settings.currencies)}
                        </div>
                      </div>
                    </div>

                    <div className="text-xs text-zinc-600 dark:text-zinc-400">
                      التخصص: {s.category}
                    </div>

                    {canSuppliers && (
                      <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                        {s.balanceBase > 0 && (
                          <button
                            onClick={() => {
                              setSettlingTarget({ type: 'supplier', item: s });
                              setSettleAmount(String(s.balanceBase));
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#D4AF37]/40 text-[#B8860B] dark:text-[#D4AF37] text-xs font-semibold cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>سداد</span>
                          </button>
                        )}
                        <button
                          onClick={() => openSupEdit(s)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E6DFCE] dark:border-zinc-700 text-xs cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>تعديل</span>
                        </button>
                        <button
                          onClick={() => void deleteSupplier(s.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-300 dark:border-red-500/30 text-red-600 dark:text-red-400 text-xs cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>حذف</span>
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {/* Desktop Full-Width Table */}
              <table className="hidden lg:table w-full text-sm">
                <thead>
                  <tr className="border-b border-[#E6DFCE] dark:border-zinc-800 bg-[#FAF8F4] dark:bg-[#16161B] text-xs text-zinc-500 dark:text-zinc-400">
                    <th className="text-right py-3 px-4 font-semibold">الشركة / المورد</th>
                    <th className="text-right py-3 px-3 font-semibold">المسؤول</th>
                    <th className="text-right py-3 px-3 font-semibold">الهاتف</th>
                    <th className="text-right py-3 px-3 font-semibold">التخصص</th>
                    <th className="text-left py-3 px-3 font-semibold">الرصيد المستحق للمورد</th>
                    {canSuppliers && <th className="text-left py-3 px-4 font-semibold">إجراءات</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6DFCE]/60 dark:divide-zinc-800/80">
                  {filteredSuppliers.map((s) => (
                    <tr key={s.id} className="hover:bg-[#FAF8F4] dark:hover:bg-zinc-900/50">
                      <td className="py-3 px-4 font-bold">{s.companyName}</td>
                      <td className="py-3 px-3 text-xs">{s.contactName || '—'}</td>
                      <td className="py-3 px-3 font-mono-num text-xs whitespace-nowrap">{s.phone}</td>
                      <td className="py-3 px-3 text-xs text-zinc-600 dark:text-zinc-400">{s.category}</td>
                      <td className="py-3 px-3 text-left font-mono-num text-xs font-bold text-[#B8860B] dark:text-[#D4AF37] whitespace-nowrap">
                        {formatMoney(s.balanceBase, activeCurrency, settings.currencies)}
                      </td>
                      {canSuppliers && (
                        <td className="py-3 px-4 text-left whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            {s.balanceBase > 0 && (
                              <button
                                onClick={() => {
                                  setSettlingTarget({ type: 'supplier', item: s });
                                  setSettleAmount(String(s.balanceBase));
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#D4AF37]/40 text-[#B8860B] dark:text-[#D4AF37] text-xs font-semibold cursor-pointer"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>سداد</span>
                              </button>
                            )}
                            <button
                              onClick={() => openSupEdit(s)}
                              className="p-1.5 rounded-lg border border-[#E6DFCE] dark:border-zinc-700 cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => void deleteSupplier(s.id)}
                              className="p-1.5 rounded-lg border border-red-300 dark:border-red-500/30 text-red-600 dark:text-red-400 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Floating Bottom-Left Gold Add Button matching screenshot */}
      {((tab === 'customers' && canCustomers) || (tab === 'suppliers' && canSuppliers)) && (
        <div className="sticky bottom-3 z-20 flex justify-end pointer-events-none">
          <button
            type="button"
            onClick={tab === 'customers' ? openCustCreate : openSupCreate}
            aria-label={tab === 'customers' ? 'إضافة عميل جديد' : 'إضافة مورد جديد'}
            title={tab === 'customers' ? 'إضافة عميل جديد' : 'إضافة مورد جديد'}
            className="pointer-events-auto w-14 h-14 rounded-full bg-[#D4AF37] hover:bg-[#E5C158] text-[#09090B] shadow-xl border-2 border-white dark:border-[#09090B] flex items-center justify-center transition-transform active:scale-95 cursor-pointer"
          >
            <UserPlus className="w-6 h-6" />
          </button>
        </div>
      )}

      {/* Printable Contacts Statement Modal */}
      {showPrintModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 overflow-y-auto">
          <div className="w-full max-w-2xl rounded-2xl border border-[#E6DFCE] dark:border-[#D4AF37]/30 bg-white text-[#09090B] p-6 space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="no-print flex items-center justify-between gap-3 pb-3 border-b border-zinc-200">
              <h2 className="text-base font-bold font-display">
                معاينة طباعة {tab === 'customers' ? 'كشف العملاء' : 'كشف الموردين'}
              </h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    printElementById('printable-receipt', {
                      title: tab === 'customers' ? 'كشف_العملاء' : 'كشف_الموردين',
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#D4AF37] text-[#09090B] text-xs font-bold cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>طباعة مباشرة</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowPrintModal(false)}
                  className="p-2 rounded-xl border border-zinc-200 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div id="printable-receipt" className="space-y-4 text-sm">
              <div className="flex items-start justify-between border-b-2 border-[#D4AF37] pb-3">
                <div>
                  <h3 className="text-lg font-bold font-display">{resolveStoreName(settings.storeName)}</h3>
                  <p className="text-xs text-zinc-600">
                    {tab === 'customers' ? 'كشف حسابات وذمم العملاء' : 'كشف حسابات ومستحقات الموردين'}
                  </p>
                </div>
                <div className="text-left text-xs text-zinc-600 font-mono-num">
                  <div>{new Date().toLocaleDateString('en-GB')}</div>
                  <div>العملة: {activeCurrency}</div>
                </div>
              </div>

              {tab === 'customers' ? (
                filteredCustomers.length === 0 ? (
                  <p className="text-center py-6 text-zinc-500 text-xs">لا توجد بيانات عملاء للطباعة.</p>
                ) : (
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-zinc-300 bg-zinc-50">
                        <th className="text-right py-2 px-2">العميل</th>
                        <th className="text-right py-2 px-2">الجوال</th>
                        <th className="text-left py-2 px-2">المشتريات</th>
                        <th className="text-left py-2 px-2">الذمة</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-200">
                      {filteredCustomers.map((c) => (
                        <tr key={c.id}>
                          <td className="py-2 px-2 font-bold">{c.name}</td>
                          <td className="py-2 px-2 font-mono-num">{c.phone}</td>
                          <td className="py-2 px-2 text-left font-mono-num">
                            {formatMoney(c.totalSpentBase, activeCurrency, settings.currencies)}
                          </td>
                          <td className="py-2 px-2 text-left font-mono-num font-bold">
                            {formatMoney(c.balanceBase, activeCurrency, settings.currencies)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )
              ) : filteredSuppliers.length === 0 ? (
                <p className="text-center py-6 text-zinc-500 text-xs">لا توجد بيانات موردين للطباعة.</p>
              ) : (
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-zinc-300 bg-zinc-50">
                      <th className="text-right py-2 px-2">المورد</th>
                      <th className="text-right py-2 px-2">الهاتف</th>
                      <th className="text-right py-2 px-2">التخصص</th>
                      <th className="text-left py-2 px-2">المستحق</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200">
                    {filteredSuppliers.map((s) => (
                      <tr key={s.id}>
                        <td className="py-2 px-2 font-bold">{s.companyName}</td>
                        <td className="py-2 px-2 font-mono-num">{s.phone}</td>
                        <td className="py-2 px-2">{s.category}</td>
                        <td className="py-2 px-2 text-left font-mono-num font-bold">
                          {formatMoney(s.balanceBase, activeCurrency, settings.currencies)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Customer Modal */}
      {custModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md rounded-2xl border border-[#E6DFCE] dark:border-[#D4AF37]/30 bg-white dark:bg-[#111115] p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#E6DFCE] dark:border-zinc-800">
              <h2 className="text-base font-bold font-display">
                {editCust ? 'تعديل بيانات العميل' : 'إضافة عميل جديد'}
              </h2>
              <button onClick={() => setCustModal(false)} className="p-1 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={(e) => void handleSaveCustomer(e)} className="space-y-3 text-sm">
              <input
                type="text"
                required
                value={cName}
                onChange={(e) => setCName(e.target.value)}
                placeholder="اسم العميل *"
                className="w-full px-3.5 py-2 rounded-xl border border-[#E6DFCE] dark:border-zinc-700 bg-[#FAF8F4] dark:bg-[#09090B]"
              />
              <input
                type="text"
                required
                value={cPhone}
                onChange={(e) => setCPhone(e.target.value)}
                placeholder="رقم الجوال *"
                className="w-full px-3.5 py-2 rounded-xl border border-[#E6DFCE] dark:border-zinc-700 bg-[#FAF8F4] dark:bg-[#09090B] font-mono-num"
              />
              <input
                type="email"
                value={cEmail}
                onChange={(e) => setCEmail(e.target.value)}
                placeholder="البريد الإلكتروني"
                className="w-full px-3.5 py-2 rounded-xl border border-[#E6DFCE] dark:border-zinc-700 bg-[#FAF8F4] dark:bg-[#09090B]"
              />
              <input
                type="text"
                value={cAddress}
                onChange={(e) => setCAddress(e.target.value)}
                placeholder="العنوان"
                className="w-full px-3.5 py-2 rounded-xl border border-[#E6DFCE] dark:border-zinc-700 bg-[#FAF8F4] dark:bg-[#09090B]"
              />
              <input
                type="text"
                value={cNotes}
                onChange={(e) => setCNotes(e.target.value)}
                placeholder="ملاحظات"
                className="w-full px-3.5 py-2 rounded-xl border border-[#E6DFCE] dark:border-zinc-700 bg-[#FAF8F4] dark:bg-[#09090B]"
              />
              {formError && (
                <div className="p-2.5 rounded-xl border border-red-300 dark:border-red-500/40 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300">
                  {formError}
                </div>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setCustModal(false)} className="px-4 py-2 rounded-xl border border-[#E6DFCE] dark:border-zinc-700 text-xs cursor-pointer">
                  إلغاء
                </button>
                <button type="submit" disabled={saving} className="px-5 py-2 rounded-xl bg-[#D4AF37] text-[#09090B] text-xs font-bold cursor-pointer">
                  {saving ? 'جاري الحفظ...' : 'حفظ'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Supplier Modal */}
      {supModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md rounded-2xl border border-[#E6DFCE] dark:border-[#D4AF37]/30 bg-white dark:bg-[#111115] p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#E6DFCE] dark:border-zinc-800">
              <h2 className="text-base font-bold font-display">
                {editSup ? 'تعديل بيانات المورد' : 'إضافة مورد جديد'}
              </h2>
              <button onClick={() => setSupModal(false)} className="p-1 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={(e) => void handleSaveSupplier(e)} className="space-y-3 text-sm">
              <input
                type="text"
                required
                value={sCompany}
                onChange={(e) => setSCompany(e.target.value)}
                placeholder="اسم الشركة / المورد *"
                className="w-full px-3.5 py-2 rounded-xl border border-[#E6DFCE] dark:border-zinc-700 bg-[#FAF8F4] dark:bg-[#09090B]"
              />
              <input
                type="text"
                value={sContact}
                onChange={(e) => setSContact(e.target.value)}
                placeholder="اسم المسؤول"
                className="w-full px-3.5 py-2 rounded-xl border border-[#E6DFCE] dark:border-zinc-700 bg-[#FAF8F4] dark:bg-[#09090B]"
              />
              <input
                type="text"
                required
                value={sPhone}
                onChange={(e) => setSPhone(e.target.value)}
                placeholder="رقم الهاتف *"
                className="w-full px-3.5 py-2 rounded-xl border border-[#E6DFCE] dark:border-zinc-700 bg-[#FAF8F4] dark:bg-[#09090B] font-mono-num"
              />
              <input
                type="text"
                value={sCategory}
                onChange={(e) => setSCategory(e.target.value)}
                placeholder="التصنيف (أجهزة، شاشات، بطاريات...)"
                className="w-full px-3.5 py-2 rounded-xl border border-[#E6DFCE] dark:border-zinc-700 bg-[#FAF8F4] dark:bg-[#09090B]"
              />
              <input
                type="number"
                step="any"
                value={sBalance}
                onChange={(e) => setSBalance(e.target.value)}
                placeholder={`رصيد مستحق (${settings.baseCurrency})`}
                className="w-full px-3.5 py-2 rounded-xl border border-[#E6DFCE] dark:border-zinc-700 bg-[#FAF8F4] dark:bg-[#09090B] font-mono-num"
              />
              <input
                type="text"
                value={sNotes}
                onChange={(e) => setSNotes(e.target.value)}
                placeholder="ملاحظات"
                className="w-full px-3.5 py-2 rounded-xl border border-[#E6DFCE] dark:border-zinc-700 bg-[#FAF8F4] dark:bg-[#09090B]"
              />
              {formError && (
                <div className="p-2.5 rounded-xl border border-red-300 dark:border-red-500/40 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300">
                  {formError}
                </div>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setSupModal(false)} className="px-4 py-2 rounded-xl border border-[#E6DFCE] dark:border-zinc-700 text-xs cursor-pointer">
                  إلغاء
                </button>
                <button type="submit" disabled={saving} className="px-5 py-2 rounded-xl bg-[#D4AF37] text-[#09090B] text-xs font-bold cursor-pointer">
                  {saving ? 'جاري الحفظ...' : 'حفظ'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Settle Balance Modal */}
      {settlingTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-[#E6DFCE] dark:border-[#D4AF37]/30 bg-white dark:bg-[#111115] p-6 space-y-4">
            <h2 className="text-base font-bold font-display">
              {settlingTarget.type === 'customer' ? 'تحصيل دفعة من عميل' : 'سداد مستحقات مورد'}
            </h2>
            <form onSubmit={(e) => void handleSettle(e)} className="space-y-3 text-sm">
              <div>
                <label className="block text-xs font-semibold mb-1">
                  المبلغ ({settings.baseCurrency})
                </label>
                <input
                  type="number"
                  min="0.01"
                  step="any"
                  required
                  value={settleAmount}
                  onChange={(e) => setSettleAmount(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-[#E6DFCE] dark:border-zinc-700 bg-[#FAF8F4] dark:bg-[#09090B] font-mono-num"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setSettlingTarget(null)} className="px-4 py-2 rounded-xl border border-[#E6DFCE] dark:border-zinc-700 text-xs cursor-pointer">
                  إلغاء
                </button>
                <button type="submit" className="px-5 py-2 rounded-xl bg-[#D4AF37] text-[#09090B] text-xs font-bold cursor-pointer">
                  تأكيد العملية
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
