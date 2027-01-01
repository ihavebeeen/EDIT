import { useEffect, useMemo, useRef, useState } from "react";
import { LayoutTemplate, ChevronRight, Upload, CloudDownload } from "lucide-react";
import SlideCanvas from "./SlideCanvas";
import { builtInPresets, makePresetDraft, type PresetId } from "../lib/carouselPresets";
import type { Slide } from "../types/schema";
import { listPenpotTemplates, type TemplateInfo } from "../lib/penpotTemplates";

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
export default function TemplateLibrary({initialTab,onOpen,onBuiltIn,availableIds,onImport,revision,cloudReady,onCloud}:{
  initialTab:"built-in"|"private";onOpen:(info:TemplateInfo)=>Promise<void>;onBuiltIn:(id:PresetId, append:boolean)=>Promise<void>;availableIds:Set<string>;onImport:(files:File[])=>Promise<void>;revision:number; cloudReady:boolean;onCloud:()=>void
}) {
  const [tab,setTab]=useState<"built-in"|"private">(initialTab);
  const [append,setAppend]=useState(false);
  const previews=useMemo(()=>builtInPresets.map(p=>({...p,slides:makePresetDraft(p.id).slides})),[]);
  const [templates,setTemplates]=useState<TemplateInfo[]>([]);
  const [error,setError]=useState("");
  const [loading,setLoading]=useState(true);
  const [pending,setPending]=useState<string|null>(null);
  useEffect(()=>{
    let active=true;
    listPenpotTemplates().then(items=>{if(active)setTemplates(items);}).catch(e=>{if(active)setError(String(e instanceof Error?e.message:e));}).finally(()=>{if(active)setLoading(false);});
    return()=>{active=false;};
  },[revision]);
  const groups=[...new Set(templates.map(t=>t.category))];
  const imported=[...availableIds].filter(id=>id.startsWith("penpot-img-")).length;
  return <div className="template-library">
    <div className="preset-tabs" aria-label="프리셋 종류">
      <button type="button" aria-pressed={tab==="built-in"} onClick={()=>setTab("built-in")}>기본 프리셋</button>
      <button type="button" aria-pressed={tab==="private"} onClick={()=>setTab("private")}>개인 Penpot</button>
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
    <p className="modal-desc">개인 Penpot 팩에 저장된 실제 디자인을 새 편집 가능한 초안으로 엽니다. 현재 작업은 그대로 남습니다.</p>
    <button className="button primary full template-open" onClick={onCloud}><CloudDownload size={17}/>{cloudReady?"개인 에셋 동기화 관리":"개인 에셋 자동 연결"}</button>
    <label className="button secondary full template-photo-replace"><Upload size={17}/> 개인 Penpot 팩 가져오기
      <input type="file" aria-label="개인 Penpot 팩 가져오기" accept=".zip" onChange={e=>{
        const files=Array.from(e.target.files??[]);e.target.value="";if(files.length)void onImport(files);
      }}/>
    </label>
    <div className="template-private-info">
      <strong>개인 이미지 팩 {imported ? imported+"개 등록됨" : "미등록"}</strong>
      <p>원본 사진과 일러스트는 미디어 → 에셋에서 개인 ZIP을 추가하면 해당 위치에 연결됩니다. 등록 전에는 이미지 자리에 안내 상자가 표시됩니다.</p>
    </div>
    {loading&&<p>템플릿 불러오는 중…</p>}
    {error&&<p role="alert">{error}</p>}
    {!loading&&!error&&!templates.length&&<p className="empty-note">등록된 템플릿이 없습니다. 개인 Penpot 팩 ZIP을 불러오세요.</p>}
    {groups.map(category=><section className="template-group" key={category}>
      <h3>{category}</h3>
      <div className="template-grid">
        {templates.filter(t=>t.category===category).map(t=><button key={t.id} className="template-card" disabled={!!pending} onClick={async()=>{
          setPending(t.id);try{await onOpen(t);}finally{setPending(null);}
        }}>
          <span className="template-icon"><LayoutTemplate size={22}/></span>
          <span className="template-card-label"><strong>{t.name}</strong><small>{t.count}장 · {pending===t.id?"불러오는 중…":t.images?"텍스트·그래픽·사진 배치":"텍스트·그래픽"}</small></span>
          <ChevronRight size={16}/>
        </button>)}
      </div>
    </section>)}
    </>}
  </div>;
}
