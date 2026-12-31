import { snapdom } from "@zumer/snapdom";
import JSZip from "jszip";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { createElement } from "react";
import SlideCanvas from "../components/SlideCanvas";
import { imageDimensions } from "./imageDimensions";
import type { Draft, Slide } from "../types/schema";
export async function captureSlide(
  slide: Slide,
  height: number,
  urls: Record<string, string>,
  scale: 1 | 2,
): Promise<Blob> {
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
    await Promise.all(
      Array.from(target.querySelectorAll("img"), (img) => img.decode()),
    );
    await new Promise<void>((r) => requestAnimationFrame(() => r()));
    const blob = await snapdom.toBlob(target, {
      format: "png",
      scale,
      dpr: 1,
      embedFonts: true,
    });
    const size = await imageDimensions(blob);
    const ok = size.width === 1080 * scale && size.height === height * scale;
    if (!ok) throw new Error("PNG 출력 크기가 일치하지 않습니다.");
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
export async function makeExportZip(
  d: Draft,
  urls: Record<string, string>,
  scale: 1 | 2,
  progress: (n: number) => void,
) {
  const zip = new JSZip();
  for (let i = 0; i < d.slides.length; i++) {
    progress(i + 1);
    zip.file(
      fileName(i),
      await captureSlide(d.slides[i], d.height, urls, scale),
    );
  }
  return { blob: await zip.generateAsync({ type: "blob", mimeType: "application/zip" }), name: d.name.replace(/[\\/:*?"<>|]/g, "_") + ".zip" };
}
