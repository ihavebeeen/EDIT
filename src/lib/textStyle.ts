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
// Keep existing JSON IDs for old drafts and AI commands, but map them to
// actual self-hosted fonts with Korean glyphs (Mono uses Pretendard for Hangul).
export const fontInfo: Record<NonNullable<TextStyle["fontFamily"]>, {name:string; use:string; stack:string; weights?:readonly number[]}> = {
  sans: {name:"Pretendard",use:"깔끔한 제목·본문",stack:"var(--font)"},
  "noto-sans": {name:"Noto Sans KR",use:"정보형·긴 본문",stack:"var(--font-noto-sans)"},
  serif: {name:"Noto Serif KR",use:"잡지·비평·에세이",stack:"var(--font-noto-serif)"},
  script: {name:"고운바탕",use:"담백한 인용·문학",stack:"var(--font-gowun-batang)",weights:[400,700]},
  "gowun-dodum": {name:"고운돋움",use:"부드러운 본문·캡션",stack:"var(--font-gowun-dodum)",weights:[400]},
  display: {name:"검은고딕 (Black Han Sans)",use:"표지·강조 문구",stack:"var(--font-headline)",weights:[400]},
  rounded: {name:"주아",use:"만화·친근한 강조",stack:"var(--font-rounded)",weights:[400]},
  editorial: {name:"Editorial Serif",use:"빈티지 에디토리얼·포토 저널",stack:'"Bodoni 72", Didot, Georgia, "Times New Roman", var(--font-noto-serif), serif'},
  condensed: {name:"Condensed Poster",use:"레트로 대문자·포스터",stack:'Impact, "Arial Narrow", "Haettenschweiler", "Black Han Sans", var(--font-headline), sans-serif'},
  mono: {name:"IBM Plex Mono",use:"번호·영문 라벨 (한글 Pretendard)",stack:"var(--font-mono)",weights:[400,600,700]},
};
export const fontOptions = ["sans","noto-sans","serif","script","gowun-dodum","display","rounded","mono","editorial","condensed"] as const;
export const typePresets: {name:string;style:Partial<TextStyle>}[] = [
  {name:"제목",style:{fontFamily:"sans",fontSize:88,fontWeight:750,lineHeight:1.16,letterSpacing:-2,italic:false,wrap:"balanced"}},
  {name:"본문",style:{fontFamily:"noto-sans",fontSize:42,fontWeight:400,lineHeight:1.52,letterSpacing:-.3,italic:false,wrap:"natural"}},
  {name:"인용",style:{fontFamily:"serif",fontSize:60,fontWeight:600,lineHeight:1.36,letterSpacing:-.5,italic:false,wrap:"balanced"}},
  {name:"캡션",style:{fontFamily:"sans",fontSize:27,fontWeight:500,lineHeight:1.35,letterSpacing:0,italic:false,wrap:"natural"}},
];
export function textCSS(s: Partial<TextStyle> = {}): CSSProperties {
  return { fontFamily: s.fontFamily ? fontInfo[s.fontFamily]?.stack ?? "var(--font)" : undefined, fontSize: s.fontSize, fontWeight: s.fontWeight, color: s.color,
    textAlign: s.align, letterSpacing: s.letterSpacing, lineHeight: s.lineHeight,
    textWrap: s.wrap === "balanced" ? "balance" : s.wrap === "natural" ? "wrap" : undefined,
    alignContent: s.verticalAlign === "center" ? "safe center" : s.verticalAlign === "bottom" ? "safe end" : undefined,
    fontStyle: s.italic === undefined ? undefined : s.italic ? "italic" : "normal",
    textDecoration: s.underline === undefined ? undefined : s.underline ? "underline" : "none",
  };
}
