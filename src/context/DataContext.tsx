import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  enableNetwork,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  waitForPendingWrites,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { useAuth } from './AuthContext';
import {
  AutoBackupSnapshot,
  AutoExportFormat,
  FileSystemDirectoryHandleLike,
  clearAutoBackupStorage,
  getAutoSaveMeta,
  loadAutoBackupSnapshot,
  loadDirectoryHandle,
  saveAutoBackupSnapshot,
  saveDirectoryHandle,
  writeBlobToDirectoryHandle,
} from '../utils/autoBackupStorage';
import {
  OfflineSyncItem,
  clearLocalErpCache,
  clearOfflineQueue,
  enqueueOfflineMutation,
  loadLocalErpCache,
  loadOfflineQueue,
  removeOfflineQueueByDoc,
  saveLocalErpCache,
} from '../utils/offlineSyncQueue';
import {
  getCachedStoreName,
  resolveStoreName,
  setCachedStoreName,
} from '../utils/storeBrand';
import {
  AppUser,
  Customer,
  DEFAULT_STORE_SETTINGS,
  Expense,
  Invoice,
  PermissionsMap,
  Product,
  ProductCategory,
  RepairTicket,
  StaffInvite,
  StoreSettings,
  Supplier,
  UserRole,
  clampStr,
  emailToInviteId,
  generateSafeId,
  parseArabicNumber,
} from '../types/erp';

const DEMO_PRODUCT_SKUS = new Set([
  'IP16PM-256-TI',
  'S24U-512-BK',
  'ACC-ANK-30W',
  'PRT-IP15P-OLED',
  'PRT-BAT-IP14',
]);

interface DataContextValue {
  settings: StoreSettings;
  activeCurrency: string;
  setActiveCurrency: (code: string) => void;
  products: Product[];
  customers: Customer[];
  suppliers: Supplier[];
  invoices: Invoice[];
  repairs: RepairTicket[];
  expenses: Expense[];
  staffUsers: AppUser[];
  staffInvites: StaffInvite[];
  loadingData: boolean;
  pendingSyncCount: number;
  offlineQueue: OfflineSyncItem[];
  isSyncingOffline: boolean;
  lastCloudSyncAt: string | null;
  syncNow: () => Promise<void>;
  lowStockProducts: Product[];
  outOfStockProducts: Product[];
  autoSaveEnabled: boolean;
  setAutoSaveEnabled: (enabled: boolean) => void;
  autoExportFormat: AutoExportFormat;
  setAutoExportFormat: (fmt: AutoExportFormat) => void;
  linkedDirName: string | null;
  linkAutoSaveDirectory: () => Promise<string | null>;
  unlinkAutoSaveDirectory: () => Promise<void>;
  lastAutoSaveAt: string | null;
  lastAutoSaveAction: string | null;
  autoSaveToast: string | null;
  restoreFromAutoSnapshot: () => Promise<{ products: number; customers: number; suppliers: number }>;
  saveSettings: (next: Omit<StoreSettings, 'id' | 'updatedBy' | 'updatedAt'>) => Promise<void>;
  saveProduct: (product: Omit<Product, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>, existingId?: string) => Promise<string>;
  deleteProduct: (id: string) => Promise<void>;
  restockProduct: (params: {
    product: Product;
    addedQty: number;
    unitCostBase: number;
    supplierId: string;
    logExpense: boolean;
    notes: string;
  }) => Promise<void>;
  saveCustomer: (customer: Omit<Customer, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>, existingId?: string) => Promise<string>;
  deleteCustomer: (id: string) => Promise<void>;
  settleCustomerBalance: (customer: Customer, paidAmountBase: number) => Promise<void>;
  saveSupplier: (supplier: Omit<Supplier, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>, existingId?: string) => Promise<string>;
  deleteSupplier: (id: string) => Promise<void>;
  settleSupplierBalance: (supplier: Supplier, paidAmountBase: number) => Promise<void>;
  createInvoice: (payload: Omit<Invoice, 'id' | 'createdAt' | 'updatedAt'>) => Promise<Invoice>;
  voidInvoice: (invoice: Invoice, reason: string) => Promise<void>;
  saveRepair: (
    payload: Omit<RepairTicket, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>,
    existingRepair?: RepairTicket
  ) => Promise<RepairTicket>;
  saveExpense: (payload: Omit<Expense, 'id' | 'createdBy' | 'createdByName' | 'createdAt' | 'updatedAt'>, existingId?: string) => Promise<void>;
  deleteExpense: (id: string) => Promise<void>;
  updateUserAccess: (uid: string, role: UserRole, isActive: boolean, permissions: PermissionsMap) => Promise<void>;
  saveStaffInvite: (email: string, displayName: string, role: Exclude<UserRole, 'pending'>, permissions: PermissionsMap) => Promise<void>;
  deleteStaffInvite: (id: string) => Promise<void>;
  clearAllData: () => Promise<void>;
}

const DataContext = createContext<DataContextValue | null>(null);

export const DataProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { authReady, firebaseUser, profile, hasPermission } = useAuth();

  const [settings, setSettings] = useState<StoreSettings>({
    id: 'store',
    ...DEFAULT_STORE_SETTINGS,
    storeName: getCachedStoreName(),
    updatedBy: 'system',
  });
  const [activeCurrency, setActiveCurrency] = useState<string>(() => {
    const saved = localStorage.getItem('taj_mobile_currency');
    return saved === 'IQD' || saved === 'USD' ? saved : DEFAULT_STORE_SETTINGS.baseCurrency;
  });

  const [products, setProducts] = useState<Product[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [repairs, setRepairs] = useState<RepairTicket[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [staffUsers, setStaffUsers] = useState<AppUser[]>([]);
  const [staffInvites, setStaffInvites] = useState<StaffInvite[]>([]);
  const [loadingData, setLoadingData] = useState(true);
  const [pendingByCol, setPendingByCol] = useState<Record<string, number>>({});
  const [offlineQueue, setOfflineQueue] = useState<OfflineSyncItem[]>(() => loadOfflineQueue());
  const [isSyncingOffline, setIsSyncingOffline] = useState(false);
  const [lastCloudSyncAt, setLastCloudSyncAt] = useState<string | null>(() => {
    try {
      return localStorage.getItem('taj_last_cloud_sync_v1');
    } catch {
      return null;
    }
  });
  const syncInFlightRef = React.useRef(false);

  const [autoSaveEnabled, setAutoSaveEnabledState] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('taj_auto_save_enabled_v1');
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });
  const [autoExportFormat, setAutoExportFormatState] = useState<AutoExportFormat>(() => {
    try {
      const saved = localStorage.getItem('taj_auto_export_format_v1');
      if (saved === 'excel' || saved === 'word' || saved === 'pdf' || saved === 'json') {
        return saved;
      }
      return 'excel';
    } catch {
      return 'excel';
    }
  });
  const [linkedDirHandle, setLinkedDirHandle] = useState<FileSystemDirectoryHandleLike | null>(null);
  const [lastAutoSaveAt, setLastAutoSaveAt] = useState<string | null>(() => getAutoSaveMeta()?.savedAt || null);
  const [lastAutoSaveAction, setLastAutoSaveAction] = useState<string | null>(
    () => getAutoSaveMeta()?.actionLabel || null
  );
  const [autoSaveToast, setAutoSaveToast] = useState<string | null>(null);
  const pendingAutoSaveReasonRef = React.useRef<string | null>(null);
  const autoSaveTimerRef = React.useRef<number | null>(null);
  const toastTimerRef = React.useRef<number | null>(null);
  const zeroResetStartedRef = React.useRef(false);
  const isResettingRef = React.useRef(false);

  const isStaffActive = Boolean(authReady && firebaseUser && profile?.isActive && profile.role !== 'pending');
  const canViewExpenses = isStaffActive && (hasPermission('expenses_manage') || hasPermission('reports_view'));
  const canManageUsers = isStaffActive && hasPermission('users_manage');

  useEffect(() => {
    void loadDirectoryHandle().then((h) => {
      if (h) setLinkedDirHandle(h);
    });
  }, []);

  const setAutoSaveEnabled = (enabled: boolean) => {
    setAutoSaveEnabledState(enabled);
    try {
      localStorage.setItem('taj_auto_save_enabled_v1', String(enabled));
    } catch {
      // Ignore storage error
    }
  };

  const setAutoExportFormat = (fmt: AutoExportFormat) => {
    setAutoExportFormatState(fmt);
    try {
      localStorage.setItem('taj_auto_export_format_v1', fmt);
    } catch {
      // Ignore storage error
    }
  };

  const linkAutoSaveDirectory = async (): Promise<string | null> => {
    const picker = (
      window as unknown as {
        showDirectoryPicker?: (opts?: { mode?: 'read' | 'readwrite' }) => Promise<FileSystemDirectoryHandleLike>;
      }
    ).showDirectoryPicker;

    if (!picker) {
      throw new Error('المتصفح الحالي لا يدعم ربط مجلد مباشر، يتم الحفظ التلقائي داخل التطبيق والسحابة.');
    }

    const handle = await picker({ mode: 'readwrite' });
    setLinkedDirHandle(handle);
    await saveDirectoryHandle(handle);
    pendingAutoSaveReasonRef.current = 'تم ربط مجلد الحفظ التلقائي';
    return handle.name;
  };

  const unlinkAutoSaveDirectory = async (): Promise<void> => {
    setLinkedDirHandle(null);
    await saveDirectoryHandle(null);
  };

  useEffect(() => {
    localStorage.setItem('taj_mobile_currency', activeCurrency);
  }, [activeCurrency]);

  useEffect(() => {
    if (!isStaffActive) {
      setProducts([]);
      setCustomers([]);
      setSuppliers([]);
      setInvoices([]);
      setRepairs([]);
      setExpenses([]);
      setStaffUsers([]);
      setStaffInvites([]);
      setPendingByCol({});
      setLoadingData(false);
      return;
    }

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      const cached = loadLocalErpCache();
      if (cached) {
        if (cached.settings) setSettings(cached.settings);
        if (Array.isArray(cached.products)) setProducts(cached.products);
        if (Array.isArray(cached.customers)) setCustomers(cached.customers);
        if (Array.isArray(cached.suppliers)) setSuppliers(cached.suppliers);
        if (Array.isArray(cached.invoices)) setInvoices(cached.invoices);
        if (Array.isArray(cached.repairs)) setRepairs(cached.repairs);
        if (Array.isArray(cached.expenses)) setExpenses(cached.expenses);
        setLoadingData(false);
      } else {
        setLoadingData(true);
      }
    } else {
      setLoadingData(true);
    }

    const unsubSettings = onSnapshot(
      doc(db, 'settings', 'store'),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as Omit<StoreSettings, 'id'>;
          const rawCurrencies = data.currencies || [];
          const iqd =
            rawCurrencies.find((c) => c.code === 'IQD') || DEFAULT_STORE_SETTINGS.currencies[0];
          const usd =
            rawCurrencies.find((c) => c.code === 'USD') || DEFAULT_STORE_SETTINGS.currencies[1];
          const isDemoDefaults =
            data.storePhone === '920000123' && data.taxNumber === '310456789100003';
          const resolvedName = resolveStoreName(data.storeName);
          setCachedStoreName(resolvedName);
          const resolvedFooter = (data.invoiceFooter || '')
            .replace(/تاج موبايل/g, resolvedName)
            .trim() || `شكراً لتعاملكم مع ${resolvedName} — الضمان ساري وفق الفاتورة الأصلية.`;
          setSettings({
            id: snap.id,
            ...data,
            storeName: resolvedName,
            storePhone: isDemoDefaults ? '' : data.storePhone,
            storeAddress: isDemoDefaults ? '' : data.storeAddress,
            taxNumber: isDemoDefaults ? '' : data.taxNumber,
            taxRate: isDemoDefaults ? 0 : data.taxRate,
            invoiceFooter: resolvedFooter,
            baseCurrency: 'IQD',
            currencies: [
              { ...iqd, code: 'IQD', rateToBase: 1 },
              {
                ...usd,
                code: 'USD',
                rateToBase: usd.rateToBase > 0 ? usd.rateToBase : 1500,
              },
            ],
          });
          setActiveCurrency((prev) =>
            prev === 'IQD' || prev === 'USD' ? prev : 'IQD'
          );
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, 'settings/store')
    );

    const unsubProducts = onSnapshot(
      query(collection(db, 'products'), orderBy('name', 'asc'), limit(250)),
      (snap) => {
        setProducts(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Product, 'id'>) })));
        setPendingByCol((prev) => ({
          ...prev,
          products: snap.docs.filter((d) => d.metadata.hasPendingWrites).length,
        }));
        setLoadingData(false);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'products')
    );

    const unsubCustomers = onSnapshot(
      query(collection(db, 'customers'), orderBy('name', 'asc'), limit(250)),
      (snap) => {
        setCustomers(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Customer, 'id'>) })));
        setPendingByCol((prev) => ({
          ...prev,
          customers: snap.docs.filter((d) => d.metadata.hasPendingWrites).length,
        }));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'customers')
    );

    const unsubSuppliers = onSnapshot(
      query(collection(db, 'suppliers'), orderBy('companyName', 'asc'), limit(150)),
      (snap) => {
        setSuppliers(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Supplier, 'id'>) })));
        setPendingByCol((prev) => ({
          ...prev,
          suppliers: snap.docs.filter((d) => d.metadata.hasPendingWrites).length,
        }));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'suppliers')
    );

    const unsubInvoices = onSnapshot(
      query(collection(db, 'invoices'), orderBy('createdAt', 'desc'), limit(250)),
      (snap) => {
        setInvoices(
          snap.docs.map((d) => ({
            id: d.id,
            hasPendingWrites: d.metadata.hasPendingWrites,
            ...(d.data() as Omit<Invoice, 'id'>),
          }))
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'invoices')
    );

    const unsubRepairs = onSnapshot(
      query(collection(db, 'repairs'), orderBy('createdAt', 'desc'), limit(250)),
      (snap) => {
        setRepairs(
          snap.docs.map((d) => ({
            id: d.id,
            hasPendingWrites: d.metadata.hasPendingWrites,
            ...(d.data() as Omit<RepairTicket, 'id'>),
          }))
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'repairs')
    );

    return () => {
      unsubSettings();
      unsubProducts();
      unsubCustomers();
      unsubSuppliers();
      unsubInvoices();
      unsubRepairs();
    };
  }, [isStaffActive]);

  useEffect(() => {
    if (!canViewExpenses) {
      setExpenses([]);
      return;
    }
    const unsubExpenses = onSnapshot(
      query(collection(db, 'expenses'), orderBy('expenseDate', 'desc'), limit(250)),
      (snap) => {
        setExpenses(
          snap.docs.map((d) => ({
            id: d.id,
            hasPendingWrites: d.metadata.hasPendingWrites,
            ...(d.data() as Omit<Expense, 'id'>),
          }))
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'expenses')
    );
    return unsubExpenses;
  }, [canViewExpenses]);

  useEffect(() => {
    if (!canManageUsers) {
      setStaffUsers([]);
      setStaffInvites([]);
      return;
    }
    const unsubUsers = onSnapshot(
      query(collection(db, 'users'), limit(100)),
      (snap) => {
        setStaffUsers(snap.docs.map((d) => d.data() as AppUser));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'users')
    );
    const unsubInvites = onSnapshot(
      query(collection(db, 'staff_invites'), limit(100)),
      (snap) => {
        setStaffInvites(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StaffInvite, 'id'>) })));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'staff_invites')
    );
    return () => {
      unsubUsers();
      unsubInvites();
    };
  }, [canManageUsers]);

  // Clean up exact hardcoded demo seed records if they exist from earlier runs
  useEffect(() => {
    if (!isStaffActive || profile?.role !== 'admin' || loadingData) return;

    const demoProds = products.filter((p) => DEMO_PRODUCT_SKUS.has(p.sku));
    const demoCusts = customers.filter(
      (c) => c.name === 'فهد العتيبي' && c.phone === '0559876543'
    );
    const demoSups = suppliers.filter(
      (s) => s.companyName === 'شركة النخبة لتوريد الهواتف' && s.phone === '0501234567'
    );

    if (demoProds.length === 0 && demoCusts.length === 0 && demoSups.length === 0) {
      return;
    }

    const cleanup = async () => {
      try {
        const batch = writeBatch(db);
        demoProds.forEach((p) => batch.delete(doc(db, 'products', p.id)));
        demoCusts.forEach((c) => batch.delete(doc(db, 'customers', c.id)));
        demoSups.forEach((s) => batch.delete(doc(db, 'suppliers', s.id)));
        await batch.commit();
      } catch {
        // Ignore cleanup failures
      }
    };

    void cleanup();
  }, [isStaffActive, profile?.role, loadingData, products, customers, suppliers]);

  // One-time full zero reset (Firestore + local caches) guarded by Firestore sentinel so new test data is never erased afterward
  useEffect(() => {
    if (!isStaffActive || profile?.role !== 'admin' || loadingData || !firebaseUser) return;
    if (zeroResetStartedRef.current) return;

    const LOCAL_RESET_FLAG = 'taj_zero_reset_20261213_v1';
    try {
      if (localStorage.getItem(LOCAL_RESET_FLAG) === 'done') return;
    } catch {
      // Continue with Firestore sentinel check
    }

    zeroResetStartedRef.current = true;

    const runOneTimeZeroReset = async () => {
      try {
        const markerRef = doc(db, 'settings', 'reset_20261213');
        const markerSnap = await getDoc(markerRef);
        if (!markerSnap.exists()) {
          await clearAllData();
          await setDoc(markerRef, {
            storeName: 'reset_20261213',
            storePhone: '',
            storeAddress: '',
            taxNumber: '',
            taxRate: 0,
            baseCurrency: 'IQD',
            currencies: [{ code: 'IQD', nameAr: 'دينار عراقي', symbol: 'د.ع', rateToBase: 1 }],
            invoiceFooter: '',
            repairTerms: '',
            updatedBy: firebaseUser.uid,
            updatedAt: serverTimestamp(),
          });
          setAutoSaveToast('تم تصفير جميع البيانات وتجهيز النظام للتجربة');
          if (toastTimerRef.current !== null) {
            window.clearTimeout(toastTimerRef.current);
          }
          toastTimerRef.current = window.setTimeout(() => {
            setAutoSaveToast(null);
          }, 3000);
        }
        try {
          localStorage.setItem(LOCAL_RESET_FLAG, 'done');
        } catch {
          // Ignore storage failure
        }
      } catch {
        zeroResetStartedRef.current = false;
      }
    };

    void runOneTimeZeroReset();
  }, [isStaffActive, profile?.role, loadingData, firebaseUser]);

  const firestorePendingCount = useMemo(() => {
    const invCount = invoices.filter((i) => i.hasPendingWrites).length;
    const repCount = repairs.filter((r) => r.hasPendingWrites).length;
    const expCount = expenses.filter((e) => e.hasPendingWrites).length;
    const colCount =
      (pendingByCol.products || 0) +
      (pendingByCol.customers || 0) +
      (pendingByCol.suppliers || 0);
    return invCount + repCount + expCount + colCount;
  }, [invoices, repairs, expenses, pendingByCol]);

  const pendingSyncCount = useMemo(
    () => Math.max(firestorePendingCount, offlineQueue.length),
    [firestorePendingCount, offlineQueue.length]
  );

  const outOfStockProducts = useMemo(
    () => products.filter((p) => p.stock <= 0),
    [products]
  );

  const lowStockProducts = useMemo(
    () => products.filter((p) => p.stock > 0 && p.stock <= p.minStock),
    [products]
  );

  const notifyAutoSave = (actionLabel: string, savedOffline = false) => {
    if (!autoSaveEnabled && !savedOffline) return;
    pendingAutoSaveReasonRef.current = actionLabel;
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    setAutoSaveToast(
      savedOffline
        ? `تم الحفظ محلياً (بدون نت): ${actionLabel}`
        : `تم الحفظ التلقائي: ${actionLabel}`
    );
    toastTimerRef.current = window.setTimeout(() => {
      setAutoSaveToast(null);
    }, 2600);
  };

  const isOfflineLikeError = (err: unknown): boolean => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) return true;
    if (!err || typeof err !== 'object') return false;
    const code = String((err as { code?: unknown }).code || '').toLowerCase();
    const msg = String((err as { message?: unknown }).message || '').toLowerCase();
    return (
      code.includes('unavailable') ||
      code.includes('offline') ||
      code.includes('failed-precondition') ||
      msg.includes('offline') ||
      msg.includes('network')
    );
  };

  const commitWithOfflineQueue = async (
    writePromise: Promise<void>,
    queueItem: Omit<OfflineSyncItem, 'id' | 'createdAt'>
  ): Promise<boolean> => {
    const attachBackgroundCompletion = () => {
      void writePromise
        .then(() => {
          setOfflineQueue(removeOfflineQueueByDoc(queueItem.collection, queueItem.docId));
          const syncedAt = new Date().toISOString();
          setLastCloudSyncAt(syncedAt);
          try {
            localStorage.setItem('taj_last_cloud_sync_v1', syncedAt);
          } catch {
            // Ignore storage error
          }
        })
        .catch(() => {
          // Keep entry in offline queue until a subsequent sync succeeds
        });
    };

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setOfflineQueue(enqueueOfflineMutation(queueItem));
      attachBackgroundCompletion();
      await new Promise((resolve) => window.setTimeout(resolve, 60));
      return true;
    }

    let settled = false;
    const TIMEOUT_MS = 3500;
    try {
      const timedOut = await Promise.race<boolean>([
        writePromise.then(() => {
          settled = true;
          return false;
        }),
        new Promise<boolean>((resolve) => window.setTimeout(() => resolve(true), TIMEOUT_MS)),
      ]);

      if (timedOut && !settled) {
        setOfflineQueue(enqueueOfflineMutation(queueItem));
        attachBackgroundCompletion();
        return true;
      }

      const syncedAt = new Date().toISOString();
      setLastCloudSyncAt(syncedAt);
      try {
        localStorage.setItem('taj_last_cloud_sync_v1', syncedAt);
      } catch {
        // Ignore storage error
      }
      return false;
    } catch (err) {
      if (isOfflineLikeError(err)) {
        setOfflineQueue(enqueueOfflineMutation(queueItem));
        attachBackgroundCompletion();
        return true;
      }
      throw err;
    }
  };

  const syncNow = React.useCallback(async () => {
    if (!isStaffActive || syncInFlightRef.current) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;

    syncInFlightRef.current = true;
    setIsSyncingOffline(true);
    try {
      await enableNetwork(db);
      await waitForPendingWrites(db);
      clearOfflineQueue();
      setOfflineQueue([]);
      const syncedAt = new Date().toISOString();
      setLastCloudSyncAt(syncedAt);
      try {
        localStorage.setItem('taj_last_cloud_sync_v1', syncedAt);
      } catch {
        // Ignore storage error
      }
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      setAutoSaveToast('تمت مزامنة ورفع البيانات المحلية إلى السحابة بنجاح');
      toastTimerRef.current = window.setTimeout(() => {
        setAutoSaveToast(null);
      }, 3000);
    } catch {
      // Retain queued items if connection drops mid-sync
    } finally {
      syncInFlightRef.current = false;
      setIsSyncingOffline(false);
    }
  }, [isStaffActive]);

  // Automatic cloud synchronization whenever network reconnects or app returns to foreground
  useEffect(() => {
    if (!isStaffActive) return;

    const triggerSyncIfNeeded = () => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      if (offlineQueue.length > 0 || firestorePendingCount > 0) {
        void syncNow();
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        triggerSyncIfNeeded();
      }
    };

    triggerSyncIfNeeded();
    window.addEventListener('online', triggerSyncIfNeeded);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.removeEventListener('online', triggerSyncIfNeeded);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [isStaffActive, offlineQueue.length, firestorePendingCount, syncNow]);

  // Persist local offline ERP mirror so all invoices, repairs, products, and contacts remain readable offline
  useEffect(() => {
    if (!isStaffActive || loadingData || isResettingRef.current) return;
    saveLocalErpCache({
      settings,
      products,
      customers,
      suppliers,
      invoices,
      repairs,
      expenses,
    });
  }, [isStaffActive, loadingData, settings, products, customers, suppliers, invoices, repairs, expenses]);

  // Persist automatic local snapshot + optional linked-folder sync whenever data updates after any add/edit/delete
  useEffect(() => {
    if (!isStaffActive || loadingData || !autoSaveEnabled || isResettingRef.current) return;
    if (
      products.length === 0 &&
      customers.length === 0 &&
      suppliers.length === 0 &&
      invoices.length === 0 &&
      repairs.length === 0 &&
      expenses.length === 0 &&
      !pendingAutoSaveReasonRef.current
    ) {
      return;
    }

    if (autoSaveTimerRef.current !== null) {
      window.clearTimeout(autoSaveTimerRef.current);
    }

    autoSaveTimerRef.current = window.setTimeout(() => {
      const actionLabel = pendingAutoSaveReasonRef.current || 'تحديث تلقائي للبيانات';
      pendingAutoSaveReasonRef.current = null;
      const savedAt = new Date().toISOString();

      let customCats: unknown[] = [];
      try {
        const rawCats = localStorage.getItem('taj_custom_categories_v1');
        if (rawCats) customCats = JSON.parse(rawCats) as unknown[];
      } catch {
        customCats = [];
      }

      const snapshot: AutoBackupSnapshot = {
        version: 1,
        savedAt,
        actionLabel,
        storeName: settings.storeName,
        settings: {
          storeName: settings.storeName,
          storePhone: settings.storePhone,
          storeAddress: settings.storeAddress,
          currencies: settings.currencies,
          invoiceFooter: settings.invoiceFooter,
          repairTerms: settings.repairTerms,
        },
        customCategories: Array.isArray(customCats) ? customCats : [],
        products,
        customers,
        suppliers,
        invoices,
        repairs,
        expenses,
      };

      void saveAutoBackupSnapshot(snapshot).then(() => {
        setLastAutoSaveAt(savedAt);
        setLastAutoSaveAction(actionLabel);
      });

      if (linkedDirHandle && autoExportFormat !== 'none') {
        const writeLinkedFile = async () => {
          try {
            if (autoExportFormat === 'json') {
              const blob = new Blob([JSON.stringify(snapshot, null, 2)], {
                type: 'application/json;charset=utf-8',
              });
              await writeBlobToDirectoryHandle(linkedDirHandle, 'نسخة_المتجر_التلقائية.json', blob);
            } else {
              const { buildStoreExcelBlob, buildStorePdfBlob, buildStoreWordBlob } = await import(
                '../utils/exportFiles'
              );
              if (autoExportFormat === 'excel') {
                const { blob } = buildStoreExcelBlob({
                  settings,
                  activeCurrency,
                  products,
                  customers,
                  suppliers,
                  invoices,
                  repairs,
                  expenses,
                });
                await writeBlobToDirectoryHandle(linkedDirHandle, 'سجل_المتجر_التلقائي.xlsx', blob);
              } else if (autoExportFormat === 'word') {
                const { blob } = await buildStoreWordBlob({
                  settings,
                  activeCurrency,
                  products,
                  customers,
                  suppliers,
                  invoices,
                  repairs,
                  expenses,
                });
                await writeBlobToDirectoryHandle(linkedDirHandle, 'سجل_المتجر_التلقائي.docx', blob);
              } else if (autoExportFormat === 'pdf') {
                const { blob } = await buildStorePdfBlob({
                  settings,
                  activeCurrency,
                  products,
                  customers,
                  suppliers,
                  invoices,
                  repairs,
                  expenses,
                });
                await writeBlobToDirectoryHandle(linkedDirHandle, 'سجل_المتجر_التلقائي.pdf', blob);
              }
            }
          } catch {
            // Ignore directory permission or background export errors
          }
        };
        void writeLinkedFile();
      }
    }, 350);

    return () => {
      if (autoSaveTimerRef.current !== null) {
        window.clearTimeout(autoSaveTimerRef.current);
      }
    };
  }, [
    isStaffActive,
    loadingData,
    autoSaveEnabled,
    autoExportFormat,
    linkedDirHandle,
    activeCurrency,
    settings,
    products,
    customers,
    suppliers,
    invoices,
    repairs,
    expenses,
  ]);

  const saveSettings = async (next: Omit<StoreSettings, 'id' | 'updatedBy' | 'updatedAt'>) => {
    if (!firebaseUser) return;
    const iqd =
      next.currencies.find((c) => c.code === 'IQD') || DEFAULT_STORE_SETTINGS.currencies[0];
    const usd =
      next.currencies.find((c) => c.code === 'USD') || DEFAULT_STORE_SETTINGS.currencies[1];
    const normalizedCurrencies = [
      {
        code: 'IQD',
        nameAr: clampStr(iqd.nameAr || 'دينار عراقي', 40) || 'دينار عراقي',
        symbol: clampStr(iqd.symbol || 'د.ع', 10) || 'د.ع',
        rateToBase: 1,
      },
      {
        code: 'USD',
        nameAr: clampStr(usd.nameAr || 'دولار أمريكي', 40) || 'دولار أمريكي',
        symbol: clampStr(usd.symbol || '$', 10) || '$',
        rateToBase: Math.max(1, parseArabicNumber(usd.rateToBase) || 1500),
      },
    ];

    try {
      const resolvedStoreName = resolveStoreName(next.storeName);
      const savedOffline = await commitWithOfflineQueue(
        setDoc(doc(db, 'settings', 'store'), {
          storeName: clampStr(resolvedStoreName, 100) || DEFAULT_STORE_SETTINGS.storeName,
          storePhone: clampStr(next.storePhone || '', 40),
          storeAddress: clampStr(next.storeAddress || '', 200),
          taxNumber: clampStr(next.taxNumber || '', 60),
          taxRate: Math.max(0, Math.min(100, parseArabicNumber(next.taxRate) || 0)),
          baseCurrency: 'IQD',
          currencies: normalizedCurrencies,
          invoiceFooter: clampStr(next.invoiceFooter || '', 300),
          repairTerms: clampStr(next.repairTerms || '', 500),
          updatedBy: firebaseUser.uid,
          updatedAt: serverTimestamp(),
        }),
        {
          collection: 'settings',
          docId: 'store',
          operation: 'update',
          label: `إعدادات المتجر: ${resolvedStoreName}`,
        }
      );
      setCachedStoreName(resolvedStoreName);
      notifyAutoSave('تحديث إعدادات المتجر', savedOffline);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'settings/store');
    }
  };

  const saveProduct = async (
    product: Omit<Product, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ): Promise<string> => {
    if (!firebaseUser) throw new Error('يرجى تسجيل الدخول أولاً');
    const id = existingId || generateSafeId('prod');
    const validSupplierId =
      product.supplierId && suppliers.some((s) => s.id === product.supplierId)
        ? clampStr(product.supplierId, 128)
        : '';
    const cleanSku = clampStr(product.sku, 60) || `SKU-${Date.now().toString().slice(-5)}`;
    const cleanName = clampStr(product.name, 120);
    const cleanBrand = clampStr(product.brand, 60) || 'عام';
    if (!cleanName) throw new Error('اسم الصنف مطلوب');

    try {
      if (existingId) {
        const savedOffline = await commitWithOfflineQueue(
          updateDoc(doc(db, 'products', id), {
            sku: cleanSku,
            name: cleanName,
            brand: cleanBrand,
            category: product.category,
            imei: clampStr(product.imei, 60),
            costPrice: Math.max(0, parseArabicNumber(product.costPrice) || 0),
            salePrice: Math.max(0, parseArabicNumber(product.salePrice) || 0),
            stock: Math.max(0, parseArabicNumber(product.stock) || 0),
            minStock: Math.max(0, parseArabicNumber(product.minStock) || 0),
            warrantyMonths: Math.max(0, Math.min(120, parseArabicNumber(product.warrantyMonths) || 0)),
            supplierId: validSupplierId,
            updatedAt: serverTimestamp(),
          }),
          {
            collection: 'products',
            docId: id,
            operation: 'update',
            label: `تعديل منتج: ${cleanName}`,
          }
        );
        notifyAutoSave(`تعديل المنتج: ${cleanName}`, savedOffline);
      } else {
        const savedOffline = await commitWithOfflineQueue(
          setDoc(doc(db, 'products', id), {
            sku: cleanSku,
            name: cleanName,
            brand: cleanBrand,
            category: product.category,
            imei: clampStr(product.imei, 60),
            costPrice: Math.max(0, parseArabicNumber(product.costPrice) || 0),
            salePrice: Math.max(0, parseArabicNumber(product.salePrice) || 0),
            stock: Math.max(0, parseArabicNumber(product.stock) || 0),
            minStock: Math.max(0, parseArabicNumber(product.minStock) || 0),
            warrantyMonths: Math.max(0, Math.min(120, parseArabicNumber(product.warrantyMonths) || 0)),
            supplierId: validSupplierId,
            createdBy: firebaseUser.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }),
          {
            collection: 'products',
            docId: id,
            operation: 'create',
            label: `إضافة منتج: ${cleanName}`,
          }
        );
        notifyAutoSave(`إضافة المنتج: ${cleanName}`, savedOffline);
      }
      return id;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `products/${id}`);
    }
  };

  const deleteProduct = async (id: string) => {
    try {
      const target = products.find((p) => p.id === id);
      const savedOffline = await commitWithOfflineQueue(deleteDoc(doc(db, 'products', id)), {
        collection: 'products',
        docId: id,
        operation: 'delete',
        label: `حذف منتج${target ? `: ${target.name}` : ''}`,
      });
      notifyAutoSave(`حذف منتج${target ? `: ${target.name}` : ''}`, savedOffline);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `products/${id}`);
    }
  };

  const restockProduct = async ({
    product,
    addedQty,
    unitCostBase,
    supplierId,
    logExpense,
    notes,
  }: {
    product: Product;
    addedQty: number;
    unitCostBase: number;
    supplierId: string;
    logExpense: boolean;
    notes: string;
  }) => {
    if (!firebaseUser || addedQty <= 0) return;
    try {
      const batch = writeBatch(db);
      const prodRef = doc(db, 'products', product.id);
      batch.update(prodRef, {
        stock: product.stock + addedQty,
        costPrice: unitCostBase >= 0 ? unitCostBase : product.costPrice,
        supplierId: clampStr(supplierId || product.supplierId || '', 128),
        updatedAt: serverTimestamp(),
      });

      const validSupplierId =
        supplierId && suppliers.some((s) => s.id === supplierId)
          ? clampStr(supplierId, 128)
          : '';
      const totalPurchase = Number((addedQty * unitCostBase).toFixed(2));
      if (logExpense && totalPurchase > 0) {
        const expId = generateSafeId('exp');
        const today = new Date().toISOString().slice(0, 10);
        batch.set(doc(db, 'expenses', expId), {
          title: clampStr(`توريد مخزون: ${product.name} (${addedQty})`, 120),
          category: 'inventory_purchase',
          amountOriginal: totalPurchase,
          currency: settings.baseCurrency,
          exchangeRate: 1,
          amountBase: totalPurchase,
          supplierId: validSupplierId,
          reference: clampStr(product.sku, 80),
          notes: clampStr(notes || 'توريد بضاعة وإضافتها للمخزون', 300),
          expenseDate: today,
          createdBy: firebaseUser.uid,
          createdByName: clampStr(profile?.displayName || 'موظف', 100),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      const savedOffline = await commitWithOfflineQueue(batch.commit(), {
        collection: 'products',
        docId: product.id,
        operation: 'update',
        label: `توريد مخزون: ${product.name}`,
      });
      notifyAutoSave(`توريد مخزون: ${product.name}`, savedOffline);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `products/${product.id}`);
    }
  };

  const saveCustomer = async (
    customer: Omit<Customer, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ): Promise<string> => {
    if (!firebaseUser) throw new Error('يرجى تسجيل الدخول أولاً');
    const cleanName = clampStr(customer.name, 100);
    const cleanPhone = clampStr(customer.phone, 30);
    if (!cleanName || !cleanPhone) throw new Error('اسم العميل ورقم الجوال مطلوبان');
    const id = existingId || generateSafeId('cust');
    try {
      if (existingId) {
        const savedOffline = await commitWithOfflineQueue(
          updateDoc(doc(db, 'customers', id), {
            name: cleanName,
            phone: cleanPhone,
            email: clampStr(customer.email, 120),
            address: clampStr(customer.address, 200),
            notes: clampStr(customer.notes, 300),
            totalSpentBase: Math.max(0, parseArabicNumber(customer.totalSpentBase) || 0),
            balanceBase: parseArabicNumber(customer.balanceBase) || 0,
            updatedAt: serverTimestamp(),
          }),
          {
            collection: 'customers',
            docId: id,
            operation: 'update',
            label: `تعديل عميل: ${cleanName}`,
          }
        );
        notifyAutoSave(`تحديث بيانات العميل: ${cleanName}`, savedOffline);
      } else {
        const savedOffline = await commitWithOfflineQueue(
          setDoc(doc(db, 'customers', id), {
            name: cleanName,
            phone: cleanPhone,
            email: clampStr(customer.email, 120),
            address: clampStr(customer.address, 200),
            notes: clampStr(customer.notes, 300),
            totalSpentBase: Math.max(0, parseArabicNumber(customer.totalSpentBase) || 0),
            balanceBase: parseArabicNumber(customer.balanceBase) || 0,
            createdBy: firebaseUser.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }),
          {
            collection: 'customers',
            docId: id,
            operation: 'create',
            label: `إضافة عميل: ${cleanName}`,
          }
        );
        notifyAutoSave(`إضافة عميل جديد: ${cleanName}`, savedOffline);
      }
      return id;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `customers/${id}`);
    }
  };

  const deleteCustomer = async (id: string) => {
    try {
      const target = customers.find((c) => c.id === id);
      const savedOffline = await commitWithOfflineQueue(deleteDoc(doc(db, 'customers', id)), {
        collection: 'customers',
        docId: id,
        operation: 'delete',
        label: `حذف عميل${target ? `: ${target.name}` : ''}`,
      });
      notifyAutoSave(`حذف عميل${target ? `: ${target.name}` : ''}`, savedOffline);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `customers/${id}`);
    }
  };

  const settleCustomerBalance = async (customer: Customer, paidAmountBase: number) => {
    if (paidAmountBase <= 0) return;
    try {
      const savedOffline = await commitWithOfflineQueue(
        updateDoc(doc(db, 'customers', customer.id), {
          balanceBase: Number((customer.balanceBase - paidAmountBase).toFixed(2)),
          updatedAt: serverTimestamp(),
        }),
        {
          collection: 'customers',
          docId: customer.id,
          operation: 'update',
          label: `تسديد دفعة عميل: ${customer.name}`,
        }
      );
      notifyAutoSave(`تسديد دفعة عميل: ${customer.name}`, savedOffline);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `customers/${customer.id}`);
    }
  };

  const saveSupplier = async (
    supplier: Omit<Supplier, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ): Promise<string> => {
    if (!firebaseUser) throw new Error('يرجى تسجيل الدخول أولاً');
    const cleanCompany = clampStr(supplier.companyName, 120);
    const cleanPhone = clampStr(supplier.phone, 30);
    if (!cleanCompany || !cleanPhone) throw new Error('اسم الشركة ورقم الهاتف مطلوبان');
    const id = existingId || generateSafeId('sup');
    try {
      if (existingId) {
        const savedOffline = await commitWithOfflineQueue(
          updateDoc(doc(db, 'suppliers', id), {
            companyName: cleanCompany,
            contactName: clampStr(supplier.contactName, 100),
            phone: cleanPhone,
            email: clampStr(supplier.email, 120),
            category: clampStr(supplier.category, 60),
            balanceBase: parseArabicNumber(supplier.balanceBase) || 0,
            notes: clampStr(supplier.notes, 300),
            updatedAt: serverTimestamp(),
          }),
          {
            collection: 'suppliers',
            docId: id,
            operation: 'update',
            label: `تعديل مورد: ${cleanCompany}`,
          }
        );
        notifyAutoSave(`تحديث بيانات المورد: ${cleanCompany}`, savedOffline);
      } else {
        const savedOffline = await commitWithOfflineQueue(
          setDoc(doc(db, 'suppliers', id), {
            companyName: cleanCompany,
            contactName: clampStr(supplier.contactName, 100),
            phone: cleanPhone,
            email: clampStr(supplier.email, 120),
            category: clampStr(supplier.category, 60),
            balanceBase: parseArabicNumber(supplier.balanceBase) || 0,
            notes: clampStr(supplier.notes, 300),
            createdBy: firebaseUser.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }),
          {
            collection: 'suppliers',
            docId: id,
            operation: 'create',
            label: `إضافة مورد: ${cleanCompany}`,
          }
        );
        notifyAutoSave(`إضافة مورد جديد: ${cleanCompany}`, savedOffline);
      }
      return id;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `suppliers/${id}`);
    }
  };

  const deleteSupplier = async (id: string) => {
    try {
      const target = suppliers.find((s) => s.id === id);
      const savedOffline = await commitWithOfflineQueue(deleteDoc(doc(db, 'suppliers', id)), {
        collection: 'suppliers',
        docId: id,
        operation: 'delete',
        label: `حذف مورد${target ? `: ${target.companyName}` : ''}`,
      });
      notifyAutoSave(`حذف مورد${target ? `: ${target.companyName}` : ''}`, savedOffline);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `suppliers/${id}`);
    }
  };

  const settleSupplierBalance = async (supplier: Supplier, paidAmountBase: number) => {
    if (paidAmountBase <= 0 || !firebaseUser) return;
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'suppliers', supplier.id), {
        balanceBase: Number((supplier.balanceBase - paidAmountBase).toFixed(2)),
        updatedAt: serverTimestamp(),
      });
      const expId = generateSafeId('exp');
      batch.set(doc(db, 'expenses', expId), {
        title: clampStr(`سداد مستحقات مورد: ${supplier.companyName}`, 120),
        category: 'inventory_purchase',
        amountOriginal: paidAmountBase,
        currency: settings.baseCurrency,
        exchangeRate: 1,
        amountBase: paidAmountBase,
        supplierId: supplier.id,
        reference: clampStr(supplier.phone, 80),
        notes: 'دفعة سداد حساب مورد',
        expenseDate: new Date().toISOString().slice(0, 10),
        createdBy: firebaseUser.uid,
        createdByName: clampStr(profile?.displayName || 'موظف', 100),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      const savedOffline = await commitWithOfflineQueue(batch.commit(), {
        collection: 'suppliers',
        docId: supplier.id,
        operation: 'update',
        label: `سداد مستحقات مورد: ${supplier.companyName}`,
      });
      notifyAutoSave(`سداد مستحقات مورد: ${supplier.companyName}`, savedOffline);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `suppliers/${supplier.id}`);
    }
  };

  const createInvoice = async (
    payload: Omit<Invoice, 'id' | 'createdAt' | 'updatedAt'>
  ): Promise<Invoice> => {
    if (!firebaseUser) throw new Error('غير مصرح');
    const id = generateSafeId('inv');
    const validCustomerId =
      payload.customerId && customers.some((c) => c.id === payload.customerId)
        ? clampStr(payload.customerId, 128)
        : '';
    try {
      const batch = writeBatch(db);
      const docData = {
        invoiceNumber: clampStr(payload.invoiceNumber, 40) || `INV-${Date.now().toString().slice(-6)}`,
        customerId: validCustomerId,
        customerName: clampStr(payload.customerName, 100) || 'عميل نقدي',
        customerPhone: clampStr(payload.customerPhone, 30),
        currency: clampStr(payload.currency, 10) || 'IQD',
        exchangeRate: payload.exchangeRate > 0 ? payload.exchangeRate : 1,
        items: payload.items.slice(0, 50),
        subtotalBase: Math.max(0, Number(payload.subtotalBase) || 0),
        discountBase: Math.max(0, Number(payload.discountBase) || 0),
        taxBase: Math.max(0, Number(payload.taxBase) || 0),
        totalBase: Math.max(0, Number(payload.totalBase) || 0),
        totalCostBase: Math.max(0, Number(payload.totalCostBase) || 0),
        paidAmountBase: Math.max(0, Number(payload.paidAmountBase) || 0),
        paymentMethod: payload.paymentMethod,
        status: 'completed' as const,
        notes: clampStr(payload.notes, 300),
        cashierId: firebaseUser.uid,
        cashierName: clampStr(payload.cashierName || profile?.displayName || 'كاشير', 100) || 'كاشير',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      batch.set(doc(db, 'invoices', id), docData);

      // Decrement product stocks atomically
      for (const item of payload.items) {
        const prod = products.find((p) => p.id === item.productId);
        if (prod) {
          batch.update(doc(db, 'products', prod.id), {
            stock: Math.max(0, prod.stock - item.qty),
            updatedAt: serverTimestamp(),
          });
        }
      }

      // Update customer spend and balance if linked
      if (validCustomerId) {
        const cust = customers.find((c) => c.id === validCustomerId);
        if (cust) {
          const unpaid = Math.max(0, payload.totalBase - payload.paidAmountBase);
          batch.update(doc(db, 'customers', cust.id), {
            totalSpentBase: Number((cust.totalSpentBase + payload.totalBase).toFixed(2)),
            balanceBase: Number((cust.balanceBase + unpaid).toFixed(2)),
            updatedAt: serverTimestamp(),
          });
        }
      }

      const savedOffline = await commitWithOfflineQueue(batch.commit(), {
        collection: 'invoices',
        docId: id,
        operation: 'create',
        label: `فاتورة مبيعات #${docData.invoiceNumber}`,
      });
      notifyAutoSave(`فاتورة مبيعات #${docData.invoiceNumber}`, savedOffline);
      return {
        id,
        hasPendingWrites: savedOffline,
        ...docData,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `invoices/${id}`);
    }
  };

  const voidInvoice = async (invoice: Invoice, reason: string) => {
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'invoices', invoice.id), {
        status: 'voided',
        notes: clampStr(reason || 'فاتورة ملغاة', 300),
        updatedAt: serverTimestamp(),
      });
      for (const item of invoice.items) {
        const prod = products.find((p) => p.id === item.productId);
        if (prod) {
          batch.update(doc(db, 'products', prod.id), {
            stock: prod.stock + item.qty,
            updatedAt: serverTimestamp(),
          });
        }
      }
      const savedOffline = await commitWithOfflineQueue(batch.commit(), {
        collection: 'invoices',
        docId: invoice.id,
        operation: 'update',
        label: `إلغاء فاتورة #${invoice.invoiceNumber}`,
      });
      notifyAutoSave(`إلغاء فاتورة #${invoice.invoiceNumber}`, savedOffline);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `invoices/${invoice.id}`);
    }
  };

  const saveRepair = async (
    payload: Omit<RepairTicket, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>,
    existingRepair?: RepairTicket
  ): Promise<RepairTicket> => {
    if (!firebaseUser) throw new Error('غير مصرح');
    const id = existingRepair?.id || generateSafeId('rep');
    try {
      const batch = writeBatch(db);

      // Compute part quantity differences to deduct or restore stock
      const prevPartsMap = new Map<string, number>();
      if (existingRepair) {
        for (const p of existingRepair.partsUsed) {
          prevPartsMap.set(p.productId, (prevPartsMap.get(p.productId) || 0) + p.qty);
        }
      }
      const nextPartsMap = new Map<string, number>();
      for (const p of payload.partsUsed) {
        nextPartsMap.set(p.productId, (nextPartsMap.get(p.productId) || 0) + p.qty);
      }

      const allPartIds = new Set([...prevPartsMap.keys(), ...nextPartsMap.keys()]);
      for (const prodId of allPartIds) {
        const prevQty = prevPartsMap.get(prodId) || 0;
        const nextQty = nextPartsMap.get(prodId) || 0;
        const delta = nextQty - prevQty;
        if (delta !== 0) {
          const prod = products.find((p) => p.id === prodId);
          if (prod) {
            batch.update(doc(db, 'products', prod.id), {
              stock: Math.max(0, prod.stock - delta),
              updatedAt: serverTimestamp(),
            });
          }
        }
      }

      if (existingRepair) {
        const updateData = {
          deviceBrand: clampStr(payload.deviceBrand, 60) || 'أخرى',
          deviceModel: clampStr(payload.deviceModel, 80) || 'جهاز',
          imei: clampStr(payload.imei, 60),
          passcode: clampStr(payload.passcode, 40),
          issueDescription: clampStr(payload.issueDescription, 500) || 'صيانة',
          diagnosisNotes: clampStr(payload.diagnosisNotes, 500),
          status: payload.status,
          currency: clampStr(payload.currency, 10) || 'IQD',
          exchangeRate: payload.exchangeRate > 0 ? payload.exchangeRate : 1,
          partsUsed: payload.partsUsed.slice(0, 20),
          partsCostBase: Math.max(0, Number(payload.partsCostBase) || 0),
          laborFeeBase: Math.max(0, Number(payload.laborFeeBase) || 0),
          totalBase: Math.max(0, Number(payload.totalBase) || 0),
          depositBase: Math.max(0, Number(payload.depositBase) || 0),
          technicianId: clampStr(payload.technicianId, 128),
          technicianName: clampStr(payload.technicianName, 100),
          updatedAt: serverTimestamp(),
        };
        batch.update(doc(db, 'repairs', id), updateData);
        const savedOffline = await commitWithOfflineQueue(batch.commit(), {
          collection: 'repairs',
          docId: id,
          operation: 'update',
          label: `تحديث تذكرة صيانة #${existingRepair.ticketNumber}`,
        });
        notifyAutoSave(`تحديث تذكرة صيانة #${existingRepair.ticketNumber}`, savedOffline);
        return {
          ...existingRepair,
          ...updateData,
          hasPendingWrites: savedOffline,
          updatedAt: new Date(),
        };
      } else {
        const createData = {
          ticketNumber: clampStr(payload.ticketNumber, 40) || `REP-${Date.now().toString().slice(-6)}`,
          customerId: clampStr(payload.customerId, 128),
          customerName: clampStr(payload.customerName, 100),
          customerPhone: clampStr(payload.customerPhone, 30),
          deviceBrand: clampStr(payload.deviceBrand, 60) || 'أخرى',
          deviceModel: clampStr(payload.deviceModel, 80) || 'جهاز',
          imei: clampStr(payload.imei, 60),
          passcode: clampStr(payload.passcode, 40),
          issueDescription: clampStr(payload.issueDescription, 500) || 'صيانة',
          diagnosisNotes: clampStr(payload.diagnosisNotes, 500),
          status: payload.status,
          currency: clampStr(payload.currency, 10) || 'IQD',
          exchangeRate: payload.exchangeRate > 0 ? payload.exchangeRate : 1,
          partsUsed: payload.partsUsed.slice(0, 20),
          partsCostBase: Math.max(0, Number(payload.partsCostBase) || 0),
          laborFeeBase: Math.max(0, Number(payload.laborFeeBase) || 0),
          totalBase: Math.max(0, Number(payload.totalBase) || 0),
          depositBase: Math.max(0, Number(payload.depositBase) || 0),
          technicianId: clampStr(payload.technicianId, 128),
          technicianName: clampStr(payload.technicianName, 100),
          createdBy: firebaseUser.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        batch.set(doc(db, 'repairs', id), createData);
        const savedOffline = await commitWithOfflineQueue(batch.commit(), {
          collection: 'repairs',
          docId: id,
          operation: 'create',
          label: `تذكرة صيانة #${createData.ticketNumber}`,
        });
        notifyAutoSave(`إضافة تذكرة صيانة #${createData.ticketNumber}`, savedOffline);
        return {
          id,
          ...createData,
          hasPendingWrites: savedOffline,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `repairs/${id}`);
    }
  };

  const saveExpense = async (
    payload: Omit<Expense, 'id' | 'createdBy' | 'createdByName' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ) => {
    if (!firebaseUser) throw new Error('يرجى تسجيل الدخول أولاً');
    const cleanTitle = clampStr(payload.title, 120);
    if (!cleanTitle) throw new Error('عنوان المصروف مطلوب');
    const validSupplierId =
      payload.supplierId && suppliers.some((s) => s.id === payload.supplierId)
        ? clampStr(payload.supplierId, 128)
        : '';
    const id = existingId || generateSafeId('exp');
    try {
      if (existingId) {
        const savedOffline = await commitWithOfflineQueue(
          updateDoc(doc(db, 'expenses', id), {
            title: cleanTitle,
            category: payload.category,
            amountOriginal: Math.max(0.01, parseArabicNumber(payload.amountOriginal) || 0.01),
            currency: clampStr(payload.currency, 10) || 'IQD',
            exchangeRate: payload.exchangeRate > 0 ? payload.exchangeRate : 1,
            amountBase: Math.max(0.01, parseArabicNumber(payload.amountBase) || 0.01),
            supplierId: validSupplierId,
            reference: clampStr(payload.reference, 80),
            notes: clampStr(payload.notes, 300),
            expenseDate: payload.expenseDate,
            updatedAt: serverTimestamp(),
          }),
          {
            collection: 'expenses',
            docId: id,
            operation: 'update',
            label: `تعديل مصروف: ${cleanTitle}`,
          }
        );
        notifyAutoSave(`تعديل مصروف: ${cleanTitle}`, savedOffline);
      } else {
        const savedOffline = await commitWithOfflineQueue(
          setDoc(doc(db, 'expenses', id), {
            title: cleanTitle,
            category: payload.category,
            amountOriginal: Math.max(0.01, parseArabicNumber(payload.amountOriginal) || 0.01),
            currency: clampStr(payload.currency, 10) || 'IQD',
            exchangeRate: payload.exchangeRate > 0 ? payload.exchangeRate : 1,
            amountBase: Math.max(0.01, parseArabicNumber(payload.amountBase) || 0.01),
            supplierId: validSupplierId,
            reference: clampStr(payload.reference, 80),
            notes: clampStr(payload.notes, 300),
            expenseDate: payload.expenseDate,
            createdBy: firebaseUser.uid,
            createdByName: clampStr(profile?.displayName || 'محاسب', 100) || 'محاسب',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }),
          {
            collection: 'expenses',
            docId: id,
            operation: 'create',
            label: `إضافة مصروف: ${cleanTitle}`,
          }
        );
        notifyAutoSave(`إضافة مصروف: ${cleanTitle}`, savedOffline);
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `expenses/${id}`);
    }
  };

  const deleteExpense = async (id: string) => {
    try {
      const target = expenses.find((e) => e.id === id);
      const savedOffline = await commitWithOfflineQueue(deleteDoc(doc(db, 'expenses', id)), {
        collection: 'expenses',
        docId: id,
        operation: 'delete',
        label: `حذف مصروف${target ? `: ${target.title}` : ''}`,
      });
      notifyAutoSave(`حذف مصروف${target ? `: ${target.title}` : ''}`, savedOffline);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `expenses/${id}`);
    }
  };

  const updateUserAccess = async (
    uid: string,
    role: UserRole,
    isActive: boolean,
    permissions: PermissionsMap
  ) => {
    try {
      await updateDoc(doc(db, 'users', uid), {
        role,
        isActive,
        permissions,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
    }
  };

  const saveStaffInvite = async (
    email: string,
    displayName: string,
    role: Exclude<UserRole, 'pending'>,
    permissions: PermissionsMap
  ) => {
    if (!firebaseUser) return;
    const cleanEmail = email.trim().toLowerCase();
    const id = emailToInviteId(cleanEmail);
    try {
      await setDoc(doc(db, 'staff_invites', id), {
        email: clampStr(cleanEmail, 160),
        displayName: clampStr(displayName || cleanEmail.split('@')[0], 100),
        role,
        permissions,
        createdBy: firebaseUser.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `staff_invites/${id}`);
    }
  };

  const deleteStaffInvite = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'staff_invites', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `staff_invites/${id}`);
    }
  };

  const clearLocalAppCaches = async () => {
    if (autoSaveTimerRef.current !== null) {
      window.clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }
    pendingAutoSaveReasonRef.current = null;
    try {
      localStorage.removeItem('taj_pos_draft_cart_v1');
      localStorage.removeItem('taj_seen_alert_keys_v1');
      localStorage.removeItem('taj_custom_categories_v1');
      localStorage.removeItem('taj_user_suggestions_v1');
      localStorage.removeItem('taj_saved_accounts_v1');
      localStorage.removeItem('taj_active_account_v1');
    } catch {
      // Ignore localStorage failure
    }
    clearLocalErpCache();
    setOfflineQueue([]);
    await clearAutoBackupStorage();
    setLastAutoSaveAt(null);
    setLastAutoSaveAction(null);
  };

  const clearAllData = async () => {
    if (!firebaseUser || profile?.role !== 'admin') return;
    const collectionsToClear = [
      'invoices',
      'repairs',
      'expenses',
      'products',
      'customers',
      'suppliers',
    ] as const;

    isResettingRef.current = true;
    try {
      for (const colName of collectionsToClear) {
        const snap = await getDocs(collection(db, colName));
        if (snap.empty) continue;
        for (let i = 0; i < snap.docs.length; i += 400) {
          const chunk = snap.docs.slice(i, i + 400);
          const batch = writeBatch(db);
          chunk.forEach((d) => batch.delete(d.ref));
          await batch.commit();
        }
      }
      await clearLocalAppCaches();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, 'clearAllData');
    } finally {
      isResettingRef.current = false;
    }
  };

  const restoreFromAutoSnapshot = async (): Promise<{
    products: number;
    customers: number;
    suppliers: number;
  }> => {
    const snap = await loadAutoBackupSnapshot();
    if (!snap) {
      throw new Error('لا توجد نسخة حفظ تلقائي محفوظة بعد.');
    }

    let restored = { products: 0, customers: 0, suppliers: 0 };

    if (snap.settings?.storeName) {
      await saveSettings({
        storeName: snap.settings.storeName,
        storePhone: snap.settings.storePhone || '',
        storeAddress: snap.settings.storeAddress || '',
        taxNumber: '',
        taxRate: 0,
        baseCurrency: 'IQD',
        currencies: snap.settings.currencies?.length ? snap.settings.currencies : settings.currencies,
        invoiceFooter: snap.settings.invoiceFooter || settings.invoiceFooter,
        repairTerms: snap.settings.repairTerms || settings.repairTerms,
      });
    }

    if (Array.isArray(snap.customCategories) && snap.customCategories.length > 0) {
      try {
        localStorage.setItem('taj_custom_categories_v1', JSON.stringify(snap.customCategories));
      } catch {
        // Ignore storage error
      }
    }

    const existingSkus = new Set(products.map((p) => p.sku.trim().toLowerCase()));
    for (const p of snap.products || []) {
      if (!p?.name || !p?.sku) continue;
      if (existingSkus.has(p.sku.trim().toLowerCase())) continue;
      const validCat: ProductCategory =
        p.category === 'phones' ||
        p.category === 'used_phones' ||
        p.category === 'accessories' ||
        p.category === 'parts'
          ? p.category
          : 'accessories';
      await saveProduct({
        sku: p.sku,
        name: p.name,
        brand: p.brand || 'عام',
        category: validCat,
        imei: p.imei || '',
        costPrice: Number(p.costPrice) || 0,
        salePrice: Number(p.salePrice) || 0,
        stock: Number(p.stock) || 0,
        minStock: Number(p.minStock) || 2,
        warrantyMonths: Number(p.warrantyMonths) || 12,
        supplierId: '',
      });
      existingSkus.add(p.sku.trim().toLowerCase());
      restored.products += 1;
    }

    const existingPhones = new Set(customers.map((c) => c.phone.trim()));
    for (const c of snap.customers || []) {
      if (!c?.name || !c?.phone) continue;
      if (existingPhones.has(c.phone.trim())) continue;
      await saveCustomer({
        name: c.name,
        phone: c.phone,
        email: c.email || '',
        address: c.address || '',
        notes: c.notes || '',
        totalSpentBase: Number(c.totalSpentBase) || 0,
        balanceBase: Number(c.balanceBase) || 0,
      });
      existingPhones.add(c.phone.trim());
      restored.customers += 1;
    }

    const existingSupKeys = new Set(suppliers.map((s) => `${s.companyName.trim()}_${s.phone.trim()}`));
    for (const s of snap.suppliers || []) {
      if (!s?.companyName || !s?.phone) continue;
      const key = `${s.companyName.trim()}_${s.phone.trim()}`;
      if (existingSupKeys.has(key)) continue;
      await saveSupplier({
        companyName: s.companyName,
        contactName: s.contactName || '',
        phone: s.phone,
        email: s.email || '',
        category: s.category || 'عام',
        balanceBase: Number(s.balanceBase) || 0,
        notes: s.notes || '',
      });
      existingSupKeys.add(key);
      restored.suppliers += 1;
    }

    return restored;
  };

  return (
    <DataContext.Provider
      value={{
        settings,
        activeCurrency,
        setActiveCurrency,
        products,
        customers,
        suppliers,
        invoices,
        repairs,
        expenses,
        staffUsers,
        staffInvites,
        loadingData,
        pendingSyncCount,
        offlineQueue,
        isSyncingOffline,
        lastCloudSyncAt,
        syncNow,
        lowStockProducts,
        outOfStockProducts,
        autoSaveEnabled,
        setAutoSaveEnabled,
        autoExportFormat,
        setAutoExportFormat,
        linkedDirName: linkedDirHandle?.name || null,
        linkAutoSaveDirectory,
        unlinkAutoSaveDirectory,
        lastAutoSaveAt,
        lastAutoSaveAction,
        autoSaveToast,
        restoreFromAutoSnapshot,
        saveSettings,
        saveProduct,
        deleteProduct,
        restockProduct,
        saveCustomer,
        deleteCustomer,
        settleCustomerBalance,
        saveSupplier,
        deleteSupplier,
        settleSupplierBalance,
        createInvoice,
        voidInvoice,
        saveRepair,
        saveExpense,
        deleteExpense,
        updateUserAccess,
        saveStaffInvite,
        deleteStaffInvite,
        clearAllData,
      }}
    >
      {children}
    </DataContext.Provider>
  );
};

export function useData() {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error('useData must be used inside DataProvider');
  return ctx;
}
