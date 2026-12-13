import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Eye,
  Save,
  Shield,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { resolveStoreName } from '../utils/storeBrand';
import {
  AppUser,
  CurrencyConfig,
  PERMISSION_LABELS,
  PermissionKey,
  PermissionsMap,
  ROLE_LABELS,
  UserRole,
  getPresetPermissions,
  parseArabicNumber,
} from '../types/erp';
import { BackToHomeButton } from './BackToHomeButton';

interface PermissionsAndSettingsViewProps {
  onBack: () => void;
}

export const PermissionsAndSettingsView: React.FC<PermissionsAndSettingsViewProps> = ({
  onBack,
}) => {
  const { profile, hasPermission, previewRole, setPreviewRole } = useAuth();
  const {
    settings,
    activeCurrency,
    setActiveCurrency,
    staffUsers,
    staffInvites,
    saveSettings,
    updateUserAccess,
    saveStaffInvite,
    deleteStaffInvite,
    clearAllData,
  } = useData();

  const canUsers = hasPermission('users_manage');
  const canSettings = hasPermission('settings_manage');

  const [tab, setTab] = useState<'users' | 'settings'>(canUsers ? 'users' : 'settings');

  // Edit user modal
  const [editingUser, setEditingUser] = useState<AppUser | null>(null);
  const [editRole, setEditRole] = useState<UserRole>('cashier');
  const [editActive, setEditActive] = useState(true);
  const [editPerms, setEditPerms] = useState<PermissionsMap>(getPresetPermissions('cashier'));

  // Invite Modal
  const [showInvite, setShowInvite] = useState(false);
  const [invEmail, setInvEmail] = useState('');
  const [invName, setInvName] = useState('');
  const [invRole, setInvRole] = useState<Exclude<UserRole, 'pending'>>('cashier');
  const [invPerms, setInvPerms] = useState<PermissionsMap>(getPresetPermissions('cashier'));

  // Settings form
  const [storeName, setStoreName] = useState(settings.storeName);
  const [storePhone, setStorePhone] = useState(settings.storePhone);
  const [storeAddress, setStoreAddress] = useState(settings.storeAddress);
  const [baseCurrency, setBaseCurrency] = useState(settings.baseCurrency);
  const [currencies, setCurrencies] = useState<CurrencyConfig[]>(settings.currencies);
  const [invoiceFooter, setInvoiceFooter] = useState(settings.invoiceFooter);
  const [repairTerms, setRepairTerms] = useState(settings.repairTerms);
  const [savedNotice, setSavedNotice] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsError, setSettingsError] = useState<string | null>(null);
  const [confirmClearData, setConfirmClearData] = useState(false);
  const [clearingData, setClearingData] = useState(false);
  const [clearedNotice, setClearedNotice] = useState(false);

  useEffect(() => {
    setStoreName(settings.storeName);
    setStorePhone(settings.storePhone);
    setStoreAddress(settings.storeAddress);
    setBaseCurrency('IQD');
    setCurrencies(settings.currencies);
    setInvoiceFooter(settings.invoiceFooter);
    setRepairTerms(settings.repairTerms);
  }, [settings]);

  const openEditUser = (u: AppUser) => {
    setEditingUser(u);
    setEditRole(u.role);
    setEditActive(u.isActive);
    setEditPerms({ ...u.permissions });
  };

  const handleRolePresetChange = (r: UserRole) => {
    setEditRole(r);
    setEditPerms(getPresetPermissions(r));
    setEditActive(r !== 'pending');
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    await updateUserAccess(editingUser.uid, editRole, editActive, editPerms);
    setEditingUser(null);
  };

  const handleSaveInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!invEmail.trim()) return;
    await saveStaffInvite(invEmail, invName, invRole, invPerms);
    setShowInvite(false);
    setInvEmail('');
    setInvName('');
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingSettings) return;
    setSavingSettings(true);
    setSettingsError(null);
    setSavedNotice(false);
    try {
      const cleanName = resolveStoreName(storeName);
      const prevName = (settings.storeName || '').trim();
      let nextFooter = invoiceFooter.trim();
      if (prevName && nextFooter.includes(prevName)) {
        nextFooter = nextFooter.split(prevName).join(cleanName);
      }
      if (nextFooter.includes('تاج موبايل')) {
        nextFooter = nextFooter.split('تاج موبايل').join(cleanName);
      }
      await saveSettings({
        storeName: cleanName,
        storePhone,
        storeAddress,
        taxNumber: '',
        taxRate: 0,
        baseCurrency: 'IQD',
        currencies,
        invoiceFooter: nextFooter,
        repairTerms,
      });
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2500);
    } catch (err) {
      setSettingsError(err instanceof Error ? err.message : 'تعذر حفظ الإعدادات');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleClearAllData = async () => {
    if (clearingData) return;
    setClearingData(true);
    setSettingsError(null);
    try {
      await clearAllData();
      setConfirmClearData(false);
      setClearedNotice(true);
      setTimeout(() => setClearedNotice(false), 3000);
    } catch (err) {
      setSettingsError(err instanceof Error ? err.message : 'تعذر تصفير البيانات');
    } finally {
      setClearingData(false);
    }
  };

  const updateCurrencyRow = (idx: number, field: keyof CurrencyConfig, value: string) => {
    setCurrencies((prev) =>
      prev.map((c, i) =>
        i === idx
          ? {
              ...c,
              [field]:
                field === 'rateToBase'
                  ? c.code === 'IQD'
                    ? 1
                    : Math.max(1, parseArabicNumber(value) || 1500)
                  : value,
            }
          : c
      )
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <BackToHomeButton onBack={onBack} />

        <div className="flex items-center gap-1 p-1 rounded-xl border border-[#E6DFCE] dark:border-[#D4AF37]/20 bg-[#FAF8F4] dark:bg-[#111115]">
          {canUsers && (
            <button
              onClick={() => setTab('users')}
              className={`px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                tab === 'users' ? 'bg-[#D4AF37] text-[#09090B]' : 'text-zinc-700 dark:text-zinc-300'
              }`}
            >
              المستخدمين والصلاحيات
            </button>
          )}
          {canSettings && (
            <button
              onClick={() => setTab('settings')}
              className={`px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                tab === 'settings' ? 'bg-[#D4AF37] text-[#09090B]' : 'text-zinc-700 dark:text-zinc-300'
              }`}
            >
              إعدادات المتجر والعملات
            </button>
          )}
        </div>
      </div>

      {tab === 'users' && canUsers ? (
        <div className="space-y-6">
          {/* Admin Role Preview Bar */}
          {profile?.role === 'admin' && (
            <div className="p-4 rounded-2xl border border-[#D4AF37]/30 bg-[#FAF8F4] dark:bg-[#111115] flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs font-semibold">
                <Eye className="w-4 h-4 text-[#B8860B] dark:text-[#D4AF37]" />
                <span>معاينة واجهة النظام بصلاحيات دور معين:</span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {(['admin', 'manager', 'cashier', 'technician', 'accountant'] as const).map((r) => {
                  const active = (previewRole || 'admin') === r;
                  return (
                    <button
                      key={r}
                      onClick={() => setPreviewRole(r === 'admin' ? null : r)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                        active
                          ? 'bg-[#D4AF37] text-[#09090B]'
                          : 'border border-[#E6DFCE] dark:border-zinc-700 text-zinc-700 dark:text-zinc-300'
                      }`}
                    >
                      {ROLE_LABELS[r]}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Active Staff Table */}
          <div className="border border-[#E6DFCE] dark:border-[#D4AF37]/20 bg-white dark:bg-[#111115] rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold font-display">المستخدمون المسجلون</h2>
              <button
                onClick={() => {
                  setInvRole('cashier');
                  setInvPerms(getPresetPermissions('cashier'));
                  setShowInvite(true);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#D4AF37] hover:bg-[#E5C158] text-[#09090B] text-xs font-bold cursor-pointer"
              >
                <UserPlus className="w-4 h-4" />
                <span>تفويض موظف بالبريد</span>
              </button>
            </div>

            <div className="w-full">
              {/* Mobile & Tablet Full-Info List (Zero Horizontal Scroll) */}
              <div className="lg:hidden divide-y divide-[#E6DFCE]/60 dark:divide-zinc-800">
                {staffUsers.map((u) => {
                  const enabledCount = Object.values(u.permissions || {}).filter(Boolean).length;
                  const isBoot = u.email === 'ma1989072@gmail.com';
                  return (
                    <div key={u.uid} className="py-3.5 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-sm font-bold">{u.displayName}</div>
                          <div className="text-xs font-mono-num text-zinc-600 dark:text-zinc-400 break-all">
                            {u.email}
                          </div>
                        </div>
                        <span className="text-xs font-semibold shrink-0">
                          {u.isActive ? (
                            <span className="text-emerald-600 dark:text-emerald-400">نشط</span>
                          ) : (
                            <span className="text-amber-600 dark:text-amber-400">بانتظار التفعيل</span>
                          )}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-[#B8860B] dark:text-[#D4AF37]">
                            {ROLE_LABELS[u.role]}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-num text-zinc-600 dark:text-zinc-300">
                            الصلاحيات: {enabledCount} / 14
                          </span>
                        </div>

                        {!isBoot && (
                          <button
                            onClick={() => openEditUser(u)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#D4AF37]/40 text-xs font-semibold hover:bg-[#D4AF37]/10 cursor-pointer whitespace-nowrap"
                          >
                            <Shield className="w-3.5 h-3.5" />
                            <span>إدارة الصلاحيات</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Full-Width Table (No Horizontal Overflow) */}
              <table className="hidden lg:table w-full text-sm">
                <thead>
                  <tr className="border-b border-[#E6DFCE] dark:border-zinc-800 text-xs text-zinc-500">
                    <th className="text-right py-3 px-2.5">الموظف</th>
                    <th className="text-right py-3 px-2.5">البريد</th>
                    <th className="text-right py-3 px-2.5">الدور</th>
                    <th className="text-center py-3 px-2.5">الحالة</th>
                    <th className="text-center py-3 px-2.5">الصلاحيات المفعلة</th>
                    <th className="text-left py-3 px-2.5">تخصيص</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6DFCE]/60 dark:divide-zinc-800">
                  {staffUsers.map((u) => {
                    const enabledCount = Object.values(u.permissions || {}).filter(Boolean).length;
                    const isBoot = u.email === 'ma1989072@gmail.com';
                    return (
                      <tr key={u.uid}>
                        <td className="py-3 px-2.5 font-bold">{u.displayName}</td>
                        <td className="py-3 px-2.5 font-mono-num text-xs break-all">{u.email}</td>
                        <td className="py-3 px-2.5 text-xs font-semibold text-[#B8860B] dark:text-[#D4AF37]">
                          {ROLE_LABELS[u.role]}
                        </td>
                        <td className="py-3 px-2.5 text-center text-xs font-semibold whitespace-nowrap">
                          {u.isActive ? (
                            <span className="text-emerald-600 dark:text-emerald-400">نشط</span>
                          ) : (
                            <span className="text-amber-600 dark:text-amber-400">بانتظار التفعيل</span>
                          )}
                        </td>
                        <td className="py-3 px-2.5 text-center font-mono-num text-xs whitespace-nowrap">
                          {enabledCount} / 14
                        </td>
                        <td className="py-3 px-2.5 text-left whitespace-nowrap">
                          {!isBoot && (
                            <button
                              onClick={() => openEditUser(u)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#D4AF37]/40 text-xs font-semibold hover:bg-[#D4AF37]/10 cursor-pointer"
                            >
                              <Shield className="w-3.5 h-3.5" />
                              <span>إدارة الصلاحيات</span>
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Pending Staff Invites */}
          {staffInvites.length > 0 && (
            <div className="border border-[#E6DFCE] dark:border-[#D4AF37]/20 bg-white dark:bg-[#111115] rounded-2xl p-5 space-y-3">
              <h2 className="text-base font-bold font-display">دعوات الموظفين المسبقة</h2>
              <div className="divide-y divide-[#E6DFCE]/60 dark:divide-zinc-800 text-sm">
                {staffInvites.map((inv) => (
                  <div key={inv.id} className="py-2.5 flex items-center justify-between">
                    <div>
                      <span className="font-bold">{inv.displayName}</span> ·{' '}
                      <span className="font-mono-num text-xs text-zinc-500">{inv.email}</span> ·{' '}
                      <span className="text-xs text-[#B8860B] dark:text-[#D4AF37]">{ROLE_LABELS[inv.role]}</span>
                    </div>
                    <button
                      onClick={() => void deleteStaffInvite(inv.id)}
                      className="p-1.5 text-red-500 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        /* Store & Multi-Currency Settings */
        <form
          onSubmit={(e) => void handleSaveSettings(e)}
          className="border border-[#E6DFCE] dark:border-[#D4AF37]/20 bg-white dark:bg-[#111115] rounded-2xl p-6 space-y-6"
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
            <div>
              <label className="block text-xs font-semibold mb-1">اسم المتجر</label>
              <input
                type="text"
                required
                value={storeName}
                onChange={(e) => setStoreName(e.target.value)}
                placeholder="أدخل اسم المحل..."
                className="w-full px-3.5 py-2 rounded-xl border border-[#E6DFCE] dark:border-zinc-700 bg-[#FAF8F4] dark:bg-[#09090B]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">رقم الهاتف</label>
              <input
                type="text"
                value={storePhone}
                onChange={(e) => setStorePhone(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl border border-[#E6DFCE] dark:border-zinc-700 bg-[#FAF8F4] dark:bg-[#09090B] font-mono-num"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold mb-1">العنوان</label>
              <input
                type="text"
                value={storeAddress}
                onChange={(e) => setStoreAddress(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl border border-[#E6DFCE] dark:border-zinc-700 bg-[#FAF8F4] dark:bg-[#09090B]"
              />
            </div>
          </div>

          {/* Multi-Currency Table (IQD & USD Only) */}
          <div className="space-y-3 pt-4 border-t border-[#E6DFCE] dark:border-zinc-800">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold">إعداد العملات وأسعار الصرف</h3>
                <p className="text-xs text-zinc-500">
                  العملة الأساسية للتقارير هي {baseCurrency} (سعر صرف الدولار يساوي قيمته بالدينار العراقي)
                </p>
              </div>
              <div className="flex items-center gap-2">
                <label className="text-xs font-semibold text-zinc-600 dark:text-zinc-300">
                  العملة النشطة للعرض:
                </label>
                <select
                  value={activeCurrency}
                  onChange={(e) => setActiveCurrency(e.target.value)}
                  className="px-3 py-1.5 rounded-xl border border-[#E6DFCE] dark:border-[#D4AF37]/30 bg-[#FAF8F4] dark:bg-[#09090B] text-xs font-bold font-mono-num cursor-pointer"
                >
                  {currencies.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.nameAr} ({c.code})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-2">
              {currencies.map((curr, idx) => (
                <div key={curr.code} className="grid grid-cols-12 gap-2 items-center text-xs">
                  <input
                    type="text"
                    readOnly
                    value={curr.code}
                    className="col-span-3 sm:col-span-2 px-3 py-2 rounded-lg border border-[#E6DFCE] dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-900 font-mono-num font-bold text-center"
                  />
                  <input
                    type="text"
                    value={curr.nameAr}
                    onChange={(e) => updateCurrencyRow(idx, 'nameAr', e.target.value)}
                    placeholder="الاسم بالعربية"
                    className="col-span-4 px-3 py-2 rounded-lg border border-[#E6DFCE] dark:border-zinc-700 bg-[#FAF8F4] dark:bg-[#09090B]"
                  />
                  <input
                    type="text"
                    value={curr.symbol}
                    onChange={(e) => updateCurrencyRow(idx, 'symbol', e.target.value)}
                    placeholder="العلامة"
                    className="col-span-2 px-3 py-2 rounded-lg border border-[#E6DFCE] dark:border-zinc-700 bg-[#FAF8F4] dark:bg-[#09090B] text-center"
                  />
                  <input
                    type="number"
                    min="1"
                    step="any"
                    disabled={curr.code === 'IQD'}
                    value={curr.rateToBase}
                    onChange={(e) => updateCurrencyRow(idx, 'rateToBase', e.target.value)}
                    placeholder="سعر الصرف"
                    className="col-span-3 sm:col-span-4 px-3 py-2 rounded-lg border border-[#E6DFCE] dark:border-zinc-700 bg-[#FAF8F4] dark:bg-[#09090B] font-mono-num disabled:opacity-60"
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm pt-4 border-t border-[#E6DFCE] dark:border-zinc-800">
            <div>
              <label className="block text-xs font-semibold mb-1">تذييل فاتورة المبيعات</label>
              <textarea
                rows={2}
                value={invoiceFooter}
                onChange={(e) => setInvoiceFooter(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl border border-[#E6DFCE] dark:border-zinc-700 bg-[#FAF8F4] dark:bg-[#09090B]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">شروط إيصال الصيانة</label>
              <textarea
                rows={2}
                value={repairTerms}
                onChange={(e) => setRepairTerms(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl border border-[#E6DFCE] dark:border-zinc-700 bg-[#FAF8F4] dark:bg-[#09090B]"
              />
            </div>
          </div>

          {settingsError && (
            <div className="p-3 rounded-xl border border-red-300 dark:border-red-500/40 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300">
              {settingsError}
            </div>
          )}

          <div className="flex items-center justify-between pt-2">
            {savedNotice ? (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                <Check className="w-4 h-4" />
                <span>تم حفظ الإعدادات بنجاح</span>
              </span>
            ) : (
              <span />
            )}
            <button
              type="submit"
              disabled={savingSettings}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#D4AF37] hover:bg-[#E5C158] text-[#09090B] text-xs font-bold disabled:opacity-60 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>{savingSettings ? 'جاري الحفظ...' : 'حفظ الإعدادات'}</span>
            </button>
          </div>

          {/* Admin Reset / Zero Demo Data Section */}
          {profile?.role === 'admin' && (
            <div className="pt-5 border-t border-[#E6DFCE] dark:border-zinc-800 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs font-bold text-red-600 dark:text-red-400">
                  تصفير البيانات التجريبية والتشغيلية
                </div>
                <p className="text-[11px] text-zinc-500">
                  حذف كافة المنتجات والفواتير وتذاكر الصيانة والعملاء والموردين والمصروفات والبدء من الصفر.
                </p>
              </div>

              {clearedNotice ? (
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                  <Check className="w-4 h-4" />
                  <span>تم تصفير جميع البيانات بنجاح</span>
                </span>
              ) : confirmClearData ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmClearData(false)}
                    className="px-3 py-2 rounded-xl border border-[#E6DFCE] dark:border-zinc-700 text-xs font-semibold cursor-pointer"
                  >
                    إلغاء
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleClearAllData()}
                    disabled={clearingData}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold cursor-pointer"
                  >
                    <AlertTriangle className="w-3.5 h-3.5" />
                    <span>{clearingData ? 'جاري التصفير...' : 'تأكيد التصفير النهائي'}</span>
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmClearData(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-red-300 dark:border-red-500/40 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 text-xs font-bold cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>تصفير جميع البيانات</span>
                </button>
              )}
            </div>
          )}
        </form>
      )}

      {/* Edit User Permissions Modal */}
      {editingUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 overflow-y-auto">
          <div className="w-full max-w-2xl rounded-2xl border border-[#E6DFCE] dark:border-[#D4AF37]/30 bg-white dark:bg-[#111115] p-6 space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-[#E6DFCE] dark:border-zinc-800">
              <div>
                <h2 className="text-base font-bold font-display">تخصيص صلاحيات: {editingUser.displayName}</h2>
                <p className="text-xs text-zinc-500 font-mono-num">{editingUser.email}</p>
              </div>
              <button onClick={() => setEditingUser(null)} className="p-1 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSaveUser(e)} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                <div>
                  <label className="block text-xs font-semibold mb-1">القالب الوظيفي (الدور)</label>
                  <select
                    value={editRole}
                    onChange={(e) => handleRolePresetChange(e.target.value as UserRole)}
                    className="w-full px-3.5 py-2 rounded-xl border border-[#E6DFCE] dark:border-zinc-700 bg-[#FAF8F4] dark:bg-[#09090B]"
                  >
                    {(Object.keys(ROLE_LABELS) as UserRole[]).map((r) => (
                      <option key={r} value={r}>
                        {ROLE_LABELS[r]}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-end pb-2">
                  <label className="inline-flex items-center gap-2 text-sm font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editActive}
                      onChange={(e) => setEditActive(e.target.checked)}
                      className="accent-[#D4AF37] w-4 h-4"
                    />
                    <span>تفعيل الحساب والسماح بالدخول</span>
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
                {(Object.keys(PERMISSION_LABELS) as PermissionKey[]).map((key) => (
                  <label
                    key={key}
                    className="flex items-center justify-between p-3 rounded-xl border border-[#E6DFCE] dark:border-zinc-800 bg-[#FAF8F4] dark:bg-[#09090B] text-xs cursor-pointer"
                  >
                    <div>
                      <div className="font-bold">{PERMISSION_LABELS[key].title}</div>
                      <div className="text-[11px] text-zinc-500">{PERMISSION_LABELS[key].group}</div>
                    </div>
                    <input
                      type="checkbox"
                      checked={editPerms[key]}
                      onChange={(e) =>
                        setEditPerms((prev) => ({ ...prev, [key]: e.target.checked }))
                      }
                      className="accent-[#D4AF37] w-4 h-4"
                    />
                  </label>
                ))}
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-[#E6DFCE] dark:border-zinc-800">
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  className="px-4 py-2 rounded-xl border border-[#E6DFCE] dark:border-zinc-700 text-xs cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-[#D4AF37] text-[#09090B] text-xs font-bold cursor-pointer"
                >
                  حفظ الصلاحيات
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Invite Staff Modal */}
      {showInvite && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 overflow-y-auto">
          <div className="w-full max-w-2xl rounded-2xl border border-[#E6DFCE] dark:border-[#D4AF37]/30 bg-white dark:bg-[#111115] p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-[#E6DFCE] dark:border-zinc-800">
              <h2 className="text-base font-bold font-display">تفويض موظف جديد بالبريد الإلكتروني</h2>
              <button onClick={() => setShowInvite(false)} className="p-1 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSaveInvite(e)} className="space-y-4 text-sm">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="email"
                  required
                  value={invEmail}
                  onChange={(e) => setInvEmail(e.target.value)}
                  placeholder="البريد الإلكتروني (Google) *"
                  className="px-3.5 py-2 rounded-xl border border-[#E6DFCE] dark:border-zinc-700 bg-[#FAF8F4] dark:bg-[#09090B]"
                />
                <input
                  type="text"
                  required
                  value={invName}
                  onChange={(e) => setInvName(e.target.value)}
                  placeholder="اسم الموظف *"
                  className="px-3.5 py-2 rounded-xl border border-[#E6DFCE] dark:border-zinc-700 bg-[#FAF8F4] dark:bg-[#09090B]"
                />
                <select
                  value={invRole}
                  onChange={(e) => {
                    const r = e.target.value as Exclude<UserRole, 'pending'>;
                    setInvRole(r);
                    setInvPerms(getPresetPermissions(r));
                  }}
                  className="px-3.5 py-2 rounded-xl border border-[#E6DFCE] dark:border-zinc-700 bg-[#FAF8F4] dark:bg-[#09090B]"
                >
                  {(['manager', 'cashier', 'technician', 'accountant', 'admin'] as const).map((r) => (
                    <option key={r} value={r}>
                      {ROLE_LABELS[r]}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {(Object.keys(PERMISSION_LABELS) as PermissionKey[]).map((key) => (
                  <label
                    key={key}
                    className="flex items-center justify-between p-2.5 rounded-xl border border-[#E6DFCE] dark:border-zinc-800 bg-[#FAF8F4] dark:bg-[#09090B] text-xs cursor-pointer"
                  >
                    <span>{PERMISSION_LABELS[key].title}</span>
                    <input
                      type="checkbox"
                      checked={invPerms[key]}
                      onChange={(e) =>
                        setInvPerms((prev) => ({ ...prev, [key]: e.target.checked }))
                      }
                      className="accent-[#D4AF37]"
                    />
                  </label>
                ))}
              </div>

              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowInvite(false)} className="px-4 py-2 rounded-xl border border-[#E6DFCE] dark:border-zinc-700 text-xs cursor-pointer">
                  إلغاء
                </button>
                <button type="submit" className="px-5 py-2 rounded-xl bg-[#D4AF37] text-[#09090B] text-xs font-bold cursor-pointer">
                  حفظ التفويض
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
