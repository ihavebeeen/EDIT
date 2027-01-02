import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { ArrowLeft, Check, ChevronRight, LayoutTemplate, Plus, Search, Upload } from "lucide-react";
import { listBuiltinTemplates, listPenpotTemplates, loadPenpotTemplate, type TemplateInfo } from "../lib/penpotTemplates";
import { galleryThemes, roleNames, themeKey, galleryPreviewCols, type GalleryTheme, type ApplyMode, type PageRole } from "../lib/templateCatalog";
import type { Slide, TemplateRef } from "../types/schema";
import { loadUrls } from "../lib/db";
import SlideCanvas from "./SlideCanvas";
import { makePresetDraft, type PresetId } from "../lib/carouselPresets";
import { presetPhotoPath } from "../lib/presetPhotography";
import { isImageLayer } from "../types/schema";

/** The public photo presets use the same real layers as the editor.
 * Render previews lazily so the library never shows a stale placeholder sprite. */
function NativePage({id,index}:{id:PresetId;index:number}){
  const ref=useRef<HTMLSpanElement>(null);
  const [scale,setScale]=useState(.15);
  const [visible,setVisible]=useState(false);
  const preview=useMemo(()=>{
    const slide=makePresetDraft(id).slides[index];
    const urls:Record<string,string>={};
    for(const layer of slide.floating)if(isImageLayer(layer)){
      const path=presetPhotoPath(layer.assetId);
      if(path)urls[layer.assetId]=import.meta.env.BASE_URL+path;
    }
    return {slide,urls};
  },[id,index]);
  useEffect(()=>{
    const el=ref.current;if(!el)return;
    const resize=()=>setScale(el.clientWidth/1080);
    resize();
    const ro=new ResizeObserver(resize);ro.observe(el);
    const io=typeof IntersectionObserver==="undefined"?null:new IntersectionObserver(entries=>{
      if(entries.some(e=>e.isIntersecting)){setVisible(true);io?.disconnect();}
    },{rootMargin:"100px"});
    if(io)io.observe(el);else setVisible(true);
    return()=>{ro.disconnect();io?.disconnect();};
  },[]);
  return <span ref={ref} className="gallery-art gallery-custom" aria-hidden="true">
    {visible?<span className="gallery-custom-canvas" style={{transform:`scale(${scale})`}}><SlideCanvas slide={preview.slide} height={1350} urls={preview.urls}/></span>:<LayoutTemplate size={26}/>}
  </span>;
}


const base=import.meta.env.BASE_URL+"template-previews/";
const rootCols=galleryPreviewCols;
function Sprite({file,index,count}:{file:string;index:number;count:number}){
  const rows=Math.ceil(count/rootCols), col=index%rootCols,row=Math.floor(index/rootCols);
  const style:CSSProperties={backgroundImage:`url("${base}${file}.webp")`,backgroundSize:`${rootCols*100}% ${rows*100}%`,
    backgroundPosition:`${col/(rootCols-1)*100}% ${rows===1?0:row/(rows-1)*100}%`};
  return <span className="gallery-art gallery-sprite" style={style} aria-hidden="true"/>;
}
// No public template ever mounts SlideCanvas in the gallery. Imported user
// templates have no build-time previews; render only a visible selected page.
function CustomPage({info,index}:{info:TemplateInfo;index:number}){
  const ref=useRef<HTMLSpanElement>(null);
  const [preview,setPreview]=useState<{slide:Slide;height:number;urls:Record<string,string>}|null>(null);
  const [scale,setScale]=useState(0.15);
  useEffect(()=>{const el=ref.current;if(!el)return;const resize=()=>setScale(el.clientWidth/1080);resize();const ro=new ResizeObserver(resize);ro.observe(el);return()=>ro.disconnect();},[]);
  useEffect(()=>{
    const el=ref.current;if(!el)return;
    let active=true,started=false,urls:Record<string,string>={};
    const load=async()=>{
      if(started)return;started=true;
      try {
        const d=await loadPenpotTemplate(info,[index]);
        urls=await loadUrls(d);
        if(active)setPreview({slide:d.slides[0],height:d.height,urls});
        else Object.values(urls).filter(Boolean).forEach(URL.revokeObjectURL);
      }catch{/* Original file remains editable even if preview could not load. */}
    };
    const observer=typeof IntersectionObserver==="undefined"?null:new IntersectionObserver(entries=>{
      if(entries.some(e=>e.isIntersecting)){observer?.disconnect();void load();}
    },{rootMargin:"60px"});
    if(observer)observer.observe(el);else void load();
    return()=>{active=false;observer?.disconnect();Object.values(urls).filter(Boolean).forEach(URL.revokeObjectURL);};
  },[info,index]);
  return <span ref={ref} className="gallery-art gallery-custom" aria-hidden="true">{preview?<span className="gallery-custom-canvas" style={{transform:`scale(${scale})`}}><SlideCanvas slide={preview.slide} height={preview.height} urls={preview.urls}/></span>:<LayoutTemplate size={26}/>}</span>;
}
type Props={
  initialTab:"all"|TemplateRef["source"];initialTheme?:TemplateRef;initialMode:ApplyMode;
  onApply:(theme:GalleryTheme,indices:number[],mode:ApplyMode)=>Promise<void>;
  onImport:(files:File[])=>Promise<void>;onBlank:()=>void;revision:number;
};
export default function TemplateLibrary({initialTab,initialTheme,initialMode,onApply,onImport,onBlank,revision}:Props){
  const [tab,setTab]=useState<"all"|"opinion"|TemplateRef["source"]>(initialTab);
  const [ref,setRef]=useState<TemplateRef|undefined>(initialTheme);
  const [mode,setMode]=useState<ApplyMode>(initialMode);
  const [selected,setSelected]=useState<number[]>([]);
  const [role,setRole]=useState<PageRole|"all">("all");
  const [search,setSearch]=useState("");
  const [templates,setTemplates]=useState<TemplateInfo[]>(listBuiltinTemplates);
  const [error,setError]=useState(""),[pending,setPending]=useState(false);
  const container=useRef<HTMLDivElement>(null);
  const themes=useMemo(()=>galleryThemes(templates),[templates]);
  const theme=ref?themes.find(t=>themeKey(t.ref)===themeKey(ref)):undefined;
  const staticCount=themes.filter(t=>t.coverIndex!==undefined).length;
  const shown=themes.filter(t=>(tab==="all"||(tab==="built-in"?t.category==="design-tick":tab==="opinion"?t.category==="opinion":t.ref.source===tab))&&
    (t.name+" "+t.description).toLowerCase().includes(search.trim().toLowerCase()));
  useEffect(()=>{
    let active=true;listPenpotTemplates().then(items=>{if(active)setTemplates(items);}).catch(e=>{if(active)setError(String(e instanceof Error?e.message:e));});
    return()=>{active=false;};
  },[revision]);
  const goTop=()=>container.current?.closest(".modal")?.scrollTo({top:0});
  const open=(t:GalleryTheme)=>{setRef(t.ref);setSelected([]);setRole("all");goTop();};
  const back=()=>{setRef(undefined);setSelected([]);setRole("all");if(tab==="opinion")setTab("all");goTop();};
  const toggle=(i:number)=>setSelected(old=>old.includes(i)?old.filter(n=>n!==i):mode==="replace"?[i]:[...old,i].sort((a,b)=>a-b));
  const apply=async(indices:number[])=>{
    if(!theme||!indices.length||pending)return;
    setPending(true);setError("");
    try{await onApply(theme,indices,mode);}
    catch(e){setError(e instanceof Error?e.message:String(e));}
    finally{setPending(false);}
  };
  return <div className="template-gallery" ref={container}>
    {error&&<p role="alert" className="gallery-error">{error}</p>}
    {!theme?<>
      <div className="gallery-heading"><div><h3>템플릿 선택</h3><p>마음에 드는 디자인을 고른 다음 필요한 페이지를 선택하세요.</p></div><span>{shown.length}종</span></div>
      <div className="preset-tabs" aria-label="템플릿 분류">
        {([["all","전체"],["built-in","디자인틱"],["opinion","사견형"],["penpot","내 디자인"]] as const).map(([key,name])=><button key={key} aria-pressed={tab===key} onClick={()=>{setTab(key);if(key==="opinion"){const t=themes.find(t=>t.category==="opinion");if(t)open(t);}}}>{name}</button>)}
      </div>
      <label className="gallery-search"><Search size={16}/><input aria-label="템플릿 검색" placeholder="디자인 이름으로 검색" value={search} onChange={e=>setSearch(e.target.value)}/></label>
      <div className="theme-grid">
        {shown.map(t=><button className="theme-card" key={themeKey(t.ref)} onClick={()=>open(t)}>
          {t.ref.source==="built-in"?<NativePage id={t.ref.id as PresetId} index={0}/>:t.coverIndex!==undefined?<Sprite file="covers" index={t.coverIndex} count={staticCount}/>:t.info?<CustomPage info={t.info} index={0}/>:<span className="gallery-art gallery-custom"><LayoutTemplate size={30}/></span>}
          <span className="theme-card-meta"><strong>{t.name}</strong><small>{t.description}</small><span className="theme-count">{t.pages.length}개 페이지 <ChevronRight size={13}/></span></span>
        </button>)}
      </div>
      {!shown.length&&<p className="empty-note">검색 결과가 없습니다.</p>}
      <label className="button secondary full template-photo-replace gallery-import"><Upload size={16}/> 다른 템플릿 ZIP 가져오기
        <input type="file" aria-label="다른 템플릿 ZIP 가져오기" accept=".zip" onChange={e=>{const files=Array.from(e.target.files??[]);e.target.value="";if(files.length)void onImport(files);}}/>
      </label>
    </>:<>
      <button className="gallery-back" onClick={back}><ArrowLeft size={16}/> 모든 템플릿</button>
      <div className="gallery-heading"><div><h3>{theme.name}</h3><p>{theme.description}</p></div><span>{theme.pages.length}개 페이지 디자인</span></div>
      <fieldset className="gallery-apply-modes"><legend>적용 위치</legend>
        {([["new","새 초안"],["insert","현재 페이지 뒤에 추가"],["replace","현재 페이지 교체"]] as const).map(([key,name])=><label key={key}><input type="radio" name="gallery-mode" checked={mode===key} onChange={()=>{setMode(key);if(key==="replace")setSelected(old=>old.slice(0,1));}}/>{name}</label>)}
      </fieldset>
      <div className="gallery-filter-row"><div className="gallery-role-filter" aria-label="페이지 유형">
        {(["all",...new Set(theme.pages.map(p=>p.role))] as const).map(key=><button key={key} aria-pressed={role===key} onClick={()=>setRole(key)}>{key==="all"?"전체":roleNames[key]}</button>)}
      </div>
      {mode!=="replace"&&<button className="text-button gallery-select-all" onClick={()=>setSelected(selected.length===theme.pages.length?[]:theme.pages.map(p=>p.index))}>{selected.length===theme.pages.length?"선택 해제":"전체 선택"}</button>}</div>
      <div className="page-design-grid">
        {theme.pages.filter(p=>role==="all"||p.role===role).map(p=><button key={p.index} className="page-design-card" aria-pressed={selected.includes(p.index)} disabled={pending}
          onClick={()=>toggle(p.index)} aria-label={`${p.index+1}페이지 ${p.name}`}>
          <span className="page-preview-wrap">
            {theme.ref.source==="built-in"?<NativePage id={theme.ref.id as PresetId} index={p.index}/>:theme.coverIndex!==undefined?<Sprite file={theme.ref.source+"-"+theme.ref.id} index={p.index} count={theme.pages.length}/>:theme.info?<CustomPage info={theme.info} index={p.index}/>:<span className="gallery-art gallery-custom"><LayoutTemplate size={25}/></span>}
            <span className="page-choice">{selected.includes(p.index)?<Check size={14}/>:null}</span>
          </span>
          <span className="page-design-meta"><strong>{p.name}</strong><small>{p.detail}</small></span>
        </button>)}
      </div>
      <div className="gallery-footer">
        <div className="gallery-selection-count"><strong>{selected.length}개 선택</strong><button type="button" className="text-button" onClick={onBlank} disabled={pending}><Plus size={13}/> 빈 페이지 추가</button></div>
        <button className="button secondary" disabled={pending||mode==="replace"} onClick={()=>void apply(theme.pages.map(p=>p.index))}>전체 {theme.pages.length}장 {mode==="new"?"열기":"추가"}</button>
        <button className="button primary" disabled={!selected.length||pending} onClick={()=>void apply(selected)}>{pending?"적용 중…":selected.length+"장 "+(mode==="new"?"열기":mode==="replace"?"교체":"추가")}</button>
      </div>
    </>}
  </div>;
}
