import type { Intervention } from '../engine/combat';
import type { Campaign, NationOrders } from '../engine/types';

/** A game in progress: the month not yet played, plus the choices already made. */
export interface Save {
  version: 1;
  campaign: Campaign;
  orders: NationOrders;
  /** Null while planning; during the month, the battle choices taken so far. */
  moves: Intervention[] | null;
  /** The morning report of the last month has not been read yet. */
  report: boolean;
}

const STORE = 'games';
const SLOT = 'current';

const result = <T>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

function open(): Promise<IDBDatabase> {
  const request = indexedDB.open('fronte-saves', 1);
  request.onupgradeneeded = () => request.result.createObjectStore(STORE);
  return result(request);
}

async function change(edit: (store: IDBObjectStore) => void) {
  const db = await open();
  const transaction = db.transaction(STORE, 'readwrite');
  edit(transaction.objectStore(STORE));
  await new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = transaction.onerror = () => reject(transaction.error);
  });
  db.close();
}

export async function loadSave(): Promise<Save | null> {
  const db = await open();
  const found = await result<Save | undefined>(db.transaction(STORE).objectStore(STORE).get(SLOT));
  db.close();
  return found?.version === 1 && found.campaign.version === 1 ? found : null;
}

export const writeSave = (save: Save) => change((store) => store.put(save, SLOT));
export const clearSave = () => change((store) => store.delete(SLOT));
