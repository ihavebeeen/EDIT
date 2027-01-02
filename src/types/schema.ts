import type {ImageFocus} from "../lib/smartCrop";
import type {PhotoEffectState} from "../lib/imageEffects";
export const layouts = [
  "cover",
  "text-only",
  "split-top",
  "split-bottom",
  "split-left",
  "split-right",
  "full-bg",
  "list",
  "quote",
  "outro",
  "freeform",
] as const;
export type Layout = (typeof layouts)[number];
export type Field = "title" | "subtitle" | "body" | "keyword";
export type FieldBox = {width?:number;height?:number};
export type Point = { x: number; y: number };
export type Photo = {
  assetId: string | null;
  originalAssetId?: string;
  /** Rendered effect PNG uses assetId; editable settings point to the untouched source. */
  photoEffects?: PhotoEffectState;
  x: number;
  y: number;
  zoom: number;
  flipX?: boolean;
  flipY?: boolean;
};
export const opinionVariants = ["stack","left-inset","text-first","right-bleed","staggered","sentence-break","full-bleed"] as const;
export type OpinionVariant = typeof opinionVariants[number];
export type OpinionRole = "photo" | "body" | "lead" | "tail" | "scrim";
export type OpinionLayout = { variant: OpinionVariant; photoAspect:number; auto:boolean; sampleCrop?:boolean };
export type LayerGeometry = {
  id: string;
  groupId?: string;
  groupName?: string;
  /** User-facing name for authored design layers. */
  name?: string;
  /** Stable slot role for the optional opinion layout, independent of layer IDs. */
  opinionRole?: OpinionRole;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  opacity: number;
  flipX?: boolean;
  flipY?: boolean;
  locked?: boolean;
  hidden?: boolean;
  lockAspect?: boolean;
};
export type Crop = {
  x: number;
  y: number;
  zoom: number;
  fit: "cover" | "fill" | "contain";
};
export const shapeKinds = [
  "speech",
  "shout",
  "thought",
  "arrow",
  "curve-arrow",
  "badge",
  "highlight-box",
  "underline",
  "rectangle",
  "circle",
  "triangle",
  "line",
  "paper",
  "scallop",
  "arch",
  "sparkle",
  "grid",
  "checker",
  "plaid",
] as const;
export type ShapeKind = (typeof shapeKinds)[number];
/** Normalized SVG geometry; no arbitrary HTML, SVG scripts or external URLs. */
export type VectorArtwork = {
  path: string;
  paint?: "fill" | "stroke";
  pattern?: "grid" | "stripe" | "checker" | "plaid" | "ruled";
  patternSize?: number;
  texture?: "paper" | "print" | "fabric";
  /** 0–1 intensity. The effect follows the vector contour. */
  textureStrength?: number;
  gradient?: "vertical" | "diagonal" | "radial";
  /** Optional opacity stops for a transparent, editable gradient. */
  gradientOpacity?: { from:number; to:number; mid?:number; at?:number };
  shadow?: number;
};
export type SourceRegion = { x:number; y:number; width:number; height:number };
/** Normalized polygon in the image frame; preserved when replacing the image. */
export type PhotoMask = { points: Point[] };
export type ShapeProps = {
  artwork?: VectorArtwork;
  kind: ShapeKind;
  text: string;
  fontSize: number;
  fill: string;
  textColor: string;
  stroke: string;
  strokeWidth: number;
  radius: number;
  tailDirection: "top" | "right" | "bottom" | "left";
  tailLength: number;
};
export type AlphaOutline = { width:number; color:string; offsetX:number; offsetY:number };
export type ImageLayer = LayerGeometry & {
  outline?: AlphaOutline;
  kind?: "image";
  assetId: string;
  /** Source retained after cutout replacement. */
  originalAssetId?: string;
  /** Rendered effect PNG uses assetId; editable settings point to the untouched source. */
  photoEffects?: PhotoEffectState;
  crop?: Crop;
  /** An empty assetId is a native, replaceable photo frame. */
  frame?: { background: string; borderColor: string; borderWidth: number; radius: number; cutout?: boolean };
  originalFrame?: ImageLayer["frame"];
  originalMask?: PhotoMask;
  /** Crop to a particular photo in a bundled image without exposing its surrounding art. */
  sourceRegion?: SourceRegion;
  mask?: PhotoMask;
};
export type ShapeLayer = LayerGeometry & {
  kind: "shape";
  shape: ShapeProps;
  assetId?: never;
  crop?: never;
};
export const fontFamilies = ["sans", "serif", "display", "mono", "rounded", "script", "noto-sans", "gowun-dodum", "editorial", "condensed"] as const;
export type FontFamily = (typeof fontFamilies)[number];
export type TextStyle = {
  fontFamily?: FontFamily;
  /** Logical alignment within a free text box; absent = top. */
  verticalAlign?: "top" | "center" | "bottom";
  wrap?: "natural" | "balanced";
  fontSize: number;
  fontWeight: number;
  color: string;
  align: "left" | "center" | "right";
  letterSpacing: number;
  lineHeight: number;
  italic: boolean;
  underline: boolean;
};
export const characterStyleKeys = ["fontFamily","fontSize","fontWeight","color","letterSpacing","lineHeight","italic","underline"] as const;
export type CharacterStyleKey = (typeof characterStyleKeys)[number];
export type CharacterStyle = Pick<TextStyle, CharacterStyleKey>;
export type TextMark = { start: number; end: number } & Partial<CharacterStyle>;
export type TextMarkPatch = { [K in CharacterStyleKey]?: CharacterStyle[K] | null };
export type TextRange = { start: number; end: number; text: string };
export type TextLayer = LayerGeometry & {
  kind: "text";
  text: string;
  textStyle: TextStyle;
  marks?: TextMark[];
  autoFit?: boolean;
  /** Keep opinion text legible; overflowing long copy remains flagged. */
  minAutoFontSize?: number;
  assetId?: never;
  crop?: never;
};
export type FloatingElement = ImageLayer | ShapeLayer | TextLayer;
export type LayerPatch = Partial<Omit<LayerGeometry, "id"> & {
  crop: Crop; flipX: boolean; flipY: boolean; frame: NonNullable<ImageLayer["frame"]>;
  mask: PhotoMask | null; sourceRegion: SourceRegion | null; outline: AlphaOutline | null;
}>;
export type AlignTarget = "left" | "center-x" | "right" | "top" | "center-y" | "bottom";
export const isImageLayer = (l: FloatingElement): l is ImageLayer =>
  l.kind !== "shape" && l.kind !== "text";
export const baseTextStyle: TextStyle = {
  fontSize: 56, fontWeight: 650, color: "#182821", align: "left",
  letterSpacing: 0, lineHeight: 1.3, italic: false, underline: false,
};
export type AssetMeta = Media & {
  category: string;
  path: string;
  pack: string;
  createdAt: number;
  visible: boolean;
  /** Media belonging to a Penpot design, retained for template/draft rendering only. */
  templateOnly?: boolean;
};
export type ImportMode = "append" | "replace";
export type AssetCatalog = { version: 1; assets: AssetMeta[] };
export const defaultCrop: Crop = { x: 50, y: 50, zoom: 1, fit: "cover" };
export const legacyCrop: Crop = { ...defaultCrop, fit: "fill" };
export type SlideStyle = {
  titleSize: number;
  bodySize: number;
  letterSpacing: number;
  lineHeight: number;
  paddingX: number;
  paddingY: number;
  align: "left" | "center" | "right";
  accent: string;
  background: string;
  color: string;
};
export interface Slide {
  id: string;
  layout: Layout;
  content: Record<Field, string>;
  style: SlideStyle;
  offsets: Record<Field, Point>;
  fieldMarks?: Partial<Record<Field, TextMark[]>>;
  fieldStyles?: Partial<Record<Field, Partial<TextStyle>>>;
  /** Optional flow-text dimensions; absent means template-controlled sizing. */
  fieldBoxes?: Partial<Record<Field,FieldBox>>;
  photo: Photo;
  floating: FloatingElement[];
  opinionLayout?: OpinionLayout;
}
export interface Media {
  id: string;
  name: string;
  type: string;
  source?: "asset";
  /** Derivation metadata travels with reusable media, not just its first layer. */
  photoEffects?: PhotoEffectState;
  focus?: ImageFocus;
  width: number;
  height: number;
}
export type TemplateRef = { source: "built-in" | "penpot"; id: string };
export interface Draft {
  version: 2;
  /** Most recently selected design family; optional for old drafts. */
  template?: TemplateRef;
  id: string;
  name: string;
  updatedAt: number;
  height: 1350 | 1440;
  slides: Slide[];
  media: Media[];
}
export type Selection =
  | { kind: "field"; id: Field }
  | { kind: "layer"; id: string }
  | { kind: "photo" }
  | null;
export const uid = () => crypto.randomUUID();
export const defaultStyle: SlideStyle = {
  titleSize: 104,
  bodySize: 45,
  letterSpacing: -2,
  lineHeight: 1.35,
  paddingX: 92,
  paddingY: 100,
  align: "left",
  accent: "#ceef6c",
  background: "#182821",
  color: "#f8f8ef",
};
export const blankSlide = (layout: Layout = "text-only"): Slide => ({
  id: uid(),
  layout,
  content: {
    title: layout === "freeform" ? "" : "제목을 입력하세요",
    subtitle: "",
    body: layout === "freeform" ? "" : "본문을 입력하세요.",
    keyword: "",
  },
  style: { ...defaultStyle },
  offsets: {
    title: { x: 0, y: 0 },
    subtitle: { x: 0, y: 0 },
    body: { x: 0, y: 0 },
    keyword: { x: 0, y: 0 },
  },
  photo: { assetId: null, x: 50, y: 50, zoom: 1 },
  floating: [],
});
export const newDraft = (name = "제목 없는 초안"): Draft => ({
  version: 2,
  id: uid(),
  name,
  updatedAt: Date.now(),
  height: 1350,
  slides: [blankSlide("cover")],
  media: [],
});

// V1 image references and original fill behavior are preserved.
export function migrateDraft(
  raw: Omit<Draft, "version"> & { version: 1 | 2 },
): Draft {
  const recipes = new Map<string, PhotoEffectState>();
  for(const s of raw.slides){if(s.photo.assetId&&s.photo.photoEffects)recipes.set(s.photo.assetId,s.photo.photoEffects);for(const l of s.floating)if(isImageLayer(l)&&l.photoEffects)recipes.set(l.assetId,l.photoEffects);}
  return {
    ...raw,
    media:raw.media.map(m=>m.photoEffects||!recipes.has(m.id)?m:{...m,photoEffects:recipes.get(m.id)}),
    version: 2,
    slides: raw.slides.map((s) => ({
      ...s,
      floating: s.floating.map((l) =>
        isImageLayer(l)
          ? { ...l, kind: "image", crop: l.crop ?? { ...legacyCrop } }
          : l,
      ),
    })),
  };
}
