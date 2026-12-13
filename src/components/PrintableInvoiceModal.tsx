import React, { useCallback, useEffect, useState } from 'react';
import { Bluetooth, FileDown, FileText, Printer, Receipt, Share2, Smartphone, X } from 'lucide-react';
import { useData } from '../context/DataContext';
import { resolveStoreName } from '../utils/storeBrand';
import {
  Invoice,
  PAYMENT_METHOD_LABELS,
  REPAIR_STATUS_LABELS,
  RepairTicket,
  formatMoney,
  timestampToDate,
} from '../types/erp';
import {
  SaveMethodPreference,
  buildInvoiceOrRepairWordBlob,
  saveFileBestWay,
} from '../utils/exportFiles';
import {
  buildReceiptPdf,
  buildRawBtPrintHref,
  printElementById,
  printViaBluetoothThermal,
  shareOrDownloadReceiptPdf,
} from '../utils/printReceipt';

interface PrintableModalProps {
  invoice?: Invoice | null;
  repair?: RepairTicket | null;
  autoPrint?: boolean;
  onClose: () => void;
}

export const PrintableInvoiceModal: React.FC<PrintableModalProps> = ({
  invoice,
  repair,
  autoPrint = false,
  onClose,
}) => {
  const { settings } = useData();
  const [paperMode, setPaperMode] = useState<'a4' | 'thermal'>('a4');
  const [exportingPdf, setExportingPdf] = useState(false);
  const [exportingWord, setExportingWord] = useState(false);
  const [printingBt, setPrintingBt] = useState(false);
  const [printingRawBt, setPrintingRawBt] = useState(false);
  const [printFeedback, setPrintFeedback] = useState<string | null>(null);
  const [printError, setPrintError] = useState<string | null>(null);

  const resolvedStoreName = resolveStoreName(settings.storeName);
  const resolvedFooter = invoice
    ? (settings.invoiceFooter || '')
        .replace(/تاج موبايل/g, resolvedStoreName)
        .trim() || `شكراً لتعاملكم مع ${resolvedStoreName} — الضمان ساري وفق الفاتورة الأصلية.`
    : (settings.repairTerms || '')
        .replace(/تاج موبايل/g, resolvedStoreName)
        .trim();

  const handleDirectPrint = useCallback(() => {
    setPrintError(null);
    setPrintFeedback(null);
    const title = invoice
      ? `فاتورة_${invoice.invoiceNumber}`
      : `ايصال_صيانة_${repair?.ticketNumber || ''}`;
    printElementById('printable-receipt', {
      title,
      thermal: paperMode === 'thermal',
    });
  }, [invoice, repair, paperMode]);

  useEffect(() => {
    if (!autoPrint || (!invoice && !repair)) return;
    const timer = window.setTimeout(() => {
      handleDirectPrint();
    }, 280);
    return () => window.clearTimeout(timer);
  }, [autoPrint, invoice, repair, handleDirectPrint]);

  if (!invoice && !repair) return null;

  const docFilename = invoice
    ? `invoice_${invoice.invoiceNumber}.pdf`
    : `repair_${repair?.ticketNumber || 'ticket'}.pdf`;

  const getSavePref = (): SaveMethodPreference => {
    try {
      const p = localStorage.getItem('taj_save_method_pref_v1');
      if (p === 'auto' || p === 'download' || p === 'share') return p;
    } catch {
      // Ignore storage error
    }
    return 'auto';
  };

  const handleDownloadPdf = async () => {
    setExportingPdf(true);
    setPrintError(null);
    setPrintFeedback(null);
    try {
      const pdf = await buildReceiptPdf('printable-receipt', paperMode === 'thermal');
      const blob = pdf.output('blob');
      const mode = await saveFileBestWay(blob, docFilename, getSavePref());
      setPrintFeedback(
        mode === 'shared'
          ? 'تم تجهيز ملف الفاتورة PDF للمشاركة والحفظ.'
          : 'تم حفظ ملف الفاتورة PDF بنجاح.'
      );
    } catch {
      setPrintError('تعذر إنشاء ملف PDF، جرّب مشاركة الفاتورة أو الطباعة.');
    } finally {
      setExportingPdf(false);
    }
  };

  const handleDownloadWord = async () => {
    setExportingWord(true);
    setPrintError(null);
    setPrintFeedback(null);
    try {
      const { blob, filename } = await buildInvoiceOrRepairWordBlob(settings, invoice, repair);
      const mode = await saveFileBestWay(blob, filename, getSavePref());
      setPrintFeedback(
        mode === 'shared'
          ? 'تم تجهيز ملف Word (.docx) للمشاركة والحفظ.'
          : 'تم حفظ الفاتورة بصيغة Word (.docx) بنجاح.'
      );
    } catch {
      setPrintError('تعذر إنشاء ملف Word.');
    } finally {
      setExportingWord(false);
    }
  };

  const handleSharePrint = async () => {
    setExportingPdf(true);
    setPrintError(null);
    setPrintFeedback(null);
    try {
      const result = await shareOrDownloadReceiptPdf(
        'printable-receipt',
        docFilename,
        paperMode === 'thermal'
      );
      if (result === 'downloaded') {
        setPrintFeedback('تم تنزيل الفاتورة كملف PDF لطباعتها أو مشاركتها.');
      }
    } catch {
      setPrintError('تعذر مشاركة الفاتورة.');
    } finally {
      setExportingPdf(false);
    }
  };

  const handleBluetoothPrint = async () => {
    setPrintingBt(true);
    setPrintError(null);
    setPrintFeedback(null);
    try {
      const deviceName = await printViaBluetoothThermal('printable-receipt', 80);
      setPrintFeedback(`تم إرسال الفاتورة إلى طابعة البلوتوث (${deviceName}) بنجاح.`);
    } catch (err) {
      if (err instanceof Error && err.name === 'NotFoundError') {
        // User cancelled Bluetooth picker
        return;
      }
      setPrintError(
        err instanceof Error
          ? err.message
          : 'تعذر الاتصال بطابعة البلوتوث. جرّب طباعة RawBT أو مشاركة PDF.'
      );
    } finally {
      setPrintingBt(false);
    }
  };

  const handleRawBtPrint = async () => {
    setPrintingRawBt(true);
    setPrintError(null);
    setPrintFeedback(null);
    try {
      const href = await buildRawBtPrintHref('printable-receipt', 80);
      const link = document.createElement('a');
      link.href = href;
      link.style.display = 'none';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setPrintFeedback('تم إرسال أمر الطباعة الحرارية إلى تطبيق RawBT.');
    } catch {
      setPrintError('تعذر تجهيز الطباعة الحرارية عبر RawBT.');
    } finally {
      setPrintingRawBt(false);
    }
  };

  const dateObj = invoice
    ? timestampToDate(invoice.createdAt)
    : timestampToDate(repair?.createdAt);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-4 overflow-y-auto">
      <div className="w-full max-w-3xl bg-white dark:bg-[#111115] border border-[#E6DFCE] dark:border-[#D4AF37]/30 rounded-2xl overflow-hidden flex flex-col max-h-[92dvh]">
        {/* Toolbar */}
        <div className="no-print flex flex-wrap items-center justify-between gap-2.5 px-4 sm:px-5 py-3 border-b border-[#E6DFCE] dark:border-[#D4AF37]/20 bg-[#FAF8F4] dark:bg-[#16161B]">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setPaperMode('a4')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                paperMode === 'a4'
                  ? 'bg-[#D4AF37] text-[#09090B]'
                  : 'border border-[#E6DFCE] dark:border-zinc-700 text-zinc-700 dark:text-zinc-300'
              }`}
            >
              ورق A4 رسمي
            </button>
            <button
              type="button"
              onClick={() => setPaperMode('thermal')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                paperMode === 'thermal'
                  ? 'bg-[#D4AF37] text-[#09090B]'
                  : 'border border-[#E6DFCE] dark:border-zinc-700 text-zinc-700 dark:text-zinc-300'
              }`}
            >
              إيصال حراري 80mm
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={handleDirectPrint}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#D4AF37] hover:bg-[#E5C158] text-[#09090B] text-xs font-bold transition-colors cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>طباعة مباشرة</span>
            </button>
            <button
              type="button"
              onClick={() => void handleBluetoothPrint()}
              disabled={printingBt}
              title="طباعة عبر طابعة بلوتوث حرارية مباشرة"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#D4AF37]/50 text-[#B8860B] dark:text-[#D4AF37] hover:bg-[#D4AF37]/10 text-xs font-semibold transition-colors cursor-pointer"
            >
              <Bluetooth className="w-4 h-4" />
              <span>{printingBt ? 'جاري الطباعة...' : 'بلوتوث'}</span>
            </button>
            <button
              type="button"
              onClick={() => void handleRawBtPrint()}
              disabled={printingRawBt}
              title="طباعة حرارية على أندرويد عبر تطبيق RawBT"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#E6DFCE] dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 hover:border-[#D4AF37] text-xs font-semibold transition-colors cursor-pointer"
            >
              <Smartphone className="w-4 h-4" />
              <span>{printingRawBt ? 'جاري الإرسال...' : 'حراري أندرويد'}</span>
            </button>
            <button
              type="button"
              onClick={() => void handleSharePrint()}
              disabled={exportingPdf}
              title="فتح نافذة المشاركة للطباعة عبر تطبيقات الطابعة أو الواتساب"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#E6DFCE] dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 hover:border-[#D4AF37] text-xs font-semibold transition-colors cursor-pointer"
            >
              <Share2 className="w-4 h-4" />
              <span>مشاركة</span>
            </button>
            <button
              type="button"
              onClick={() => void handleDownloadPdf()}
              disabled={exportingPdf}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#D4AF37]/50 text-[#B8860B] dark:text-[#D4AF37] hover:bg-[#D4AF37]/10 text-xs font-semibold transition-colors cursor-pointer"
            >
              <FileDown className="w-4 h-4" />
              <span>{exportingPdf ? '...' : 'PDF'}</span>
            </button>
            <button
              type="button"
              onClick={() => void handleDownloadWord()}
              disabled={exportingWord}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#D4AF37]/50 text-[#B8860B] dark:text-[#D4AF37] hover:bg-[#D4AF37]/10 text-xs font-semibold transition-colors cursor-pointer"
            >
              <FileText className="w-4 h-4" />
              <span>{exportingWord ? '...' : 'Word'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg hover:bg-zinc-200 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300 cursor-pointer"
              aria-label="إغلاق"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {printFeedback && (
          <div className="no-print px-5 py-2 bg-[#D4AF37]/15 text-[#09090B] dark:text-[#D4AF37] text-xs font-semibold border-b border-[#D4AF37]/30">
            {printFeedback}
          </div>
        )}

        {printError && (
          <div className="no-print px-5 py-2 bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300 text-xs border-b border-red-200 dark:border-red-900">
            {printError}
          </div>
        )}

        {/* Printable Document Area (Strictly Hex Colors for Print & PNG Export) */}
        <div className="p-4 sm:p-6 overflow-y-auto bg-zinc-100 dark:bg-[#09090B] flex justify-center">
          <div
            id="printable-receipt"
            dir="rtl"
            style={{
              backgroundColor: '#FFFFFF',
              color: '#09090B',
              width: paperMode === 'thermal' ? '320px' : '100%',
              maxWidth: paperMode === 'thermal' ? '320px' : '720px',
              padding: paperMode === 'thermal' ? '16px' : '32px',
              border: '1px solid #E5E7EB',
              borderRadius: '8px',
            }}
          >
            {/* Header (div:nth-of-type(1)) */}
            <div
              style={{
                borderBottom: '2px solid #B8860B',
                paddingBottom: '14px',
                marginBottom: '16px',
                display: 'flex',
                flexDirection: paperMode === 'thermal' ? 'column' : 'row',
                justifyContent: 'space-between',
                alignItems: paperMode === 'thermal' ? 'center' : 'flex-start',
                textAlign: paperMode === 'thermal' ? 'center' : 'right',
                gap: '8px',
              }}
            >
              <div>
                <div style={{ fontSize: paperMode === 'thermal' ? '16px' : '22px', fontWeight: 700, color: '#09090B' }}>
                  {resolvedStoreName}
                </div>
                {(settings.storeAddress || settings.storePhone) && (
                  <div style={{ fontSize: '11px', color: '#52525B', marginTop: '4px' }}>
                    {settings.storeAddress}
                    {settings.storeAddress && settings.storePhone ? ' · ' : ''}
                    {settings.storePhone ? `هاتف: ${settings.storePhone}` : ''}
                  </div>
                )}
              </div>

              <div style={{ textAlign: paperMode === 'thermal' ? 'center' : 'left' }}>
                <div
                  style={{
                    fontSize: '12px',
                    fontWeight: 700,
                    color: '#B8860B',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                  }}
                >
                  <Receipt className="w-4 h-4" />
                  <span>{invoice ? 'فاتورة مبيعات' : 'إيصال استلام وصيانة جهاز'}</span>
                </div>
                <div className="font-mono-num" style={{ fontSize: '14px', fontWeight: 700, marginTop: '4px' }}>
                  #{invoice ? invoice.invoiceNumber : repair?.ticketNumber}
                </div>
                <div className="font-mono-num" style={{ fontSize: '11px', color: '#52525B', marginTop: '2px' }}>
                  {dateObj.toLocaleDateString('en-GB')} · {dateObj.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}
                </div>
              </div>
            </div>

            {/* Customer & Staff Metadata (div:nth-of-type(2)) */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: paperMode === 'thermal' ? '1fr' : '1fr 1fr',
                gap: '8px',
                padding: '10px 12px',
                backgroundColor: '#FAF8F4',
                border: '1px solid #E6DFCE',
                borderRadius: '6px',
                marginBottom: '16px',
                fontSize: '12px',
              }}
            >
              <div>
                <span style={{ color: '#52525B' }}>العميل: </span>
                <strong>{invoice ? invoice.customerName : repair?.customerName}</strong>
              </div>
              <div>
                <span style={{ color: '#52525B' }}>الهاتف: </span>
                <strong className="font-mono-num">
                  {(invoice ? invoice.customerPhone : repair?.customerPhone) || '—'}
                </strong>
              </div>
              {invoice ? (
                <>
                  <div>
                    <span style={{ color: '#52525B' }}>الكاشير: </span>
                    <strong>{invoice.cashierName}</strong>
                  </div>
                  <div>
                    <span style={{ color: '#52525B' }}>طريقة الدفع: </span>
                    <strong>{PAYMENT_METHOD_LABELS[invoice.paymentMethod]} ({invoice.currency})</strong>
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <span style={{ color: '#52525B' }}>الجهاز: </span>
                    <strong>{repair?.deviceBrand} {repair?.deviceModel}</strong>
                  </div>
                  <div>
                    <span style={{ color: '#52525B' }}>الحالة: </span>
                    <strong>{repair ? REPAIR_STATUS_LABELS[repair.status] : ''}</strong>
                  </div>
                </>
              )}
            </div>

            {/* Body: Invoice Table or Repair Details */}
            {invoice ? (
              <>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px', marginBottom: '16px' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid #D4D4D8', backgroundColor: '#F4F4F5' }}>
                      <th style={{ textAlign: 'right', padding: '8px 6px' }}>الصنف</th>
                      <th style={{ textAlign: 'center', padding: '8px 6px' }}>الكمية</th>
                      <th style={{ textAlign: 'left', padding: '8px 6px' }}>السعر</th>
                      <th style={{ textAlign: 'left', padding: '8px 6px' }}>الإجمالي</th>
                    </tr>
                  </thead>
                  <tbody>
                    {invoice.items.map((item, idx) => (
                      <tr key={idx} style={{ borderBottom: '1px solid #E4E4E7' }}>
                        <td style={{ padding: '8px 6px' }}>
                          <div style={{ fontWeight: 600 }}>{item.name}</div>
                          {item.imei && (
                            <div className="font-mono-num" style={{ fontSize: '10px', color: '#52525B' }}>
                              IMEI: {item.imei}
                            </div>
                          )}
                        </td>
                        <td className="font-mono-num" style={{ textAlign: 'center', padding: '8px 6px' }}>
                          {item.qty}
                        </td>
                        <td className="font-mono-num" style={{ textAlign: 'left', padding: '8px 6px' }}>
                          {formatMoney(item.unitPriceBase, invoice.currency, settings.currencies)}
                        </td>
                        <td className="font-mono-num" style={{ textAlign: 'left', padding: '8px 6px', fontWeight: 600 }}>
                          {formatMoney(item.lineTotalBase, invoice.currency, settings.currencies)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                {/* Totals (div:nth-of-type(3)) */}
                <div style={{ borderTop: '1px solid #D4D4D8', paddingTop: '12px', fontSize: '12px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                    <span style={{ color: '#52525B' }}>المجموع الفرعي:</span>
                    <span className="font-mono-num">{formatMoney(invoice.subtotalBase, invoice.currency, settings.currencies)}</span>
                  </div>
                  {invoice.discountBase > 0 && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px', color: '#B8860B' }}>
                      <span>الخصم:</span>
                      <span className="font-mono-num">-{formatMoney(invoice.discountBase, invoice.currency, settings.currencies)}</span>
                    </div>
                  )}
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      paddingTop: '8px',
                      marginTop: '4px',
                      borderTop: '2px solid #09090B',
                      fontSize: '15px',
                      fontWeight: 700,
                    }}
                  >
                    <span>الإجمالي النهائي:</span>
                    <span className="font-mono-num">{formatMoney(invoice.totalBase, invoice.currency, settings.currencies)}</span>
                  </div>
                  {invoice.currency !== settings.baseCurrency && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '4px', fontSize: '11px', color: '#52525B' }}>
                      <span>المعادل بالعملة الأساسية ({settings.baseCurrency}):</span>
                      <span className="font-mono-num">{formatMoney(invoice.totalBase, settings.baseCurrency, settings.currencies)}</span>
                    </div>
                  )}
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '6px', fontSize: '12px' }}>
                    <span style={{ color: '#52525B' }}>المبلغ المدفوع:</span>
                    <span className="font-mono-num">{formatMoney(invoice.paidAmountBase, invoice.currency, settings.currencies)}</span>
                  </div>
                </div>
              </>
            ) : repair ? (
              <div style={{ fontSize: '12px', marginBottom: '16px' }}>
                <div style={{ marginBottom: '10px', padding: '10px', border: '1px solid #E4E4E7', borderRadius: '6px' }}>
                  <div><strong>IMEI / التسلسلي:</strong> <span className="font-mono-num">{repair.imei || '—'}</span></div>
                  <div style={{ marginTop: '6px' }}><strong>العطل المبلغ عنه:</strong> {repair.issueDescription}</div>
                  {repair.diagnosisNotes && (
                    <div style={{ marginTop: '6px' }}><strong>ملاحظات الفحص:</strong> {repair.diagnosisNotes}</div>
                  )}
                </div>

                {repair.partsUsed.length > 0 && (
                  <div style={{ marginBottom: '10px' }}>
                    <strong>قطع الغيار المستخدمة:</strong>
                    <ul style={{ marginTop: '4px', paddingRight: '16px' }}>
                      {repair.partsUsed.map((part, idx) => (
                        <li key={idx}>
                          {part.name} × {part.qty} ({formatMoney(part.salePriceBase * part.qty, repair.currency, settings.currencies)})
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <div style={{ borderTop: '2px solid #09090B', paddingTop: '10px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                    <span>التكلفة الإجمالية للصيانة:</span>
                    <strong className="font-mono-num">{formatMoney(repair.totalBase, repair.currency, settings.currencies)}</strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                    <span>المدفوع / العربون:</span>
                    <span className="font-mono-num">{formatMoney(repair.depositBase, repair.currency, settings.currencies)}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, fontSize: '14px' }}>
                    <span>المتبقي عند الاستلام:</span>
                    <span className="font-mono-num">{formatMoney(Math.max(0, repair.totalBase - repair.depositBase), repair.currency, settings.currencies)}</span>
                  </div>
                </div>
              </div>
            ) : null}

            {/* Footer (div:nth-of-type(4)) — synced with saved storeName */}
            <div
              style={{
                marginTop: '18px',
                paddingTop: '12px',
                borderTop: '1px dashed #D4D4D8',
                textAlign: 'center',
                fontSize: '11px',
                color: '#52525B',
              }}
            >
              {resolvedFooter}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
