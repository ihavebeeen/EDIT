import type { CSSProperties } from "react";
import type { Field, Slide, TextStyle } from "../types/schema";
export const fieldNames: Record<Field, string> = { subtitle: "소제목", title: "제목", body: "본문", keyword: "키워드" };
export function resolvedFieldStyle(slide: Slide, field: Field): TextStyle {
  const s = slide.style;
  return {
    fontSize: field === "title" ? s.titleSize : field === "body" ? s.bodySize : field === "subtitle" ? 35 : 28,
    fontWeight: field === "title" ? 800 : field === "body" ? (slide.layout === "cover" ? 500 : 450) : field === "subtitle" ? 650 : 700,
    color: field === "subtitle" || field === "keyword" || (field === "title" && ["cover", "outro"].includes(slide.layout)) ? s.accent : s.color,
    align: s.align,
    letterSpacing: field === "subtitle" ? 0 : field === "keyword" ? 1 : s.letterSpacing,
    lineHeight: field === "title" && slide.layout === "cover" ? 1.16 : field === "body" && slide.layout === "list" ? s.lineHeight * 1.4 : s.lineHeight,
    italic: false, underline: false,
    ...slide.fieldStyles?.[field],
  };
}
const fontStacks: Record<NonNullable<TextStyle["fontFamily"]>, string> = {
  sans: "var(--font)",
  serif: 'Georgia, "Times New Roman", "Noto Serif KR", "Batang", serif',
  display: 'Impact, "Arial Black", "Pretendard Variable", sans-serif',
  mono: '"Courier New", monospace',
  rounded: '"Arial Rounded MT Bold", "Trebuchet MS", "Pretendard Variable", sans-serif',
  script: '"Brush Script MT", "Apple Chancery", "Segoe Script", Georgia, cursive',
};
export function textCSS(s: Partial<TextStyle> = {}): CSSProperties {
  return { fontFamily: s.fontFamily ? fontStacks[s.fontFamily] : undefined, fontSize: s.fontSize, fontWeight: s.fontWeight, color: s.color,
    textAlign: s.align, letterSpacing: s.letterSpacing, lineHeight: s.lineHeight,
    fontStyle: s.italic === undefined ? undefined : s.italic ? "italic" : "normal",
    textDecoration: s.underline === undefined ? undefined : s.underline ? "underline" : "none",
  };
}
