import React, { useState } from 'react';
import { Download, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);

  if (isInstalled) return null;

  const handleClick = () => {
    if (isInstallable) {
      void install();
      return;
    }
    setShowGuideModal(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-[#D4AF37]/40 bg-[#D4AF37]/10 text-[#B8860B] dark:text-[#D4AF37] hover:bg-[#D4AF37]/20 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        title="تثبيت التطبيق على الجهاز (PWA)"
      >
        {isIOS ? <Smartphone className="w-3.5 h-3.5" /> : <Download className="w-3.5 h-3.5" />}
        <span>{isIOS ? 'تثبيت على iOS' : 'تثبيت التطبيق'}</span>
      </button>

      {showGuideModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          onClick={() => setShowGuideModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl border border-[#E6DFCE] dark:border-[#D4AF37]/30 bg-white dark:bg-[#111115] p-6 text-[#09090B] dark:text-white space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <img
                  src="/pwa-192x192.png"
                  alt="أيقونة التطبيق"
                  className="w-9 h-9 rounded-xl border border-[#D4AF37]/40 object-cover"
                />
                <h3 className="text-base font-bold font-display">تثبيت التطبيق (PWA)</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                aria-label="إغلاق"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="text-sm text-zinc-700 dark:text-zinc-300 space-y-2 list-decimal list-inside leading-relaxed">
                <li>
                  اضغط على زر{' '}
                  <span className="inline-flex items-center gap-1 font-semibold text-[#B8860B] dark:text-[#D4AF37]">
                    <Share className="w-3.5 h-3.5" /> مشاركة
                  </span>{' '}
                  في شريط Safari.
                </li>
                <li>
                  اختر <strong>إضافة إلى الشاشة الرئيسية</strong> (Add to Home Screen).
                </li>
              </ol>
            ) : (
              <ol className="text-sm text-zinc-700 dark:text-zinc-300 space-y-2 list-decimal list-inside leading-relaxed">
                <li>افتح رابط التطبيق مباشرة في متصفح Chrome أو Edge (خارج إطار المعاينة).</li>
                <li>
                  اضغط على أيقونة <strong>تثبيت التطبيق</strong> في شريط العنوان أو من قائمة المتصفح (Add to Home screen).
                </li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowGuideModal(false)}
              className="w-full py-2.5 rounded-xl bg-[#D4AF37] text-[#09090B] font-bold text-sm hover:bg-[#E5C158] transition-colors cursor-pointer"
            >
              حسناً
            </button>
          </div>
        </div>
      )}
    </>
  );
};
