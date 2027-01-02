import type { FontFamily, Slide } from "../types/schema";
/** CSS is code-split by family. Initial Pretendard-only drafts pay no additional font cost. */
const loaders: Partial<Record<FontFamily,()=>Promise<unknown>>> = {
  "noto-sans": ()=>import("@fontsource-variable/noto-sans-kr"),
  serif: ()=>import("@fontsource-variable/noto-serif-kr"),
  display: ()=>import("@fontsource/black-han-sans"),
  editorial: ()=>import("@fontsource-variable/noto-serif-kr"),
  condensed: ()=>import("@fontsource/black-han-sans"),
  rounded: ()=>import("@fontsource/jua"),
  script: ()=>Promise.all([import("@fontsource/gowun-batang/400.css"),import("@fontsource/gowun-batang/700.css")]),
  "gowun-dodum": ()=>import("@fontsource/gowun-dodum"),
  mono: ()=>Promise.all([import("@fontsource/ibm-plex-mono/400.css"),import("@fontsource/ibm-plex-mono/600.css"),import("@fontsource/ibm-plex-mono/700.css")]),
};
const pending = new Map<FontFamily,Promise<unknown>>();
export function ensureFontStyles(id?:FontFamily):Promise<unknown> {
  if(!id||!loaders[id])return Promise.resolve();
  let promise=pending.get(id);
  if(!promise){promise=loaders[id]!().catch(error=>{pending.delete(id);throw error;});pending.set(id,promise);}
  return promise;
}
export async function ensureSlideFonts(slide:Slide) {
  const ids=new Set<FontFamily>();
  for(const style of Object.values(slide.fieldStyles??{}))if(style?.fontFamily)ids.add(style.fontFamily);
  for(const marks of Object.values(slide.fieldMarks??{}))for(const mark of marks??[])if(mark.fontFamily)ids.add(mark.fontFamily);
  for(const l of slide.floating)if(l.kind==="text"&&!l.hidden){if(l.textStyle.fontFamily)ids.add(l.textStyle.fontFamily);for(const mark of l.marks??[])if(mark.fontFamily)ids.add(mark.fontFamily);}
  await Promise.all([...ids].map(ensureFontStyles));
}
