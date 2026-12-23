import type { PieceStorage } from './store';

const STORE = 'pieces';

const result = <T>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

/** Kept apart from saved games, so maps can be cleared without touching them. */
export function openPieceStorage(): PieceStorage {
  let opening: Promise<IDBDatabase> | undefined;
  const open = () => {
    opening ??= (() => {
      const request = indexedDB.open('fronte-maps', 1);
      request.onupgradeneeded = () => request.result.createObjectStore(STORE);
      return result(request);
    })();
    return opening;
  };
  const read = async () => (await open()).transaction(STORE).objectStore(STORE);
  const write = async (change: (store: IDBObjectStore) => void) => {
    const transaction = (await open()).transaction(STORE, 'readwrite');
    change(transaction.objectStore(STORE));
    await new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onabort = transaction.onerror = () => reject(transaction.error);
    });
  };
  return {
    get: async (key) => result<ArrayBuffer | undefined>((await read()).get(key)),
    keys: async () => (await result((await read()).getAllKeys())) as string[],
    put: (key, data) => write((store) => store.put(data, key)),
    remove: (key) => write((store) => store.delete(key)),
  };
}
