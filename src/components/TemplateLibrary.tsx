import { useEffect, useState } from "react";
import { LayoutTemplate, ChevronRight, Upload, CloudDownload } from "lucide-react";
import { listPenpotTemplates, type TemplateInfo } from "../lib/penpotTemplates";

export default function TemplateLibrary({onOpen,availableIds,onImport,revision,cloudReady,onCloud}:{
  onOpen:(info:TemplateInfo)=>Promise<void>;availableIds:Set<string>;onImport:(files:File[])=>Promise<void>;revision:number; cloudReady:boolean;onCloud:()=>void
}) {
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
  </div>;
}
