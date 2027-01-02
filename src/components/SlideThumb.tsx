import { memo, useEffect, useRef, useState } from "react";
import type { Slide } from "../types/schema";
import { isImageLayer } from "../types/schema";
import SlideCanvas from "./SlideCanvas";

type RootObserver = { observer: IntersectionObserver; callbacks: Map<Element, (visible: boolean) => void> };
const observers = new WeakMap<Element, RootObserver>();
function observeThumb(el: Element, root: Element, callback: (visible: boolean) => void) {
  let entry = observers.get(root);
  if (!entry) {
    const callbacks = new Map<Element, (visible: boolean) => void>();
    const observer = new IntersectionObserver(entries => {
      for (const e of entries) callbacks.get(e.target)?.(e.isIntersecting);
    }, { root, rootMargin: "180px 0px" });
    entry = { observer, callbacks };
    observers.set(root, entry);
  }
  entry.callbacks.set(el, callback);
  entry.observer.observe(el);
  return () => {
    entry!.observer.unobserve(el);
    entry!.callbacks.delete(el);
    if (!entry!.callbacks.size) { entry!.observer.disconnect(); observers.delete(root); }
  };
}
type Props = { slide: Slide; height: number; urls: Record<string, string>; selected: boolean; width?: number };
/** Only the visible list (plus a short overscan) mounts the full DOM canvas.
 *  Rows, selection, order, drag/drop, and exact thumbnail dimensions stay present. */
function SlideThumb({ slide, height, urls, selected, width=76 }: Props) {
  const frame = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const el = frame.current;
    if (!el) return;
    if (!("IntersectionObserver" in window)) { setVisible(true); return; }
    const root = el.closest(".slide-list");
    if (!root) { setVisible(true); return; }
    return observeThumb(el, root, setVisible);
  }, []);
  const scale = width / 1080;
  return <div ref={frame} className="thumb-frame" style={{ width, height: height * scale, background: slide.style.background }}>
    {(visible || selected) && <div style={{ transform: "scale(" + scale + ")", transformOrigin: "top left" }}>
      <SlideCanvas slide={slide} height={height} urls={urls} />
    </div>}
  </div>;
}
export default memo(SlideThumb, (a, b) => {
  if (a.slide !== b.slide || a.height !== b.height || a.width !== b.width || a.selected !== b.selected) return false;
  if (a.urls === b.urls) return true;
  const photo = a.slide.photo.assetId;
  if (photo && a.urls[photo] !== b.urls[photo]) return false;
  return !a.slide.floating.some(l => isImageLayer(l) && a.urls[l.assetId] !== b.urls[l.assetId]);
});
