// Development-only build utility. Vite production bundles only index.html.
import React from "react";
import {createRoot} from "react-dom/client";
import {flushSync} from "react-dom";
import "pretendard/dist/web/variable/pretendardvariable.css";
import "../src/styles/tokens.css";
import "../src/styles/app.css";
import SlideCanvas from "../src/components/SlideCanvas";
import {builtInPresets,makePresetDraft,type PresetId} from "../src/lib/carouselPresets";
import {listBuiltinTemplates,loadPenpotTemplate} from "../src/lib/penpotTemplates";
import {loadUrls} from "../src/lib/db";
import {ensureSlideFonts} from "../src/lib/fontLoader";
import type { Draft, Slide } from "../src/types/schema";
const root=createRoot(document.getElementById("preview")!);
let deck:Draft, urls:Record<string,string>={};
const nextFrame=()=>new Promise<void>(r=>requestAnimationFrame(()=>r()));
function info(s:Slide) {
  const pictures=s.floating.filter(l=>l.kind==="image"&&(l.frame||l.assetId.startsWith("template-slot-")));
  const area=Math.max(0,...pictures.map(l=>Math.min(l.width,1080)*Math.min(l.height,1350)/1458000));
  return {photos:pictures.length,area,text:s.floating.filter(l=>l.kind==="text").length};
}
const manifest=[
  ...builtInPresets.map(p=>({source:"built-in",id:p.id,name:p.name,description:p.description,count:5})),
  ...listBuiltinTemplates().map(t=>({source:"penpot",id:t.id,name:t.name,description:t.category,count:t.count}))
];
Object.assign(window,{
  previewGenerator:{
    manifest,
    async load(source:string,id:string) {
      for(const url of Object.values(urls))if(url)URL.revokeObjectURL(url);
      deck=source==="built-in"?makePresetDraft(id as PresetId):await loadPenpotTemplate(listBuiltinTemplates().find(t=>t.id===id)!);
      urls=await loadUrls(deck);
      return deck.slides.map(info);
    },
    geometry(index:number){
      // Geometry-only development review. This never requests private image bytes.
      const s=deck.slides[index];
      return {background:s.style.background,layers:s.floating};
    },
    async render(index:number){
      const s=deck.slides[index];
      await ensureSlideFonts(s);
      flushSync(()=>root.render(<div key={s.id}><SlideCanvas slide={s} height={1350} urls={urls}/></div>));
      await document.fonts.ready;
      await Promise.all(Array.from(document.querySelectorAll("#preview img")).map(i=>(i as HTMLImageElement).decode()));
      await nextFrame();await nextFrame();await document.fonts.ready;await nextFrame();
      const text=[...document.querySelectorAll("#preview .free-text-content")].map(e=>({size:parseFloat(getComputedStyle(e).fontSize),overflow:(e as HTMLElement).dataset.textOverflow==="true",text:e.textContent??""}));
      return {overflow:text.filter(e=>e.overflow).length,text};
    }
  }
});
