import {
  blankSlide,
  defaultStyle,
  uid,
  type Draft,
  type Slide,
  type Layout,
  type Field,
  type Point,
  type SlideStyle,
  type FloatingElement,
  type Media,
  type Photo,
  type LayerPatch,
  type ShapeKind,
  type ShapeProps,
  type ShapeLayer,
  type AssetCatalog,
  type AssetMeta,
  type ImportMode,
  defaultCrop,
  legacyCrop,
} from "../types/schema";
import { fitShape, shapeDefaults } from "../lib/shapeGeometry";
const rounded = (n: number) => Math.round(n);
const change = (d: Draft, id: string, fn: (s: Slide) => Slide): Draft => ({
  ...d,
  slides: d.slides.map((s) => (s.id === id ? fn(s) : s)),
});
export const addSlide = (
  d: Draft,
  afterId?: string,
  slide = blankSlide(),
): Draft => {
  const i = afterId
    ? d.slides.findIndex((s) => s.id === afterId) + 1
    : d.slides.length;
  return {
    ...d,
    slides: [...d.slides.slice(0, i), slide, ...d.slides.slice(i)],
  };
};
export const duplicateSlide = (d: Draft, id: string): Draft => {
  const s = d.slides.find((s) => s.id === id);
  return s
    ? addSlide(d, id, {
        ...structuredClone(s),
        id: uid(),
        floating: s.floating.map((x) => ({ ...x, id: uid() })),
      })
    : d;
};
export const deleteSlide = (d: Draft, id: string): Draft =>
  d.slides.length > 1
    ? { ...d, slides: d.slides.filter((s) => s.id !== id) }
    : d;
export const reorderSlides = (d: Draft, from: number, to: number): Draft => {
  if (
    from === to ||
    from < 0 ||
    to < 0 ||
    from >= d.slides.length ||
    to >= d.slides.length
  )
    return d;
  const slides = [...d.slides];
  slides.splice(to, 0, slides.splice(from, 1)[0]);
  return { ...d, slides };
};
export const updateSlideContent = (
  d: Draft,
  id: string,
  patch: Partial<Slide["content"]>,
) => change(d, id, (s) => ({ ...s, content: { ...s.content, ...patch } }));
export const applyLayoutPreset = (d: Draft, id: string, layout: Layout) =>
  change(d, id, (s) => ({ ...s, layout }));
export const updateSlideStyle = (
  d: Draft,
  id: string,
  patch: Partial<SlideStyle>,
) => change(d, id, (s) => ({ ...s, style: { ...s.style, ...patch } }));
export const resetSlideStyle = (d: Draft, id: string) =>
  change(d, id, (s) => ({
    ...s,
    style: { ...defaultStyle },
    offsets: blankSlide().offsets,
  }));
export const setElementOffset = (
  d: Draft,
  id: string,
  field: Field,
  p: Point,
) =>
  change(d, id, (s) => ({
    ...s,
    offsets: { ...s.offsets, [field]: { x: rounded(p.x), y: rounded(p.y) } },
  }));
const normalize = (l: FloatingElement): FloatingElement => {
  const geometry = {
    ...l,
    x: rounded(l.x),
    y: rounded(l.y),
    width: Math.max(20, rounded(l.width)),
    height: Math.max(20, rounded(l.height)),
    rotation: rounded(l.rotation),
    opacity: Math.max(0, Math.min(1, l.opacity)),
  };
  if (geometry.kind === "shape") return fitShape(geometry);
  const crop = geometry.crop ?? legacyCrop;
  return {
    ...geometry,
    kind: "image",
    crop: {
      ...crop,
      x: Math.max(0, Math.min(100, rounded(crop.x))),
      y: Math.max(0, Math.min(100, rounded(crop.y))),
      zoom: Math.max(1, Math.min(5, crop.zoom)),
    },
  };
};
export const addFloatingElement = (
  d: Draft,
  id: string,
  element: FloatingElement,
) =>
  change(d, id, (s) => ({
    ...s,
    floating: [...s.floating, normalize(element)],
  }));
export const updateFloatingElement = (
  d: Draft,
  id: string,
  layerId: string,
  patch: LayerPatch,
) => {
  const { crop, ...geometryPatch } = patch;
  return change(d, id, (s) => ({
    ...s,
    floating: s.floating.map((l) =>
      l.id === layerId
        ? l.kind === "shape"
          ? normalize({ ...l, ...geometryPatch })
          : normalize({ ...l, ...geometryPatch, crop: crop ?? l.crop })
        : l,
    ),
  }));
};
export const removeFloatingElement = (d: Draft, id: string, layerId: string) =>
  change(d, id, (s) => ({
    ...s,
    floating: s.floating.filter((l) => l.id !== layerId),
  }));
export const reorderFloatingElement = (
  d: Draft,
  id: string,
  layerId: string,
  direction: -1 | 1,
) =>
  change(d, id, (s) => {
    const floating = [...s.floating],
      i = floating.findIndex((l) => l.id === layerId),
      j = i + direction;
    if (i < 0 || j < 0 || j >= floating.length) return s;
    [floating[i], floating[j]] = [floating[j], floating[i]];
    return { ...s, floating };
  });
export const updatePhoto = (d: Draft, id: string, p: Partial<Photo>) =>
  change(d, id, (s) => ({
    ...s,
    photo: {
      ...s.photo,
      ...p,
      x: Math.max(0, Math.min(100, rounded(p.x ?? s.photo.x))),
      y: Math.max(0, Math.min(100, rounded(p.y ?? s.photo.y))),
    },
  }));
export const setRatio = (d: Draft, height: Draft["height"]): Draft => ({
  ...d,
  height,
});
export const renameDraft = (d: Draft, name: string): Draft => ({
  ...d,
  name: name.trim() || "제목 없는 초안",
});
export const addMedia = (d: Draft, media: Media[]): Draft => ({
  ...d,
  media: [
    ...d.media,
    ...media.filter((m) => !d.media.some((old) => old.id === m.id)),
  ],
});
export const replaceSlides = (d: Draft, slides: Slide[]): Draft => ({
  ...d,
  slides,
});
export const stamp = (d: Draft): Draft => ({ ...d, updatedAt: Date.now() });
export const duplicateDraft = (d: Draft): Draft => ({
  ...structuredClone(d),
  id: uid(),
  name: d.name + " 복사본",
  updatedAt: Date.now(),
});
export const autoMatch = (d: Draft): Draft => {
  const images = d.media
    .filter((m) => m.source !== "asset")
    .sort((a, b) => a.name.localeCompare(b.name, "ko", { numeric: true }));
  return {
    ...d,
    slides: d.slides.map((s, i) =>
      images[i]
        ? {
            ...s,
            layout: ["cover", "text-only", "list", "quote", "outro"].includes(
              s.layout,
            )
              ? "split-top"
              : s.layout,
            photo: { assetId: images[i].id, x: 50, y: 50, zoom: 1 },
          }
        : s,
    ),
  };
};

export const addShape = (
  d: Draft,
  id: string,
  kind: ShapeKind,
  layerId = uid(),
): Draft => {
  const width = kind === "badge" ? 300 : kind === "underline" ? 420 : 460;
  const height =
    kind === "arrow" || kind === "curve-arrow"
      ? 160
      : kind === "underline"
        ? 120
        : kind === "badge"
          ? 130
          : 280;
  const layer: ShapeLayer = {
    id: layerId,
    kind: "shape",
    shape: shapeDefaults(kind),
    width,
    height,
    x: Math.round((1080 - width) / 2),
    y: Math.round((d.height - height) / 2),
    rotation: 0,
    opacity: 1,
  };
  return addFloatingElement(d, id, layer);
};
export const updateShapeProps = (
  d: Draft,
  slideId: string,
  layerId: string,
  patch: Partial<ShapeProps>,
) =>
  change(d, slideId, (s) => ({
    ...s,
    floating: s.floating.map((l) =>
      l.id === layerId && l.kind === "shape"
        ? normalize({ ...l, shape: { ...l.shape, ...patch } })
        : l,
    ),
  }));
export const removeShape = (d: Draft, slideId: string, layerId: string) =>
  change(d, slideId, (s) => ({
    ...s,
    floating: s.floating.filter(
      (l) => !(l.id === layerId && l.kind === "shape"),
    ),
  }));
// Library is global. Replacing hides old entries, but retains originals for drafts/undo.
export const importAssetPack = (
  catalog: AssetCatalog,
  assets: AssetMeta[],
  mode: ImportMode,
): AssetCatalog => {
  const ids = new Set(assets.map((a) => a.id));
  return {
    version: 1,
    assets: [
      ...catalog.assets
        .filter((a) => !ids.has(a.id))
        .map((a) => (mode === "replace" ? { ...a, visible: false } : a)),
      ...assets.map((a) => ({ ...a, visible: true })),
    ],
  };
};
export function placeAsset(
  d: Draft,
  slideId: string,
  m: Media,
  layerId: string,
  point?: Point,
): Draft {
  const scale = Math.min(
    1,
    420 / Math.max(1, m.width),
    500 / Math.max(1, m.height),
  );
  const width = Math.max(20, rounded(m.width * scale)),
    height = Math.max(20, rounded(m.height * scale));
  return addFloatingElement(
    addMedia(d, [
      {
        id: m.id,
        name: m.name,
        type: m.type,
        width: m.width,
        height: m.height,
        source: "asset",
      },
    ]),
    slideId,
    {
      id: layerId,
      kind: "image",
      assetId: m.id,
      x: rounded((point?.x ?? 540) - width / 2),
      y: rounded((point?.y ?? d.height / 2) - height / 2),
      width,
      height,
      rotation: 0,
      opacity: 1,
      crop: { ...defaultCrop },
    },
  );
}
