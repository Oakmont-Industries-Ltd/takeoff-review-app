// Small IndexedDB helper. Keeps the last job on this computer so a refresh does not lose it.
const DB_NAME = 'oakmont-takeoff-review';
const STORE = 'kv';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = fn(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req.result as T);
      tx.onerror = () => reject(tx.error ?? req.error);
      tx.onabort = () => reject(tx.error ?? new Error('Saving was stopped by the browser'));
    });
  } finally {
    db.close();
  }
}

export const idbGet = <T>(key: string) => run<T | undefined>('readonly', (s) => s.get(key));
export const idbSet = (key: string, value: unknown) => run<IDBValidKey>('readwrite', (s) => s.put(value, key));
export const idbDelete = (key: string) => run<undefined>('readwrite', (s) => s.delete(key));
export const idbKeys = () => run<IDBValidKey[]>('readonly', (s) => s.getAllKeys());

export interface SavedJob {
  text: string;
  fileName: string;
  savedAt: string;
}

export const LAST_JOB_KEY = 'last-job';
/** The optional summary and sheet index of the last job, kept so a refresh does not lose them. */
export const EXTRAS_KEY = 'job-extras';
export interface SavedExtras {
  jobId: string;
  runId: string;
  summaryText: string | null;
  sheetIndexText: string | null;
}
export const pdfKey = (docId: string) => `pdf:${docId}`;

export async function clearSavedPdfs(): Promise<void> {
  const keys = await idbKeys();
  for (const k of keys) if (typeof k === 'string' && k.startsWith('pdf:')) await idbDelete(k);
}
