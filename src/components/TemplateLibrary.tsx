import { useEffect, useMemo, useRef, useState } from "react";
import { LayoutTemplate, ChevronRight, Upload } from "lucide-react";
import { listBuiltinTemplates, listPenpotTemplates, loadPenpotTemplate, type TemplateInfo } from "../lib/penpotTemplates";
import { loadUrls } from "../lib/db";
import { isImageLayer, type Slide } from "../types/schema";
import SlideCanvas from "./SlideCanvas";
import { builtInPresets, makePresetDraft, type PresetId } from "../lib/carouselPresets";
import SlideThumb from "./SlideThumb";

const emptyUrls:Record<string,string> = {};
function PresetStrip({slides}:{slides:Slide[]}) {
  const ref=useRef<HTMLDivElement>(null);
  const [width,setWidth]=useState(100);
  useEffect(()=>{
    const el=ref.current;if(!el)return;
    const measure=()=>setWidth(Math.max(1,el.clientWidth/slides.length));
    measure();const observer=new ResizeObserver(measure);observer.observe(el);
    return()=>observer.disconnect();
  },[slides.length]);
  const scale=width/1080;
  return <div ref={ref} className="preset-strip" aria-hidden="true">
    {slides.map(s=><div key={s.id} className="preset-strip-slide" style={{width,height:1350*scale}}>
      <div style={{transform:`scale(${scale})`,transformOrigin:"top left"}}>
        <SlideCanvas slide={s} height={1350} urls={emptyUrls}/>
      </div>
    </div>)}
  </div>;
}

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
export default function TemplateLibrary({initialTab,onBuiltIn,onOpen,onImport,revision}:{initialTab:"built-in"|"private";onBuiltIn:(id:PresetId,append:boolean)=>Promise<void>;onOpen:(info:TemplateInfo)=>Promise<void>;onImport:(files:File[])=>Promise<void>;revision:number}) {
  const [tab,setTab]=useState<"built-in"|"private">(initialTab);
  const [append,setAppend]=useState(false);
  const previews=useMemo(()=>builtInPresets.map(p=>({...p,slides:makePresetDraft(p.id).slides})),[]);
  const [templates,setTemplates]=useState<TemplateInfo[]>(listBuiltinTemplates);
  const [error,setError]=useState(""),[pending,setPending]=useState<string|null>(null);
  useEffect(()=>{
    let active=true;listPenpotTemplates().then(items=>{if(active)setTemplates(items);}).catch(e=>{if(active)setError(String(e instanceof Error?e.message:e));});
    return()=>{active=false;};
  },[revision]);
  const groups=[...new Set(templates.map(t=>t.category))];
  return <div className="template-library">
    <div className="preset-tabs" aria-label="프리셋 종류">
      <button type="button" aria-pressed={tab==="built-in"} onClick={()=>setTab("built-in")}>기본 프리셋</button>
      <button type="button" aria-pressed={tab==="private"} onClick={()=>setTab("private")}>Penpot 디자인</button>
    </div>
    {tab==="built-in" ? <>
      <p className="modal-desc">디자인을 선택하면 5장이 한 번에 열립니다. 모든 텍스트와 도형은 개별 편집할 수 있고, 사진은 프레임을 선택해 바로 넣을 수 있습니다.</p>
      <fieldset className="preset-apply-mode">
        <legend>적용 방식</legend>
        <label><input type="radio" name="preset-mode" checked={!append} onChange={()=>setAppend(false)}/> 새 초안으로 열기</label>
        <label><input type="radio" name="preset-mode" checked={append} onChange={()=>setAppend(true)}/> 현재 초안에 추가</label>
      </fieldset>
      <div className="preset-cards">
        {previews.map(p=><button type="button" className="preset-deck-card" disabled={!!pending} key={p.id} onClick={async()=>{
          setPending(p.id);try{await onBuiltIn(p.id,append);}finally{setPending(null);}
        }}>
          <PresetStrip slides={p.slides}/>
          <span className="preset-deck-meta">
            <span><strong>{p.name}</strong><small>{p.description}</small></span>
            <span className="preset-deck-count">{pending===p.id?"적용 중…":p.seamless?"5장 · 연결형":"5장"} <ChevronRight size={17}/></span>
          </span>
        </button>)}
      </div>
    </> : <>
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
    </>}
  </div>;
}
