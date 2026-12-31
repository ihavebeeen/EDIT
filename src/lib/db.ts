import type { Draft } from "../types/schema";
let connection: Promise<IDBDatabase> | undefined;
function db() {
  return (connection ??= new Promise((resolve, reject) => {
    const req = indexedDB.open("carousel-studio", 1);
    req.onupgradeneeded = () => {
      const d = req.result;
      d.createObjectStore("drafts", { keyPath: "id" });
      d.createObjectStore("blobs");
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  }));
}
async function operation<T>(
  store: "drafts" | "blobs",
  mode: IDBTransactionMode,
  action: (s: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const d = await db();
  return new Promise((resolve, reject) => {
    const tx = d.transaction(store, mode),
      r = action(tx.objectStore(store));
    tx.oncomplete = () => resolve(r.result);
    tx.onabort = tx.onerror = () => reject(tx.error || r.error);
  });
}
export const listDrafts = () =>
  operation<Draft[]>("drafts", "readonly", (s) => s.getAll());
export const saveDraft = (d: Draft) =>
  operation("drafts", "readwrite", (s) => s.put(d));
export const deleteDraft = (id: string) =>
  operation("drafts", "readwrite", (s) => s.delete(id));
export const saveBlob = (id: string, blob: Blob) =>
  operation("blobs", "readwrite", (s) => s.put(blob, id));
export const getBlob = (id: string) =>
  operation<Blob | undefined>("blobs", "readonly", (s) => s.get(id));
export async function loadUrls(d: Draft) {
  const entries = await Promise.all(
    d.media.map(async (m) => {
      const blob = await getBlob(m.id);
      return [m.id, blob ? URL.createObjectURL(blob) : ""] as const;
    }),
  );
  return Object.fromEntries(entries);
}
