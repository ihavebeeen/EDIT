import {waitForAlphaOutlines} from "./alphaOutline";
import { ensureSlideFonts } from "./fontLoader";
import { snapdom } from "@zumer/snapdom";
import JSZip from "jszip";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { createElement } from "react";
import SlideCanvas from "../components/SlideCanvas";
import { isImageLayer } from "../types/schema";
import type { Draft, Slide } from "../types/schema";
// Encoded PNG cache, not decoded canvases. Each entry is keyed by immutable
// slide identity, output size, and every referenced image URL. The bounded
// LRU avoids retaining unbounded original-resolution images or undo history.
type CacheEntry = { slide: Slide; key: string; blob: Blob };
const captures: CacheEntry[] = [];
const maxCacheBytes = 24 * 1024 * 1024;
let cachedBytes = 0;
function captureKey(slide: Slide, height: number, scale: number, urls: Record<string, string>) {
  const photo = slide.photo.assetId;
  const ids = new Set<string>();
  if (photo) ids.add(photo);
  for (const layer of slide.floating) if (isImageLayer(layer)) ids.add(layer.assetId);
  return JSON.stringify([height, scale, [...ids].map(id => [id, urls[id] ?? ""])]);
}
function lookup(slide: Slide, key: string): Blob | undefined {
  const i = captures.findIndex(entry => entry.slide === slide && entry.key === key);
  if (i < 0) return undefined;
  const [entry] = captures.splice(i, 1);
  captures.push(entry);
  return entry.blob;
}
function remember(slide: Slide, key: string, blob: Blob) {
  if (blob.size > maxCacheBytes) return;
  captures.push({ slide, key, blob }); cachedBytes += blob.size;
  while (captures.length > 64 || cachedBytes > maxCacheBytes) {
    cachedBytes -= captures.shift()!.blob.size;
  }
}
// SnapDOM emits PNG. Read the PNG signature and IHDR dimensions instead of
// allocating a second full-size decoded raster just to inspect its size.
async function pngSize(blob: Blob) {
  const data = new Uint8Array(await blob.slice(0, 24).arrayBuffer());
  if (data.length !== 24 || ![137,80,78,71,13,10,26,10].every((v, i) => data[i] === v) ||
      data[12] !== 73 || data[13] !== 72 || data[14] !== 68 || data[15] !== 82)
    throw new Error("PNG 파일 형식이 올바르지 않습니다.");
  const view = new DataView(data.buffer);
  return { width: view.getUint32(16), height: view.getUint32(20) };
}
export async function captureSlide(
  slide: Slide,
  height: number,
  urls: Record<string, string>,
  scale: .5 | 1 | 2,
  signal?: AbortSignal,
  inspect?: (target:Element)=>void,
): Promise<Blob> {
  const check=()=>{if(signal?.aborted)throw new DOMException("내보내기 취소","AbortError");};check();
  const key = captureKey(slide, height, scale, urls);
  const hit = inspect?undefined:lookup(slide, key);
  if (hit) { await document.fonts.ready; check(); return hit; }
  await ensureSlideFonts(slide);check();
  const host = document.createElement("div");
  host.className = "export-host";
  document.body.appendChild(host);
  const root = createRoot(host);
  try {
    flushSync(() =>
      root.render(createElement(SlideCanvas, { slide, height, urls })),
    );
    const target = host.firstElementChild!;
    await document.fonts.ready;
    await waitForAlphaOutlines(target,signal);
    await Promise.all(
      Array.from(target.querySelectorAll("img"), (img) => img.decode()),
    );
    await new Promise<void>((r) => requestAnimationFrame(() => r()));
    check();inspect?.(target);const blob = await snapdom.toBlob(target, {
      format: "png",
      scale,
      dpr: 1,
      embedFonts: true,
    });
    check();const size = await pngSize(blob);
    const ok = size.width === 1080 * scale && size.height === height * scale;
    if (!ok) throw new Error("PNG 출력 크기가 일치하지 않습니다.");
    remember(slide, key, blob);
    return blob;
  } finally {
    root.unmount();
    host.remove();
  }
}
export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob),
    a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
export const fileName = (i: number) => String(i + 1).padStart(2, "0") + ".png";
export type ExportProgress={done:number;total:number;current?:number};
export async function makeExportZip(
  d: Draft,
  urls: Record<string, string>,
  scale: 1 | 2,
  progress: (p:ExportProgress) => void,
  indices:number[]=d.slides.map((_,i)=>i),
  signal?:AbortSignal,
) {
  const check=()=>{if(signal?.aborted)throw new DOMException("내보내기 취소","AbortError");};
  const zip = new JSZip();const total=indices.length;
  for (let n=0;n<total;n++) {
    check();const i=indices[n];progress({done:n,total,current:i+1});
    try{zip.file(fileName(i),await captureSlide(d.slides[i],d.height,urls,scale,signal));}
    catch(e){if(signal?.aborted)throw e;throw Error(i+1+"번 슬라이드: "+(e instanceof Error?e.message:"이미지 생성 실패"));}
  }
  check();progress({done:total,total});
  const blob=await zip.generateAsync({type:"blob",mimeType:"application/zip"});check();
  return {blob,name:d.name.replace(/[\\/:*?"<>|]/g,"_")+(total===d.slides.length?"":"-선택-"+total+"장")+".zip"};
}
