import type { SaveData, SaveStorageStatus } from '../data/types';

export const INDEXED_DB_NAME = 'elemental_sandbox_rpg_db';
export const INDEXED_DB_VERSION = 1;
export const INDEXED_DB_SAVES_STORE = 'saves';

export interface SaveStorageAdapter {
  saveRecord(id: string, data: SaveData): Promise<void>;
  loadRecord(id: string): Promise<SaveData | null>;
  listRecords(): Promise<readonly SaveData[]>;
  deleteRecord(id: string): Promise<void>;
}

/**
 * Deterministic in-memory SaveStorageAdapter for Node unit tests and non-IndexedDB environments.
 */
export class InMemorySaveStorageAdapter implements SaveStorageAdapter {
  private readonly records = new Map<string, string>();

  public async saveRecord(id: string, data: SaveData): Promise<void> {
    this.records.set(id, JSON.stringify({ ...data, id }));
  }

  public async loadRecord(id: string): Promise<SaveData | null> {
    const raw = this.records.get(id);
    if (!raw) {
      return null;
    }
    return JSON.parse(raw) as SaveData;
  }

  public async listRecords(): Promise<readonly SaveData[]> {
    const list: SaveData[] = [];
    for (const raw of this.records.values()) {
      list.push(JSON.parse(raw) as SaveData);
    }
    return list;
  }

  public async deleteRecord(id: string): Promise<void> {
    this.records.delete(id);
  }
}

/**
 * Browser IndexedDB adapter ('elemental_sandbox_rpg_db' -> 'saves' store).
 * Never touches localStorage for world or save payloads.
 */
export class IndexedDBSaveStorageAdapter implements SaveStorageAdapter {
  private dbPromise: Promise<IDBDatabase> | null = null;

  private openDatabase(): Promise<IDBDatabase> {
    if (this.dbPromise) {
      return this.dbPromise;
    }

    if (typeof indexedDB === 'undefined') {
      return Promise.reject(new Error('IndexedDB bu ortamda desteklenmiyor.'));
    }

    this.dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(INDEXED_DB_NAME, INDEXED_DB_VERSION);

      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(INDEXED_DB_SAVES_STORE)) {
          db.createObjectStore(INDEXED_DB_SAVES_STORE, { keyPath: 'id' });
        }
      };

      request.onsuccess = () => {
        resolve(request.result);
      };

      request.onerror = () => {
        this.dbPromise = null;
        reject(request.error ?? new Error('IndexedDB açılamadı.'));
      };
    });

    return this.dbPromise;
  }

  public async saveRecord(id: string, data: SaveData): Promise<void> {
    const db = await this.openDatabase();
    return new Promise<void>((resolve, reject) => {
      const tx = db.transaction(INDEXED_DB_SAVES_STORE, 'readwrite');
      const store = tx.objectStore(INDEXED_DB_SAVES_STORE);
      store.put({ ...data, id });

      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('IndexedDB kayıt yazma hatası.'));
      tx.onabort = () => reject(tx.error ?? new Error('IndexedDB kayıt işlemi iptal edildi.'));
    });
  }

  public async loadRecord(id: string): Promise<SaveData | null> {
    const db = await this.openDatabase();
    return new Promise<SaveData | null>((resolve, reject) => {
      const tx = db.transaction(INDEXED_DB_SAVES_STORE, 'readonly');
      const store = tx.objectStore(INDEXED_DB_SAVES_STORE);
      const req = store.get(id);

      req.onsuccess = () => {
        const result = req.result as SaveData | undefined;
        resolve(result ?? null);
      };
      req.onerror = () => reject(req.error ?? new Error('IndexedDB kayıt okuma hatası.'));
    });
  }

  public async listRecords(): Promise<readonly SaveData[]> {
    const db = await this.openDatabase();
    return new Promise<readonly SaveData[]>((resolve, reject) => {
      const tx = db.transaction(INDEXED_DB_SAVES_STORE, 'readonly');
      const store = tx.objectStore(INDEXED_DB_SAVES_STORE);
      const req = store.getAll();

      req.onsuccess = () => {
        resolve((req.result as SaveData[] | undefined) ?? []);
      };
      req.onerror = () => reject(req.error ?? new Error('IndexedDB kayıt listeleme hatası.'));
    });
  }

  public async deleteRecord(id: string): Promise<void> {
    const db = await this.openDatabase();
    return new Promise<void>((resolve, reject) => {
      const tx = db.transaction(INDEXED_DB_SAVES_STORE, 'readwrite');
      const store = tx.objectStore(INDEXED_DB_SAVES_STORE);
      store.delete(id);

      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('IndexedDB kayıt silme hatası.'));
    });
  }
}

/**
 * Requests browser persistent storage safely; never throws on unsupported environments.
 */
export async function requestPersistentStorage(): Promise<SaveStorageStatus> {
  if (typeof navigator === 'undefined' || !navigator.storage) {
    return 'unsupported';
  }
  try {
    if (typeof navigator.storage.persisted === 'function') {
      const already = await navigator.storage.persisted();
      if (already) {
        return 'persisted';
      }
    }
    if (typeof navigator.storage.persist === 'function') {
      const granted = await navigator.storage.persist();
      return granted ? 'persisted' : 'best_effort';
    }
    return 'unsupported';
  } catch (err: unknown) {
    console.warn('[IndexedDBStore] navigator.storage.persist check failed:', err);
    return 'best_effort';
  }
}
