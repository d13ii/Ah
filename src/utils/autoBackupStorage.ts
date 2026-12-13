import {
  Customer,
  Expense,
  Invoice,
  Product,
  RepairTicket,
  StoreSettings,
  Supplier,
} from '../types/erp';

export type AutoExportFormat = 'none' | 'excel' | 'word' | 'pdf' | 'json';

export interface AutoBackupSnapshot {
  version: number;
  savedAt: string;
  actionLabel: string;
  storeName: string;
  settings: {
    storeName: string;
    storePhone: string;
    storeAddress: string;
    currencies: StoreSettings['currencies'];
    invoiceFooter: string;
    repairTerms: string;
  };
  customCategories: unknown[];
  products: Product[];
  customers: Customer[];
  suppliers: Supplier[];
  invoices: Invoice[];
  repairs: RepairTicket[];
  expenses: Expense[];
}

export interface FileSystemDirectoryHandleLike {
  name: string;
  queryPermission?: (opts: { mode: 'read' | 'readwrite' }) => Promise<'granted' | 'denied' | 'prompt'>;
  requestPermission?: (opts: { mode: 'read' | 'readwrite' }) => Promise<'granted' | 'denied' | 'prompt'>;
  getFileHandle: (
    name: string,
    options?: { create?: boolean }
  ) => Promise<{
    createWritable: () => Promise<{
      write: (data: Blob | BufferSource | string) => Promise<void>;
      close: () => Promise<void>;
    }>;
  }>;
}

const DB_NAME = 'taj_erp_autobackup_db';
const DB_VERSION = 1;
const SNAPSHOT_STORE = 'snapshots';
const HANDLES_STORE = 'handles';
const LOCAL_META_KEY = 'taj_auto_backup_meta_v1';
const LOCAL_SNAPSHOT_FALLBACK_KEY = 'taj_auto_backup_snapshot_v1';

function openAutoBackupDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(SNAPSHOT_STORE)) {
        db.createObjectStore(SNAPSHOT_STORE);
      }
      if (!db.objectStoreNames.contains(HANDLES_STORE)) {
        db.createObjectStore(HANDLES_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open IndexedDB'));
  });
}

export function getAutoSaveMeta(): { savedAt: string; actionLabel: string } | null {
  try {
    const raw = localStorage.getItem(LOCAL_META_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { savedAt?: string; actionLabel?: string };
    if (parsed?.savedAt && parsed?.actionLabel) {
      return { savedAt: parsed.savedAt, actionLabel: parsed.actionLabel };
    }
    return null;
  } catch {
    return null;
  }
}

export async function saveAutoBackupSnapshot(snapshot: AutoBackupSnapshot): Promise<void> {
  try {
    localStorage.setItem(
      LOCAL_META_KEY,
      JSON.stringify({ savedAt: snapshot.savedAt, actionLabel: snapshot.actionLabel })
    );
  } catch {
    // Ignore localStorage quota error
  }

  try {
    const db = await openAutoBackupDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(SNAPSHOT_STORE, 'readwrite');
      tx.objectStore(SNAPSHOT_STORE).put(snapshot, 'latest');
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Fallback to localStorage if IndexedDB is blocked
    try {
      localStorage.setItem(LOCAL_SNAPSHOT_FALLBACK_KEY, JSON.stringify(snapshot));
    } catch {
      // Ignore quota exceeded
    }
  }
}

export async function loadAutoBackupSnapshot(): Promise<AutoBackupSnapshot | null> {
  try {
    const db = await openAutoBackupDb();
    const result = await new Promise<AutoBackupSnapshot | null>((resolve, reject) => {
      const tx = db.transaction(SNAPSHOT_STORE, 'readonly');
      const req = tx.objectStore(SNAPSHOT_STORE).get('latest');
      req.onsuccess = () => resolve((req.result as AutoBackupSnapshot) || null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    if (result) return result;
  } catch {
    // Try localStorage fallback
  }

  try {
    const raw = localStorage.getItem(LOCAL_SNAPSHOT_FALLBACK_KEY);
    return raw ? (JSON.parse(raw) as AutoBackupSnapshot) : null;
  } catch {
    return null;
  }
}

export async function saveDirectoryHandle(handle: FileSystemDirectoryHandleLike | null): Promise<void> {
  try {
    const db = await openAutoBackupDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(HANDLES_STORE, 'readwrite');
      if (handle) {
        tx.objectStore(HANDLES_STORE).put(handle, 'autoSaveDir');
      } else {
        tx.objectStore(HANDLES_STORE).delete('autoSaveDir');
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore IndexedDB error
  }
}

export async function loadDirectoryHandle(): Promise<FileSystemDirectoryHandleLike | null> {
  try {
    const db = await openAutoBackupDb();
    const result = await new Promise<FileSystemDirectoryHandleLike | null>((resolve, reject) => {
      const tx = db.transaction(HANDLES_STORE, 'readonly');
      const req = tx.objectStore(HANDLES_STORE).get('autoSaveDir');
      req.onsuccess = () => resolve((req.result as FileSystemDirectoryHandleLike) || null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return result;
  } catch {
    return null;
  }
}

export async function writeBlobToDirectoryHandle(
  handle: FileSystemDirectoryHandleLike,
  filename: string,
  blob: Blob
): Promise<boolean> {
  try {
    if (handle.queryPermission) {
      const perm = await handle.queryPermission({ mode: 'readwrite' });
      if (perm !== 'granted') return false;
    }
    const fileHandle = await handle.getFileHandle(filename, { create: true });
    const writable = await fileHandle.createWritable();
    await writable.write(blob);
    await writable.close();
    return true;
  } catch {
    return false;
  }
}

export async function clearAutoBackupStorage(): Promise<void> {
  try {
    localStorage.removeItem(LOCAL_META_KEY);
    localStorage.removeItem(LOCAL_SNAPSHOT_FALLBACK_KEY);
  } catch {
    // Ignore storage error
  }

  try {
    const db = await openAutoBackupDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(SNAPSHOT_STORE, 'readwrite');
      tx.objectStore(SNAPSHOT_STORE).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore IndexedDB error
  }
}
