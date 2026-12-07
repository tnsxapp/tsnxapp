/**
 * Accès IndexedDB minimal et typé (sans dépendance).
 * Une base `tsnx`, un magasin par type d'enregistrement, clé = `id`.
 */

export const DB_NAME = 'tsnx';
export const DB_VERSION = 1;

export const DATA_STORES = ['settings', 'habits', 'habitLogs', 'programs', 'sessions', 'books', 'readingLogs', 'todos'] as const;
export type DataStore = (typeof DATA_STORES)[number];
export type StoreName = DataStore | 'backups';

let dbPromise: Promise<IDBDatabase> | null = null;
let onBlocked: (() => void) | null = null;

export function setDbBlockedHandler(fn: () => void) {
  onBlocked = fn;
}

export function openDb(factory: IDBFactory = indexedDB): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    const req = factory.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      for (const s of [...DATA_STORES, 'backups']) {
        if (!db.objectStoreNames.contains(s)) db.createObjectStore(s, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      // Une nouvelle version de l'app (autre onglet) veut migrer : on libère la base.
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
        onBlocked?.();
      };
      resolve(db);
    };
    req.onerror = () => {
      dbPromise = null;
      reject(req.error ?? new Error('IndexedDB indisponible'));
    };
    req.onblocked = () => onBlocked?.();
  });
  return dbPromise;
}

/** Pour les tests : oublie la connexion en cours. */
export function resetDbConnection() {
  dbPromise = null;
}

function done(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Transaction échouée'));
    tx.onabort = () => reject(tx.error ?? new Error('Transaction annulée'));
  });
}

export async function getAll<T>(store: StoreName): Promise<T[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const req = db.transaction(store, 'readonly').objectStore(store).getAll();
    req.onsuccess = () => resolve(req.result as T[]);
    req.onerror = () => reject(req.error);
  });
}

export async function getOne<T>(store: StoreName, id: string): Promise<T | undefined> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const req = db.transaction(store, 'readonly').objectStore(store).get(id);
    req.onsuccess = () => resolve(req.result as T | undefined);
    req.onerror = () => reject(req.error);
  });
}

export async function putMany(store: StoreName, values: unknown[]): Promise<void> {
  if (!values.length) return;
  const db = await openDb();
  const tx = db.transaction(store, 'readwrite');
  const os = tx.objectStore(store);
  for (const v of values) os.put(v);
  return done(tx);
}

export async function removeMany(store: StoreName, ids: string[]): Promise<void> {
  if (!ids.length) return;
  const db = await openDb();
  const tx = db.transaction(store, 'readwrite');
  const os = tx.objectStore(store);
  for (const id of ids) os.delete(id);
  return done(tx);
}

/** Remplace atomiquement toutes les données (import / restauration) : tout ou rien. */
export async function replaceAll(data: Record<DataStore, unknown[]>): Promise<void> {
  const db = await openDb();
  const tx = db.transaction([...DATA_STORES], 'readwrite');
  for (const s of DATA_STORES) {
    const os = tx.objectStore(s);
    os.clear();
    for (const v of data[s] ?? []) os.put(v);
  }
  return done(tx);
}

export async function readAllData(): Promise<Record<DataStore, unknown[]>> {
  const entries = await Promise.all(DATA_STORES.map(async (s) => [s, await getAll(s)] as const));
  return Object.fromEntries(entries) as Record<DataStore, unknown[]>;
}
