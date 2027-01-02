import {
  migrateDraft,
  isImageLayer,
  type Draft,
  type AssetCatalog,
  type AssetMeta,
} from "../types/schema";
import { presetPhotoPath } from "./presetPhotography";
export type AssetPayload = {
  meta: AssetMeta;
  original: Blob;
  render: Blob;
  thumb: Blob;
};
type Store = "drafts" | "blobs" | "assetMeta" | "assetBlobs" | "assetThumbs";
let connection: Promise<IDBDatabase> | undefined;
function db() {
  return (connection ??= new Promise((resolve, reject) => {
    const req = indexedDB.open("carousel-studio", 2);
    req.onupgradeneeded = () => {
      const d = req.result,
        tx = req.transaction!;
      if (!d.objectStoreNames.contains("drafts"))
        d.createObjectStore("drafts", { keyPath: "id" });
      if (!d.objectStoreNames.contains("blobs")) d.createObjectStore("blobs");
      if (!d.objectStoreNames.contains("assetMeta"))
        d.createObjectStore("assetMeta", { keyPath: "id" });
      if (!d.objectStoreNames.contains("assetBlobs"))
        d.createObjectStore("assetBlobs");
      if (!d.objectStoreNames.contains("assetThumbs"))
        d.createObjectStore("assetThumbs");
      const cursor = tx.objectStore("drafts").openCursor();
      cursor.onsuccess = () => {
        const c = cursor.result;
        if (c) {
          if (c.value.version === 1) c.update(migrateDraft(c.value));
          c.continue();
        }
      };
    };
    req.onsuccess = () => {
      const d = req.result;
      d.onversionchange = () => {
        d.close();
        connection = undefined;
      };
      resolve(d);
    };
    req.onerror = () => {
      connection = undefined;
      reject(req.error);
    };
    req.onblocked = () => {
      window.dispatchEvent(new Event("carousel-storage-blocked"));
      console.warn(
        "Close other Carousel Studio tabs to upgrade local storage.",
      );
    };
  }));
}
async function operation<T>(
  store: Store,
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
export const listDrafts = async () =>
  (await operation<Draft[]>("drafts", "readonly", (s) => s.getAll())).map((d) =>
    migrateDraft(d),
  );
export const getDraft = async (id:string) => {
  const d=await operation<Draft|undefined>("drafts","readonly",s=>s.get(id));
  return d?migrateDraft(d):undefined;
};
export const saveDraft = (d: Draft) =>
  operation("drafts", "readwrite", (s) => s.put(d));
export const deleteDraft = (id: string) =>
  operation("drafts", "readwrite", (s) => s.delete(id));
// Some WebKit storage configurations cannot persist a Blob/File directly.
// Preserve bytes + MIME in the same binary store only as a fallback; always expose Blob.
type StoredBlob = Blob | { bytes: ArrayBuffer; mime: string };
// iOS WebKit may stall while preparing File/Blob writes. Use lossless byte-backed
// records proactively there, rather than starting a transaction that may not settle.
let useByteRecords = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
  (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const asBytes = async (blob: Blob): Promise<StoredBlob> => ({ bytes: await blob.arrayBuffer(), mime: blob.type });
const fromStored = (value: StoredBlob | undefined): Blob | undefined =>
  value instanceof Blob ? value : value ? new Blob([value.bytes], { type: value.mime }) : undefined;
const blobError = (error: unknown) =>
  !error || error instanceof DOMException && ["UnknownError", "DataCloneError", "NotReadableError", "AbortError"].includes(error.name);
export async function saveBlob(id: string, blob: Blob) {
  if (!useByteRecords) {
    try { return await operation("blobs", "readwrite", s => s.put(blob, id)); }
    catch (error) { if (!blobError(error)) throw error; useByteRecords = true; }
  }
  const stored = await asBytes(blob);
  return operation("blobs", "readwrite", s => s.put(stored, id));
}
export async function getBlob(id: string): Promise<Blob|undefined> {
  const photo=presetPhotoPath(id);
  if(photo){
    const response=await fetch(import.meta.env.BASE_URL+photo);
    return response.ok ? await response.blob() : undefined;
  }
  return fromStored(await operation<StoredBlob | undefined>("blobs", "readonly", s => s.get(id)));
}
export const listAssetCatalog = async (): Promise<AssetCatalog> => ({
  version: 1,
  assets: await operation<AssetMeta[]>("assetMeta", "readonly", (s) =>
    s.getAll(),
  ),
});
export const getAssetThumb = async (id: string) =>
  fromStored(await operation<StoredBlob | undefined>("assetThumbs", "readonly", s => s.get(id)));
export async function getAssetBlob(id: string) {
  const asset = await operation<{ original: StoredBlob; render: StoredBlob } | undefined>(
    "assetBlobs", "readonly", s => s.get(id));
  return fromStored(asset?.render);
}
type StoredAssetPayload = { meta: AssetMeta; original: StoredBlob; render: StoredBlob; thumb: StoredBlob };
async function storeAssetPack(catalog: AssetCatalog, payloads: StoredAssetPayload[], removedIds:string[]=[]) {
  const d = await db();
  return new Promise<void>((resolve, reject) => {
    const tx = d.transaction(["assetMeta", "assetBlobs", "assetThumbs"], "readwrite"),
      meta = tx.objectStore("assetMeta"),
      blobs = tx.objectStore("assetBlobs"),
      thumbs = tx.objectStore("assetThumbs");
    let requestError: DOMException | null = null;
    tx.oncomplete = () => resolve();
    tx.onerror = (event) => { requestError = (event.target as IDBRequest).error ?? null; reject(requestError ?? tx.error); };
    tx.onabort = () => reject(requestError ?? tx.error);
    try {
      // Unlist legacy template photos. Existing drafts can still resolve their
      // image blobs by ID; never destroy user edits or original draft content.
      removedIds.forEach(id=>{meta.delete(id);thumbs.delete(id);});
      catalog.assets.forEach(a => meta.put(a));
      payloads.forEach(a => {
        blobs.put({ original: a.original, render: a.render }, a.meta.id);
        thumbs.put(a.thumb, a.meta.id);
      });
    } catch (error) {
      tx.abort();
      reject(error);
    }
  });
}
export async function commitAssetPack(catalog: AssetCatalog, payloads: AssetPayload[], removedIds:string[]=[]) {
  if (!useByteRecords) {
    try { return await storeAssetPack(catalog, payloads,removedIds); }
    catch (error) { if (!blobError(error)) throw error; useByteRecords = true; }
  }
  const stored: StoredAssetPayload[] = [];
  for (const item of payloads) {
    stored.push({ meta: item.meta, original: await asBytes(item.original), render: await asBytes(item.render), thumb: await asBytes(item.thumb) });
  }
  return storeAssetPack(catalog, stored,removedIds);
}
export async function loadUrls(d: Draft) {
  const ids = new Set(d.media.map((m) => m.id));
  for (const s of d.slides) {
    if (s.photo.assetId) ids.add(s.photo.assetId);
    if (s.photo.originalAssetId) ids.add(s.photo.originalAssetId);
    if(s.photo.photoEffects?.sourceAssetId)ids.add(s.photo.photoEffects.sourceAssetId);
    for (const l of s.floating) if (isImageLayer(l)) { if(l.assetId) ids.add(l.assetId); if(l.originalAssetId) ids.add(l.originalAssetId); if(l.photoEffects?.sourceAssetId)ids.add(l.photoEffects.sourceAssetId); }
  }
  const entries = await Promise.all(
    [...ids].filter(id=>id&&!id.startsWith("template-slot-")).map(async (id) => {
      const photo=presetPhotoPath(id);
      if(photo)return [id,import.meta.env.BASE_URL+photo] as const;
      const blob = (await getBlob(id)) ?? (await getAssetBlob(id));
      return [id, blob ? URL.createObjectURL(blob) : ""] as const;
    }),
  );
  return Object.fromEntries(entries);
}
