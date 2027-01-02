import { uid, type AssetMeta } from "../types/schema";
import type { AssetPayload } from "./db";
const types: Record<string, string> = {
  png: "image/png",
  webp: "image/webp",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  svg: "image/svg+xml",
};
export const ASSET_DRAG_TYPE = "application/x-carousel-asset";
export const ASSET_ACCEPT = ".png,.webp,.jpg,.jpeg,.svg,.zip";
export type SourceAsset = { path: string; blob: Blob; stableId?: string };
export type ReadReport = { items: SourceAsset[]; skipped: number };
const maxFile = 40 * 1024 * 1024;
const maxEntries = 2500;
const maxTotal = 250 * 1024 * 1024;
export function normalizePath(path: string): string {
  return path
    .replace(/\\/g, "/")
    .normalize("NFC")
    .split("/")
    .filter(Boolean)
    .join("/");
}
function supported(path: string) {
  const parts = normalizePath(path).split("/");
  return (
    parts.length > 0 &&
    parts.every((s) => s !== "__MACOSX" && !s.startsWith(".")) &&
    !!types[parts.at(-1)!.split(".").at(-1)!.toLowerCase()]
  );
}
function zipName(bytes: Uint8Array | number[]): string {
  const data = Uint8Array.from(bytes);
  try {
    return new TextDecoder("utf-8", { fatal: true })
      .decode(data)
      .normalize("NFC");
  } catch {
    try {
      return new TextDecoder("euc-kr", { fatal: true })
        .decode(data)
        .normalize("NFC");
    } catch {
      return new TextDecoder("utf-8").decode(data).normalize("NFC");
    }
  }
}
export async function expandFiles(
  files: File[],
  progress?: (message: string) => void,
): Promise<ReadReport> {
  const items: SourceAsset[] = [];
  let skipped = 0,
    total = 0;
  for (const file of files) {
    const path = normalizePath(file.webkitRelativePath || file.name);
    if (path.split("/").some((p) => p === "__MACOSX" || p.startsWith("."))) {
      skipped++;
      continue;
    }
    if (/\.zip$/i.test(path)) {
      if (file.size > 250 * 1024 * 1024)
        throw new Error("ZIP은 250MB 이하로 나누어 주세요.");
      const { default: JSZip } = await import("jszip");
      const zip = await JSZip.loadAsync(await file.arrayBuffer(), {
        decodeFileName: zipName,
      });
      const entries = Object.values(zip.files);
      // Private Penpot pack: validated local path-to-ID mapping, not a remote URL.
      // Stable IDs let source design templates find personally imported photos.
      const ids = new Map<string,string>(), seenIds = new Set<string>();
      const manifest = zip.file("carousel-penpot-assets.json");
      if (manifest) {
        try {
          const data = await manifest.async("string");
          if (data.length > 400_000) throw Error("manifest size");
          const list = JSON.parse(data) as {version?:number;assets?:{path:string;id:string}[]};
          if (list.version !== 1 || !Array.isArray(list.assets) || list.assets.length > maxEntries) throw Error("manifest format");
          for (const a of list.assets) {
            if (typeof a.path !== "string" || typeof a.id !== "string" || !/^penpot-(img|png)-[a-f0-9-]{36}$/.test(a.id)) continue;
            const path = normalizePath(a.path);
            if (supported(path) && !seenIds.has(a.id) && !ids.has(path)) {
              ids.set(path,a.id); seenIds.add(a.id);
            }
          }
        } catch { /* Standard ZIP import remains supported without metadata. */ }
      }
      let i = 0;
      for (const entry of entries) {
        if (entry.dir || entry.name === "carousel-penpot-assets.json" || entry.name.startsWith("__carousel_templates__/")) continue;
        const name = normalizePath(entry.name);
        if (
          !supported(name) ||
          (entry.unsafeOriginalName && !supported(entry.unsafeOriginalName)) ||
          items.length >= maxEntries ||
          total >= maxTotal
        ) {
          skipped++;
          continue;
        }
        progress?.("ZIP 해제 중 " + ++i + " / " + entries.length);
        try {
          const bytes = await entry.async("uint8array");
          if (
            bytes.byteLength > maxFile ||
            total + bytes.byteLength > maxTotal
          ) {
            skipped++;
            continue;
          }
          total += bytes.byteLength;
          const ext = name.split(".").at(-1)!.toLowerCase();
          items.push({
            path: name,
            stableId: ids.get(name),
            blob: new Blob([bytes as Uint8Array<ArrayBuffer>], {
              type: types[ext],
            }),
          });
        } catch {
          skipped++;
        }
      }
    } else if (
      supported(path) &&
      file.size <= maxFile &&
      items.length < maxEntries &&
      total + file.size <= maxTotal
    ) {
      total += file.size;
      items.push({ path, blob: file });
    } else skipped++;
  }
  return { items, skipped };
}
// Browser folder drops require walking entry batches until readEntries returns empty.
type Entry = {
  name: string;
  fullPath: string;
  isFile: boolean;
  isDirectory: boolean;
  file?: (ok: (f: File) => void, fail: (e: unknown) => void) => void;
  createReader?: () => {
    readEntries: (ok: (e: Entry[]) => void, fail: (e: unknown) => void) => void;
  };
};
export async function readDrop(dt: DataTransfer): Promise<File[]> {
  const entries = Array.from(dt.items)
    .filter((i) => i.kind === "file")
    .map((i) => i.webkitGetAsEntry?.() as unknown as Entry | null)
    .filter((e): e is Entry => !!e);
  const raw = Array.from(dt.files);
  if (!entries.length) return raw;
  const files: File[] = [];
  async function walk(e: Entry) {
    if (
      e.name === "__MACOSX" ||
      e.name.startsWith(".") ||
      files.length >= maxEntries
    )
      return;
    if (e.isFile && e.file) {
      const f = await new Promise<File>((resolve, reject) =>
        e.file!(resolve, reject),
      );
      Object.defineProperty(f, "webkitRelativePath", {
        value: e.fullPath.replace(/^\//, ""),
      });
      files.push(f);
    }
    if (e.isDirectory && e.createReader) {
      const reader = e.createReader();
      while (files.length < maxEntries) {
        const batch = await new Promise<Entry[]>((resolve, reject) =>
          reader.readEntries(resolve, reject),
        );
        if (!batch.length) break;
        for (const child of batch) await walk(child);
      }
    }
  }
  for (const e of entries) await walk(e);
  return files;
}
function safeCss(value: string) {
  return (
    !/@import|expression\s*\(|javascript\s*:|behavior\s*:/i.test(value) &&
    Array.from(value.matchAll(/url\(\s*['"]?([^)'"]+)/gi)).every((m) =>
      m[1].trim().startsWith("#"),
    )
  );
}
export async function sanitizeSvg(blob: Blob): Promise<Blob> {
  const text = await blob.text();
  if (/<!DOCTYPE|<!ENTITY/i.test(text)) throw new Error("SVG 문서 형식 제한");
  const doc = new DOMParser().parseFromString(text, "image/svg+xml"),
    root = doc.documentElement;
  if (root.localName !== "svg" || doc.querySelector("parsererror"))
    throw new Error("SVG 형식 오류");
  for (const el of Array.from(doc.querySelectorAll("*"))) {
    if (
      [
        "script",
        "foreignobject",
        "iframe",
        "object",
        "embed",
        "link",
        "audio",
        "video",
        "animate",
        "animatetransform",
        "animatemotion",
        "set",
      ].includes(el.localName.toLowerCase())
    ) {
      el.remove();
      continue;
    }
    if (
      el.localName.toLowerCase() === "style" &&
      !safeCss(el.textContent ?? "")
    ) {
      el.remove();
      continue;
    }
    for (const a of Array.from(el.attributes)) {
      const key = a.localName.toLowerCase(),
        v = a.value.trim();
      if (
        key.startsWith("on") ||
        key === "base" ||
        key === "src" ||
        key === "srcset" ||
        (key === "href" &&
          !v.startsWith("#") &&
          !/^data:image\/(png|jpeg|webp);base64,[a-z0-9+/=\s]+$/i.test(v)) ||
        !safeCss(v)
      )
        el.removeAttributeNode(a);
    }
  }
  return new Blob([new XMLSerializer().serializeToString(root)], {
    type: "image/svg+xml",
  });
}
function toBlob(canvas: HTMLCanvasElement) {
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("썸네일 생성 실패"))),
      "image/webp",
      0.82,
    ),
  );
}
export async function prepareAsset(
  source: SourceAsset,
  pack: string,
  stableId?: string,
): Promise<AssetPayload> {
  const path = normalizePath(source.path),
    name = path.split("/").at(-1)!,
    ext = name.split(".").at(-1)!.toLowerCase();
  if (!supported(path) || source.blob.size > maxFile)
    throw new Error("지원하지 않는 에셋");
  // Original bytes retained separately. External SVG is sanitized and only loaded as an img.
  const original = source.blob,
    render =
      ext === "svg"
        ? await sanitizeSvg(original)
        : original.slice(0, original.size, types[ext]);
  const url = URL.createObjectURL(render);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const width = img.naturalWidth,
      height = img.naturalHeight;
    if (!width || !height || width * height > 120_000_000)
      throw new Error("이미지 크기 제한");
    const canvas = document.createElement("canvas"),
      scale = Math.min(1, 160 / Math.max(width, height));
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
    const thumb = await toBlob(canvas);
    const category = path.split("/").slice(0, -1).join("/") || "미분류";
    const meta: AssetMeta = {
      id: stableId ?? source.stableId ?? uid(),
      name,
      type: types[ext],
      width,
      height,
      category,
      path,
      pack,
      createdAt: Date.now(),
      visible: true,
    };
    return { meta, original, render, thumb };
  } finally {
    URL.revokeObjectURL(url);
  }
}
export function clipboardImages(dt: DataTransfer | null) {
  if (!dt) return [];
  const items=Array.from(dt.items)
    .filter((i) => i.kind === "file" && i.type.startsWith("image/"))
    .map((i) => i.getAsFile())
    .filter((f): f is File => !!f);
  return (items.length?items:Array.from(dt.files).filter(f=>f.type.startsWith("image/")||supported(f.name)))
    .map((f, i) => {
      const ext = Object.keys(types).find((e) => types[e] === f.type) || "png";
      return new File(
        [f],
        supported(f.name)
          ? f.name
          : "clipboard-" + Date.now() + "-" + i + "." + ext,
        { type: f.type },
      );
    });
}
// Bundled Penpot SVGs are same-origin release files; once loaded, all rendering uses local Blobs.
export async function prepareBundledAssets(
  existingIds: Set<string>,
  progress?: (message: string) => void,
) {
  const base = new URL("./penpot-assets/", document.baseURI);
  const response = await fetch(new URL("manifest.json", base));
  if (!response.ok) throw new Error("Penpot 에셋 팩을 불러오지 못했습니다.");
  const entries = (await response.json()) as {
    id: string;
    path: string;
    file: string;
    pack?: string;
  }[];
  const missing = entries.filter(e => !existingIds.has(e.id));
  const results: (AssetPayload | undefined)[] = new Array(missing.length);
  let cursor = 0, finished = 0, skipped = 0;
  // Bundled local SVGs are small. A bounded queue overlaps requests/decodes
  // without spawning 39 simultaneous image decoders, especially on iPhone.
  const workers = Math.min(missing.length, /iPhone|iPad|iPod/.test(navigator.userAgent) ? 2 : 4);
  await Promise.all(Array.from({ length: workers }, async () => {
    while (cursor < missing.length) {
      const i = cursor++, entry = missing[i];
      try {
        if (!/^[\w.-]+\.(svg|png|webp|jpe?g)$/i.test(entry.file)) throw new Error("Invalid bundled asset");
        const r = await fetch(new URL(entry.file, base));
        if (!r.ok) throw new Error("Asset load failed");
        results[i] = await prepareAsset({ path: entry.path, blob: await r.blob() }, entry.pack ?? "Penpot · G01", entry.id);
      } catch (e) {
        console.warn("Bundled Penpot asset skipped", entry.path, e);
        skipped++;
      } finally {
        finished++;
        if (finished % 4 === 0 || finished === missing.length)
          progress?.("Penpot 에셋 " + finished + "/" + missing.length);
      }
    }
  }));
  return { payloads: results.filter((a): a is AssetPayload => !!a), skipped, total: entries.length };
}

/** Web images sometimes arrive as HTML rather than a binary clipboard item.
 * Only explicit image sources are accepted, never ordinary pasted text/links. */
export function clipboardImageUrl(dt:DataTransfer|null,allowUri=false):string|undefined{
  if(!dt)return;const html=dt.getData("text/html");
  let src:string|null|undefined;
  if(html){const inert=document.createElement("template");inert.innerHTML=html;src=inert.content.querySelector("img")?.getAttribute("src");}
  if(!src&&allowUri){const value=dt.getData("text/uri-list").split(/\r?\n/).find(s=>s&&!s.startsWith("#"));if(value&&/\.(png|jpe?g|webp|gif|avif|bmp)(?:[?#]|$)/i.test(value))src=value;}
  if(!src)return;if(/^data:image\/(png|jpeg|webp|gif|avif|bmp);base64,/i.test(src))return src;
  try{const url=new URL(src);if(url.protocol==="https:"||url.protocol==="http:")return url.href;}catch{}return;
}
export async function readImageUrl(url:string):Promise<File>{
  const response=await fetch(url,{credentials:"omit",referrerPolicy:"no-referrer",signal:AbortSignal.timeout(20000)});
  if(!response.ok)throw Error("이미지 다운로드 실패");
  const blob=await response.blob();if(!/^image\/(png|jpeg|webp|gif|avif|bmp|heic|heif)$/i.test(blob.type)||blob.size>40*1024*1024)throw Error("지원되지 않는 이미지");
  const ext=blob.type.split("/")[1].replace("jpeg","jpg");return new File([blob],"웹 이미지-"+Date.now()+"."+ext,{type:blob.type});
}
