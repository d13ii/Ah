import {
  Customer,
  Expense,
  Invoice,
  Product,
  RepairTicket,
  StoreSettings,
  Supplier,
} from '../types/erp';

export interface OfflineSyncItem {
  id: string;
  collection:
    | 'invoices'
    | 'repairs'
    | 'products'
    | 'customers'
    | 'suppliers'
    | 'expenses'
    | 'settings';
  docId: string;
  operation: 'create' | 'update' | 'delete';
  label: string;
  createdAt: string;
}

export interface LocalErpCache {
  savedAt: string;
  settings?: StoreSettings;
  products: Product[];
  customers: Customer[];
  suppliers: Supplier[];
  invoices: Invoice[];
  repairs: RepairTicket[];
  expenses: Expense[];
}

const OFFLINE_QUEUE_KEY = 'taj_offline_sync_queue_v1';
const OFFLINE_ERP_CACHE_KEY = 'taj_offline_erp_cache_v1';

export function loadOfflineQueue(): OfflineSyncItem[] {
  try {
    const raw = localStorage.getItem(OFFLINE_QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as OfflineSyncItem[]) : [];
  } catch {
    return [];
  }
}

export function saveOfflineQueue(items: OfflineSyncItem[]): void {
  try {
    if (items.length === 0) {
      localStorage.removeItem(OFFLINE_QUEUE_KEY);
    } else {
      localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(items.slice(-200)));
    }
  } catch {
    // Ignore storage quota failure
  }
}

export function enqueueOfflineMutation(
  item: Omit<OfflineSyncItem, 'id' | 'createdAt'>
): OfflineSyncItem[] {
  const current = loadOfflineQueue();
  const nextItem: OfflineSyncItem = {
    ...item,
    id: `sync_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    createdAt: new Date().toISOString(),
  };
  const next = [...current, nextItem].slice(-200);
  saveOfflineQueue(next);
  return next;
}

export function removeOfflineQueueByDoc(collection: string, docId: string): OfflineSyncItem[] {
  const current = loadOfflineQueue();
  const next = current.filter(
    (entry) => !(entry.collection === collection && entry.docId === docId)
  );
  saveOfflineQueue(next);
  return next;
}

export function clearOfflineQueue(): void {
  saveOfflineQueue([]);
}

export function saveLocalErpCache(data: Omit<LocalErpCache, 'savedAt'>): void {
  try {
    const payload: LocalErpCache = {
      savedAt: new Date().toISOString(),
      settings: data.settings,
      products: data.products.slice(0, 300),
      customers: data.customers.slice(0, 300),
      suppliers: data.suppliers.slice(0, 200),
      invoices: data.invoices.slice(0, 250),
      repairs: data.repairs.slice(0, 250),
      expenses: data.expenses.slice(0, 250),
    };
    localStorage.setItem(OFFLINE_ERP_CACHE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota failure
  }
}

export function loadLocalErpCache(): LocalErpCache | null {
  try {
    const raw = localStorage.getItem(OFFLINE_ERP_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return null;
    return parsed as LocalErpCache;
  } catch {
    return null;
  }
}

export function clearLocalErpCache(): void {
  try {
    localStorage.removeItem(OFFLINE_ERP_CACHE_KEY);
    localStorage.removeItem(OFFLINE_QUEUE_KEY);
  } catch {
    // Ignore storage failure
  }
}
