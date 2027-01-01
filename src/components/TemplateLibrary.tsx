import { useEffect, useRef, useState } from "react";
import { LayoutTemplate, ChevronRight, Upload } from "lucide-react";
import { listBuiltinTemplates, listPenpotTemplates, loadPenpotTemplate, type TemplateInfo } from "../lib/penpotTemplates";
import { loadUrls } from "../lib/db";
import { isImageLayer, type Slide } from "../types/schema";
import SlideThumb from "./SlideThumb";

function TemplatePreview({info}:{info:TemplateInfo}) {
  const ref=useRef<HTMLSpanElement>(null);
  const [preview,setPreview]=useState<{slide:Slide;height:number;urls:Record<string,string>}|null>(null);
  useEffect(()=>{
    const el=ref.current;if(!el)return;
    let active=true,started=false,urls:Record<string,string>={};
    const load=async()=>{
      if(started)return;started=true;
      try {
        const d=await loadPenpotTemplate(info), slide=d.slides[0];if(!active||!slide)return;
        const ids=new Set(slide.floating.filter(isImageLayer).map(l=>l.assetId));
        if(slide.photo.assetId)ids.add(slide.photo.assetId);
        urls=await loadUrls({...d,slides:[slide],media:d.media.filter(m=>ids.has(m.id))});
        if(active)setPreview({slide,height:d.height,urls});
        else Object.values(urls).filter(Boolean).forEach(URL.revokeObjectURL);
      }catch{/* Title remains available if the optional preview fails. */}
    };
    const observer=typeof IntersectionObserver==="undefined"?null:new IntersectionObserver(entries=>{
      if(entries.some(e=>e.isIntersecting)){observer?.disconnect();void load();}
    },{rootMargin:"100px"});
    if(observer)observer.observe(el);else void load();
    return()=>{active=false;observer?.disconnect();Object.values(urls).filter(Boolean).forEach(URL.revokeObjectURL);};
  },[info]);
  return <span ref={ref} className="template-preview" aria-hidden="true">{preview?<SlideThumb slide={preview.slide} height={preview.height} urls={preview.urls} selected={false}/>:<LayoutTemplate size={24}/>}</span>;
}
export default function TemplateLibrary({onOpen,onImport,revision}:{onOpen:(info:TemplateInfo)=>Promise<void>;onImport:(files:File[])=>Promise<void>;revision:number}) {
  const [templates,setTemplates]=useState<TemplateInfo[]>(listBuiltinTemplates);
  const [error,setError]=useState(""),[pending,setPending]=useState<string|null>(null);
  useEffect(()=>{
    let active=true;listPenpotTemplates().then(items=>{if(active)setTemplates(items);}).catch(e=>{if(active)setError(String(e instanceof Error?e.message:e));});
    return()=>{active=false;};
  },[revision]);
  const groups=[...new Set(templates.map(t=>t.category))];
  return <div className="template-library">
    <div className="template-private-info">
      <strong>기본 디자인 {listBuiltinTemplates().length}종 · {listBuiltinTemplates().reduce((n,t)=>n+t.count,0)}장</strong>
      <p>Penpot 원본의 레이아웃, 글꼴 스타일, 도형, 색상과 이미지 배치 자리를 편집 가능한 템플릿으로 제공합니다. 원본 사진이나 토큰을 등록할 필요가 없습니다.</p>
    </div>
    {error&&<p role="alert">{error}</p>}
    {groups.map(category=><section className="template-group" key={category}>
      <h3>{category}</h3>
      <div className="template-grid">
        {templates.filter(t=>t.category===category).map(t=><button key={t.id} className="template-card" disabled={!!pending} onClick={async()=>{
          setPending(t.id);try{await onOpen(t);}finally{setPending(null);}
        }}>
          <TemplatePreview info={t}/>
          <span className="template-card-label"><strong>{t.name}</strong><small>{t.count}장 · {pending===t.id?"불러오는 중…":t.images? "사진 자리 "+t.images+"개":"텍스트·그래픽"}</small>{t.source==="builtin"&&<small>기본 내장</small>}</span>
          <ChevronRight size={16}/>
        </button>)}
      </div>
    </section>)}
    <label className="button secondary full template-photo-replace" style={{marginTop:16}}><Upload size={17}/> 다른 템플릿 ZIP 가져오기
      <input type="file" aria-label="다른 템플릿 ZIP 가져오기" accept=".zip" onChange={e=>{
        const files=Array.from(e.target.files??[]);e.target.value="";if(files.length)void onImport(files);
      }}/>
    </label>
  </div>;
}
