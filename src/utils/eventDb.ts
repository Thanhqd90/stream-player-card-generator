// Minimal key/value access to IndexedDB, which has room for hundreds of photos
// (localStorage stops at about 5MB).
const DB_NAME = "player-card-generator";
const STORE = "events";

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  dbPromise ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return dbPromise;
}

async function run<T>(
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  try {
    const db = await openDb();
    return await new Promise<T>((resolve, reject) => {
      const transaction = db.transaction(STORE, mode);
      const request = action(transaction.objectStore(STORE));
      // Only a completed transaction means the data is really stored.
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(transaction.error);
    });
  } catch (error) {
    dbPromise = null; // Reconnect next time, in case the connection was lost.
    throw error;
  }
}

export function readRecord(key: string): Promise<unknown> {
  return run("readonly", (store) => store.get(key));
}

export async function listKeys(): Promise<string[]> {
  return (await run("readonly", (store) => store.getAllKeys())).map(String);
}

export async function deleteRecord(key: string): Promise<void> {
  await run("readwrite", (store) => store.delete(key));
}

export async function writeRecord(key: string, value: unknown): Promise<void> {
  await run("readwrite", (store) => store.put(value, key));
}
