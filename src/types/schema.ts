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
] as const;
export type Layout = (typeof layouts)[number];
export type Field = "title" | "subtitle" | "body" | "keyword";
export type Point = { x: number; y: number };
export type Photo = {
  assetId: string | null;
  x: number;
  y: number;
  zoom: number;
};
export type FloatingElement = {
  id: string;
  assetId: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  opacity: number;
};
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
  photo: Photo;
  floating: FloatingElement[];
}
export interface Media {
  id: string;
  name: string;
  type: string;
  width: number;
  height: number;
}
export interface Draft {
  version: 1;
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
    title: "제목을 입력하세요",
    subtitle: "",
    body: "본문을 입력하세요.",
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
  version: 1,
  id: uid(),
  name,
  updatedAt: Date.now(),
  height: 1350,
  slides: [blankSlide("cover")],
  media: [],
});
