import React from 'react';
import {
  BarChart3,
  Clock,
  CloudCog,
  LogOut,
  Moon,
  ShieldCheck,
  Smartphone,
  Sun,
  Wrench,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { getCachedStoreName } from '../utils/storeBrand';
import { PWAInstallButton } from './PWAInstallButton';
import { TajBrandLogo } from './TajBrandLogo';

export const LoginView: React.FC = () => {
  const { firebaseUser, profile, loginWithGoogle, logout, authError, signingIn } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const storeTitle = getCachedStoreName();

  const isPendingUser = Boolean(firebaseUser && profile && !profile.isActive);

  return (
    <div className="min-h-screen bg-white dark:bg-[#08080A] text-[#09090B] dark:text-white flex flex-col justify-between transition-colors">
      {/* Top Bar */}
      <header className="flex items-center justify-between gap-6 px-6 lg:px-12 py-4 border-b border-[#E6DFCE] dark:border-[#D4AF37]/20">
        <div className="flex items-center gap-3 whitespace-nowrap shrink-0">
          <TajBrandLogo size="sm" />
          <span className="text-lg font-bold font-display tracking-tight">{storeTitle}</span>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <PWAInstallButton />
          <button
            onClick={toggleTheme}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-[#E6DFCE] dark:border-[#D4AF37]/30 bg-[#FAF8F4] dark:bg-[#121216] text-xs font-semibold hover:border-[#D4AF37] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            aria-label="تبديل المظهر"
          >
            {theme === 'dark' ? (
              <>
                <Sun className="w-4 h-4 text-[#D4AF37]" />
                <span>الوضع النهاري</span>
              </>
            ) : (
              <>
                <Moon className="w-4 h-4 text-[#B8860B]" />
                <span>الوضع الليلي</span>
              </>
            )}
          </button>
        </div>
      </header>

      {/* Main Split Workspace */}
      <main className="flex-1 flex items-center justify-center px-6 py-10 lg:px-12">
        <div className="max-w-5xl w-full grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          {/* Brand & Capabilities Showcase */}
          <div className="lg:col-span-7 border border-[#E6DFCE] dark:border-[#D4AF37]/20 bg-[#FAF8F4] dark:bg-[#111115] rounded-2xl p-8 lg:p-10 flex flex-col justify-between space-y-8">
            <div className="space-y-4">
              <div className="text-xs font-semibold text-[#B8860B] dark:text-[#D4AF37] flex items-center gap-2">
                <span>نظام إدارة المبيعات والصيانة</span>
                <span aria-hidden="true">·</span>
                <span>متعدد العملات</span>
                <span aria-hidden="true">·</span>
                <span>مزامنة سحابية</span>
              </div>
              <h1 className="text-3xl lg:text-4xl font-bold font-display leading-tight text-balance">
                تحكم كامل في مبيعات الهواتف، مركز الصيانة، والمخزون في منصة واحدة
              </h1>
              <p className="text-base text-zinc-700 dark:text-zinc-300 leading-relaxed max-w-2xl">
                مصمم خصيصاً لمتاجر الهواتف الذكية ومراكز الصيانة مع نظام صلاحيات دقيق للموظفين، طباعة مباشرة للفواتير، والعمل المستمر حتى عند انقطاع الإنترنت.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-4 border-t border-[#E6DFCE] dark:border-[#D4AF37]/15">
              <div className="flex items-start gap-3">
                <div className="p-2 rounded-lg bg-[#D4AF37]/15 text-[#B8860B] dark:text-[#D4AF37] shrink-0">
                  <Smartphone className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold">نقطة بيع وفواتير فورية</h3>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1">
                    تتبع IMEI وطباعة حرارية أو A4 مع دعم العملات المتعددة.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <div className="p-2 rounded-lg bg-[#D4AF37]/15 text-[#B8860B] dark:text-[#D4AF37] shrink-0">
                  <Wrench className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold">إدارة تذاكر الصيانة</h3>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1">
                    سحب قطع الغيار تلقائياً من المخزون ومتابعة مراحل الإصلاح.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <div className="p-2 rounded-lg bg-[#D4AF37]/15 text-[#B8860B] dark:text-[#D4AF37] shrink-0">
                  <BarChart3 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold">تقارير الأرباح وتصدير الملفات</h3>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1">
                    تحليل صافي الربح والمصروفات وتصدير مباشر إلى Excel و PDF.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <div className="p-2 rounded-lg bg-[#D4AF37]/15 text-[#B8860B] dark:text-[#D4AF37] shrink-0">
                  <CloudCog className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold">العمل دون إنترنت</h3>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1">
                    حفظ محلي فوري لجميع الفواتير مع مزامنة سحابية تلقائية.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Auth Card */}
          <div className="lg:col-span-5 border border-[#E6DFCE] dark:border-[#D4AF37]/30 bg-white dark:bg-[#111115] rounded-2xl p-8 lg:p-10 flex flex-col justify-center space-y-6">
            {isPendingUser ? (
              <div className="space-y-5 text-center">
                <div className="w-14 h-14 mx-auto rounded-xl bg-[#D4AF37]/15 text-[#B8860B] dark:text-[#D4AF37] flex items-center justify-center">
                  <Clock className="w-7 h-7" />
                </div>
                <div className="space-y-2">
                  <h2 className="text-2xl font-bold font-display">الحساب بانتظار التفعيل</h2>
                  <p className="text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed">
                    تم تسجيل دخولك بنجاح عبر البريد{' '}
                    <span className="font-mono-num font-semibold text-[#09090B] dark:text-white">{profile?.email}</span>.
                    يرجى التواصل مع مدير النظام لمنحك الصلاحيات وتفعيل الحساب.
                  </p>
                </div>
                <button
                  onClick={() => void logout()}
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl border border-[#E6DFCE] dark:border-[#D4AF37]/30 hover:bg-[#FAF8F4] dark:hover:bg-zinc-900 font-semibold text-sm transition-colors cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  <span>تسجيل الخروج</span>
                </button>
              </div>
            ) : (
              <>
                <div className="space-y-2">
                  <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#B8860B] dark:text-[#D4AF37]">
                    <ShieldCheck className="w-4 h-4" />
                    <span>بوابة الدخول الآمنة</span>
                  </div>
                  <h2 className="text-2xl font-bold font-display">تسجيل الدخول إلى النظام</h2>
                  <p className="text-sm text-zinc-600 dark:text-zinc-400">
                    سجّل دخولك للوصول إلى صلاحياتك وإدارة العمليات والمزامنة السحابية.
                  </p>
                </div>

                {authError && (
                  <div className="p-3.5 rounded-xl border border-red-300 dark:border-red-500/40 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300">
                    {authError}
                  </div>
                )}

                <button
                  onClick={() => void loginWithGoogle()}
                  disabled={signingIn}
                  className="w-full inline-flex items-center justify-center gap-3 px-6 py-3.5 rounded-xl bg-[#D4AF37] hover:bg-[#E5C158] text-[#09090B] font-bold text-sm transition-colors disabled:opacity-60 cursor-pointer"
                >
                  <svg className="w-5 h-5" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="currentColor"
                      d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81Z"
                    />
                  </svg>
                  <span>{signingIn ? 'جاري التحقق...' : 'المتابعة باستخدام Google'}</span>
                </button>

                <div className="pt-4 border-t border-[#E6DFCE] dark:border-[#D4AF37]/15 text-xs text-zinc-600 dark:text-zinc-400 space-y-1.5 leading-relaxed">
                  <p>تتطبق صلاحيات الدور الوظيفي تلقائياً عند تسجيل الدخول.</p>
                  <p>يدعم النظام العمل دون إنترنت مع مزامنة آمنة فور عودة الاتصال.</p>
                </div>
              </>
            )}
          </div>
        </div>
      </main>

      <footer className="px-6 py-4 border-t border-[#E6DFCE] dark:border-[#D4AF37]/15 text-center text-xs text-zinc-500 dark:text-zinc-400">
        {storeTitle} · نظام مبيعات وصيانة متكامل
      </footer>
    </div>
  );
};
