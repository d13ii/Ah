import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Bell,
  Check,
  ChevronDown,
  ChevronUp,
  Cloud,
  CloudOff,
  CloudUpload,
  Coins,
  FileText,
  Headphones,
  Home,
  LayoutDashboard,
  LayoutGrid,
  LogOut,
  Menu,
  Moon,
  Package,
  Plus,
  QrCode,
  RefreshCw,
  Settings,
  ShoppingCart,
  Sun,
  Trash2,
  User,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { AppLanguage, useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { ROLE_LABELS, UserRole } from '../types/erp';
import { ContactsView } from './ContactsView';
import { DashboardView } from './DashboardView';
import { DrawerFeatureModals, DrawerModalType } from './DrawerFeatureModals';
import { HomeView } from './HomeView';
import { InventoryView } from './InventoryView';
import { POSView } from './POSView';
import { PermissionsAndSettingsView } from './PermissionsAndSettingsView';
import { RepairsView } from './RepairsView';
import { ReportsAndExpensesView } from './ReportsAndExpensesView';
import { TajBrandLogo } from './TajBrandLogo';
import { resolveStoreName } from '../utils/storeBrand';

interface NavItem {
  id: string;
  label: string;
  icon: React.ReactNode;
  visible: boolean;
}

interface SavedSubAccount {
  id: string;
  name: string;
  email: string;
  role: Exclude<UserRole, 'pending'>;
}

const SAVED_ACCOUNTS_STORAGE_KEY = 'taj_saved_accounts_v1';
const ACTIVE_ACCOUNT_STORAGE_KEY = 'taj_active_account_v1';

export const AppShell: React.FC = () => {
  const { profile, effectiveRole, previewRole, setPreviewRole, hasPermission, logout } = useAuth();
  const {
    settings,
    lowStockProducts,
    outOfStockProducts,
    repairs,
    pendingSyncCount,
    isSyncingOffline,
    loadingData,
    autoSaveToast,
  } = useData();
  const { language, setLanguage, t, isRtl } = useLanguage();
  const { theme, toggleTheme } = useTheme();
  const { isOnline, inSync } = useOnlineStatus();

  const [activeTab, setActiveTab] = useState<string>('home');
  const [inventoryMode, setInventoryMode] = useState<'list' | 'form'>('list');
  const [inventoryNavVersion, setInventoryNavVersion] = useState(0);
  const [posAutoScanVersion, setPosAutoScanVersion] = useState(0);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);

  const [switchAccountOpen, setSwitchAccountOpen] = useState(false);
  const [savedAccounts, setSavedAccounts] = useState<SavedSubAccount[]>(() => {
    try {
      const raw = localStorage.getItem(SAVED_ACCOUNTS_STORAGE_KEY);
      const parsed = raw ? (JSON.parse(raw) as unknown) : [];
      return Array.isArray(parsed) ? (parsed as SavedSubAccount[]) : [];
    } catch {
      return [];
    }
  });
  const [activeAccountId, setActiveAccountId] = useState<string>(() => {
    try {
      return localStorage.getItem(ACTIVE_ACCOUNT_STORAGE_KEY) || 'main';
    } catch {
      return 'main';
    }
  });
  const [showAddAccountForm, setShowAddAccountForm] = useState(false);
  const [newAccName, setNewAccName] = useState('');
  const [newAccEmail, setNewAccEmail] = useState('');
  const [newAccRole, setNewAccRole] = useState<Exclude<UserRole, 'pending'>>('cashier');

  const [activeDrawerModal, setActiveDrawerModal] = useState<DrawerModalType>(null);

  const [seenAlertKeys, setSeenAlertKeys] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('taj_seen_alert_keys_v1');
      if (!raw) return [];
      const parsed = JSON.parse(raw) as unknown;
      return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    if (settings.storeName) {
      document.title = settings.storeName;
    }
  }, [settings.storeName]);

  const navItems: NavItem[] = useMemo(
    () => [
      {
        id: 'home',
        label: t.home,
        icon: <Home className="w-4 h-4" />,
        visible: true,
      },
      {
        id: 'pos',
        label: t.pos,
        icon: <ShoppingCart className="w-4 h-4" />,
        visible: hasPermission('pos_create'),
      },
      {
        id: 'inventory',
        label: t.inventory,
        icon: <Package className="w-4 h-4" />,
        visible: hasPermission('inventory_view') || hasPermission('inventory_edit'),
      },
      {
        id: 'repairs',
        label: t.repairs,
        icon: <Wrench className="w-4 h-4" />,
        visible: hasPermission('repairs_view') || hasPermission('repairs_manage'),
      },
      {
        id: 'contacts',
        label: t.contacts,
        icon: <Users className="w-4 h-4" />,
        visible: hasPermission('customers_manage') || hasPermission('suppliers_manage'),
      },
      {
        id: 'reports',
        label: t.reports,
        icon: <BarChart3 className="w-4 h-4" />,
        visible: hasPermission('reports_view') || hasPermission('expenses_manage'),
      },
      {
        id: 'dashboard',
        label: t.dashboard,
        icon: <LayoutDashboard className="w-4 h-4" />,
        visible: true,
      },
      {
        id: 'settings',
        label: t.permissionsSettings,
        icon: <Settings className="w-4 h-4" />,
        visible: hasPermission('users_manage') || hasPermission('settings_manage'),
      },
    ],
    [hasPermission, t]
  );

  const visibleNav = navItems.filter((item) => item.visible);
  const currentTab = visibleNav.some((i) => i.id === activeTab) ? activeTab : 'home';

  const readyRepairs = useMemo(
    () => repairs.filter((r) => r.status === 'ready'),
    [repairs]
  );
  const activeAlertKeys = useMemo(() => {
    const keys: string[] = [];
    outOfStockProducts.forEach((p) => keys.push(`out:${p.id}`));
    lowStockProducts.forEach((p) => keys.push(`low:${p.id}:${p.stock}`));
    readyRepairs.forEach((r) => keys.push(`ready:${r.id}`));
    return keys;
  }, [outOfStockProducts, lowStockProducts, readyRepairs]);

  const alertCount = activeAlertKeys.length;

  useEffect(() => {
    if (loadingData) return;
    const activeSet = new Set(activeAlertKeys);
    setSeenAlertKeys((prev) => {
      const next = prev.filter((k) => activeSet.has(k));
      if (alertsOpen) {
        activeAlertKeys.forEach((k) => {
          if (!next.includes(k)) next.push(k);
        });
      }
      if (next.length === prev.length && next.every((k, i) => k === prev[i])) {
        return prev;
      }
      try {
        localStorage.setItem('taj_seen_alert_keys_v1', JSON.stringify(next));
      } catch {
        // Ignore storage write failure
      }
      return next;
    });
  }, [loadingData, activeAlertKeys, alertsOpen]);

  const unreadAlertCount = useMemo(() => {
    const seenSet = new Set(seenAlertKeys);
    return activeAlertKeys.filter((k) => !seenSet.has(k)).length;
  }, [activeAlertKeys, seenAlertKeys]);

  const handleToggleAlerts = () => {
    setAlertsOpen((prev) => {
      const nextOpen = !prev;
      if (nextOpen && activeAlertKeys.length > 0) {
        setSeenAlertKeys((prevSeen) => {
          const merged = Array.from(new Set([...prevSeen, ...activeAlertKeys]));
          try {
            localStorage.setItem('taj_seen_alert_keys_v1', JSON.stringify(merged));
          } catch {
            // Ignore storage write failure
          }
          return merged;
        });
      }
      return nextOpen;
    });
  };

  const navigateTo = (id: string) => {
    if (id === 'inventory_create') {
      setActiveTab('inventory');
      setInventoryMode('form');
      setInventoryNavVersion((v) => v + 1);
    } else if (id === 'inventory') {
      setActiveTab('inventory');
      setInventoryMode('list');
      setInventoryNavVersion((v) => v + 1);
    } else if (id === 'pos_scan') {
      setActiveTab('pos');
      setPosAutoScanVersion((v) => v + 1);
    } else {
      setActiveTab(id);
    }
    setMobileMenuOpen(false);
    setAlertsOpen(false);
  };

  const activeSubAccount = useMemo(
    () => savedAccounts.find((a) => a.id === activeAccountId) || null,
    [savedAccounts, activeAccountId]
  );

  const mainAccountLabel = profile?.displayName?.trim() || t.mainAccount;
  const currentAccountLabel = activeSubAccount ? activeSubAccount.name : t.mainAccount;

  const selectAccount = (accountId: string) => {
    setActiveAccountId(accountId);
    try {
      localStorage.setItem(ACTIVE_ACCOUNT_STORAGE_KEY, accountId);
    } catch {
      // Ignore storage failure
    }
    if (profile?.role === 'admin') {
      if (accountId === 'main') {
        setPreviewRole(null);
      } else {
        const sub = savedAccounts.find((a) => a.id === accountId);
        if (sub) {
          setPreviewRole(sub.role === 'admin' ? null : sub.role);
        }
      }
    }
    setSwitchAccountOpen(false);
    setShowAddAccountForm(false);
  };

  const handleAddSubAccount = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newAccName.trim();
    if (!cleanName) return;
    const entry: SavedSubAccount = {
      id: `acc_${Date.now()}`,
      name: cleanName,
      email: newAccEmail.trim(),
      role: profile?.role === 'admin' ? newAccRole : effectiveRole === 'pending' ? 'cashier' : effectiveRole,
    };
    const next = [...savedAccounts, entry];
    setSavedAccounts(next);
    try {
      localStorage.setItem(SAVED_ACCOUNTS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage failure
    }
    setNewAccName('');
    setNewAccEmail('');
    setShowAddAccountForm(false);
    setActiveAccountId(entry.id);
    try {
      localStorage.setItem(ACTIVE_ACCOUNT_STORAGE_KEY, entry.id);
    } catch {
      // Ignore storage failure
    }
    if (profile?.role === 'admin') {
      setPreviewRole(entry.role === 'admin' ? null : entry.role);
    }
    setSwitchAccountOpen(false);
  };

  const handleDeleteSubAccount = (id: string) => {
    const next = savedAccounts.filter((a) => a.id !== id);
    setSavedAccounts(next);
    try {
      localStorage.setItem(SAVED_ACCOUNTS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage failure
    }
    if (activeAccountId === id) {
      selectAccount('main');
    }
  };

  const renderDrawerContent = (isMobileDrawer: boolean) => {
    const menuItems = [
      {
        id: 'backup',
        label: t.backupAndRestore,
        icon: <CloudUpload className="w-4 h-4" />,
        onClick: () => {
          setActiveDrawerModal('backup');
          if (isMobileDrawer) setMobileMenuOpen(false);
        },
      },
      {
        id: 'settings',
        label: t.settings,
        icon: <Settings className="w-4 h-4" />,
        onClick: () => navigateTo('settings'),
      },
      {
        id: 'support',
        label: t.contactSupport,
        icon: <Headphones className="w-4 h-4" />,
        onClick: () => {
          setActiveDrawerModal('support');
          if (isMobileDrawer) setMobileMenuOpen(false);
        },
      },
      {
        id: 'terms',
        label: t.termsAndConditions,
        icon: <FileText className="w-4 h-4" />,
        onClick: () => {
          setActiveDrawerModal('terms');
          if (isMobileDrawer) setMobileMenuOpen(false);
        },
      },
    ];

    const languageButtons: { code: AppLanguage; label: string }[] = [
      { code: 'ar', label: 'Arabic' },
      { code: 'ku', label: 'Kurdish' },
      { code: 'en', label: 'English' },
    ];

    return (
      <div className="flex flex-col justify-between h-full gap-5">
        <div className="space-y-4">
          {/* Top Account Header Row matching screenshot (User avatar + Main Account dropdown trigger) */}
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#E6DFCE] dark:border-[#D4AF37]/20">
            <button
              type="button"
              onClick={() => {
                setShowAddAccountForm(false);
                setSwitchAccountOpen(true);
              }}
              className="flex items-center gap-2.5 min-w-0 flex-1 text-right cursor-pointer"
            >
              <span className="w-10 h-10 rounded-full bg-[#FAF3DE] dark:bg-[#1A160B] border border-[#D4AF37]/40 text-[#B8860B] dark:text-[#D4AF37] flex items-center justify-center shrink-0">
                <User className="w-5 h-5" />
              </span>
              <div className="min-w-0">
                <div className="flex items-center gap-1 text-sm font-bold font-display truncate">
                  <span className="truncate">{currentAccountLabel}</span>
                  <ChevronDown className="w-4 h-4 text-[#B8860B] dark:text-[#D4AF37] shrink-0" />
                </div>
                <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                  {activeSubAccount ? ROLE_LABELS[activeSubAccount.role] : `${profile?.displayName} · ${ROLE_LABELS[effectiveRole]}`}
                </div>
              </div>
            </button>

            {isMobileDrawer && (
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="p-1.5 rounded-xl text-zinc-500 hover:text-[#09090B] dark:hover:text-white cursor-pointer"
                  aria-label="إغلاق"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            )}
          </div>

          {/* Main 7 Menu Rows matching screenshot order (No Upgrade Banner) */}
          <nav className="space-y-1">
            {menuItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={item.onClick}
                className="w-full flex items-center gap-3 px-2 py-2.5 rounded-xl hover:bg-[#FAF3DE]/70 dark:hover:bg-[#18181D] transition-colors text-sm font-semibold text-[#09090B] dark:text-white cursor-pointer"
              >
                <span className="w-9 h-9 rounded-xl bg-[#FAF3DE] dark:bg-[#1A160B] border border-[#E6DFCE] dark:border-[#D4AF37]/25 text-[#B8860B] dark:text-[#D4AF37] flex items-center justify-center shrink-0">
                  {item.icon}
                </span>
                <span className="truncate">{item.label}</span>
              </button>
            ))}
          </nav>
        </div>

        {/* Bottom Language Switcher (Arabic / Kurdish / English) */}
        <div className="pt-3 border-t border-[#E6DFCE] dark:border-[#D4AF37]/20 space-y-2.5 rounded-2xl">
          <div className="text-xs font-bold text-zinc-600 dark:text-zinc-300 px-1">
            {t.appLanguage}
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {languageButtons.map((lang) => {
              const isSelected = language === lang.code;
              return (
                <button
                  key={lang.code}
                  type="button"
                  onClick={() => setLanguage(lang.code)}
                  className={`py-2 px-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#D4AF37] text-[#09090B]'
                      : 'bg-[#FAF3DE] dark:bg-[#18181D] text-zinc-700 dark:text-zinc-300 border border-[#E6DFCE] dark:border-zinc-700 hover:border-[#D4AF37]'
                  }`}
                >
                  {lang.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="h-dvh overflow-hidden bg-white dark:bg-[#08080A] text-[#09090B] dark:text-white flex transition-colors">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-72 shrink-0 flex-col border-l border-[#E6DFCE] dark:border-[#D4AF37]/20 bg-white dark:bg-[#0D0D10] p-5 overflow-y-auto">
        {renderDrawerContent(false)}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/70"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-80 max-w-[85vw] bg-white dark:bg-[#0D0D10] border-l border-[#E6DFCE] dark:border-[#D4AF37]/25 p-5 overflow-y-auto">
            {renderDrawerContent(true)}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 h-full flex flex-col overflow-hidden">
        {/* Header */}
        <header className="no-print shrink-0 sticky top-0 z-30 flex items-center justify-between gap-4 px-4 lg:px-8 py-2.5 lg:py-3.5 border-b border-[#E6DFCE] dark:border-[#D4AF37]/20 bg-white/95 dark:bg-[#08080A]/95 backdrop-blur">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-[#E6DFCE] dark:border-zinc-800 cursor-pointer"
              aria-label="القائمة"
            >
              <Menu className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => navigateTo('home')}
              className="flex items-center gap-2 text-sm font-bold font-display min-w-0 hover:text-[#B8860B] dark:hover:text-[#D4AF37] transition-colors cursor-pointer"
            >
              <TajBrandLogo size="sm" className="!w-7 !h-7 hidden sm:inline-flex" />
              <span className="truncate">
                {resolveStoreName(settings.storeName)}
                {currentTab !== 'home' && (
                  <span className="font-sans font-normal text-xs text-zinc-500 dark:text-zinc-400">
                    {' · '}
                    {visibleNav.find((n) => n.id === currentTab)?.label}
                  </span>
                )}
              </span>
            </button>

            {previewRole && (
              <button
                onClick={() => setPreviewRole(null)}
                className="px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-500/40 text-amber-700 dark:text-amber-300 text-xs font-bold whitespace-nowrap cursor-pointer"
              >
                معاينة: {ROLE_LABELS[previewRole]} (إنهاء)
              </button>
            )}
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {/* Real Offline / Auto-Sync Status Button */}
            <button
              type="button"
              onClick={() => setActiveDrawerModal('backup')}
              className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                !isOnline
                  ? 'border-amber-400/50 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                  : isSyncingOffline || pendingSyncCount > 0 || !inSync
                    ? 'border-[#D4AF37]/50 bg-[#D4AF37]/10 text-[#B8860B] dark:text-[#D4AF37]'
                    : 'border-[#E6DFCE] dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:border-[#D4AF37]/50'
              }`}
              title="حالة التخزين المحلي والمزامنة التلقائية مع السحابة"
            >
              {!isOnline ? (
                <>
                  <CloudOff className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden sm:inline">{t.offlineMode}</span>
                  <span className="sm:hidden">بدون نت</span>
                  {pendingSyncCount > 0 && (
                    <span className="font-mono-num">({pendingSyncCount})</span>
                  )}
                </>
              ) : isSyncingOffline || pendingSyncCount > 0 || !inSync ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
                  <span className="hidden sm:inline">{t.syncingNow}</span>
                  {pendingSyncCount > 0 && (
                    <span className="font-mono-num">({pendingSyncCount})</span>
                  )}
                </>
              ) : (
                <>
                  <Cloud className="w-3.5 h-3.5 text-[#B8860B] dark:text-[#D4AF37] shrink-0" />
                  <span className="hidden sm:inline">{t.syncedCloud}</span>
                </>
              )}
            </button>

            {/* Functional Smart Alerts Button */}
            <div className="relative">
              <button
                onClick={handleToggleAlerts}
                className="relative p-2 rounded-lg border border-[#E6DFCE] dark:border-[#D4AF37]/30 bg-[#FAF8F4] dark:bg-[#111115] hover:border-[#D4AF37] cursor-pointer"
                aria-label="الإشعارات الذكية"
              >
                <Bell className="w-4 h-4 text-[#B8860B] dark:text-[#D4AF37]" />
                {unreadAlertCount > 0 && (
                  <span className="absolute -top-1.5 -left-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-bold font-mono-num flex items-center justify-center">
                    {unreadAlertCount}
                  </span>
                )}
              </button>

              {alertsOpen && (
                <div
                  className={`absolute ${isRtl ? 'left-0' : 'right-0'} mt-2 w-80 rounded-2xl border border-[#E6DFCE] dark:border-[#D4AF37]/30 bg-white dark:bg-[#111115] shadow-xl p-4 space-y-3 z-50`}
                >
                  <div className="flex items-center justify-between pb-2 border-b border-[#E6DFCE] dark:border-zinc-800">
                    <span className="text-xs font-bold">الإشعارات الذكية ({alertCount})</span>
                    <button onClick={() => setAlertsOpen(false)} className="text-xs text-zinc-500 cursor-pointer">
                      إغلاق
                    </button>
                  </div>

                  {alertCount === 0 ? (
                    <p className="text-xs text-zinc-500 py-4 text-center">
                      لا توجد تنبيهات انخفاض مخزون أو أجهزة جاهزة للتسليم حالياً.
                    </p>
                  ) : (
                    <div className="space-y-2 max-h-72 overflow-y-auto text-xs">
                      {outOfStockProducts.map((p) => (
                        <button
                          key={p.id}
                          onClick={() => navigateTo('inventory')}
                          className="w-full text-right p-2.5 rounded-xl border border-red-300 dark:border-red-500/30 bg-red-50/70 dark:bg-red-950/20 flex items-start gap-2 cursor-pointer"
                        >
                          <AlertTriangle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                          <div>
                            <div className="font-bold text-red-700 dark:text-red-300">نفذ من المخزون: {p.name}</div>
                            <div className="text-[11px] text-zinc-600 dark:text-zinc-400">الكمية: 0 · اضغط للتوريد</div>
                          </div>
                        </button>
                      ))}
                      {lowStockProducts.map((p) => (
                        <button
                          key={p.id}
                          onClick={() => navigateTo('inventory')}
                          className="w-full text-right p-2.5 rounded-xl border border-amber-300 dark:border-amber-500/30 bg-amber-50/70 dark:bg-amber-950/20 flex items-start gap-2 cursor-pointer"
                        >
                          <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                          <div>
                            <div className="font-bold">مخزون منخفض: {p.name}</div>
                            <div className="text-[11px] text-zinc-600 dark:text-zinc-400 font-mono-num">
                              المتبقي {p.stock} (الحد الأدنى {p.minStock})
                            </div>
                          </div>
                        </button>
                      ))}
                      {readyRepairs.map((r) => (
                        <button
                          key={r.id}
                          onClick={() => navigateTo('repairs')}
                          className="w-full text-right p-2.5 rounded-xl border border-[#D4AF37]/40 bg-[#D4AF37]/10 flex items-start gap-2 cursor-pointer"
                        >
                          <Wrench className="w-4 h-4 text-[#B8860B] dark:text-[#D4AF37] shrink-0 mt-0.5" />
                          <div>
                            <div className="font-bold">جاهز للتسليم: {r.deviceBrand} {r.deviceModel}</div>
                            <div className="text-[11px] text-zinc-600 dark:text-zinc-400">
                              {r.customerName} · {r.ticketNumber}
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Theme Toggle */}
            <button
              onClick={toggleTheme}
              className="p-2 rounded-lg border border-[#E6DFCE] dark:border-[#D4AF37]/30 bg-[#FAF8F4] dark:bg-[#111115] hover:border-[#D4AF37] cursor-pointer"
              title={theme === 'dark' ? 'التبديل للوضع النهاري (أبيض وذهبي)' : 'التبديل للوضع الداكن (أسود وذهبي)'}
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4 text-[#D4AF37]" />
              ) : (
                <Moon className="w-4 h-4 text-[#B8860B]" />
              )}
            </button>
          </div>
        </header>

        {/* Active View */}
        <main className="flex-1 overflow-y-auto">
          <div className="p-4 lg:p-8 max-w-[1440px] w-full mx-auto">
          {currentTab === 'home' && <HomeView onNavigate={navigateTo} />}
          {currentTab === 'dashboard' && <DashboardView onNavigate={navigateTo} />}
          {currentTab === 'pos' && (
            <POSView
              onBack={() => navigateTo('home')}
              autoScanVersion={posAutoScanVersion}
            />
          )}
          {currentTab === 'inventory' && (
            <InventoryView
              onBack={() => navigateTo('home')}
              initialMode={inventoryMode}
              navVersion={inventoryNavVersion}
            />
          )}
          {currentTab === 'repairs' && <RepairsView onBack={() => navigateTo('home')} />}
          {currentTab === 'contacts' && <ContactsView onBack={() => navigateTo('home')} />}
          {currentTab === 'reports' && <ReportsAndExpensesView onBack={() => navigateTo('home')} />}
          {currentTab === 'settings' && <PermissionsAndSettingsView onBack={() => navigateTo('home')} />}
          </div>
        </main>

        {/* Mobile Bottom Tab Bar */}
        <nav
          aria-label="التنقل السريع"
          className="no-print lg:hidden shrink-0 h-14 px-2 border-t border-[#E6DFCE] dark:border-[#D4AF37]/20 bg-[#FAF8F4]/95 dark:bg-[#0D0D10]/95 backdrop-blur-md grid grid-cols-5 items-center relative z-30"
        >
          <button
            type="button"
            onClick={() => navigateTo('home')}
            className={`flex flex-col items-center justify-center gap-0.5 py-1 cursor-pointer ${
              currentTab === 'home'
                ? 'text-[#B8860B] dark:text-[#D4AF37] font-bold'
                : 'text-zinc-500 dark:text-zinc-400'
            }`}
          >
            <Home className="w-5 h-5" />
            <span className="text-[10px] whitespace-nowrap">{t.bottomHome}</span>
          </button>

          {hasPermission('inventory_view') || hasPermission('inventory_edit') ? (
            <button
              type="button"
              onClick={() => navigateTo('inventory')}
              className={`flex flex-col items-center justify-center gap-0.5 py-1 cursor-pointer ${
                currentTab === 'inventory'
                  ? 'text-[#B8860B] dark:text-[#D4AF37] font-bold'
                  : 'text-zinc-500 dark:text-zinc-400'
              }`}
            >
              <LayoutGrid className="w-5 h-5" />
              <span className="text-[10px] whitespace-nowrap">{t.bottomInventory}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => navigateTo('dashboard')}
              className={`flex flex-col items-center justify-center gap-0.5 py-1 cursor-pointer ${
                currentTab === 'dashboard'
                  ? 'text-[#B8860B] dark:text-[#D4AF37] font-bold'
                  : 'text-zinc-500 dark:text-zinc-400'
              }`}
            >
              <LayoutDashboard className="w-5 h-5" />
              <span className="text-[10px] whitespace-nowrap">{t.bottomDashboard}</span>
            </button>
          )}

          <div className="flex items-center justify-center">
            <button
              type="button"
              onClick={() =>
                navigateTo(
                  hasPermission('pos_create')
                    ? 'pos_scan'
                    : hasPermission('repairs_view') || hasPermission('repairs_manage')
                      ? 'repairs'
                      : 'dashboard'
                )
              }
              aria-label="البيع بالباركود"
              className="-mt-5 w-13 h-13 rounded-full bg-[#D4AF37] hover:bg-[#E5C158] text-[#09090B] border-4 border-white dark:border-[#08080A] shadow-lg flex items-center justify-center transition-transform active:scale-95 cursor-pointer"
            >
              <QrCode className="w-6 h-6" />
            </button>
          </div>

          {hasPermission('pos_create') ? (
            <button
              type="button"
              onClick={() => navigateTo('pos')}
              className={`flex flex-col items-center justify-center gap-0.5 py-1 cursor-pointer ${
                currentTab === 'pos'
                  ? 'text-[#B8860B] dark:text-[#D4AF37] font-bold'
                  : 'text-zinc-500 dark:text-zinc-400'
              }`}
            >
              <Coins className="w-5 h-5" />
              <span className="text-[10px] whitespace-nowrap">{t.bottomSales}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => navigateTo('repairs')}
              className={`flex flex-col items-center justify-center gap-0.5 py-1 cursor-pointer ${
                currentTab === 'repairs'
                  ? 'text-[#B8860B] dark:text-[#D4AF37] font-bold'
                  : 'text-zinc-500 dark:text-zinc-400'
              }`}
            >
              <Wrench className="w-5 h-5" />
              <span className="text-[10px] whitespace-nowrap">{t.bottomRepairs}</span>
            </button>
          )}

          {hasPermission('reports_view') || hasPermission('expenses_manage') ? (
            <button
              type="button"
              onClick={() => navigateTo('reports')}
              className={`flex flex-col items-center justify-center gap-0.5 py-1 cursor-pointer ${
                currentTab === 'reports'
                  ? 'text-[#B8860B] dark:text-[#D4AF37] font-bold'
                  : 'text-zinc-500 dark:text-zinc-400'
              }`}
            >
              <BarChart3 className="w-5 h-5" />
              <span className="text-[10px] whitespace-nowrap">{t.bottomReports}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => navigateTo('repairs')}
              className={`flex flex-col items-center justify-center gap-0.5 py-1 cursor-pointer ${
                currentTab === 'repairs'
                  ? 'text-[#B8860B] dark:text-[#D4AF37] font-bold'
                  : 'text-zinc-500 dark:text-zinc-400'
              }`}
            >
              <Wrench className="w-5 h-5" />
              <span className="text-[10px] whitespace-nowrap">{t.bottomRepairs}</span>
            </button>
          )}
        </nav>
      </div>

      {/* Switch Account Bottom Sheet / Modal matching reference screenshot */}
      {switchAccountOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 sm:p-4"
          onClick={() => setSwitchAccountOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-t-3xl sm:rounded-3xl border border-[#E6DFCE] dark:border-[#D4AF37]/30 bg-white dark:bg-[#111115] p-5 space-y-5 max-h-[85dvh] overflow-y-auto shadow-2xl"
          >
            {/* Top Drag Handle */}
            <div className="w-10 h-1 rounded-full bg-zinc-300 dark:bg-zinc-700 mx-auto sm:hidden" />

            {/* Header: Centered Title + Settings Gear Button */}
            <div className="relative flex items-center justify-center">
              <button
                type="button"
                onClick={() => {
                  setSwitchAccountOpen(false);
                  navigateTo('settings');
                }}
                aria-label={t.settings}
                title={t.settings}
                className={`absolute ${isRtl ? 'left-0' : 'right-0'} w-9 h-9 rounded-full bg-[#FAF3DE] dark:bg-[#1A160B] border border-[#D4AF37]/30 text-[#B8860B] dark:text-[#D4AF37] hover:bg-[#D4AF37] hover:text-[#09090B] flex items-center justify-center transition-colors cursor-pointer`}
              >
                <Settings className="w-4 h-4" />
              </button>

              <h2 className="text-base sm:text-lg font-bold font-display">{t.switchAccount}</h2>

              <button
                type="button"
                onClick={() => setSwitchAccountOpen(false)}
                aria-label="إغلاق"
                className={`absolute ${isRtl ? 'right-0' : 'left-0'} p-1.5 text-zinc-400 hover:text-[#09090B] dark:hover:text-white cursor-pointer`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Accounts List */}
            <div className="space-y-2.5">
              {/* Primary Account Row */}
              <button
                type="button"
                onClick={() => selectAccount('main')}
                className="w-full flex items-center justify-between gap-3 p-2.5 rounded-2xl hover:bg-[#FAF8F4] dark:hover:bg-[#18181D] transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-12 h-12 rounded-full bg-[#FAF3DE] dark:bg-[#1A160B] border border-[#D4AF37]/40 text-[#B8860B] dark:text-[#D4AF37] flex items-center justify-center text-lg font-bold shrink-0">
                    {mainAccountLabel.charAt(0).toUpperCase()}
                  </span>
                  <div className="text-right min-w-0">
                    <div className="text-sm font-bold text-[#09090B] dark:text-white truncate">
                      {mainAccountLabel}
                    </div>
                    <div className="text-[11px] font-mono-num text-zinc-500 dark:text-zinc-400 truncate">
                      {profile?.email}
                    </div>
                  </div>
                </div>
                {activeAccountId === 'main' && (
                  <Check className="w-5 h-5 text-[#B8860B] dark:text-[#D4AF37] shrink-0" />
                )}
              </button>

              {/* Added Sub-Accounts */}
              {savedAccounts.map((acc) => {
                const isSelected = activeAccountId === acc.id;
                return (
                  <div
                    key={acc.id}
                    className="flex items-center justify-between gap-2 p-2.5 rounded-2xl hover:bg-[#FAF8F4] dark:hover:bg-[#18181D] transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => selectAccount(acc.id)}
                      className="flex-1 min-w-0 flex items-center gap-3 text-right cursor-pointer"
                    >
                      <span className="w-12 h-12 rounded-full bg-[#FAF3DE] dark:bg-[#1A160B] border border-[#D4AF37]/40 text-[#B8860B] dark:text-[#D4AF37] flex items-center justify-center text-lg font-bold shrink-0">
                        {acc.name.charAt(0).toUpperCase()}
                      </span>
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-[#09090B] dark:text-white truncate">
                          {acc.name}
                        </div>
                        <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                          {ROLE_LABELS[acc.role]}
                          {acc.email ? ` · ${acc.email}` : ''}
                        </div>
                      </div>
                    </button>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleDeleteSubAccount(acc.id)}
                        className="p-1.5 text-zinc-400 hover:text-red-500 cursor-pointer"
                        aria-label="حذف الحساب"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                      {isSelected && (
                        <Check className="w-5 h-5 text-[#B8860B] dark:text-[#D4AF37]" />
                      )}
                    </div>
                  </div>
                );
              })}

              {/* Add New Account Row matching screenshot */}
              <button
                type="button"
                onClick={() => setShowAddAccountForm((v) => !v)}
                className="w-full flex items-center justify-between gap-3 p-2.5 rounded-2xl hover:bg-[#FAF8F4] dark:hover:bg-[#18181D] transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <span className="w-12 h-12 rounded-full bg-[#FAF3DE] dark:bg-[#1A160B] border border-[#D4AF37]/40 text-[#B8860B] dark:text-[#D4AF37] flex items-center justify-center shrink-0">
                    <Plus className="w-6 h-6" />
                  </span>
                  <span className="text-sm font-bold text-[#09090B] dark:text-white">
                    {t.addNewAccount}
                  </span>
                </div>
                {showAddAccountForm && (
                  <ChevronUp className="w-4 h-4 text-[#B8860B] dark:text-[#D4AF37]" />
                )}
              </button>

              {showAddAccountForm && (
                <form
                  onSubmit={handleAddSubAccount}
                  className="p-3.5 rounded-2xl border border-[#D4AF37]/35 bg-[#FAF8F4] dark:bg-[#09090B] space-y-2.5 text-xs"
                >
                  <input
                    type="text"
                    required
                    value={newAccName}
                    onChange={(e) => setNewAccName(e.target.value)}
                    placeholder="اسم الحساب أو الفرع *"
                    className="w-full px-3 py-2 rounded-xl border border-[#E6DFCE] dark:border-zinc-700 bg-white dark:bg-[#111115]"
                  />
                  <input
                    type="email"
                    value={newAccEmail}
                    onChange={(e) => setNewAccEmail(e.target.value)}
                    placeholder="البريد الإلكتروني (اختياري)"
                    className="w-full px-3 py-2 rounded-xl border border-[#E6DFCE] dark:border-zinc-700 bg-white dark:bg-[#111115] font-mono-num"
                  />
                  {profile?.role === 'admin' && (
                    <select
                      value={newAccRole}
                      onChange={(e) =>
                        setNewAccRole(e.target.value as Exclude<UserRole, 'pending'>)
                      }
                      className="w-full px-3 py-2 rounded-xl border border-[#E6DFCE] dark:border-zinc-700 bg-white dark:bg-[#111115] font-semibold"
                    >
                      {(['admin', 'manager', 'cashier', 'technician', 'accountant'] as const).map(
                        (r) => (
                          <option key={r} value={r}>
                            {ROLE_LABELS[r]}
                          </option>
                        )
                      )}
                    </select>
                  )}
                  <div className="flex justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setShowAddAccountForm(false)}
                      className="px-3.5 py-2 rounded-xl border border-[#E6DFCE] dark:border-zinc-700 cursor-pointer"
                    >
                      إلغاء
                    </button>
                    <button
                      type="submit"
                      className="px-4 py-2 rounded-xl bg-[#D4AF37] text-[#09090B] font-bold cursor-pointer"
                    >
                      حفظ وتبديل
                    </button>
                  </div>
                </form>
              )}
            </div>

            {/* Footer Logout Button */}
            <div className="pt-3 border-t border-[#E6DFCE] dark:border-zinc-800">
              <button
                type="button"
                onClick={() => void logout()}
                className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl border border-red-300 dark:border-red-500/30 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 text-xs font-bold cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>{t.logout}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {autoSaveToast && (
        <div
          role="status"
          aria-live="polite"
          className="no-print fixed bottom-18 lg:bottom-5 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-xl border border-[#D4AF37]/50 bg-[#09090B] dark:bg-[#18181D] text-[#D4AF37] text-xs font-bold shadow-xl flex items-center gap-2 pointer-events-none whitespace-nowrap"
        >
          <Check className="w-4 h-4 shrink-0" />
          <span>{autoSaveToast}</span>
        </div>
      )}

      <DrawerFeatureModals
        activeModal={activeDrawerModal}
        onClose={() => setActiveDrawerModal(null)}
      />
    </div>
  );
};
