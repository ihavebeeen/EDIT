import type { TemplateRef } from "../types/schema";
import type { TemplateInfo } from "./penpotTemplates";
import type { PresetId } from "./carouselPresets";
import { allBuiltInPresets } from "./carouselPresets";
import gallery from "../data/templateGallery.json";
import originalTemplates from "../data/builtinTemplates.json";

export type PageRole="cover"|"body"|"photo"|"quote"|"end";
export type PageDesign={index:number;role:PageRole;name:string;detail:string};
export type GalleryTheme={
  ref:TemplateRef;name:string;description:string;pages:PageDesign[];
  coverIndex?:number;info?:TemplateInfo;category?:"design-tick"|"opinion";
};
export type ApplyMode="new"|"insert"|"replace";
export const roleNames:Record<PageRole,string>={cover:"표지",body:"본문",photo:"사진형",quote:"강조·인용",end:"마무리"};
export const themeKey=(ref:TemplateRef)=>ref.source+":"+ref.id;
type GalleryEntry={id:string;source:TemplateRef["source"];name:string;description:string;coverIndex?:number;pages:PageDesign[];category?:"design-tick"|"opinion"};
const entries=gallery as GalleryEntry[];
export const galleryThemes=(templates:TemplateInfo[]):GalleryTheme[]=>{
  const infoMap=new Map(templates.map(info=>[info.id,info]));
  const known:GalleryTheme[]=entries.map(e=>({ref:{source:e.source,id:e.id},name:e.name,description:e.description,category:e.category,pages:e.pages,coverIndex:e.coverIndex,info:e.source==="penpot"?infoMap.get(e.id):undefined}));
  for(const info of templates)if(!known.some(t=>t.ref.source==="penpot"&&t.ref.id===info.id)){
    known.push({ref:{source:"penpot",id:info.id},name:info.name,description:info.category,coverIndex:undefined,info,
      pages:info.slides.map((name,index)=>({index,name,role:index===0?"cover":index===info.count-1?"end":"body",detail:"가져온 페이지"}))});
  }
  return known;
};
export const defaultThemeRef=(draft?:{template?:TemplateRef;name:string}):TemplateRef|undefined=>{
  if(draft?.template)return draft.template;
  // Existing saved drafts stay unchanged. Recognize the old names for easy continuation.
  const native=allBuiltInPresets.find(p=>p.name===draft?.name);
  if(native)return {source:"built-in",id:native.id satisfies PresetId};
  const penpot=originalTemplates.find(p=>p.name===draft?.name);
  return penpot?{source:"penpot",id:penpot.id}:undefined;
};
export const themeName=(ref?:TemplateRef)=>ref?entries.find(e=>e.id===ref.id&&e.source===ref.source)?.name:undefined;
export const galleryPreviewCols=4;
