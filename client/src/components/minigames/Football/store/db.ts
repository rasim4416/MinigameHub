import { migrateSave, toMeta } from "../engine/saveFormat";
import type { CareerMeta, CareerSave } from "../engine/types";

const DB_NAME = "football";
const DB_VERSION = 1;
/** Full saves; only read when a career is opened. */
const SAVES = "saves";
/** Small summaries for the career list. */
const META = "meta";

let dbPromise: Promise<IDBDatabase> | null = null;

export function isStorageAvailable(): boolean {
  return typeof indexedDB !== "undefined";
}

function openDb(): Promise<IDBDatabase> {
  if (!dbPromise) {
    dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(SAVES)) db.createObjectStore(SAVES, { keyPath: "id" });
        if (!db.objectStoreNames.contains(META)) db.createObjectStore(META, { keyPath: "id" });
      };
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => {
          db.close();
          dbPromise = null;
        };
        resolve(db);
      };
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(new Error("Kayıt veritabanı başka bir sekmede kilitli."));
    }).catch((error) => {
      dbPromise = null;
      throw error;
    });
  }
  return dbPromise;
}

function done(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error("Kayıt işlemi iptal edildi."));
  });
}

function result<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function listCareers(): Promise<CareerMeta[]> {
  const db = await openDb();
  const all = await result(db.transaction(META, "readonly").objectStore(META).getAll() as IDBRequest<CareerMeta[]>);
  return all.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function readCareer(id: string): Promise<CareerSave | undefined> {
  const db = await openDb();
  const raw = await result(db.transaction(SAVES, "readonly").objectStore(SAVES).get(id));
  return raw === undefined ? undefined : migrateSave(raw);
}

export async function writeCareer(save: CareerSave): Promise<void> {
  const db = await openDb();
  const tx = db.transaction([SAVES, META], "readwrite");
  tx.objectStore(SAVES).put(save);
  tx.objectStore(META).put(toMeta(save));
  await done(tx);
}

export async function deleteCareer(id: string): Promise<void> {
  const db = await openDb();
  const tx = db.transaction([SAVES, META], "readwrite");
  tx.objectStore(SAVES).delete(id);
  tx.objectStore(META).delete(id);
  await done(tx);
}
