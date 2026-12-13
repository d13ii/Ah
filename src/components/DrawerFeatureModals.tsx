import React, { useState } from 'react';
import {
  Check,
  CheckCircle2,
  Cloud,
  CloudOff,
  CloudUpload,
  Copy,
  ExternalLink,
  FileDown,
  FileSpreadsheet,
  FileText,
  FolderSync,
  Headphones,
  History,
  MessageCircle,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useData } from '../context/DataContext';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { AutoExportFormat } from '../utils/autoBackupStorage';
import {
  SaveMethodPreference,
  buildStoreExcelBlob,
  buildStorePdfBlob,
  buildStoreWordBlob,
  saveFileBestWay,
} from '../utils/exportFiles';

export type DrawerModalType = 'backup' | 'support' | 'terms' | null;

interface DrawerFeatureModalsProps {
  activeModal: DrawerModalType;
  onClose: () => void;
}

const SUPPORT_WHATSAPP = '+9647734183872';
const SUPPORT_WHATSAPP_DIGITS = '9647734183872';
const SUPPORT_INSTAGRAM = 'd13ii';
const SAVE_METHOD_STORAGE_KEY = 'taj_save_method_pref_v1';

export const DrawerFeatureModals: React.FC<DrawerFeatureModalsProps> = ({
  activeModal,
  onClose,
}) => {
  const {
    settings,
    activeCurrency,
    products,
    customers,
    suppliers,
    invoices,
    repairs,
    expenses,
    autoSaveEnabled,
    setAutoSaveEnabled,
    autoExportFormat,
    setAutoExportFormat,
    linkedDirName,
    linkAutoSaveDirectory,
    unlinkAutoSaveDirectory,
    lastAutoSaveAt,
    lastAutoSaveAction,
    restoreFromAutoSnapshot,
    pendingSyncCount,
    offlineQueue,
    isSyncingOffline,
    lastCloudSyncAt,
    syncNow,
  } = useData();
  const { isOnline } = useOnlineStatus();

  const [backupBusy, setBackupBusy] = useState(false);
  const [exportingType, setExportingType] = useState<'pdf' | 'word' | 'excel' | null>(null);
  const [backupFeedback, setBackupFeedback] = useState<string | null>(null);
  const [backupError, setBackupError] = useState<string | null>(null);
  const [saveMethod, setSaveMethod] = useState<SaveMethodPreference>(() => {
    try {
      const saved = localStorage.getItem(SAVE_METHOD_STORAGE_KEY);
      if (saved === 'auto' || saved === 'download' || saved === 'share') return saved;
    } catch {
      // Ignore storage error
    }
    return 'auto';
  });

  const [copiedField, setCopiedField] = useState<'whatsapp' | 'instagram' | null>(null);

  if (!activeModal) return null;

  const supportsDirectoryPicker =
    typeof window !== 'undefined' &&
    typeof (window as unknown as { showDirectoryPicker?: unknown }).showDirectoryPicker === 'function';

  const handleChangeSaveMethod = (pref: SaveMethodPreference) => {
    setSaveMethod(pref);
    try {
      localStorage.setItem(SAVE_METHOD_STORAGE_KEY, pref);
    } catch {
      // Ignore storage error
    }
  };

  const handleExportPdf = async () => {
    setBackupError(null);
    setBackupFeedback(null);
    setExportingType('pdf');
    try {
      const { blob, filename } = await buildStorePdfBlob({
        settings,
        activeCurrency,
        products,
        customers,
        suppliers,
        invoices,
        repairs,
        expenses,
      });
      const mode = await saveFileBestWay(blob, filename, saveMethod);
      setBackupFeedback(
        mode === 'shared'
          ? 'تم تجهيز ملف PDF ومشاركته للحفظ بنجاح.'
          : 'تم حفظ ملف PDF الشامل (متعدد الصفحات) بنجاح.'
      );
    } catch {
      setBackupError('تعذر إنشاء ملف PDF، جرّب تغيير طريقة الحفظ أو المحاولة مرة أخرى.');
    } finally {
      setExportingType(null);
    }
  };

  const handleExportWord = async () => {
    setBackupError(null);
    setBackupFeedback(null);
    setExportingType('word');
    try {
      const { blob, filename } = await buildStoreWordBlob({
        settings,
        activeCurrency,
        products,
        customers,
        suppliers,
        invoices,
        repairs,
        expenses,
      });
      const mode = await saveFileBestWay(blob, filename, saveMethod);
      setBackupFeedback(
        mode === 'shared'
          ? 'تم تجهيز ملف Word (.docx) ومشاركته بنجاح.'
          : 'تم حفظ ملف Word (.docx) بالنسق العربي بنجاح.'
      );
    } catch {
      setBackupError('تعذر إنشاء ملف Word.');
    } finally {
      setExportingType(null);
    }
  };

  const handleExportExcel = async () => {
    setBackupError(null);
    setBackupFeedback(null);
    setExportingType('excel');
    try {
      const { blob, filename } = buildStoreExcelBlob({
        settings,
        activeCurrency,
        products,
        customers,
        suppliers,
        invoices,
        repairs,
        expenses,
      });
      const mode = await saveFileBestWay(blob, filename, saveMethod);
      setBackupFeedback(
        mode === 'shared'
          ? 'تم تجهيز ملف Excel (.xlsx) ومشاركته بنجاح.'
          : 'تم حفظ ملف Excel (.xlsx) بجميع الجداول بنجاح.'
      );
    } catch {
      setBackupError('تعذر إنشاء ملف Excel.');
    } finally {
      setExportingType(null);
    }
  };

  const handleRestoreAutoSnapshot = async () => {
    setBackupBusy(true);
    setBackupError(null);
    setBackupFeedback(null);
    try {
      const counts = await restoreFromAutoSnapshot();
      setBackupFeedback(
        `تمت الاستعادة من الحفظ التلقائي: ${counts.products} صنف و${counts.customers} عميل و${counts.suppliers} مورد.`
      );
    } catch (err) {
      setBackupError(err instanceof Error ? err.message : 'تعذر الاستعادة من الحفظ التلقائي.');
    } finally {
      setBackupBusy(false);
    }
  };

  const handleLinkFolder = async () => {
    setBackupError(null);
    setBackupFeedback(null);
    try {
      const dirName = await linkAutoSaveDirectory();
      if (dirName) {
        setBackupFeedback(`تم ربط مجلد "${dirName}" للحفظ التلقائي عند الإضافة والحذف.`);
      }
    } catch (err) {
      setBackupError(err instanceof Error ? err.message : 'تعذر ربط المجلد.');
    }
  };

  const handleCopySupport = async (field: 'whatsapp' | 'instagram', value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      window.setTimeout(() => {
        setCopiedField((prev) => (prev === field ? null : prev));
      }, 2000);
    } catch {
      // Clipboard unsupported
    }
  };

  const formattedLastAutoSave = lastAutoSaveAt
    ? new Date(lastAutoSaveAt).toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit',
      })
    : null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-lg rounded-2xl border border-[#E6DFCE] dark:border-[#D4AF37]/30 bg-white dark:bg-[#111115] p-5 sm:p-6 space-y-4 max-h-[88dvh] overflow-y-auto">
        {activeModal === 'backup' && (
          <>
            <div className="flex items-center justify-between pb-3 border-b border-[#E6DFCE] dark:border-zinc-800">
              <div className="flex items-center gap-2">
                <CloudUpload className="w-5 h-5 text-[#B8860B] dark:text-[#D4AF37]" />
                <h2 className="text-base font-bold font-display">حفظ الملفات والنسخ الاحتياطي</h2>
              </div>
              <button type="button" onClick={onClose} className="p-1 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center text-xs">
              <div className="p-2.5 rounded-xl bg-[#FAF8F4] dark:bg-[#09090B] border border-[#E6DFCE] dark:border-zinc-800">
                <div className="font-mono-num font-bold text-sm text-[#B8860B] dark:text-[#D4AF37]">
                  {products.length}
                </div>
                <div className="text-zinc-500">الأصناف</div>
              </div>
              <div className="p-2.5 rounded-xl bg-[#FAF8F4] dark:bg-[#09090B] border border-[#E6DFCE] dark:border-zinc-800">
                <div className="font-mono-num font-bold text-sm text-[#B8860B] dark:text-[#D4AF37]">
                  {customers.length}
                </div>
                <div className="text-zinc-500">العملاء</div>
              </div>
              <div className="p-2.5 rounded-xl bg-[#FAF8F4] dark:bg-[#09090B] border border-[#E6DFCE] dark:border-zinc-800">
                <div className="font-mono-num font-bold text-sm text-[#B8860B] dark:text-[#D4AF37]">
                  {invoices.length}
                </div>
                <div className="text-zinc-500">الفواتير</div>
              </div>
              <div className="p-2.5 rounded-xl bg-[#FAF8F4] dark:bg-[#09090B] border border-[#E6DFCE] dark:border-zinc-800">
                <div className="font-mono-num font-bold text-sm text-[#B8860B] dark:text-[#D4AF37]">
                  {repairs.length}
                </div>
                <div className="text-zinc-500">الصيانة</div>
              </div>
            </div>

            {/* Offline Local Storage & Automatic Cloud Sync Panel */}
            <div className="p-3.5 rounded-2xl border border-[#E6DFCE] dark:border-[#D4AF37]/25 bg-[#FAF8F4] dark:bg-[#09090B] space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  {!isOnline ? (
                    <CloudOff className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                  ) : isSyncingOffline ? (
                    <RefreshCw className="w-4 h-4 text-[#B8860B] dark:text-[#D4AF37] animate-spin shrink-0" />
                  ) : (
                    <Cloud className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  )}
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#09090B] dark:text-white">
                      التخزين المحلي والمزامنة التلقائية
                    </div>
                    <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      {!isOnline
                        ? 'أنت تعمل الآن بدون إنترنت — يتم حفظ الفواتير والصيانة محلياً.'
                        : pendingSyncCount > 0
                          ? `يوجد ${pendingSyncCount} عمليات محلية بانتظار المزامنة مع السحابة.`
                          : 'البيانات المحلية متزامنة بالكامل مع قاعدة البيانات السحابية.'}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => void syncNow()}
                  disabled={!isOnline || isSyncingOffline}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#D4AF37] hover:bg-[#E5C158] text-[#09090B] text-[11px] font-bold transition-colors disabled:opacity-50 cursor-pointer shrink-0"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isSyncingOffline ? 'animate-spin' : ''}`} />
                  <span>{isSyncingOffline ? 'جاري الرفع...' : 'مزامنة الآن'}</span>
                </button>
              </div>

              {offlineQueue.length > 0 && (
                <div className="pt-2 border-t border-[#E6DFCE] dark:border-zinc-800 space-y-1.5 max-h-28 overflow-y-auto">
                  {offlineQueue.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-2 text-[11px] px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#111115] border border-[#E6DFCE] dark:border-zinc-800"
                    >
                      <span className="truncate font-semibold text-[#09090B] dark:text-zinc-200">
                        {item.label}
                      </span>
                      <span className="text-[10px] text-amber-600 dark:text-amber-400 shrink-0">
                        بانتظار الإنترنت
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {lastCloudSyncAt && (
                <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-[#E6DFCE] dark:border-zinc-800 text-[11px] text-zinc-500 dark:text-zinc-400">
                  <span>آخر مزامنة سحابية</span>
                  <span className="font-mono-num">
                    {new Date(lastCloudSyncAt).toLocaleTimeString('en-US', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
              )}
            </div>

            {/* Best Export Formats: PDF, Word (.docx), Excel (.xlsx) */}
            <div className="p-3.5 rounded-2xl border border-[#E6DFCE] dark:border-[#D4AF37]/25 bg-[#FAF8F4] dark:bg-[#09090B] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#09090B] dark:text-white">
                  تصدير وحفظ الملفات الشامل
                </span>
                <select
                  value={saveMethod}
                  onChange={(e) => handleChangeSaveMethod(e.target.value as SaveMethodPreference)}
                  className="px-2.5 py-1 rounded-lg border border-[#E6DFCE] dark:border-zinc-700 bg-white dark:bg-[#111115] text-[11px] font-semibold cursor-pointer"
                  aria-label="طريقة حفظ الملف"
                >
                  <option value="auto">حفظ ذكي (تلقائي)</option>
                  <option value="download">تنزيل مباشر على الجهاز</option>
                  <option value="share">مشاركة وحفظ عبر التطبيقات</option>
                </select>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => void handleExportPdf()}
                  disabled={backupBusy || exportingType !== null}
                  className="flex flex-col items-center justify-center gap-1.5 py-3 px-2 rounded-xl bg-[#09090B] dark:bg-white text-white dark:text-[#09090B] hover:opacity-90 text-xs font-bold transition-opacity disabled:opacity-60 cursor-pointer"
                >
                  <FileDown className="w-5 h-5 text-[#D4AF37] dark:text-[#B8860B]" />
                  <span>{exportingType === 'pdf' ? 'جاري...' : 'حفظ PDF'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleExportWord()}
                  disabled={backupBusy || exportingType !== null}
                  className="flex flex-col items-center justify-center gap-1.5 py-3 px-2 rounded-xl bg-[#D4AF37] hover:bg-[#E5C158] text-[#09090B] text-xs font-bold transition-colors disabled:opacity-60 cursor-pointer"
                >
                  <FileText className="w-5 h-5" />
                  <span>{exportingType === 'word' ? 'جاري...' : 'حفظ Word'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleExportExcel()}
                  disabled={backupBusy || exportingType !== null}
                  className="flex flex-col items-center justify-center gap-1.5 py-3 px-2 rounded-xl border border-[#D4AF37] bg-white dark:bg-[#141418] text-[#B8860B] dark:text-[#D4AF37] hover:bg-[#D4AF37]/10 text-xs font-bold transition-colors disabled:opacity-60 cursor-pointer"
                >
                  <FileSpreadsheet className="w-5 h-5" />
                  <span>{exportingType === 'excel' ? 'جاري...' : 'حفظ Excel'}</span>
                </button>
              </div>
            </div>

            {/* Auto-Save on Every Add & Delete */}
            <div className="p-3.5 rounded-2xl border border-[#D4AF37]/35 bg-[#FAF3DE]/50 dark:bg-[#1A160B]/60 space-y-2.5">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#09090B] dark:text-white">
                    الحفظ التلقائي عند الإضافة والحذف
                  </div>
                  <div className="text-[11px] text-zinc-600 dark:text-zinc-400">
                    يحفظ كل إضافة أو تعديل أو حذف تلقائياً في السحابة وفي نسخة استعادة فورية.
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={autoSaveEnabled}
                  onClick={() => setAutoSaveEnabled(!autoSaveEnabled)}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-bold transition-colors shrink-0 cursor-pointer ${
                    autoSaveEnabled
                      ? 'bg-[#D4AF37] text-[#09090B]'
                      : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300'
                  }`}
                >
                  {autoSaveEnabled ? 'مفعّل' : 'متوقف'}
                </button>
              </div>

              {lastAutoSaveAction && formattedLastAutoSave && (
                <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-[#D4AF37]/20 text-[11px] text-zinc-600 dark:text-zinc-300">
                  <span className="truncate">{lastAutoSaveAction}</span>
                  <span className="font-mono-num shrink-0">{formattedLastAutoSave}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => void handleRestoreAutoSnapshot()}
                  disabled={backupBusy}
                  className="flex-1 min-w-[160px] inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl border border-[#D4AF37]/50 bg-white dark:bg-[#111115] text-xs font-bold text-[#B8860B] dark:text-[#D4AF37] hover:bg-[#D4AF37]/10 cursor-pointer"
                >
                  <History className="w-3.5 h-3.5" />
                  <span>استعادة آخر حفظ تلقائي</span>
                </button>

                {supportsDirectoryPicker && (
                  <button
                    type="button"
                    onClick={() => void handleLinkFolder()}
                    className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl border border-[#E6DFCE] dark:border-zinc-700 bg-white dark:bg-[#111115] text-xs font-semibold hover:border-[#D4AF37] cursor-pointer"
                  >
                    <FolderSync className="w-3.5 h-3.5 text-[#B8860B] dark:text-[#D4AF37]" />
                    <span>{linkedDirName ? `مجلد: ${linkedDirName}` : 'ربط مجلد تلقائي'}</span>
                  </button>
                )}
              </div>

              {linkedDirName && (
                <div className="flex items-center justify-between gap-2 pt-1 text-[11px]">
                  <div className="flex items-center gap-1.5">
                    <span className="text-zinc-600 dark:text-zinc-300">صيغة التحديث التلقائي:</span>
                    <select
                      value={autoExportFormat}
                      onChange={(e) => setAutoExportFormat(e.target.value as AutoExportFormat)}
                      className="px-2 py-1 rounded-lg border border-[#E6DFCE] dark:border-zinc-700 bg-white dark:bg-[#111115] font-semibold"
                    >
                      <option value="excel">Excel (.xlsx)</option>
                      <option value="word">Word (.docx)</option>
                      <option value="pdf">PDF</option>
                      <option value="json">JSON</option>
                      <option value="none">إيقاف</option>
                    </select>
                  </div>
                  <button
                    type="button"
                    onClick={() => void unlinkAutoSaveDirectory()}
                    className="text-red-600 dark:text-red-400 font-semibold cursor-pointer"
                  >
                    فصل المجلد
                  </button>
                </div>
              )}
            </div>

            {backupFeedback && (
              <div className="p-3 rounded-xl bg-[#D4AF37]/15 border border-[#D4AF37]/40 text-xs font-semibold flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#B8860B] dark:text-[#D4AF37] shrink-0" />
                <span>{backupFeedback}</span>
              </div>
            )}

            {backupError && (
              <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-300 dark:border-red-500/40 text-xs text-red-700 dark:text-red-300">
                {backupError}
              </div>
            )}
          </>
        )}

        {activeModal === 'support' && (
          <>
            <div className="flex items-center justify-between pb-3 border-b border-[#E6DFCE] dark:border-zinc-800">
              <div className="flex items-center gap-2">
                <Headphones className="w-5 h-5 text-[#B8860B] dark:text-[#D4AF37]" />
                <h2 className="text-base font-bold font-display">تواصل فريق الدعم</h2>
              </div>
              <button type="button" onClick={onClose} className="p-1 cursor-pointer" aria-label="إغلاق">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              {/* WhatsApp Support Card */}
              <div className="p-4 rounded-2xl border border-[#E6DFCE] dark:border-[#D4AF37]/30 bg-[#FAF8F4] dark:bg-[#09090B] space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                      <MessageCircle className="w-5 h-5" />
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-zinc-500 dark:text-zinc-400">واتساب الدعم الفني</div>
                      <div dir="ltr" className="text-sm font-bold font-mono-num text-[#09090B] dark:text-white">
                        {SUPPORT_WHATSAPP}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopySupport('whatsapp', SUPPORT_WHATSAPP)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#E6DFCE] dark:border-zinc-700 bg-white dark:bg-[#111115] text-xs font-semibold hover:border-[#D4AF37] cursor-pointer shrink-0"
                  >
                    {copiedField === 'whatsapp' ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                        <span>تم النسخ</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5 text-[#B8860B] dark:text-[#D4AF37]" />
                        <span>نسخ</span>
                      </>
                    )}
                  </button>
                </div>

                <a
                  href={`https://wa.me/${SUPPORT_WHATSAPP_DIGITS}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-colors"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>محادثة عبر واتساب</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>

              {/* Instagram Support Card */}
              <div className="p-4 rounded-2xl border border-[#E6DFCE] dark:border-[#D4AF37]/30 bg-[#FAF8F4] dark:bg-[#09090B] space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-10 h-10 rounded-xl bg-[#FAF3DE] dark:bg-[#1A160B] border border-[#D4AF37]/35 text-[#B8860B] dark:text-[#D4AF37] flex items-center justify-center shrink-0">
                      <svg
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className="w-5 h-5"
                        aria-hidden="true"
                      >
                        <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
                        <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
                        <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
                      </svg>
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-zinc-500 dark:text-zinc-400">حساب إنستغرام</div>
                      <div dir="ltr" className="text-sm font-bold font-mono-num text-[#09090B] dark:text-white">
                        @{SUPPORT_INSTAGRAM}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopySupport('instagram', SUPPORT_INSTAGRAM)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#E6DFCE] dark:border-zinc-700 bg-white dark:bg-[#111115] text-xs font-semibold hover:border-[#D4AF37] cursor-pointer shrink-0"
                  >
                    {copiedField === 'instagram' ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                        <span>تم النسخ</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5 text-[#B8860B] dark:text-[#D4AF37]" />
                        <span>نسخ</span>
                      </>
                    )}
                  </button>
                </div>

                <a
                  href={`https://instagram.com/${SUPPORT_INSTAGRAM}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#D4AF37] hover:bg-[#E5C158] text-[#09090B] text-xs font-bold transition-colors"
                >
                  <span>فتح حساب إنستغرام ({SUPPORT_INSTAGRAM})</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
          </>
        )}

        {activeModal === 'terms' && (
          <>
            <div className="flex items-center justify-between pb-3 border-b border-[#E6DFCE] dark:border-zinc-800">
              <div className="flex items-center gap-2">
                <FileText className="w-5 h-5 text-[#B8860B] dark:text-[#D4AF37]" />
                <h2 className="text-base font-bold font-display">الشروط والأحكام</h2>
              </div>
              <button type="button" onClick={onClose} className="p-1 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs leading-relaxed">
              <div className="p-3 rounded-xl bg-[#FAF8F4] dark:bg-[#09090B] border border-[#E6DFCE] dark:border-zinc-800 space-y-1">
                <div className="font-bold text-[#B8860B] dark:text-[#D4AF37]">بيانات المتجر</div>
                <div>{settings.storeName}</div>
                {settings.storePhone && <div className="font-mono-num">الهاتف: {settings.storePhone}</div>}
                {settings.storeAddress && <div>العنوان: {settings.storeAddress}</div>}
              </div>

              <div className="p-3 rounded-xl bg-[#FAF8F4] dark:bg-[#09090B] border border-[#E6DFCE] dark:border-zinc-800 space-y-1">
                <div className="font-bold text-[#B8860B] dark:text-[#D4AF37]">شروط المبيعات والضمان</div>
                <div>{settings.invoiceFooter}</div>
              </div>

              <div className="p-3 rounded-xl bg-[#FAF8F4] dark:bg-[#09090B] border border-[#E6DFCE] dark:border-zinc-800 space-y-1">
                <div className="font-bold text-[#B8860B] dark:text-[#D4AF37]">شروط الصيانة واستلام الأجهزة</div>
                <div>{settings.repairTerms}</div>
              </div>

              <div className="p-3 rounded-xl bg-[#FAF8F4] dark:bg-[#09090B] border border-[#E6DFCE] dark:border-zinc-800 flex items-start gap-2">
                <ShieldCheck className="w-4 h-4 text-[#B8860B] dark:text-[#D4AF37] shrink-0 mt-0.5" />
                <span>
                  يتم حفظ كافة البيانات ومزامنتها بصلاحيات خاصة بحساب المتجر، مع تفعيل الحفظ التلقائي الفوري عند الإضافة والحذف.
                </span>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
