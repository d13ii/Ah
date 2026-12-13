import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownAZ,
  ArrowUpZA,
  Ban,
  Camera,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  CreditCard,
  ExternalLink,
  Minus,
  Plus,
  Printer,
  QrCode,
  Receipt,
  Search,
  ShoppingBag,
  SquarePen,
  Trash2,
  User,
  UserPlus,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { resolveStoreName } from '../utils/storeBrand';
import {
  Invoice,
  InvoiceItem,
  PRODUCT_CATEGORY_LABELS,
  PAYMENT_METHOD_LABELS,
  PaymentMethod,
  Product,
  ProductCategory,
  convertFromBase,
  convertToBase,
  formatMoney,
  parseArabicNumber,
  timestampToDate,
} from '../types/erp';
import { PrintableInvoiceModal } from './PrintableInvoiceModal';

interface POSViewProps {
  onBack: () => void;
  autoScanVersion?: number;
}

interface CustomCategory {
  id: string;
  label: string;
  baseCategory: ProductCategory;
}

interface BarcodeDetectorResult {
  rawValue: string;
}

interface BarcodeDetectorInstance {
  detect: (source: HTMLVideoElement) => Promise<BarcodeDetectorResult[]>;
}

interface BarcodeDetectorConstructor {
  new (options?: { formats?: string[] }): BarcodeDetectorInstance;
}

type SortMode = 'az' | 'za' | 'price' | 'stock';

const CUSTOM_CATEGORIES_STORAGE_KEY = 'taj_custom_categories_v1';

const WhatsAppIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
    <path d="M12.04 2C6.51 2 2.02 6.49 2.02 12.02c0 1.94.55 3.83 1.59 5.46L2 22l4.66-1.56a9.97 9.97 0 0 0 5.38 1.56h.01c5.53 0 10.02-4.49 10.02-10.02C22.07 6.49 17.57 2 12.04 2Zm5.83 14.15c-.25.7-1.44 1.34-2 1.42-.51.08-1.15.11-1.86-.12-.43-.14-.98-.32-1.69-.63-2.97-1.28-4.91-4.29-5.06-4.49-.15-.2-1.21-1.61-1.21-3.07 0-1.46.77-2.18 1.04-2.48.27-.3.59-.38.79-.38.2 0 .4 0 .57.01.18.01.43-.07.67.51.25.6.85 2.06.92 2.21.08.15.13.33.03.53-.1.2-.15.33-.3.51-.15.18-.32.4-.45.54-.15.15-.3.31-.13.61.18.3.78 1.29 1.68 2.09 1.15 1.03 2.13 1.35 2.43 1.5.3.15.48.13.66-.08.18-.2.76-.88.96-1.18.2-.3.41-.25.68-.15.28.1 1.76.83 2.06.98.3.15.5.22.58.35.08.13.08.73-.17 1.43Z" />
  </svg>
);

const EmptyFolderIllustration: React.FC = () => (
  <svg
    viewBox="0 0 240 165"
    className="w-52 h-36 mx-auto"
    fill="none"
    aria-hidden="true"
  >
    <ellipse cx="120" cy="92" rx="92" ry="62" className="fill-[#FAF3DE] dark:fill-[#1A160B]" />
    <path
      d="M52 54C52 47.3726 57.3726 42 64 42H96L106 54H168C174.627 54 180 59.3726 180 66V132C180 137.523 175.523 142 170 142H62C56.4772 142 52 137.523 52 132V54Z"
      className="fill-[#262010] dark:fill-[#2B220B]"
    />
    <path
      d="M42 66C42 60.4772 46.4772 56 52 56H152C157.523 56 162 60.4772 162 66L176 134C176.9 138.3 173.6 142 169.2 142H56C50.4772 142 46 137.523 46 132L42 66Z"
      className="fill-[#D4AF37]"
    />
    <rect x="92" y="70" width="38" height="6" rx="3" className="fill-[#09090B]/20" />
    <circle cx="108" cy="112" r="14" className="stroke-[#09090B]/70" strokeWidth="2.5" />
    <path d="M102 106L114 118M114 106L102 118" className="stroke-[#09090B]/70" strokeWidth="2.5" strokeLinecap="round" />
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
    <circle cx="152" cy="46" r="18" className="fill-white/90 dark:fill-[#09090B]/90 stroke-[#B8860B] dark:stroke-[#D4AF37]" strokeWidth="4" />
    <path d="M165 59L182 76" className="stroke-[#B8860B] dark:stroke-[#D4AF37]" strokeWidth="5" strokeLinecap="round" />
  </svg>
);

export const POSView: React.FC<POSViewProps> = ({ onBack, autoScanVersion = 0 }) => {
  const { profile, hasPermission } = useAuth();
  const {
    settings,
    activeCurrency,
    setActiveCurrency,
    products,
    customers,
    invoices,
    createInvoice,
    voidInvoice,
    saveCustomer,
  } = useData();

  const [tab, setTab] = useState<'pos' | 'history'>('pos');
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [sortMode, setSortMode] = useState<SortMode>('az');

  const [cart, setCart] = useState<InvoiceItem[]>(() => {
    try {
      const raw = localStorage.getItem('taj_pos_draft_cart_v1');
      const parsed = raw ? (JSON.parse(raw) as unknown) : [];
      return Array.isArray(parsed) ? (parsed as InvoiceItem[]) : [];
    } catch {
      return [];
    }
  });
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');
  const [discountInput, setDiscountInput] = useState<string>('0');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [paidInput, setPaidInput] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);

  // Modals & Drawers
  const [showCartDrawer, setShowCartDrawer] = useState(false);
  const [showCustomerModal, setShowCustomerModal] = useState(false);
  const [customerSearch, setCustomerSearch] = useState('');
  const [showQuickCustForm, setShowQuickCustForm] = useState(false);
  const [newCustName, setNewCustName] = useState('');
  const [newCustPhone, setNewCustPhone] = useState('');

  const [showOptionsModal, setShowOptionsModal] = useState(false);
  const [manualCodeInput, setManualCodeInput] = useState('');

  const [showWhatsAppModal, setShowWhatsAppModal] = useState(false);
  const [whatsAppPhone, setWhatsAppPhone] = useState('');

  // Live Camera Barcode Scanner Strip
  const [scannerActive, setScannerActive] = useState<boolean>(autoScanVersion > 0);
  const [scannerStatus, setScannerStatus] = useState<string>('جاري تشغيل الكاميرا للمسح المباشر...');
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const lastScanRef = useRef<{ code: string; time: number }>({ code: '', time: 0 });

  // Printing & Feedback
  const [printableInvoice, setPrintableInvoice] = useState<Invoice | null>(null);
  const [autoPrintInvoice, setAutoPrintInvoice] = useState(false);
  const [lastCreatedInvoice, setLastCreatedInvoice] = useState<Invoice | null>(null);
  const [historySearch, setHistorySearch] = useState('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const canCreate = hasPermission('pos_create');
  const canDiscount = hasPermission('pos_discount');
  const canVoid = hasPermission('pos_void');

  const customCategories = useMemo<CustomCategory[]>(() => {
    try {
      const raw = localStorage.getItem(CUSTOM_CATEGORIES_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw) as CustomCategory[];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }, []);

  const currentCurrencyObj =
    settings.currencies.find((c) => c.code === activeCurrency) || settings.currencies[0];

  useEffect(() => {
    try {
      if (cart.length === 0) {
        localStorage.removeItem('taj_pos_draft_cart_v1');
      } else {
        localStorage.setItem('taj_pos_draft_cart_v1', JSON.stringify(cart));
      }
    } catch {
      // Ignore storage error
    }
  }, [cart]);

  useEffect(() => {
    if (autoScanVersion > 0) {
      setTab('pos');
      setScannerActive(true);
    }
  }, [autoScanVersion]);

  const addToCart = useCallback(
    (product: Product) => {
      if (!canCreate || product.stock <= 0) return;
      setCart((prev) => {
        const existing = prev.find((i) => i.productId === product.id);
        if (existing) {
          if (existing.qty >= product.stock) return prev;
          const nextQty = existing.qty + 1;
          return prev.map((i) =>
            i.productId === product.id
              ? { ...i, qty: nextQty, lineTotalBase: Number((nextQty * i.unitPriceBase).toFixed(2)) }
              : i
          );
        }
        return [
          ...prev,
          {
            productId: product.id,
            name: product.name,
            sku: product.sku,
            imei: product.imei || '',
            qty: 1,
            unitPriceBase: product.salePrice,
            costPriceBase: product.costPrice,
            lineTotalBase: product.salePrice,
          },
        ];
      });
    },
    [canCreate]
  );

  const handleBarcodeMatch = useCallback(
    (rawCode: string): boolean => {
      const code = rawCode.trim().toLowerCase();
      if (!code) return false;
      const found = products.find(
        (p) => p.sku.trim().toLowerCase() === code || p.imei.trim().toLowerCase() === code
      );
      if (!found) {
        setErrorMessage(`لم يتم العثور على منتج بالباركود: ${rawCode}`);
        return false;
      }
      if (found.stock <= 0) {
        setErrorMessage(`المنتج "${found.name}" نفذ من المخزون.`);
        return false;
      }
      setErrorMessage(null);
      addToCart(found);
      setStatusMessage(`تمت إضافة "${found.name}" إلى السلة عبر الباركود.`);
      return true;
    },
    [products, addToCart]
  );

  // Top Camera Scanner Lifecycle
  useEffect(() => {
    if (!scannerActive || tab !== 'pos') return;
    let cancelled = false;
    let stream: MediaStream | null = null;
    let timerId: number | null = null;

    const startCamera = async () => {
      try {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          setScannerStatus('الكاميرا غير متاحة في هذا المتصفح، استخدم البحث أو الإدخال اليدوي.');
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
          setScannerStatus('الكاميرا مفتوحة — إذا لم يدعم المتصفح القراءة التلقائية استخدم قارئ USB أو البحث.');
          return;
        }

        const detector = new DetectorCtor({
          formats: ['ean_13', 'ean_8', 'code_128', 'code_39', 'qr_code', 'upc_a', 'upc_e'],
        });
        setScannerStatus('وجّه الكاميرا نحو باركود المنتج لإضافته مباشرة');

        timerId = window.setInterval(async () => {
          if (cancelled || !videoRef.current || videoRef.current.readyState < 2) return;
          try {
            const codes = await detector.detect(videoRef.current);
            if (codes.length > 0 && codes[0].rawValue) {
              const scanned = codes[0].rawValue.trim();
              const now = Date.now();
              if (
                lastScanRef.current.code === scanned &&
                now - lastScanRef.current.time < 1600
              ) {
                return;
              }
              lastScanRef.current = { code: scanned, time: now };
              handleBarcodeMatch(scanned);
            }
          } catch {
            // Keep scanning
          }
        }, 240);
      } catch {
        setScannerStatus('تعذر تشغيل الكاميرا. يمكنك استخدام قارئ الباركود USB أو حقل البحث.');
      }
    };

    void startCamera();

    return () => {
      cancelled = true;
      if (timerId !== null) window.clearInterval(timerId);
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
      }
    };
  }, [scannerActive, tab, handleBarcodeMatch]);

  const cycleSortMode = () => {
    setSortMode((prev) =>
      prev === 'az' ? 'za' : prev === 'za' ? 'price' : prev === 'price' ? 'stock' : 'az'
    );
  };

  const sortLabel =
    sortMode === 'az'
      ? 'أ - ي'
      : sortMode === 'za'
        ? 'ي - أ'
        : sortMode === 'price'
          ? 'الأعلى سعراً'
          : 'الأكثر توفراً';

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = products.filter((p) => {
      if (categoryFilter !== 'all') {
        if (categoryFilter.startsWith('custom:')) {
          const customCat = customCategories.find((c) => `custom:${c.id}` === categoryFilter);
          if (customCat) {
            const matchesCustom =
              p.brand.trim().toLowerCase() === customCat.label.trim().toLowerCase() ||
              p.category === customCat.baseCategory;
            if (!matchesCustom) return false;
          }
        } else if (p.category !== categoryFilter) {
          return false;
        }
      }
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        p.imei.toLowerCase().includes(q)
      );
    });

    list.sort((a, b) => {
      if (sortMode === 'price') return b.salePrice - a.salePrice;
      if (sortMode === 'stock') return b.stock - a.stock;
      const cmp = a.name.localeCompare(b.name, 'ar');
      return sortMode === 'az' ? cmp : -cmp;
    });
    return list;
  }, [products, searchQuery, categoryFilter, sortMode, customCategories]);

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === selectedCustomerId) || null,
    [customers, selectedCustomerId]
  );

  const filteredCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) => c.name.toLowerCase().includes(q) || c.phone.toLowerCase().includes(q)
    );
  }, [customers, customerSearch]);

  const totalCartQty = useMemo(
    () => cart.reduce((acc, item) => acc + item.qty, 0),
    [cart]
  );

  const updateCartQty = (productId: string, delta: number) => {
    const prod = products.find((p) => p.id === productId);
    const maxStock = prod ? prod.stock : 999;
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.productId !== productId) return item;
          const nextQty = Math.min(maxStock, item.qty + delta);
          if (nextQty <= 0) return null;
          return {
            ...item,
            qty: nextQty,
            lineTotalBase: Number((nextQty * item.unitPriceBase).toFixed(2)),
          };
        })
        .filter((x): x is InvoiceItem => x !== null)
    );
  };

  const updateCartImei = (productId: string, imei: string) => {
    setCart((prev) =>
      prev.map((item) => (item.productId === productId ? { ...item, imei } : item))
    );
  };

  const subtotalBase = useMemo(
    () => cart.reduce((acc, item) => acc + item.lineTotalBase, 0),
    [cart]
  );

  const totalCostBase = useMemo(
    () => cart.reduce((acc, item) => acc + item.costPriceBase * item.qty, 0),
    [cart]
  );

  const discountBase = useMemo(() => {
    if (!canDiscount) return 0;
    const rawInCurr = Math.max(0, parseArabicNumber(discountInput) || 0);
    const inBase = convertToBase(rawInCurr, activeCurrency, settings.currencies);
    return Math.min(subtotalBase, inBase);
  }, [discountInput, canDiscount, activeCurrency, settings.currencies, subtotalBase]);

  const afterDiscountBase = Math.max(0, subtotalBase - discountBase);
  const totalBase = Number(afterDiscountBase.toFixed(2));

  const handleQuickAddCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCustName.trim() || !newCustPhone.trim()) return;
    setErrorMessage(null);
    try {
      const id = await saveCustomer({
        name: newCustName,
        phone: newCustPhone,
        email: '',
        address: '',
        notes: 'أضيف من نقطة البيع',
        totalSpentBase: 0,
        balanceBase: 0,
      });
      if (id) {
        setSelectedCustomerId(id);
        setShowQuickCustForm(false);
        setShowCustomerModal(false);
        setNewCustName('');
        setNewCustPhone('');
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'تعذر حفظ العميل');
    }
  };

  const handleCheckout = async (printImmediately: boolean) => {
    if (!canCreate || cart.length === 0 || submitting) return;
    setSubmitting(true);
    setStatusMessage(null);
    setErrorMessage(null);
    try {
      const cust = customers.find((c) => c.id === selectedCustomerId);
      const totalInCurr = convertFromBase(totalBase, activeCurrency, settings.currencies);
      const paidInCurr =
        paymentMethod === 'credit'
          ? Math.max(0, parseArabicNumber(paidInput) || 0)
          : paidInput
            ? Math.max(0, parseArabicNumber(paidInput) || 0)
            : totalInCurr;
      const paidAmountBase = convertToBase(paidInCurr, activeCurrency, settings.currencies);

      const invNum = `INV-${Date.now().toString().slice(-6)}`;
      const created = await createInvoice({
        invoiceNumber: invNum,
        customerId: cust?.id || '',
        customerName: cust?.name || 'عميل نقدي',
        customerPhone: cust?.phone || '',
        currency: activeCurrency,
        exchangeRate: currentCurrencyObj.rateToBase || 1,
        items: cart,
        subtotalBase,
        discountBase,
        taxBase: 0,
        totalBase,
        totalCostBase,
        paidAmountBase,
        paymentMethod,
        status: 'completed',
        notes,
        cashierId: profile?.uid || '',
        cashierName: profile?.displayName || 'كاشير',
      });

      setCart([]);
      setDiscountInput('0');
      setPaidInput('');
      setNotes('');
      setSelectedCustomerId('');
      setShowCartDrawer(false);
      setLastCreatedInvoice(created);
      setStatusMessage(`تم إصدار وحفظ الفاتورة #${created.invoiceNumber} بنجاح.`);

      if (printImmediately) {
        setAutoPrintInvoice(true);
        setPrintableInvoice(created);
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'تعذر حفظ الفاتورة');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return;
    const exactMatch = products.find(
      (p) => p.sku.trim().toLowerCase() === q || p.imei.trim().toLowerCase() === q
    );
    if (exactMatch) {
      e.preventDefault();
      if (handleBarcodeMatch(searchQuery)) {
        setSearchQuery('');
      }
    }
  };

  const handleManualBarcodeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (handleBarcodeMatch(manualCodeInput)) {
      setManualCodeInput('');
      setShowOptionsModal(false);
    }
  };

  const openWhatsAppShare = () => {
    const defaultPhone =
      selectedCustomer?.phone ||
      lastCreatedInvoice?.customerPhone ||
      invoices[0]?.customerPhone ||
      '';
    setWhatsAppPhone(defaultPhone);
    setShowWhatsAppModal(true);
  };

  const whatsAppText = useMemo(() => {
    const storeTitle = resolveStoreName(settings.storeName);
    if (cart.length > 0) {
      const lines = cart.map(
        (item, idx) =>
          `${idx + 1}. ${item.name} × ${item.qty} = ${formatMoney(
            item.lineTotalBase,
            activeCurrency,
            settings.currencies
          )}`
      );
      return [
        `*${storeTitle}* — فاتورة بيع مفرد`,
        selectedCustomer ? `العميل: ${selectedCustomer.name}` : 'العميل: عميل نقدي',
        '----------------',
        ...lines,
        '----------------',
        `الإجمالي: ${formatMoney(totalBase, activeCurrency, settings.currencies)}`,
      ].join('\n');
    }

    const latestInv = lastCreatedInvoice || invoices[0];
    if (latestInv) {
      const lines = latestInv.items.map(
        (item, idx) =>
          `${idx + 1}. ${item.name} × ${item.qty} = ${formatMoney(
            item.lineTotalBase,
            latestInv.currency,
            settings.currencies
          )}`
      );
      return [
        `*${storeTitle}* — فاتورة #${latestInv.invoiceNumber}`,
        `العميل: ${latestInv.customerName}`,
        '----------------',
        ...lines,
        '----------------',
        `الإجمالي: ${formatMoney(latestInv.totalBase, latestInv.currency, settings.currencies)}`,
      ].join('\n');
    }

    return `مرحباً من *${storeTitle}* — نقطة البيع المباشرة`;
  }, [
    settings.storeName,
    settings.currencies,
    cart,
    selectedCustomer,
    activeCurrency,
    totalBase,
    lastCreatedInvoice,
    invoices,
  ]);

  const whatsAppHref = useMemo(() => {
    const digits = whatsAppPhone.replace(/[^\d]/g, '');
    const encoded = encodeURIComponent(whatsAppText);
    return digits ? `https://wa.me/${digits}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
  }, [whatsAppPhone, whatsAppText]);

  const filteredInvoices = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    if (!q) return invoices;
    return invoices.filter(
      (inv) =>
        inv.invoiceNumber.toLowerCase().includes(q) ||
        inv.customerName.toLowerCase().includes(q) ||
        inv.customerPhone.toLowerCase().includes(q)
    );
  }, [invoices, historySearch]);

  const categoryButtons = useMemo(() => {
    const builtIn: { id: string; label: string }[] = [
      { id: 'all', label: 'جميع الفئات' },
      { id: 'phones', label: PRODUCT_CATEGORY_LABELS.phones },
      { id: 'used_phones', label: PRODUCT_CATEGORY_LABELS.used_phones },
      { id: 'accessories', label: PRODUCT_CATEGORY_LABELS.accessories },
      { id: 'parts', label: PRODUCT_CATEGORY_LABELS.parts },
    ];
    const custom = customCategories.map((c) => ({
      id: `custom:${c.id}`,
      label: c.label,
    }));
    return [...builtIn, ...custom];
  }, [customCategories]);

  return (
    <div className="min-h-[calc(100dvh-10.5rem)] flex flex-col justify-between gap-4">
      <div className="space-y-3.5">
        {/* Top Bar matching screenshot: Back Chevron + "بيع مفرد" + History Switcher + Green WhatsApp Button */}
        <div className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-2xl border border-[#E6DFCE] dark:border-[#D4AF37]/25 bg-[#FAF8F4] dark:bg-[#111115]">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="w-10 h-10 rounded-xl border border-[#E6DFCE] dark:border-zinc-700 bg-white dark:bg-[#18181D] hover:border-[#D4AF37] flex items-center justify-center shrink-0 cursor-pointer"
              aria-label="رجوع إلى الصفحة الرئيسية"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
            <h1 className="text-base sm:text-lg font-bold font-display truncate">
              {tab === 'pos' ? 'بيع مفرد' : 'سجل الفواتير'}
            </h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="flex items-center gap-1 p-1 rounded-xl border border-[#E6DFCE] dark:border-[#D4AF37]/20 bg-white dark:bg-[#09090B]">
              <button
                type="button"
                onClick={() => setTab('pos')}
                className={`px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  tab === 'pos'
                    ? 'bg-[#D4AF37] text-[#09090B]'
                    : 'text-zinc-700 dark:text-zinc-300'
                }`}
              >
                بيع مفرد
              </button>
              <button
                type="button"
                onClick={() => setTab('history')}
                className={`px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  tab === 'history'
                    ? 'bg-[#D4AF37] text-[#09090B]'
                    : 'text-zinc-700 dark:text-zinc-300'
                }`}
              >
                السجل ({invoices.length})
              </button>
            </div>

            <button
              type="button"
              onClick={openWhatsAppShare}
              title="مشاركة الفاتورة عبر واتساب"
              aria-label="مشاركة عبر واتساب"
              className="w-10 h-10 rounded-full bg-[#25D366] hover:bg-[#1FB857] text-white shadow-sm flex items-center justify-center shrink-0 transition-transform active:scale-95 cursor-pointer"
            >
              <WhatsAppIcon className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Status / Error Alerts */}
        {errorMessage && (
          <div className="px-4 py-2.5 rounded-xl border border-red-300 dark:border-red-500/40 bg-red-50 dark:bg-red-950/30 text-xs sm:text-sm text-red-700 dark:text-red-300 flex items-center justify-between gap-2">
            <span>{errorMessage}</span>
            <button onClick={() => setErrorMessage(null)} className="text-xs underline shrink-0 cursor-pointer">
              إخفاء
            </button>
          </div>
        )}

        {statusMessage && (
          <div className="px-4 py-2.5 rounded-xl border border-[#D4AF37]/40 bg-[#D4AF37]/10 text-xs sm:text-sm font-medium flex items-center justify-between gap-2">
            <span>{statusMessage}</span>
            <button onClick={() => setStatusMessage(null)} className="text-xs underline shrink-0 cursor-pointer">
              إخفاء
            </button>
          </div>
        )}

        {tab === 'pos' ? (
          <div className="space-y-3.5">
            {/* Live Camera Barcode Strip directly at the top matching screenshot */}
            {scannerActive && (
              <div className="relative rounded-2xl overflow-hidden border border-[#D4AF37]/50 bg-[#09090B]">
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  autoPlay
                  className="w-full h-36 sm:h-44 object-cover"
                />
                {/* Gold scanning reticle */}
                <div className="pointer-events-none absolute inset-x-8 top-1/2 -translate-y-1/2 h-0.5 bg-[#D4AF37]/85 shadow-[0_0_10px_#D4AF37]" />
                <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setScannerActive(false)}
                    className="w-8 h-8 rounded-lg bg-black/70 text-white hover:bg-black flex items-center justify-center cursor-pointer"
                    aria-label="إغلاق الكاميرا"
                  >
                    <X className="w-4 h-4" />
                  </button>
                  <span className="px-2.5 py-1 rounded-lg bg-black/70 text-[#D4AF37] text-[11px] font-semibold truncate">
                    {scannerStatus}
                  </span>
                </div>
              </div>
            )}

            {/* Customer Selector Card matching screenshot ("اسم العميل / البحث عن العملاء") */}
            <button
              type="button"
              onClick={() => setShowCustomerModal(true)}
              className="w-full flex items-center justify-between gap-3 px-4 py-3 rounded-2xl border border-[#E6DFCE] dark:border-[#D4AF37]/25 bg-white dark:bg-[#111115] hover:border-[#D4AF37] shadow-xs transition-colors text-right cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-11 h-11 rounded-xl bg-[#FAF3DE] dark:bg-[#D4AF37]/15 text-[#B8860B] dark:text-[#D4AF37] flex items-center justify-center shrink-0">
                  <User className="w-5 h-5" />
                </span>
                <div className="min-w-0">
                  <div className="text-xs text-zinc-500 dark:text-zinc-400">اسم العميل</div>
                  <div className="text-sm font-bold text-[#09090B] dark:text-white truncate">
                    {selectedCustomer
                      ? `${selectedCustomer.name} · ${selectedCustomer.phone}`
                      : 'البحث عن العملاء (عميل نقدي)'}
                  </div>
                </div>
              </div>
              <ChevronDown className="w-5 h-5 text-[#B8860B] dark:text-[#D4AF37] shrink-0" />
            </button>

            {/* Category Chips Row matching screenshot ("جميع الفئات" + categories) */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {categoryButtons.map((cat) => {
                const isSelected = categoryFilter === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategoryFilter(cat.id)}
                    className={`px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#D4AF37] text-[#09090B]'
                        : 'bg-[#FAF3DE] dark:bg-[#18181D] text-[#B8860B] dark:text-[#D4AF37] border border-[#E6DFCE] dark:border-[#D4AF37]/25 hover:border-[#D4AF37]'
                    }`}
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>

            {/* 4-Control Action Row matching screenshot: AZ Sort + Search Input + Gold QR + Gold Edit */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={cycleSortMode}
                title={`الترتيب الحالي: ${sortLabel}`}
                aria-label={`ترتيب المنتجات حسب ${sortLabel}`}
                className="w-11 h-11 rounded-2xl bg-[#D4AF37] hover:bg-[#E5C158] text-[#09090B] flex items-center justify-center shrink-0 transition-colors cursor-pointer"
              >
                {sortMode === 'za' ? (
                  <ArrowUpZA className="w-5 h-5" />
                ) : (
                  <ArrowDownAZ className="w-5 h-5" />
                )}
              </button>

              <div className="flex-1 min-w-0 flex items-center gap-2 px-3 py-2.5 rounded-2xl border border-[#E6DFCE] dark:border-[#D4AF37]/25 bg-white dark:bg-[#111115]">
                <Search className="w-4 h-4 text-[#B8860B] dark:text-[#D4AF37] shrink-0" />
                <span className="h-4 w-px bg-[#E6DFCE] dark:bg-zinc-700 shrink-0" aria-hidden="true" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={handleSearchKeyDown}
                  placeholder="بحث"
                  className="flex-1 min-w-0 bg-transparent text-sm outline-none placeholder:text-zinc-400"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
                    aria-label="مسح البحث"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => setScannerActive((prev) => !prev)}
                title={scannerActive ? 'إيقاف ماسح الكاميرا' : 'تشغيل ماسح الباركود بالكاميرا'}
                aria-label="تشغيل أو إيقاف ماسح الباركود"
                className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                  scannerActive
                    ? 'bg-[#09090B] text-[#D4AF37] border border-[#D4AF37] dark:bg-white dark:text-[#09090B]'
                    : 'bg-[#D4AF37] hover:bg-[#E5C158] text-[#09090B]'
                }`}
              >
                {scannerActive ? <Camera className="w-5 h-5" /> : <QrCode className="w-5 h-5" />}
              </button>

              <button
                type="button"
                onClick={() => setShowOptionsModal(true)}
                title="إدخال باركود يدوي وخيارات الفاتورة"
                aria-label="خيارات الفاتورة والإدخال اليدوي"
                className="w-11 h-11 rounded-2xl bg-[#D4AF37] hover:bg-[#E5C158] text-[#09090B] flex items-center justify-center shrink-0 transition-colors cursor-pointer"
              >
                <SquarePen className="w-5 h-5" />
              </button>
            </div>

            {/* Quiet Status Metadata Line */}
            <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400 px-1">
              <span>
                الترتيب: <strong className="text-[#09090B] dark:text-white">{sortLabel}</strong>
              </span>
              <span className="font-mono-num">
                {filteredProducts.length} منتج · العملة {activeCurrency}
              </span>
            </div>

            {/* Products Catalog or Empty State matching screenshot */}
            {filteredProducts.length === 0 ? (
              <div className="py-10 px-4 flex flex-col items-center justify-center text-center space-y-4">
                <EmptyFolderIllustration />
                <p className="text-base sm:text-lg font-bold font-display text-[#09090B] dark:text-white">
                  لم يتم العثور على منتج
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pb-2">
                {filteredProducts.map((product) => {
                  const out = product.stock <= 0;
                  const low = product.stock > 0 && product.stock <= product.minStock;
                  const inCart = cart.find((c) => c.productId === product.id);
                  return (
                    <div
                      key={product.id}
                      className={`rounded-2xl border p-3.5 transition-colors flex flex-col justify-between gap-2.5 ${
                        inCart
                          ? 'border-[#D4AF37] bg-[#FAF3DE]/50 dark:bg-[#D4AF37]/10'
                          : 'border-[#E6DFCE] dark:border-[#D4AF37]/20 bg-white dark:bg-[#111115]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => addToCart(product)}
                        disabled={out || !canCreate}
                        className="text-right space-y-1.5 disabled:opacity-50 cursor-pointer"
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-500 dark:text-zinc-400">
                          <span className="truncate">{product.brand}</span>
                          <span className="font-mono-num shrink-0">{product.sku}</span>
                        </div>
                        <h3 className="text-sm font-bold leading-snug line-clamp-2 text-[#09090B] dark:text-white">
                          {product.name}
                        </h3>
                      </button>

                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E6DFCE]/60 dark:border-zinc-800">
                        <div>
                          <div className="text-sm font-bold font-mono-num text-[#B8860B] dark:text-[#D4AF37]">
                            {formatMoney(product.salePrice, activeCurrency, settings.currencies)}
                          </div>
                          <div
                            className={`text-[11px] font-semibold tabular-nums ${
                              out
                                ? 'text-red-600 dark:text-red-400'
                                : low
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : 'text-zinc-500 dark:text-zinc-400'
                            }`}
                          >
                            {out ? 'نفذ المخزون' : `المتاح: ${product.stock}`}
                          </div>
                        </div>

                        {inCart ? (
                          <div className="inline-flex items-center gap-1 border border-[#D4AF37] rounded-xl bg-white dark:bg-[#09090B] p-0.5">
                            <button
                              type="button"
                              onClick={() => updateCartQty(product.id, -1)}
                              className="w-7 h-7 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center cursor-pointer"
                              aria-label="إنقاص الكمية"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="px-1.5 text-xs font-bold font-mono-num">{inCart.qty}</span>
                            <button
                              type="button"
                              onClick={() => updateCartQty(product.id, 1)}
                              className="w-7 h-7 rounded-lg bg-[#D4AF37] text-[#09090B] flex items-center justify-center cursor-pointer"
                              aria-label="زيادة الكمية"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => addToCart(product)}
                            disabled={out || !canCreate}
                            className="px-3 py-1.5 rounded-xl bg-[#D4AF37] hover:bg-[#E5C158] text-[#09090B] text-xs font-bold disabled:opacity-40 cursor-pointer"
                          >
                            + إضافة
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          /* Invoices History (Zero Horizontal Scroll) */
          <div className="border border-[#E6DFCE] dark:border-[#D4AF37]/20 bg-white dark:bg-[#111115] rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="relative flex-1 min-w-0 w-full sm:w-auto sm:min-w-[240px] max-w-md">
                <Search className="w-4 h-4 absolute right-3.5 top-1/2 -translate-y-1/2 text-zinc-400" />
                <input
                  type="text"
                  value={historySearch}
                  onChange={(e) => setHistorySearch(e.target.value)}
                  placeholder="بحث برقم الفاتورة أو اسم/هاتف العميل..."
                  className="w-full pr-10 pl-4 py-2 rounded-xl border border-[#E6DFCE] dark:border-zinc-700 bg-[#FAF8F4] dark:bg-[#09090B] text-sm"
                />
              </div>
            </div>

            {filteredInvoices.length === 0 ? (
              <div className="py-10 px-4 flex flex-col items-center justify-center text-center space-y-4">
                <EmptyFolderIllustration />
                <p className="text-sm sm:text-base font-bold font-display">
                  لا توجد فواتير مسجلة حتى الآن.
                </p>
              </div>
            ) : (
              <div className="w-full">
                {/* Mobile & Tablet Full-Info List */}
                <div className="lg:hidden divide-y divide-[#E6DFCE]/60 dark:divide-zinc-800/80">
                  {filteredInvoices.map((inv) => {
                    const dt = timestampToDate(inv.createdAt);
                    return (
                      <div key={inv.id} className="py-3.5 space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 space-y-0.5">
                            <div className="font-mono-num font-bold text-sm inline-flex items-center gap-1.5">
                              <Receipt className="w-3.5 h-3.5 text-[#B8860B] dark:text-[#D4AF37] shrink-0" />
                              <span>{inv.invoiceNumber}</span>
                            </div>
                            <div className="text-xs text-zinc-600 dark:text-zinc-400">
                              {dt.toLocaleDateString('en-GB')} · {PAYMENT_METHOD_LABELS[inv.paymentMethod]} ({inv.currency})
                            </div>
                          </div>
                          <span className="text-xs font-semibold shrink-0">
                            {inv.status === 'completed' ? (
                              <span className="text-emerald-600 dark:text-emerald-400">
                                مكتملة{inv.hasPendingWrites ? ' (بانتظار المزامنة)' : ''}
                              </span>
                            ) : (
                              <span className="text-red-600 dark:text-red-400">ملغاة</span>
                            )}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div>
                            <span className="font-medium">{inv.customerName}</span>
                            {inv.customerPhone && (
                              <span className="text-zinc-500 font-mono-num"> · {inv.customerPhone}</span>
                            )}
                          </div>
                          <div className="font-mono-num text-sm font-bold text-[#B8860B] dark:text-[#D4AF37]">
                            {formatMoney(inv.totalBase, inv.currency, settings.currencies)}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                          <button
                            onClick={() => {
                              setAutoPrintInvoice(false);
                              setPrintableInvoice(inv);
                            }}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#E6DFCE] dark:border-zinc-700 hover:border-[#D4AF37] text-xs font-semibold cursor-pointer"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            <span>طباعة</span>
                          </button>
                          {canVoid && inv.status === 'completed' && (
                            <button
                              onClick={() => void voidInvoice(inv, 'إلغاء من سجل الفواتير')}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-red-300 dark:border-red-500/30 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 text-xs font-semibold cursor-pointer"
                            >
                              <Ban className="w-3.5 h-3.5" />
                              <span>إلغاء</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Desktop Full-Width Table */}
                <table className="hidden lg:table w-full text-sm">
                  <thead>
                    <tr className="border-b border-[#E6DFCE] dark:border-zinc-800 text-xs text-zinc-500 dark:text-zinc-400">
                      <th className="text-right py-3 px-3 font-semibold">رقم الفاتورة</th>
                      <th className="text-right py-3 px-3 font-semibold">التاريخ</th>
                      <th className="text-right py-3 px-3 font-semibold">العميل</th>
                      <th className="text-right py-3 px-3 font-semibold">الدفع</th>
                      <th className="text-left py-3 px-3 font-semibold">الإجمالي</th>
                      <th className="text-center py-3 px-3 font-semibold">الحالة</th>
                      <th className="text-left py-3 px-3 font-semibold">إجراءات</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E6DFCE]/60 dark:divide-zinc-800/80">
                    {filteredInvoices.map((inv) => {
                      const dt = timestampToDate(inv.createdAt);
                      return (
                        <tr key={inv.id} className="hover:bg-[#FAF8F4] dark:hover:bg-zinc-900/50">
                          <td className="py-3 px-3 font-mono-num font-bold whitespace-nowrap">
                            <span className="inline-flex items-center gap-1.5">
                              <Receipt className="w-3.5 h-3.5 text-[#B8860B] dark:text-[#D4AF37]" />
                              {inv.invoiceNumber}
                            </span>
                          </td>
                          <td className="py-3 px-3 font-mono-num text-xs text-zinc-600 dark:text-zinc-400 whitespace-nowrap">
                            {dt.toLocaleDateString('en-GB')}
                          </td>
                          <td className="py-3 px-3">
                            <div className="font-medium">{inv.customerName}</div>
                            {inv.customerPhone && (
                              <div className="text-xs font-mono-num text-zinc-500">{inv.customerPhone}</div>
                            )}
                          </td>
                          <td className="py-3 px-3 text-xs whitespace-nowrap">
                            {PAYMENT_METHOD_LABELS[inv.paymentMethod]} · {inv.currency}
                          </td>
                          <td className="py-3 px-3 text-left font-mono-num font-bold text-[#B8860B] dark:text-[#D4AF37] whitespace-nowrap">
                            {formatMoney(inv.totalBase, inv.currency, settings.currencies)}
                          </td>
                          <td className="py-3 px-3 text-center text-xs font-semibold whitespace-nowrap">
                            {inv.status === 'completed' ? (
                              <span className="text-emerald-600 dark:text-emerald-400">
                                مكتملة{inv.hasPendingWrites ? ' (بانتظار المزامنة)' : ''}
                              </span>
                            ) : (
                              <span className="text-red-600 dark:text-red-400">ملغاة</span>
                            )}
                          </td>
                          <td className="py-3 px-3 text-left whitespace-nowrap">
                            <div className="inline-flex items-center gap-2">
                              <button
                                onClick={() => setPrintableInvoice(inv)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E6DFCE] dark:border-zinc-700 hover:border-[#D4AF37] text-xs font-semibold cursor-pointer"
                              >
                                <Printer className="w-3.5 h-3.5" />
                                <span>طباعة</span>
                              </button>
                              {canVoid && inv.status === 'completed' && (
                                <button
                                  onClick={() => void voidInvoice(inv, 'إلغاء من سجل الفواتير')}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-300 dark:border-red-500/30 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 text-xs font-semibold cursor-pointer"
                                >
                                  <Ban className="w-3.5 h-3.5" />
                                  <span>إلغاء</span>
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Sticky Bottom Cart Summary Bar matching screenshot */}
      {tab === 'pos' && (
        <div className="sticky bottom-1 z-20 rounded-2xl border border-[#E6DFCE] dark:border-[#D4AF37]/30 bg-white/95 dark:bg-[#111115]/95 backdrop-blur-md shadow-xl px-4 py-3 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setShowCartDrawer(true)}
            className="text-right space-y-0.5 cursor-pointer"
          >
            <div className="text-xs text-zinc-500 dark:text-zinc-400">المنتجات المضافة</div>
            <div className="flex items-center gap-1.5 text-sm font-bold text-[#09090B] dark:text-white">
              <span className="font-mono-num text-[#B8860B] dark:text-[#D4AF37]">{totalCartQty}</span>
              <span>المنتجات</span>
              <ChevronUp className="w-4 h-4 text-[#B8860B] dark:text-[#D4AF37]" />
            </div>
          </button>

          <button
            type="button"
            onClick={() => setShowCartDrawer(true)}
            className="inline-flex items-center justify-between gap-4 min-w-[165px] sm:min-w-[210px] px-4 py-3 rounded-2xl bg-[#D4AF37] hover:bg-[#E5C158] text-[#09090B] font-bold text-sm transition-colors shadow-sm cursor-pointer"
          >
            <ShoppingBag className="w-5 h-5 shrink-0" />
            <span className="font-mono-num">
              {cart.length > 0
                ? formatMoney(totalBase, activeCurrency, settings.currencies)
                : totalCartQty}
            </span>
          </button>
        </div>
      )}

      {/* Cart & Checkout Sheet / Modal */}
      {showCartDrawer && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 sm:p-4">
          <div className="w-full max-w-lg rounded-t-3xl sm:rounded-3xl border border-[#E6DFCE] dark:border-[#D4AF37]/30 bg-[#FAF8F4] dark:bg-[#111115] p-5 space-y-4 max-h-[90dvh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-[#E6DFCE] dark:border-[#D4AF37]/20">
              <div className="flex items-center gap-2">
                <ShoppingBag className="w-5 h-5 text-[#B8860B] dark:text-[#D4AF37]" />
                <h2 className="text-base font-bold font-display">سلة الفاتورة الحالية ({totalCartQty})</h2>
              </div>
              <div className="flex items-center gap-2">
                {cart.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setCart([])}
                    className="text-xs text-red-600 dark:text-red-400 hover:underline cursor-pointer"
                  >
                    إفراغ السلة
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowCartDrawer(false)}
                  className="p-1.5 rounded-lg border border-[#E6DFCE] dark:border-zinc-700 cursor-pointer"
                  aria-label="إغلاق السلة"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Cart Items */}
            {cart.length === 0 ? (
              <div className="py-10 text-center text-sm text-zinc-500 dark:text-zinc-400 border border-dashed border-[#E6DFCE] dark:border-zinc-800 rounded-2xl">
                السلة فارغة — امسح الباركود أو اختر منتجات لإضافتها
              </div>
            ) : (
              <div className="space-y-2.5 max-h-60 overflow-y-auto pl-1">
                {cart.map((item) => (
                  <div
                    key={item.productId}
                    className="p-3 rounded-xl border border-[#E6DFCE] dark:border-zinc-800 bg-white dark:bg-[#09090B] space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="text-xs font-bold leading-snug">{item.name}</div>
                      <button
                        type="button"
                        onClick={() => updateCartQty(item.productId, -item.qty)}
                        className="text-zinc-400 hover:text-red-500 cursor-pointer"
                        aria-label="حذف"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="inline-flex items-center gap-1.5 border border-[#E6DFCE] dark:border-zinc-700 rounded-lg p-0.5">
                        <button
                          type="button"
                          onClick={() => updateCartQty(item.productId, -1)}
                          className="p-1 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded cursor-pointer"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="px-2 text-xs font-bold font-mono-num">{item.qty}</span>
                        <button
                          type="button"
                          onClick={() => updateCartQty(item.productId, 1)}
                          className="p-1 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                      <span className="text-xs font-bold font-mono-num text-[#B8860B] dark:text-[#D4AF37]">
                        {formatMoney(item.lineTotalBase, activeCurrency, settings.currencies)}
                      </span>
                    </div>
                    <input
                      type="text"
                      value={item.imei}
                      onChange={(e) => updateCartImei(item.productId, e.target.value)}
                      placeholder="IMEI / السيريال (اختياري)"
                      className="w-full px-2.5 py-1.5 rounded-lg border border-[#E6DFCE] dark:border-zinc-800 bg-[#FAF8F4] dark:bg-[#111115] text-[11px] font-mono-num"
                    />
                  </div>
                ))}
              </div>
            )}

            {/* Pricing & Payment Controls */}
            <div className="space-y-3 pt-2 border-t border-[#E6DFCE] dark:border-[#D4AF37]/20 text-sm">
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[11px] text-zinc-600 dark:text-zinc-400 mb-1">
                    العملة
                  </label>
                  <select
                    value={activeCurrency}
                    onChange={(e) => setActiveCurrency(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-lg border border-[#E6DFCE] dark:border-zinc-700 bg-white dark:bg-[#09090B] text-xs font-semibold"
                  >
                    {settings.currencies.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.code}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-zinc-600 dark:text-zinc-400 mb-1">
                    خصم ({currentCurrencyObj.symbol})
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    disabled={!canDiscount}
                    value={discountInput}
                    onChange={(e) => setDiscountInput(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-lg border border-[#E6DFCE] dark:border-zinc-700 bg-white dark:bg-[#09090B] text-xs font-mono-num disabled:opacity-50"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-zinc-600 dark:text-zinc-400 mb-1">
                    طريقة الدفع
                  </label>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                    className="w-full px-2.5 py-2 rounded-lg border border-[#E6DFCE] dark:border-zinc-700 bg-white dark:bg-[#09090B] text-xs font-semibold"
                  >
                    {(Object.keys(PAYMENT_METHOD_LABELS) as PaymentMethod[]).map((m) => (
                      <option key={m} value={m}>
                        {PAYMENT_METHOD_LABELS[m]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {paymentMethod === 'credit' && (
                <div>
                  <label className="block text-[11px] text-zinc-600 dark:text-zinc-400 mb-1">
                    المبلغ المدفوع ({currentCurrencyObj.symbol})
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={paidInput}
                    onChange={(e) => setPaidInput(e.target.value)}
                    placeholder={`المدفوع (${currentCurrencyObj.symbol})`}
                    className="w-full px-3 py-2 rounded-lg border border-[#E6DFCE] dark:border-zinc-700 bg-white dark:bg-[#09090B] text-xs font-mono-num"
                  />
                </div>
              )}

              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="ملاحظات الفاتورة أو الضمان..."
                className="w-full px-3 py-2 rounded-lg border border-[#E6DFCE] dark:border-zinc-700 bg-white dark:bg-[#09090B] text-xs"
              />

              <div className="space-y-1.5 pt-2 border-t border-[#E6DFCE] dark:border-zinc-800 text-xs">
                <div className="flex justify-between">
                  <span className="text-zinc-600 dark:text-zinc-400">المجموع الفرعي</span>
                  <span className="font-mono-num">{formatMoney(subtotalBase, activeCurrency, settings.currencies)}</span>
                </div>
                {discountBase > 0 && (
                  <div className="flex justify-between text-[#B8860B] dark:text-[#D4AF37]">
                    <span>الخصم</span>
                    <span className="font-mono-num">-{formatMoney(discountBase, activeCurrency, settings.currencies)}</span>
                  </div>
                )}
                <div className="flex justify-between text-base font-bold pt-2 border-t border-[#E6DFCE] dark:border-[#D4AF37]/25">
                  <span>الإجمالي المستحق</span>
                  <span className="font-mono-num text-[#B8860B] dark:text-[#D4AF37]">
                    {formatMoney(totalBase, activeCurrency, settings.currencies)}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => void handleCheckout(true)}
                  disabled={!canCreate || cart.length === 0 || submitting}
                  className="inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-[#D4AF37] hover:bg-[#E5C158] text-[#09090B] font-bold text-xs transition-colors disabled:opacity-50 cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>{submitting ? 'جاري الحفظ...' : 'إصدار وطباعة'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleCheckout(false)}
                  disabled={!canCreate || cart.length === 0 || submitting}
                  className="inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl border border-[#D4AF37]/50 text-[#09090B] dark:text-white hover:bg-[#D4AF37]/15 font-semibold text-xs transition-colors disabled:opacity-50 cursor-pointer"
                >
                  <CreditCard className="w-4 h-4" />
                  <span>حفظ بدون طباعة</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Customer Search & Quick-Add Modal */}
      {showCustomerModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-md rounded-2xl border border-[#E6DFCE] dark:border-[#D4AF37]/30 bg-white dark:bg-[#111115] p-5 space-y-4 max-h-[85dvh] flex flex-col">
            <div className="flex items-center justify-between pb-2 border-b border-[#E6DFCE] dark:border-zinc-800">
              <h2 className="text-base font-bold font-display">اختيار أو إضافة عميل</h2>
              <button
                type="button"
                onClick={() => setShowCustomerModal(false)}
                className="p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-2">
              <div className="flex-1 flex items-center gap-2 px-3 py-2 rounded-xl border border-[#E6DFCE] dark:border-zinc-700 bg-[#FAF8F4] dark:bg-[#09090B]">
                <Search className="w-4 h-4 text-zinc-400 shrink-0" />
                <input
                  type="text"
                  value={customerSearch}
                  onChange={(e) => setCustomerSearch(e.target.value)}
                  placeholder="ابحث بالاسم أو الجوال..."
                  className="flex-1 min-w-0 bg-transparent text-xs outline-none"
                />
              </div>
              <button
                type="button"
                onClick={() => setShowQuickCustForm((v) => !v)}
                className="px-3 py-2 rounded-xl bg-[#D4AF37] text-[#09090B] text-xs font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer"
              >
                <UserPlus className="w-4 h-4" />
                <span>جديد</span>
              </button>
            </div>

            {showQuickCustForm && (
              <form onSubmit={(e) => void handleQuickAddCustomer(e)} className="space-y-2 p-3 rounded-xl border border-[#D4AF37]/40 bg-[#FAF8F4] dark:bg-[#09090B]">
                <input
                  type="text"
                  required
                  value={newCustName}
                  onChange={(e) => setNewCustName(e.target.value)}
                  placeholder="اسم العميل *"
                  className="w-full px-3 py-2 rounded-lg border border-[#E6DFCE] dark:border-zinc-700 bg-white dark:bg-[#111115] text-xs"
                />
                <div className="flex gap-2">
                  <input
                    type="text"
                    required
                    value={newCustPhone}
                    onChange={(e) => setNewCustPhone(e.target.value)}
                    placeholder="رقم الجوال *"
                    className="flex-1 px-3 py-2 rounded-lg border border-[#E6DFCE] dark:border-zinc-700 bg-white dark:bg-[#111115] text-xs font-mono-num"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-lg bg-[#D4AF37] text-[#09090B] text-xs font-bold shrink-0 cursor-pointer"
                  >
                    حفظ
                  </button>
                </div>
              </form>
            )}

            <div className="flex-1 overflow-y-auto space-y-1.5">
              <button
                type="button"
                onClick={() => {
                  setSelectedCustomerId('');
                  setShowCustomerModal(false);
                }}
                className={`w-full text-right px-3.5 py-2.5 rounded-xl border text-xs font-bold flex items-center justify-between cursor-pointer ${
                  selectedCustomerId === ''
                    ? 'border-[#D4AF37] bg-[#D4AF37]/15'
                    : 'border-[#E6DFCE] dark:border-zinc-800'
                }`}
              >
                <span>عميل نقدي (بدون حساب)</span>
                {selectedCustomerId === '' && <Check className="w-4 h-4 text-[#B8860B] dark:text-[#D4AF37]" />}
              </button>

              {filteredCustomers.map((c) => {
                const isSelected = selectedCustomerId === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setSelectedCustomerId(c.id);
                      setShowCustomerModal(false);
                    }}
                    className={`w-full text-right px-3.5 py-2.5 rounded-xl border text-xs flex items-center justify-between gap-2 cursor-pointer ${
                      isSelected
                        ? 'border-[#D4AF37] bg-[#D4AF37]/15'
                        : 'border-[#E6DFCE] dark:border-zinc-800 hover:border-[#D4AF37]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="font-bold truncate">{c.name}</div>
                      <div className="text-[11px] font-mono-num text-zinc-500">{c.phone}</div>
                    </div>
                    <div className="text-left shrink-0 font-mono-num">
                      {c.balanceBase > 0 && (
                        <span className="text-amber-600 dark:text-amber-400 font-bold">
                          ذمة: {formatMoney(c.balanceBase, activeCurrency, settings.currencies)}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Quick Options & Manual Barcode Modal (SquarePen button) */}
      {showOptionsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-md rounded-2xl border border-[#E6DFCE] dark:border-[#D4AF37]/30 bg-white dark:bg-[#111115] p-5 space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-[#E6DFCE] dark:border-zinc-800">
              <h2 className="text-base font-bold font-display">خيارات البيع وإدخال الباركود</h2>
              <button type="button" onClick={() => setShowOptionsModal(false)} className="p-1 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleManualBarcodeSubmit} className="space-y-2">
              <label className="block text-xs font-semibold">إدخال باركود أو IMEI لإضافة المنتج فوراً</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={manualCodeInput}
                  onChange={(e) => setManualCodeInput(e.target.value)}
                  placeholder="اكتب رمز الباركود أو IMEI..."
                  className="flex-1 px-3 py-2 rounded-xl border border-[#E6DFCE] dark:border-zinc-700 bg-[#FAF8F4] dark:bg-[#09090B] text-xs font-mono-num"
                />
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-[#D4AF37] text-[#09090B] text-xs font-bold shrink-0 cursor-pointer"
                >
                  إضافة
                </button>
              </div>
            </form>

            <div className="grid grid-cols-2 gap-3 text-xs pt-2 border-t border-[#E6DFCE] dark:border-zinc-800">
              <div>
                <label className="block text-zinc-500 mb-1">عملة البيع</label>
                <select
                  value={activeCurrency}
                  onChange={(e) => setActiveCurrency(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#E6DFCE] dark:border-zinc-700 bg-[#FAF8F4] dark:bg-[#09090B] font-semibold"
                >
                  {settings.currencies.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code} — {c.nameAr}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-zinc-500 mb-1">طريقة الدفع</label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                  className="w-full px-3 py-2 rounded-xl border border-[#E6DFCE] dark:border-zinc-700 bg-[#FAF8F4] dark:bg-[#09090B] font-semibold"
                >
                  {(Object.keys(PAYMENT_METHOD_LABELS) as PaymentMethod[]).map((m) => (
                    <option key={m} value={m}>
                      {PAYMENT_METHOD_LABELS[m]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="text-xs">
              <label className="block text-zinc-500 mb-1">الخصم ({currentCurrencyObj.symbol})</label>
              <input
                type="number"
                min="0"
                step="any"
                disabled={!canDiscount}
                value={discountInput}
                onChange={(e) => setDiscountInput(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#E6DFCE] dark:border-zinc-700 bg-[#FAF8F4] dark:bg-[#09090B] font-mono-num"
              />
            </div>

            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="ملاحظات الفاتورة أو شروط الضمان..."
              className="w-full px-3 py-2 rounded-xl border border-[#E6DFCE] dark:border-zinc-700 bg-[#FAF8F4] dark:bg-[#09090B] text-xs"
            />

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowOptionsModal(false)}
                className="px-4 py-2 rounded-xl bg-[#D4AF37] text-[#09090B] text-xs font-bold cursor-pointer"
              >
                تم
              </button>
            </div>
          </div>
        </div>
      )}

      {/* WhatsApp Share Modal (uses anchor href without window.open) */}
      {showWhatsAppModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-md rounded-2xl border border-[#E6DFCE] dark:border-[#D4AF37]/30 bg-white dark:bg-[#111115] p-5 space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-[#E6DFCE] dark:border-zinc-800">
              <div className="flex items-center gap-2">
                <span className="w-8 h-8 rounded-full bg-[#25D366] text-white flex items-center justify-center">
                  <WhatsAppIcon className="w-4 h-4" />
                </span>
                <h2 className="text-base font-bold font-display">إرسال الفاتورة عبر واتساب</h2>
              </div>
              <button type="button" onClick={() => setShowWhatsAppModal(false)} className="p-1 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2 text-xs">
              <label className="block font-semibold">رقم واتساب المستلم (اختياري مع رمز الدولة)</label>
              <input
                type="text"
                value={whatsAppPhone}
                onChange={(e) => setWhatsAppPhone(e.target.value)}
                placeholder="مثال: 9647701234567"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E6DFCE] dark:border-zinc-700 bg-[#FAF8F4] dark:bg-[#09090B] font-mono-num"
              />
            </div>

            <div className="p-3 rounded-xl border border-[#E6DFCE] dark:border-zinc-800 bg-[#FAF8F4] dark:bg-[#09090B] text-xs whitespace-pre-wrap leading-relaxed max-h-48 overflow-y-auto">
              {whatsAppText}
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowWhatsAppModal(false)}
                className="px-4 py-2 rounded-xl border border-[#E6DFCE] dark:border-zinc-700 text-xs cursor-pointer"
              >
                إغلاق
              </button>
              <a
                href={whatsAppHref}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setShowWhatsAppModal(false)}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#25D366] hover:bg-[#1FB857] text-white text-xs font-bold"
              >
                <ExternalLink className="w-4 h-4" />
                <span>فتح واتساب وإرسال</span>
              </a>
            </div>
          </div>
        </div>
      )}

      {printableInvoice && (
        <PrintableInvoiceModal
          invoice={printableInvoice}
          autoPrint={autoPrintInvoice}
          onClose={() => {
            setPrintableInvoice(null);
            setAutoPrintInvoice(false);
          }}
        />
      )}
    </div>
  );
};
