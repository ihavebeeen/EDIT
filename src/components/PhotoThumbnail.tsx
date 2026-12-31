import { memo, useEffect, useRef, useState } from "react";

/** Create a small local display thumbnail only when its drawer cell is near view.
 *  Original Blob/Object URL remains the only source for placement and export. */
function PhotoThumbnail({ src, name, width, height }: {
  src?: string; name: string; width: number; height: number;
}) {
  const ref = useRef<HTMLImageElement>(null);
  const [preview, setPreview] = useState<string>();
  const [fallback, setFallback] = useState(false);
  useEffect(() => {
    const el = ref.current;
    setPreview(undefined);
    setFallback(false);
    if (!el || !src) return;
    let cancelled = false, localUrl: string | undefined, started = false;
    const create = async () => {
      if (cancelled || started) return;
      started = true;
      try {
        const scale = Math.min(1, 240 / Math.max(1, width, height));
        if (scale === 1) { if (!cancelled) setFallback(true); return; }
        const w = Math.max(1, Math.round(width * scale)), h = Math.max(1, Math.round(height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w; canvas.height = h;
        const context = canvas.getContext("2d");
        if (!context) throw Error("thumbnail context");
        // Decode one file only when its thumbnail is about to be displayed.
        let bitmap: ImageBitmap | undefined;
        if (typeof createImageBitmap === "function") {
          try {
            const blob = await (await fetch(src)).blob();
            bitmap = await createImageBitmap(blob, { resizeWidth: w, resizeHeight: h, resizeQuality: "low" });
          } catch { /* Safari image decoder below. */ }
        }
        try {
          if (bitmap) context.drawImage(bitmap, 0, 0, w, h);
          else {
            const image = new Image();
            image.src = src; await image.decode();
            context.drawImage(image, 0, 0, w, h);
          }
        } finally { bitmap?.close(); }
        if (cancelled) return;
        const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/png"));
        canvas.width = 0; canvas.height = 0;
        if (cancelled) return;
        if (!blob) { setFallback(true); return; }
        localUrl = URL.createObjectURL(blob);
        setPreview(localUrl);
      } catch { if (!cancelled) setFallback(true); }
    };
    let observer: IntersectionObserver | undefined;
    if ("IntersectionObserver" in window) {
      observer = new IntersectionObserver(entries => {
        if (entries.some(e => e.isIntersecting)) { observer?.disconnect(); void create(); }
      }, { rootMargin: "120px" });
      observer.observe(el);
    } else void create();
    return () => { cancelled = true; observer?.disconnect(); if (localUrl) URL.revokeObjectURL(localUrl); };
  }, [src, width, height]);
  return <img ref={ref} src={preview ?? (fallback ? src : undefined)} alt={name} loading="lazy" decoding="async" draggable={false} />;
}
export default memo(PhotoThumbnail);
