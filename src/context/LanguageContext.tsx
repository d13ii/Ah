import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';

export type AppLanguage = 'ar' | 'ku' | 'en';

interface TranslationBundle {
  mainAccount: string;
  switchAccount: string;
  addNewAccount: string;
  backupAndRestore: string;
  appLanguage: string;
  settings: string;
  contactSupport: string;
  termsAndConditions: string;
  logout: string;
  quickNav: string;
  home: string;
  pos: string;
  inventory: string;
  addProduct: string;
  repairs: string;
  contacts: string;
  reports: string;
  dashboard: string;
  permissionsSettings: string;
  bottomHome: string;
  bottomInventory: string;
  bottomSales: string;
  bottomReports: string;
  bottomDashboard: string;
  bottomRepairs: string;
  cashProfit30d: string;
  cashSales30d: string;
  last30Days: string;
  invoicesCount: string;
  syncedCloud: string;
  offlineMode: string;
  syncingNow: string;
  introSubtitle: string;
  skipIntro: string;
}

const TRANSLATIONS: Record<AppLanguage, TranslationBundle> = {
  ar: {
    mainAccount: 'الحساب الرئيسي',
    switchAccount: 'تبديل الحساب',
    addNewAccount: 'إضافة حساب جديد',
    backupAndRestore: 'النسخ الاحتياطي والاستعادة',
    appLanguage: 'لغة التطبيق',
    settings: 'الإعدادات',
    contactSupport: 'تواصل فريق الدعم',
    termsAndConditions: 'الشروط والأحكام',
    logout: 'تسجيل الخروج',
    quickNav: 'أقسام النظام',
    home: 'الصفحة الرئيسية',
    pos: 'المبيعات والفواتير',
    inventory: 'المخزن والأصناف',
    addProduct: 'إضافة منتج',
    repairs: 'صيانة الأجهزة',
    contacts: 'العملاء والموردين',
    reports: 'الأرباح والمصروفات',
    dashboard: 'لوحة التحكم',
    permissionsSettings: 'الصلاحيات والإعدادات',
    bottomHome: 'الرئيسية',
    bottomInventory: 'المخزن',
    bottomSales: 'المبيعات',
    bottomReports: 'التقارير',
    bottomDashboard: 'التحكم',
    bottomRepairs: 'الصيانة',
    cashProfit30d: 'إجمالي الربح من المبيعات النقدية',
    cashSales30d: 'إجمالي المبيعات النقدية',
    last30Days: 'آخر 30 يوماً',
    invoicesCount: 'الفواتير',
    syncedCloud: 'متزامن سحابياً',
    offlineMode: 'وضع عدم الاتصال',
    syncingNow: 'جاري المزامنة',
    introSubtitle: 'إدارة المبيعات · مراكز الصيانة · المخزون',
    skipIntro: 'تخطي المقدمة',
  },
  ku: {
    mainAccount: 'هەژماری سەرەکی',
    switchAccount: 'گۆڕینی هەژمار',
    addNewAccount: 'زیادکردنی هەژماری نوێ',
    backupAndRestore: 'پاشەکەوت و گەڕاندنەوە',
    appLanguage: 'زمانی ئەپ',
    settings: 'ڕێکخستنەکان',
    contactSupport: 'پەیوەندی بە تیمی پشتگیری',
    termsAndConditions: 'مەرج و ڕێساکان',
    logout: 'چوونە دەرەوە',
    quickNav: 'بەشەکانی سیستەم',
    home: 'سەرەکی',
    pos: 'فرۆشتن و پسوولەکان',
    inventory: 'کۆگا و کاڵاکان',
    addProduct: 'زیادکردنی کاڵا',
    repairs: 'چاککردنەوەی ئامێر',
    contacts: 'کڕیار و دابینکەر',
    reports: 'قازانج و خەرجی',
    dashboard: 'داشبۆرد',
    permissionsSettings: 'دەسەڵات و ڕێکخستن',
    bottomHome: 'سەرەکی',
    bottomInventory: 'کۆگا',
    bottomSales: 'فرۆشتن',
    bottomReports: 'ڕاپۆرت',
    bottomDashboard: 'داشبۆرد',
    bottomRepairs: 'چاککردن',
    cashProfit30d: 'کۆی قازانجی فرۆشتنی نەقدی',
    cashSales30d: 'کۆی فرۆشتنی نەقدی',
    last30Days: '٣٠ ڕۆژی ڕابردوو',
    invoicesCount: 'پسوولەکان',
    syncedCloud: 'هاوکاتکراو لە هەور',
    offlineMode: 'دۆخی بێ ئینتەرنێت',
    syncingNow: 'لە هاوکاتکردندایە',
    introSubtitle: 'بەڕێوەبردنی فرۆشتن · چاککردنەوە · کۆگا',
    skipIntro: 'تێپەڕاندن',
  },
  en: {
    mainAccount: 'Main Account',
    switchAccount: 'Switch Account',
    addNewAccount: 'Add New Account',
    backupAndRestore: 'Backup & Restore',
    appLanguage: 'App Language',
    settings: 'Settings',
    contactSupport: 'Contact Support Team',
    termsAndConditions: 'Terms & Conditions',
    logout: 'Sign Out',
    quickNav: 'System Sections',
    home: 'Home',
    pos: 'Sales & POS',
    inventory: 'Inventory',
    addProduct: 'Add Product',
    repairs: 'Repairs',
    contacts: 'Customers & Suppliers',
    reports: 'Reports & Expenses',
    dashboard: 'Dashboard',
    permissionsSettings: 'Permissions & Settings',
    bottomHome: 'Home',
    bottomInventory: 'Stock',
    bottomSales: 'Sales',
    bottomReports: 'Reports',
    bottomDashboard: 'Dashboard',
    bottomRepairs: 'Repairs',
    cashProfit30d: 'Total Cash Sales Profit',
    cashSales30d: 'Total Cash Sales',
    last30Days: 'Last 30 Days',
    invoicesCount: 'Invoices',
    syncedCloud: 'Cloud Synced',
    offlineMode: 'Offline Mode',
    syncingNow: 'Syncing',
    introSubtitle: 'Mobile Sales · Repairs · Inventory ERP',
    skipIntro: 'Skip Intro',
  },
};

interface LanguageContextValue {
  language: AppLanguage;
  setLanguage: (lang: AppLanguage) => void;
  t: TranslationBundle;
  isRtl: boolean;
}

const STORAGE_KEY = 'taj_app_lang_v1';

const LanguageContext = createContext<LanguageContextValue | null>(null);

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [language, setLanguageState] = useState<AppLanguage>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved === 'ar' || saved === 'ku' || saved === 'en') return saved;
    } catch {
      // Ignore storage errors
    }
    return 'ar';
  });

  const isRtl = language !== 'en';

  useEffect(() => {
    const html = document.documentElement;
    html.lang = language === 'ku' ? 'ckb' : language;
    html.dir = isRtl ? 'rtl' : 'ltr';
    try {
      localStorage.setItem(STORAGE_KEY, language);
    } catch {
      // Ignore storage errors
    }
  }, [language, isRtl]);

  const setLanguage = (lang: AppLanguage) => {
    setLanguageState(lang);
  };

  const value = useMemo(
    () => ({
      language,
      setLanguage,
      t: TRANSLATIONS[language],
      isRtl,
    }),
    [language, isRtl]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
};

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error('useLanguage must be used within LanguageProvider');
  }
  return ctx;
}
