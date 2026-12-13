import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpCircle,
  Camera,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Download,
  Edit3,
  FileDown,
  FileSpreadsheet,
  FileText,
  Hash,
  Plus,
  QrCode,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import {
  PRODUCT_CATEGORY_LABELS,
  Product,
  ProductCategory,
  formatMoney,
  parseArabicNumber,
} from '../types/erp';
import {
  SaveMethodPreference,
  buildInventoryExcelBlob,
  buildInventoryPdfBlob,
  buildInventoryWordBlob,
  saveFileBestWay,
} from '../utils/exportFiles';
import { BackToHomeButton } from './BackToHomeButton';

interface InventoryViewProps {
  onBack: () => void;
  initialMode?: 'list' | 'form';
  navVersion?: number;
}

interface CustomCategory {
  id: string;
  label: string;
  baseCategory: ProductCategory;
}

const CUSTOM_CATEGORIES_STORAGE_KEY = 'taj_custom_categories_v1';

interface BarcodeDetectorResult {
  rawValue: string;
}

interface BarcodeDetectorInstance {
  detect: (source: HTMLVideoElement) => Promise<BarcodeDetectorResult[]>;
}

interface BarcodeDetectorConstructor {
  new (options?: { formats?: string[] }): BarcodeDetectorInstance;
}

function generateNumericBarcode(): string {
  const randomDigits = Math.floor(100000000000 + Math.random() * 900000000000);
  return String(randomDigits);
}

export const InventoryView: React.FC<InventoryViewProps> = ({
  onBack,
  initialMode = 'list',
  navVersion = 0,
}) => {
  const { hasPermission } = useAuth();
  const {
    settings,
    activeCurrency,
    products,
    suppliers,
    lowStockProducts,
    outOfStockProducts,
    saveProduct,
    deleteProduct,
    restockProduct,
  } = useData();

  const canEdit = hasPermission('inventory_edit');

  const [viewMode, setViewMode] = useState<'list' | 'form'>(
    canEdit && initialMode === 'form' ? 'form' : 'list'
  );
  const [cameFromHome, setCameFromHome] = useState(initialMode === 'form');

  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState<'all' | ProductCategory>('all');
  const [stockFilter, setStockFilter] = useState<'all' | 'low'>('all');

  const [editing, setEditing] = useState<Product | null>(null);
  const [restocking, setRestocking] = useState<Product | null>(null);

  // Custom Categories (mapped to valid Firestore ProductCategory)
  const [customCategories, setCustomCategories] = useState<CustomCategory[]>(() => {
    try {
      const raw = localStorage.getItem(CUSTOM_CATEGORIES_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw) as CustomCategory[];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const [showAddCategoryModal, setShowAddCategoryModal] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [newCatBase, setNewCatBase] = useState<ProductCategory>('accessories');

  // Form states
  const [sku, setSku] = useState('');
  const [name, setName] = useState('');
  const [selectedCategoryValue, setSelectedCategoryValue] = useState<string>('phones');
  const [costPrice, setCostPrice] = useState('');
  const [salePrice, setSalePrice] = useState('');
  const [stock, setStock] = useState('');
  const [showMore, setShowMore] = useState(false);
  const [imei, setImei] = useState('');
  const [minStock, setMinStock] = useState('2');
  const [warrantyMonths, setWarrantyMonths] = useState('12');
  const [supplierId, setSupplierId] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);

  // Scanner modal states
  const [showScanner, setShowScanner] = useState(false);
  const [scannerStatus, setScannerStatus] = useState<string>('جاري تشغيل الكاميرا...');
  const [manualScanCode, setManualScanCode] = useState('');
  const videoRef = useRef<HTMLVideoElement | null>(null);

  // Excel import modal states
  const [showExcelModal, setShowExcelModal] = useState(false);
  const [importingExcel, setImportingExcel] = useState(false);
  const [excelFeedback, setExcelFeedback] = useState<string | null>(null);
  const [excelError, setExcelError] = useState<string | null>(null);
  const [exportingType, setExportingType] = useState<'pdf' | 'word' | 'excel' | null>(null);
  const excelInputRef = useRef<HTMLInputElement | null>(null);

  // Restock states
  const [addedQty, setAddedQty] = useState('5');
  const [restockCost, setRestockCost] = useState('0');
  const [restockSupplierId, setRestockSupplierId] = useState('');
  const [logExpense, setLogExpense] = useState(true);
  const [restockNotes, setRestockNotes] = useState('');

  const resetFormForCreate = () => {
    setFormError(null);
    setFormSuccess(null);
    setEditing(null);
    setSku('');
    setName('');
    setSelectedCategoryValue('phones');
    setCostPrice('');
    setSalePrice('');
    setStock('');
    setShowMore(false);
    setImei('');
    setMinStock('2');
    setWarrantyMonths('12');
    setSupplierId(suppliers[0]?.id || '');
  };

  useEffect(() => {
    if (initialMode === 'form' && canEdit) {
      resetFormForCreate();
      setViewMode('form');
      setCameFromHome(true);
    } else {
      setViewMode('list');
      setCameFromHome(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialMode, navVersion, canEdit]);

  // Camera Barcode Scanner Lifecycle
  useEffect(() => {
    if (!showScanner) return;
    let cancelled = false;
    let stream: MediaStream | null = null;
    let timerId: number | null = null;

    const startCamera = async () => {
      try {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          setScannerStatus('الكاميرا غير مدعومة في هذا المتصفح، يمكنك المسح بجهاز الباركود أو الإدخال أدناه.');
          return;
        }
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }

        const DetectorCtor = (
          window as unknown as { BarcodeDetector?: BarcodeDetectorConstructor }
        ).BarcodeDetector;

        if (!DetectorCtor) {
          setScannerStatus('تم فتح الكاميرا. إذا لم يدعم المتصفح القراءة التلقائية استخدم قارئ الباركود أو الإدخال أدناه.');
          return;
        }

        const detector = new DetectorCtor({
          formats: ['ean_13', 'ean_8', 'code_128', 'code_39', 'qr_code', 'upc_a', 'upc_e'],
        });
        setScannerStatus('وجّه الكاميرا نحو الباركود أو رمز QR...');

        timerId = window.setInterval(async () => {
          if (cancelled || !videoRef.current || videoRef.current.readyState < 2) return;
          try {
            const codes = await detector.detect(videoRef.current);
            if (codes.length > 0 && codes[0].rawValue) {
              setSku(codes[0].rawValue.trim());
              setShowScanner(false);
            }
          } catch {
            // Keep scanning
          }
        }, 220);
      } catch {
        setScannerStatus('تعذر الوصول للكاميرا. يمكنك استخدام قارئ الباركود USB أو كتابة الرمز أدناه.');
      }
    };

    void startCamera();

    return () => {
      cancelled = true;
      if (timerId !== null) window.clearInterval(timerId);
      if (stream) {
        stream.getTracks().forEach((track) => track.stop());
      }
    };
  }, [showScanner]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (catFilter !== 'all' && p.category !== catFilter) return false;
      if (stockFilter === 'low' && p.stock > p.minStock) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        p.imei.toLowerCase().includes(q)
      );
    });
  }, [products, search, catFilter, stockFilter]);

  const openCreateView = () => {
    resetFormForCreate();
    setCameFromHome(false);
    setViewMode('form');
  };

  const openEditView = (prod: Product) => {
    setFormError(null);
    setFormSuccess(null);
    setEditing(prod);
    setSku(prod.sku);
    setName(prod.name);
    const matchingCustom = customCategories.find((c) => c.label === prod.brand);
    setSelectedCategoryValue(matchingCustom ? `custom:${matchingCustom.id}` : prod.category);
    setCostPrice(String(prod.costPrice));
    setSalePrice(String(prod.salePrice));
    setStock(String(prod.stock));
    setImei(prod.imei);
    setMinStock(String(prod.minStock));
    setWarrantyMonths(String(prod.warrantyMonths));
    setSupplierId(prod.supplierId);
    setShowMore(Boolean(prod.imei || prod.supplierId || prod.minStock !== 2 || prod.warrantyMonths !== 12));
    setCameFromHome(false);
    setViewMode('form');
  };

  const handleFormBack = () => {
    if (cameFromHome) {
      onBack();
    } else {
      setViewMode('list');
    }
  };

  const resolveCategoryPayload = (
    value: string
  ): { category: ProductCategory; brand: string } => {
    if (value.startsWith('custom:')) {
      const id = value.replace('custom:', '');
      const custom = customCategories.find((c) => c.id === id);
      if (custom) {
        return { category: custom.baseCategory, brand: custom.label };
      }
    }
    return {
      category: (value as ProductCategory) || 'phones',
      brand: editing?.brand && editing.brand !== 'عام' ? editing.brand : 'عام',
    };
  };

  const handleAddCustomCategory = (e: React.FormEvent) => {
    e.preventDefault();
    const label = newCatName.trim().slice(0, 60);
    if (!label) return;
    const existing = customCategories.find(
      (c) => c.label.toLowerCase() === label.toLowerCase()
    );
    if (existing) {
      setSelectedCategoryValue(`custom:${existing.id}`);
      setShowAddCategoryModal(false);
      setNewCatName('');
      return;
    }
    const nextCat: CustomCategory = {
      id: `cat_${Date.now().toString(36)}`,
      label,
      baseCategory: newCatBase,
    };
    const updated = [...customCategories, nextCat];
    setCustomCategories(updated);
    try {
      localStorage.setItem(CUSTOM_CATEGORIES_STORAGE_KEY, JSON.stringify(updated));
    } catch {
      // Ignore storage quota errors
    }
    setSelectedCategoryValue(`custom:${nextCat.id}`);
    setNewCatName('');
    setShowAddCategoryModal(false);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit || saving) return;
    setSaving(true);
    setFormError(null);
    setFormSuccess(null);

    try {
      const { category, brand } = resolveCategoryPayload(selectedCategoryValue);
      const finalSku = sku.trim() || `SKU-${Date.now().toString().slice(-6)}`;
      await saveProduct(
        {
          sku: finalSku,
          name,
          brand,
          category,
          imei,
          costPrice: parseArabicNumber(costPrice) || 0,
          salePrice: parseArabicNumber(salePrice) || 0,
          stock: parseArabicNumber(stock) || 0,
          minStock: parseArabicNumber(minStock) || 0,
          warrantyMonths: parseArabicNumber(warrantyMonths) || 0,
          supplierId,
        },
        editing?.id
      );

      if (editing) {
        setViewMode('list');
      } else {
        setFormSuccess('تمت إضافة المنتج وحفظه في المخزون بنجاح');
        setSku('');
        setName('');
        setCostPrice('');
        setSalePrice('');
        setStock('');
        setImei('');
        setTimeout(() => setFormSuccess(null), 3500);
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'تعذر حفظ الصنف');
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadExcelTemplate = () => {
    const sampleRows = [
      {
        الباركود: '629104150021',
        'اسم المنتج': 'iPhone 15 Pro 256GB',
        الفئة: 'هواتف جديدة',
        'سعر التكلفة': 1350000,
        'سعر البيع': 1500000,
        الكمية: 3,
        'حد التنبيه': 1,
        الضمان: 12,
        IMEI: '',
      },
    ];
    const ws = XLSX.utils.json_to_sheet(sampleRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'المنتجات');
    XLSX.writeFile(wb, 'نموذج_استيراد_المنتجات.xlsx');
  };

  const mapExcelCategory = (raw: string): { category: ProductCategory; brand: string } => {
    const val = raw.trim().toLowerCase();
    if (!val) return { category: 'phones', brand: 'عام' };
    if (val.includes('مستعمل') || val === 'used_phones') {
      return { category: 'used_phones', brand: 'عام' };
    }
    if (val.includes('اكسسوار') || val.includes('إكسسوار') || val === 'accessories') {
      return { category: 'accessories', brand: 'عام' };
    }
    if (val.includes('قطع') || val.includes('صيانة') || val === 'parts') {
      return { category: 'parts', brand: 'عام' };
    }
    if (val.includes('هاتف') || val.includes('جديد') || val === 'phones') {
      return { category: 'phones', brand: 'عام' };
    }
    return { category: 'accessories', brand: raw.trim().slice(0, 60) };
  };

  const handleExcelFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || importingExcel) return;

    setImportingExcel(true);
    setExcelError(null);
    setExcelFeedback(null);

    try {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: 'array' });
      const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(firstSheet, { defval: '' });

      if (rows.length === 0) {
        setExcelError('الملف فارغ ولا يحتوي على بيانات منتجات.');
        return;
      }

      let importedCount = 0;
      let skippedCount = 0;

      for (let idx = 0; idx < rows.length; idx++) {
        const row = rows[idx];
        const rawName = String(
          row['اسم المنتج'] ?? row['الاسم'] ?? row['الصنف'] ?? row['name'] ?? row['Name'] ?? ''
        ).trim();

        if (!rawName) {
          skippedCount++;
          continue;
        }

        const rawSku = String(
          row['باركود المنتج'] ?? row['الباركود'] ?? row['باركود'] ?? row['sku'] ?? row['SKU'] ?? row['barcode'] ?? ''
        ).trim();
        const rawCat = String(row['الفئة'] ?? row['التصنيف'] ?? row['category'] ?? '').trim();
        const { category, brand } = mapExcelCategory(rawCat);
        const costVal = parseArabicNumber(
          String(row['سعر التكلفة'] ?? row['التكلفة'] ?? row['costPrice'] ?? row['cost'] ?? '0')
        );
        const saleVal = parseArabicNumber(
          String(row['سعر البيع'] ?? row['السعر'] ?? row['salePrice'] ?? row['price'] ?? '0')
        );
        const stockVal = parseArabicNumber(
          String(row['الكمية'] ?? row['المخزون'] ?? row['stock'] ?? row['qty'] ?? '1')
        );
        const minStockVal = parseArabicNumber(
          String(row['حد التنبيه'] ?? row['minStock'] ?? '2')
        );
        const warrantyVal = parseArabicNumber(
          String(row['الضمان'] ?? row['warrantyMonths'] ?? '12')
        );
        const imeiVal = String(row['IMEI'] ?? row['imei'] ?? '').trim();

        await saveProduct({
          sku: rawSku || `XLS-${Date.now().toString().slice(-5)}-${idx + 1}`,
          name: rawName,
          brand,
          category,
          imei: imeiVal,
          costPrice: Math.max(0, costVal || 0),
          salePrice: Math.max(0, saleVal || 0),
          stock: Math.max(0, stockVal || 0),
          minStock: Math.max(0, minStockVal || 0),
          warrantyMonths: Math.max(0, Math.min(120, warrantyVal || 0)),
          supplierId: '',
        });
        importedCount++;
      }

      if (importedCount === 0) {
        setExcelError('لم يتم العثور على صفوف صالحة تحتوي على عمود "اسم المنتج".');
      } else {
        setExcelFeedback(
          `تم استيراد ${importedCount} منتج بنجاح${skippedCount > 0 ? ` (تم تخطي ${skippedCount} صف فارغ)` : ''}.`
        );
      }
    } catch (err) {
      setExcelError(err instanceof Error ? err.message : 'تعذر قراءة ملف Excel');
    } finally {
      setImportingExcel(false);
    }
  };

  const openRestock = (prod: Product) => {
    setFormError(null);
    setRestocking(prod);
    setAddedQty('5');
    setRestockCost(String(prod.costPrice));
    setRestockSupplierId(prod.supplierId || suppliers[0]?.id || '');
    setLogExpense(true);
    setRestockNotes('');
  };

  const handleRestock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!restocking || !canEdit || saving) return;
    setSaving(true);
    setFormError(null);
    try {
      await restockProduct({
        product: restocking,
        addedQty: Math.max(1, parseArabicNumber(addedQty) || 1),
        unitCostBase: Math.max(0, parseArabicNumber(restockCost) || 0),
        supplierId: restockSupplierId,
        logExpense,
        notes: restockNotes,
      });
      setRestocking(null);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'تعذر تأكيد التوريد');
    } finally {
      setSaving(false);
    }
  };

  const getSavePref = (): SaveMethodPreference => {
    try {
      const p = localStorage.getItem('taj_save_method_pref_v1');
      if (p === 'auto' || p === 'download' || p === 'share') return p;
    } catch {
      // Ignore storage error
    }
    return 'auto';
  };

  const handleExportInventoryExcel = async () => {
    setExportingType('excel');
    try {
      const { blob, filename } = buildInventoryExcelBlob(filtered, settings, activeCurrency);
      await saveFileBestWay(blob, filename, getSavePref());
    } finally {
      setExportingType(null);
    }
  };

  const handleExportInventoryWord = async () => {
    setExportingType('word');
    try {
      const { blob, filename } = await buildInventoryWordBlob(filtered, settings, activeCurrency);
      await saveFileBestWay(blob, filename, getSavePref());
    } finally {
      setExportingType(null);
    }
  };

  const handleExportInventoryPdf = async () => {
    setExportingType('pdf');
    try {
      const { blob, filename } = await buildInventoryPdfBlob(filtered, settings, activeCurrency);
      await saveFileBestWay(blob, filename, getSavePref());
    } finally {
      setExportingType(null);
    }
  };

  const totalAlerts = lowStockProducts.length + outOfStockProducts.length;

  return (
    <div className="space-y-6">
      {viewMode === 'form' && canEdit ? (
        /* Full-Page Add / Edit Product Layout matching reference */
        <div className="max-w-2xl mx-auto space-y-5">
          {/* Top Action Bar */}
          <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-2xl border border-[#E6DFCE] dark:border-[#D4AF37]/25 bg-[#FAF8F4] dark:bg-[#111115]">
            <button
              type="button"
              onClick={handleFormBack}
              className="w-10 h-10 rounded-xl border border-[#E6DFCE] dark:border-zinc-700 bg-white dark:bg-[#18181D] hover:border-[#D4AF37] flex items-center justify-center cursor-pointer"
              aria-label="رجوع"
            >
              <ChevronRight className="w-5 h-5" />
            </button>

            <h1 className="text-base sm:text-lg font-bold font-display">
              {editing ? 'تعديل المنتج' : 'إضافة منتج'}
            </h1>

            <button
              type="button"
              onClick={() => {
                setExcelError(null);
                setExcelFeedback(null);
                setShowExcelModal(true);
              }}
              className="w-10 h-10 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white flex items-center justify-center shadow-sm transition-colors cursor-pointer"
              title="استيراد منتجات من ملف Excel"
              aria-label="استيراد منتجات من ملف Excel"
            >
              <FileSpreadsheet className="w-5 h-5" />
            </button>
          </div>

          <form
            onSubmit={(e) => void handleSave(e)}
            className="rounded-2xl border border-[#E6DFCE] dark:border-[#D4AF37]/25 bg-white dark:bg-[#111115] p-4 sm:p-6 space-y-4 text-sm"
          >
            {/* Barcode Row with Scanner & Auto-Generate Buttons */}
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                باركود المنتج
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={sku}
                  onChange={(e) => setSku(e.target.value)}
                  placeholder="باركود المنتج"
                  className="flex-1 min-w-0 px-4 py-3 rounded-xl border border-[#E6DFCE] dark:border-zinc-700 bg-[#FAF8F4] dark:bg-[#09090B] font-mono-num text-sm"
                />
                <button
                  type="button"
                  onClick={() => {
                    setManualScanCode('');
                    setShowScanner(true);
                  }}
                  title="مسح الباركود بالكاميرا"
                  aria-label="مسح الباركود بالكاميرا"
                  className="w-11 h-11 rounded-xl bg-[#D4AF37] hover:bg-[#E5C158] text-[#09090B] flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                >
                  <QrCode className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={() => setSku(generateNumericBarcode())}
                  title="توليد باركود تلقائي"
                  aria-label="توليد باركود تلقائي"
                  className="w-11 h-11 rounded-xl bg-[#D4AF37] hover:bg-[#E5C158] text-[#09090B] flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                >
                  <Hash className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Product Name */}
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                اسم المنتج *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="اسم المنتج"
                className="w-full px-4 py-3 rounded-xl border border-[#E6DFCE] dark:border-zinc-700 bg-[#FAF8F4] dark:bg-[#09090B] text-sm"
              />
            </div>

            {/* Category Row with Add Category Button */}
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                الفئة *
              </label>
              <div className="flex items-center gap-2">
                <select
                  value={selectedCategoryValue}
                  onChange={(e) => setSelectedCategoryValue(e.target.value)}
                  className="flex-1 min-w-0 px-4 py-3 rounded-xl border border-[#E6DFCE] dark:border-zinc-700 bg-[#FAF8F4] dark:bg-[#09090B] text-sm cursor-pointer"
                >
                  {(Object.keys(PRODUCT_CATEGORY_LABELS) as ProductCategory[]).map((k) => (
                    <option key={k} value={k}>
                      {PRODUCT_CATEGORY_LABELS[k]}
                    </option>
                  ))}
                  {customCategories.map((c) => (
                    <option key={c.id} value={`custom:${c.id}`}>
                      {c.label} ({PRODUCT_CATEGORY_LABELS[c.baseCategory]})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setShowAddCategoryModal(true)}
                  title="إضافة فئة جديدة"
                  aria-label="إضافة فئة جديدة"
                  className="w-11 h-11 rounded-xl bg-[#D4AF37] hover:bg-[#E5C158] text-[#09090B] flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                >
                  <Plus className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Cost Price */}
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                سعر التكلفة ({settings.baseCurrency}) *
              </label>
              <input
                type="number"
                min="0"
                step="any"
                required
                value={costPrice}
                onChange={(e) => setCostPrice(e.target.value)}
                placeholder="سعر التكلفة"
                className="w-full px-4 py-3 rounded-xl border border-[#E6DFCE] dark:border-zinc-700 bg-[#FAF8F4] dark:bg-[#09090B] font-mono-num text-sm"
              />
            </div>

            {/* Sale Price */}
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                سعر البيع ({settings.baseCurrency}) *
              </label>
              <input
                type="number"
                min="0"
                step="any"
                required
                value={salePrice}
                onChange={(e) => setSalePrice(e.target.value)}
                placeholder="سعر البيع"
                className="w-full px-4 py-3 rounded-xl border border-[#E6DFCE] dark:border-zinc-700 bg-[#FAF8F4] dark:bg-[#09090B] font-mono-num text-sm"
              />
            </div>

            {/* Quantity */}
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                الكمية *
              </label>
              <input
                type="number"
                min="0"
                required
                value={stock}
                onChange={(e) => setStock(e.target.value)}
                placeholder="الكمية"
                className="w-full px-4 py-3 rounded-xl border border-[#E6DFCE] dark:border-zinc-700 bg-[#FAF8F4] dark:bg-[#09090B] font-mono-num text-sm"
              />
            </div>

            {/* Show More Expandable Toggle */}
            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={() => setShowMore((prev) => !prev)}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-[#B8860B] dark:text-[#D4AF37] hover:underline py-1.5 cursor-pointer"
              >
                <span>{showMore ? 'إخفاء المزيد' : 'عرض المزيد'}</span>
                {showMore ? (
                  <ChevronUp className="w-4 h-4" />
                ) : (
                  <ChevronDown className="w-4 h-4" />
                )}
              </button>
            </div>

            {showMore && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-[#E6DFCE] dark:border-zinc-800">
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    IMEI / الرقم التسلسلي
                  </label>
                  <input
                    type="text"
                    value={imei}
                    onChange={(e) => setImei(e.target.value)}
                    placeholder="IMEI اختياري"
                    className="w-full px-4 py-2.5 rounded-xl border border-[#E6DFCE] dark:border-zinc-700 bg-[#FAF8F4] dark:bg-[#09090B] font-mono-num text-sm"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    حد التنبيه لانخفاض المخزون
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={minStock}
                    onChange={(e) => setMinStock(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl border border-[#E6DFCE] dark:border-zinc-700 bg-[#FAF8F4] dark:bg-[#09090B] font-mono-num text-sm"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    الضمان (بالأشهر)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="120"
                    value={warrantyMonths}
                    onChange={(e) => setWarrantyMonths(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl border border-[#E6DFCE] dark:border-zinc-700 bg-[#FAF8F4] dark:bg-[#09090B] font-mono-num text-sm"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    المورد
                  </label>
                  <select
                    value={supplierId}
                    onChange={(e) => setSupplierId(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl border border-[#E6DFCE] dark:border-zinc-700 bg-[#FAF8F4] dark:bg-[#09090B] text-sm"
                  >
                    <option value="">بدون مورد محدد</option>
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.companyName}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {formError && (
              <div className="p-3 rounded-xl border border-red-300 dark:border-red-500/40 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300">
                {formError}
              </div>
            )}

            {formSuccess && (
              <div className="p-3 rounded-xl border border-emerald-300 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/30 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
                <Check className="w-4 h-4 shrink-0" />
                <span>{formSuccess}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={saving}
              className="w-full py-3.5 rounded-xl bg-[#D4AF37] hover:bg-[#E5C158] text-[#09090B] text-sm font-bold transition-colors disabled:opacity-60 cursor-pointer"
            >
              {saving ? 'جاري الحفظ...' : editing ? 'حفظ التعديلات' : 'إضافة منتج'}
            </button>
          </form>
        </div>
      ) : (
        /* Inventory List Mode */
        <>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <BackToHomeButton onBack={onBack} />

            <div className="flex flex-wrap items-center gap-2.5">
              {totalAlerts > 0 && (
                <button
                  onClick={() => setStockFilter((prev) => (prev === 'low' ? 'all' : 'low'))}
                  className={`inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                    stockFilter === 'low'
                      ? 'border-amber-500 bg-amber-500 text-black'
                      : 'border-amber-400/50 bg-amber-500/10 text-amber-600 dark:text-amber-400'
                  }`}
                >
                  <AlertTriangle className="w-4 h-4" />
                  <span>
                    {stockFilter === 'low'
                      ? 'عرض كل الأصناف'
                      : `تنبيهات المخزون (${totalAlerts})`}
                  </span>
                </button>
              )}
              {filtered.length > 0 && (
                <div className="inline-flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void handleExportInventoryPdf()}
                    disabled={exportingType !== null}
                    title="حفظ المخزون كملف PDF"
                    className="inline-flex items-center gap-1 px-3 py-2.5 rounded-xl bg-[#09090B] dark:bg-white text-white dark:text-[#09090B] text-xs font-bold cursor-pointer"
                  >
                    <FileDown className="w-3.5 h-3.5" />
                    <span>{exportingType === 'pdf' ? '...' : 'PDF'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleExportInventoryWord()}
                    disabled={exportingType !== null}
                    title="حفظ المخزون كملف Word"
                    className="inline-flex items-center gap-1 px-3 py-2.5 rounded-xl border border-[#D4AF37]/50 text-[#B8860B] dark:text-[#D4AF37] hover:bg-[#D4AF37]/10 text-xs font-bold cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>{exportingType === 'word' ? '...' : 'Word'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleExportInventoryExcel()}
                    disabled={exportingType !== null}
                    title="حفظ المخزون كملف Excel"
                    className="inline-flex items-center gap-1 px-3 py-2.5 rounded-xl border border-[#D4AF37]/50 text-[#B8860B] dark:text-[#D4AF37] hover:bg-[#D4AF37]/10 text-xs font-bold cursor-pointer"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    <span>{exportingType === 'excel' ? '...' : 'Excel'}</span>
                  </button>
                </div>
              )}
              {canEdit && (
                <>
                  <button
                    onClick={() => {
                      setExcelError(null);
                      setExcelFeedback(null);
                      setShowExcelModal(true);
                    }}
                    className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors cursor-pointer"
                  >
                    <FileSpreadsheet className="w-4 h-4" />
                    <span>استيراد Excel</span>
                  </button>
                  <button
                    onClick={openCreateView}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#D4AF37] hover:bg-[#E5C158] text-[#09090B] text-xs font-bold transition-colors cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>إضافة منتج جديد</span>
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Filters */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-0 w-full sm:w-auto sm:min-w-[240px] max-w-md">
              <Search className="w-4 h-4 absolute right-3.5 top-1/2 -translate-y-1/2 text-zinc-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="بحث بالاسم، الفئة، الباركود، أو IMEI..."
                className="w-full pr-10 pl-4 py-2.5 rounded-xl border border-[#E6DFCE] dark:border-[#D4AF37]/25 bg-white dark:bg-[#111115] text-sm"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(['all', 'phones', 'used_phones', 'accessories', 'parts'] as const).map((cat) => (
                <button
                  key={cat}
                  onClick={() => setCatFilter(cat)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    catFilter === cat
                      ? 'bg-[#09090B] text-white dark:bg-[#D4AF37] dark:text-[#09090B]'
                      : 'border border-[#E6DFCE] dark:border-zinc-800 text-zinc-700 dark:text-zinc-300'
                  }`}
                >
                  {cat === 'all' ? 'الكل' : PRODUCT_CATEGORY_LABELS[cat]}
                </button>
              ))}
            </div>
          </div>

          {/* Table / Responsive Cards */}
          <div className="border border-[#E6DFCE] dark:border-[#D4AF37]/20 bg-white dark:bg-[#111115] rounded-2xl overflow-hidden">
            {filtered.length === 0 ? (
              <div className="p-12 text-center text-sm text-zinc-500">
                لا توجد أصناف مطابقة للعرض.
              </div>
            ) : (
              <div className="w-full">
                {/* Mobile & Tablet Full-Info List (Zero Horizontal Scroll) */}
                <div className="lg:hidden divide-y divide-[#E6DFCE]/60 dark:divide-zinc-800/80">
                  {filtered.map((prod) => {
                    const isOut = prod.stock <= 0;
                    const isLow = prod.stock > 0 && prod.stock <= prod.minStock;
                    return (
                      <div key={prod.id} className="p-4 space-y-3">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0 space-y-0.5">
                            <div className="font-bold break-words">{prod.name}</div>
                            <div className="text-xs text-zinc-500 dark:text-zinc-400">
                              {PRODUCT_CATEGORY_LABELS[prod.category]}
                              {' · '}
                              {prod.brand && prod.brand !== 'عام' ? `${prod.brand} · ` : ''}
                              ضمان {prod.warrantyMonths} شهر
                            </div>
                          </div>
                          <span
                            className={`shrink-0 text-xs font-mono-num font-bold ${
                              isOut
                                ? 'text-red-600 dark:text-red-400'
                                : isLow
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : 'text-emerald-600 dark:text-emerald-400'
                            }`}
                          >
                            المخزون: {prod.stock} / {prod.minStock}
                          </span>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                          <div>
                            <span className="text-zinc-500 dark:text-zinc-400">SKU / IMEI: </span>
                            <span className="font-mono-num break-all">
                              {prod.sku}
                              {prod.imei ? ` · ${prod.imei}` : ''}
                            </span>
                          </div>
                          <div>
                            <span className="text-zinc-500 dark:text-zinc-400">التكلفة: </span>
                            <span className="font-mono-num font-semibold">
                              {formatMoney(prod.costPrice, activeCurrency, settings.currencies)}
                            </span>
                          </div>
                          <div>
                            <span className="text-zinc-500 dark:text-zinc-400">سعر البيع: </span>
                            <span className="font-mono-num font-bold text-[#B8860B] dark:text-[#D4AF37]">
                              {formatMoney(prod.salePrice, activeCurrency, settings.currencies)}
                            </span>
                          </div>
                        </div>

                        {canEdit && (
                          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                            <button
                              onClick={() => openRestock(prod)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#D4AF37]/40 text-[#B8860B] dark:text-[#D4AF37] hover:bg-[#D4AF37]/10 text-xs font-semibold cursor-pointer"
                            >
                              <ArrowUpCircle className="w-3.5 h-3.5" />
                              <span>توريد</span>
                            </button>
                            <button
                              onClick={() => openEditView(prod)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E6DFCE] dark:border-zinc-700 hover:border-[#D4AF37] text-xs cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>تعديل</span>
                            </button>
                            <button
                              onClick={() => void deleteProduct(prod.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-300 dark:border-red-500/30 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 text-xs cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>حذف</span>
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Desktop Full-Width Table */}
                <table className="hidden lg:table w-full text-sm">
                  <thead>
                    <tr className="border-b border-[#E6DFCE] dark:border-zinc-800 bg-[#FAF8F4] dark:bg-[#16161B] text-xs text-zinc-500 dark:text-zinc-400">
                      <th className="text-right py-3 px-4 font-semibold">الصنف</th>
                      <th className="text-right py-3 px-3 font-semibold">التصنيف</th>
                      <th className="text-right py-3 px-3 font-semibold">SKU / IMEI</th>
                      <th className="text-left py-3 px-3 font-semibold">التكلفة</th>
                      <th className="text-left py-3 px-3 font-semibold">سعر البيع</th>
                      <th className="text-center py-3 px-3 font-semibold">المخزون</th>
                      {canEdit && <th className="text-left py-3 px-4 font-semibold">إجراءات</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E6DFCE]/60 dark:divide-zinc-800/80">
                    {filtered.map((prod) => {
                      const isOut = prod.stock <= 0;
                      const isLow = prod.stock > 0 && prod.stock <= prod.minStock;
                      return (
                        <tr key={prod.id} className="hover:bg-[#FAF8F4] dark:hover:bg-zinc-900/50">
                          <td className="py-3 px-4">
                            <div className="font-bold">{prod.name}</div>
                            <div className="text-xs text-zinc-500 dark:text-zinc-400">
                              {prod.brand && prod.brand !== 'عام' ? `${prod.brand} · ` : ''}
                              ضمان {prod.warrantyMonths} شهر
                            </div>
                          </td>
                          <td className="py-3 px-3 text-xs">
                            {PRODUCT_CATEGORY_LABELS[prod.category]}
                          </td>
                          <td className="py-3 px-3 font-mono-num text-xs break-all">
                            <div>{prod.sku}</div>
                            {prod.imei && <div className="text-zinc-500">{prod.imei}</div>}
                          </td>
                          <td className="py-3 px-3 text-left font-mono-num text-xs whitespace-nowrap">
                            {formatMoney(prod.costPrice, activeCurrency, settings.currencies)}
                          </td>
                          <td className="py-3 px-3 text-left font-mono-num font-bold text-[#B8860B] dark:text-[#D4AF37] whitespace-nowrap">
                            {formatMoney(prod.salePrice, activeCurrency, settings.currencies)}
                          </td>
                          <td className="py-3 px-3 text-center font-mono-num text-xs font-bold whitespace-nowrap">
                            <span
                              className={
                                isOut
                                  ? 'text-red-600 dark:text-red-400'
                                  : isLow
                                    ? 'text-amber-600 dark:text-amber-400'
                                    : 'text-emerald-600 dark:text-emerald-400'
                              }
                            >
                              {prod.stock} / {prod.minStock}
                            </span>
                          </td>
                          {canEdit && (
                            <td className="py-3 px-4 text-left whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  onClick={() => openRestock(prod)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#D4AF37]/40 text-[#B8860B] dark:text-[#D4AF37] hover:bg-[#D4AF37]/10 text-xs font-semibold cursor-pointer"
                                  title="توريد وزيادة المخزون"
                                >
                                  <ArrowUpCircle className="w-3.5 h-3.5" />
                                  <span>توريد</span>
                                </button>
                                <button
                                  onClick={() => openEditView(prod)}
                                  className="p-1.5 rounded-lg border border-[#E6DFCE] dark:border-zinc-700 hover:border-[#D4AF37] cursor-pointer"
                                  title="تعديل"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  onClick={() => void deleteProduct(prod.id)}
                                  className="p-1.5 rounded-lg border border-red-300 dark:border-red-500/30 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                                  title="حذف"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {/* Barcode / QR Scanner Modal */}
      {showScanner && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-md rounded-2xl border border-[#E6DFCE] dark:border-[#D4AF37]/30 bg-white dark:bg-[#111115] p-5 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#E6DFCE] dark:border-zinc-800">
              <div className="flex items-center gap-2">
                <Camera className="w-4 h-4 text-[#B8860B] dark:text-[#D4AF37]" />
                <h2 className="text-base font-bold font-display">مسح باركود المنتج</h2>
              </div>
              <button
                type="button"
                onClick={() => setShowScanner(false)}
                className="p-1.5 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="w-full aspect-video rounded-xl bg-black object-cover border border-[#D4AF37]/30"
            />

            <p className="text-xs text-zinc-600 dark:text-zinc-400">{scannerStatus}</p>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (manualScanCode.trim()) {
                  setSku(manualScanCode.trim());
                  setShowScanner(false);
                }
              }}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                autoFocus
                value={manualScanCode}
                onChange={(e) => setManualScanCode(e.target.value)}
                placeholder="أو امسح بقارئ USB / أدخل الرمز هنا..."
                className="flex-1 px-3.5 py-2 rounded-xl border border-[#E6DFCE] dark:border-zinc-700 bg-[#FAF8F4] dark:bg-[#09090B] font-mono-num text-xs"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-[#D4AF37] text-[#09090B] text-xs font-bold cursor-pointer"
              >
                اعتماد
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Add Custom Category Modal */}
      {showAddCategoryModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-md rounded-2xl border border-[#E6DFCE] dark:border-[#D4AF37]/30 bg-white dark:bg-[#111115] p-5 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#E6DFCE] dark:border-zinc-800">
              <h2 className="text-base font-bold font-display">إضافة فئة جديدة</h2>
              <button
                type="button"
                onClick={() => setShowAddCategoryModal(false)}
                className="p-1.5 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddCustomCategory} className="space-y-3.5 text-sm">
              <div>
                <label className="block text-xs font-semibold mb-1">اسم الفئة الجديدة *</label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  placeholder="مثال: شواحن سريعة، كفرات، سماعات..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E6DFCE] dark:border-zinc-700 bg-[#FAF8F4] dark:bg-[#09090B]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">التصنيف الرئيسي المرتبط</label>
                <select
                  value={newCatBase}
                  onChange={(e) => setNewCatBase(e.target.value as ProductCategory)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E6DFCE] dark:border-zinc-700 bg-[#FAF8F4] dark:bg-[#09090B]"
                >
                  {(Object.keys(PRODUCT_CATEGORY_LABELS) as ProductCategory[]).map((k) => (
                    <option key={k} value={k}>
                      {PRODUCT_CATEGORY_LABELS[k]}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddCategoryModal(false)}
                  className="px-4 py-2 rounded-xl border border-[#E6DFCE] dark:border-zinc-700 text-xs font-semibold cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#D4AF37] text-[#09090B] text-xs font-bold cursor-pointer"
                >
                  إضافة الفئة
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Excel Import Modal */}
      {showExcelModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-md rounded-2xl border border-[#E6DFCE] dark:border-[#D4AF37]/30 bg-white dark:bg-[#111115] p-5 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#E6DFCE] dark:border-zinc-800">
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <h2 className="text-base font-bold font-display">استيراد المنتجات من Excel</h2>
              </div>
              <button
                type="button"
                onClick={() => setShowExcelModal(false)}
                className="p-1.5 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
              يمكنك استيراد قائمة منتجات كاملة من ملف Excel أو CSV باستخدام الأعمدة:
              <span className="font-semibold text-[#09090B] dark:text-white">
                {' '}الباركود، اسم المنتج، الفئة، سعر التكلفة، سعر البيع، الكمية
              </span>.
            </p>

            <input
              ref={excelInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={(e) => void handleExcelFileSelected(e)}
              className="hidden"
            />

            <div className="space-y-2.5">
              <button
                type="button"
                disabled={importingExcel}
                onClick={() => excelInputRef.current?.click()}
                className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-60 cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                <span>{importingExcel ? 'جاري استيراد المنتجات...' : 'اختيار ملف Excel / CSV للاستيراد'}</span>
              </button>

              <button
                type="button"
                onClick={handleDownloadExcelTemplate}
                className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl border border-[#E6DFCE] dark:border-zinc-700 hover:border-[#D4AF37] text-xs font-semibold cursor-pointer"
              >
                <Download className="w-4 h-4 text-[#B8860B] dark:text-[#D4AF37]" />
                <span>تحميل نموذج Excel جاهز للتعبئة</span>
              </button>
            </div>

            {excelError && (
              <div className="p-3 rounded-xl border border-red-300 dark:border-red-500/40 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300">
                {excelError}
              </div>
            )}

            {excelFeedback && (
              <div className="p-3 rounded-xl border border-emerald-300 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/30 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
                <Check className="w-4 h-4 shrink-0" />
                <span>{excelFeedback}</span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Restock Modal */}
      {restocking && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md rounded-2xl border border-[#E6DFCE] dark:border-[#D4AF37]/30 bg-white dark:bg-[#111115] p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#E6DFCE] dark:border-zinc-800">
              <h2 className="text-base font-bold font-display">توريد كمية: {restocking.name}</h2>
              <button onClick={() => setRestocking(null)} className="p-1.5 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleRestock(e)} className="space-y-3.5 text-sm">
              <div>
                <label className="block text-xs font-semibold mb-1">الكمية الموردة *</label>
                <input
                  type="number"
                  min="1"
                  required
                  value={addedQty}
                  onChange={(e) => setAddedQty(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-[#E6DFCE] dark:border-zinc-700 bg-[#FAF8F4] dark:bg-[#09090B] font-mono-num"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">سعر تكلفة الوحدة ({settings.baseCurrency}) *</label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  required
                  value={restockCost}
                  onChange={(e) => setRestockCost(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-[#E6DFCE] dark:border-zinc-700 bg-[#FAF8F4] dark:bg-[#09090B] font-mono-num"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">المورد</label>
                <select
                  value={restockSupplierId}
                  onChange={(e) => setRestockSupplierId(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-[#E6DFCE] dark:border-zinc-700 bg-[#FAF8F4] dark:bg-[#09090B]"
                >
                  <option value="">بدون مورد</option>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.companyName}
                    </option>
                  ))}
                </select>
              </div>

              <label className="flex items-center gap-2 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={logExpense}
                  onChange={(e) => setLogExpense(e.target.checked)}
                  className="accent-[#D4AF37]"
                />
                <span>تسجيل قيمة التوريد تلقائياً في سجل المصروفات والمشتريات</span>
              </label>

              <input
                type="text"
                value={restockNotes}
                onChange={(e) => setRestockNotes(e.target.value)}
                placeholder="ملاحظات فاتورة المورد..."
                className="w-full px-3.5 py-2 rounded-xl border border-[#E6DFCE] dark:border-zinc-700 bg-[#FAF8F4] dark:bg-[#09090B] text-xs"
              />

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setRestocking(null)}
                  className="px-4 py-2 rounded-xl border border-[#E6DFCE] dark:border-zinc-700 text-xs font-semibold cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl bg-[#D4AF37] text-[#09090B] text-xs font-bold cursor-pointer"
                >
                  تأكيد التوريد
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
