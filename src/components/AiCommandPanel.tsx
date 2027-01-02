import { useEffect,useRef,useState } from "react";
import { AI_PLAN_EXAMPLE, AI_COMMAND_GUIDE } from "../lib/aiCommands";
import type { useMcpBridge } from "../lib/mcpBridge";
import type {ReviewedPage} from "../lib/aiReview";

export type PreviewInfo={commands:string[];before:number;after:number;changed:number;added:number;removed:number};
type ReviewProps={review:(plan:boolean,signal:AbortSignal,progress:(done:number,total:number)=>void)=>Promise<ReviewedPage[]>;getState:()=>string;initialTab?:"plan"|"review";repair:(pages:ReviewedPage[])=>Promise<PreviewInfo>};
function ReviewGallery({pages}:{pages:ReviewedPage[]}){
  const [images,setImages]=useState<Record<string,string>>({}),[selected,setSelected]=useState<string>(),[columns,setColumns]=useState("2");
  useEffect(()=>{const next=Object.fromEntries(pages.filter(p=>p.image).map(p=>[p.id,URL.createObjectURL(p.image!)]));setImages(next);setSelected(undefined);return()=>Object.values(next).forEach(u=>URL.revokeObjectURL(u));},[pages]);
  const detailRef=useRef<HTMLDivElement>(null);
  useEffect(()=>{if(selected)detailRef.current?.scrollIntoView({block:"start"});},[selected]);
  const page=pages.find(p=>p.id===selected);
  if(page)return <div className="ai-review-detail" ref={detailRef}><button className="button secondary" onClick={()=>setSelected(undefined)}>← 전체 보기</button><div className="ai-review-inspection"><div className="ai-review-diagnostics"><strong>{page.index}번 · {page.issues.length?page.issues.length+"개 확인 필요":"감지된 문제 없음"}</strong>{page.issues.map((issue,i)=><div className="ai-review-issue" key={i}><b>{issue.layer}</b><p>{issue.message}</p>{issue.requiredHeight&&<p>권장 박스 높이 {issue.requiredHeight}px</p>}</div>)}</div>{images[page.id]&&<img src={images[page.id]} alt={page.index+"번 슬라이드"}/>}</div></div>;
  return <><div className="ai-gallery-controls"><label>보기 <select aria-label="검수 격자 열 수" value={columns} onChange={e=>setColumns(e.target.value)}><option value="1">1열</option><option value="2">2열</option><option value="3">3열</option><option value="4">4열</option></select></label><span>슬라이드를 선택하면 확대됩니다.</span></div><div className="ai-review-grid" style={{gridTemplateColumns:`repeat(${columns}, minmax(0,1fr))`}}>{pages.map(p=><button key={p.id} className="ai-review-page" onClick={()=>setSelected(p.id)}>{images[p.id]?<img src={images[p.id]} alt={p.index+"번 슬라이드"}/>:<div className="ai-render-error">렌더링 실패</div>}<span>{p.index}번 · {p.issues.length?"확인 "+p.issues.length:"감지 없음"}</span></button>)}</div></>;
}
export default function AiCommandPanel({bridge,preview,apply,copyState,copyGuide,review,getState,initialTab="plan",repair}:{
  bridge:ReturnType<typeof useMcpBridge>;
  preview:(raw:unknown)=>PreviewInfo;
  apply:()=>Promise<void>;
  copyState:()=>Promise<void>;
  copyGuide:()=>Promise<void>;
}&ReviewProps) {
  const [tab,setTab]=useState<"plan"|"review"|"mcp">(initialTab);
  const [input,setInput]=useState(""),[token,setToken]=useState("");
  const [result,setResult]=useState<PreviewInfo|null>(null),[pages,setPages]=useState<ReviewedPage[]>([]);
  const [error,setError]=useState(""),[working,setWorking]=useState(false),[done,setDone]=useState(""),[progress,setProgress]=useState(""),[state,setState]=useState("");
  const abort=useRef<AbortController|null>(null),reviewRef=useRef<HTMLDivElement>(null);
  const [showEditor,setShowEditor]=useState(true);
  useEffect(()=>{if(pages.length){setShowEditor(false);setState("");reviewRef.current?.scrollIntoView({block:"start"});}},[pages]);
  useEffect(()=>()=>abort.current?.abort(),[]);
  const run=async(fn:()=>Promise<void>,message:string)=>{setError("");setDone("");setWorking(true);try{await fn();setDone(message);}catch(e){setError(e instanceof Error?e.message:String(e));}finally{setWorking(false);}};
  const renderReview=async(plan:boolean)=>{const controller=new AbortController();abort.current=controller;setPages([]);setProgress("렌더링 준비 중…");try{setPages(await review(plan,controller.signal,(n,total)=>setProgress(`렌더링 ${n} / ${total}`)));}finally{setProgress("");abort.current=null;}};
  const runReview=(plan:boolean)=>void run(()=>renderReview(plan),"시각 검수 완료");
  const validateAndRender=()=>void run(async()=>{setPages([]);setResult(null);setState("");const next=preview(JSON.parse(input));setResult(next);setShowEditor(false);await renderReview(true);},"시각 검수 완료");
  const save=async(data:string,name:string)=>{const {download}=await import("../lib/export");download(new Blob([data],{type:"application/json"}),name);};
  const report=()=>JSON.stringify(pages.map(({image,...p})=>p),null,2);
  const exportReview=async()=>{const [{default:JSZip},{download}]=await Promise.all([import("jszip"),import("../lib/export")]);const zip=new JSZip();for(const p of pages)if(p.image)zip.file(String(p.index).padStart(2,"0")+".png",p.image);zip.file("review.json",report());download(await zip.generateAsync({type:"blob",mimeType:"application/zip"}),"carousel-review.zip");};
  return <div className={"ai-panel"+(pages.length||tab==="review"?" ai-gallery-mode":"")}>
    <div className="segmented ai-tabs">{([["plan","JSON 명령"],["review","시각 검수"],["mcp","MCP 연결"]] as const).map(([k,label])=><button key={k} disabled={working} className={tab===k?"selected":""} onClick={()=>{setTab(k);setPages([]);setShowEditor(true);setError("");setDone("");}}>{label}</button>)}</div>
    {tab==="plan"?<>
      {(!showEditor&&result)&&<button className="button secondary" onClick={()=>{setShowEditor(true);setPages([]);setResult(null);}}>JSON 명령 수정</button>}
      {showEditor&&<><p className="modal-desc">여러 장과 레이어를 한 번에 생성·편집합니다. 검증한 명령은 현재 초안에 한 번에 적용되고 실행 취소할 수 있습니다.</p>
      <div className="ai-actions">
        <button className="button secondary" disabled={working} onClick={()=>{try{setState(getState());}catch(e){setError(String(e));}}}>편집 상태 · 에셋 보기</button>
        <label className="button secondary ai-file-input">명령 JSON 열기<input type="file" accept=".json,application/json" aria-label="명령 JSON 열기" disabled={working} onChange={async e=>{const f=e.target.files?.[0];e.target.value="";if(!f)return;setResult(null);setPages([]);setError("");setDone("");if(f.size>2000000){setError("명령 파일은 2MB 이하로 나누어 주세요.");return;}try{const value=await f.text();JSON.parse(value);setInput(value);}catch{setError("올바른 JSON 파일이 아닙니다.");}}}/></label>
        <button className="button secondary" disabled={working} onClick={()=>void run(copyGuide,"명령 규격 복사 완료")}>AI 명령 규격 복사</button>
        <button className="button secondary" disabled={working} onClick={()=>{setInput(AI_PLAN_EXAMPLE);setResult(null);setPages([]);setError("");setDone("");}}>예제 명령</button>
      </div>
      {state&&<div className="ai-preview"><div className="ai-actions"><button className="button secondary" onClick={()=>void run(copyState,"편집 상태 복사 완료")}>복사</button><button className="button secondary" onClick={()=>void save(state,"editor-state.json")}>JSON 다운로드</button><button className="button secondary" onClick={()=>setState("")}>닫기</button></div><textarea className="ai-json" aria-label="현재 편집 상태 JSON" readOnly rows={7} value={state}/></div>}
      <textarea className="ai-json" aria-label="AI 편집 명령 JSON" placeholder={'{ "version": 1, "commands": [...] }'} rows={8} disabled={working} value={input} onChange={e=>{setInput(e.target.value);setResult(null);setPages([]);setError("");setDone("");}}/>
      <details><summary>지원 명령 목록</summary><pre className="ai-guide">{AI_COMMAND_GUIDE}</pre></details>
      </>}
      {result&&<div className="ai-preview" aria-live="polite"><strong>검증 성공 · {result.commands.length}개 명령</strong><span>슬라이드 {result.before} → {result.after}장 · 추가 {result.added} · 수정 {result.changed} · 삭제 {result.removed}</span><details><summary>명령 상세</summary><ol>{result.commands.map((c,i)=><li key={i}>{c}</li>)}</ol></details></div>}
      <div className="modal-actions ai-workflow-actions">
        {showEditor&&<button className="button primary" disabled={!input.trim()||working} onClick={validateAndRender}>검증하고 렌더링</button>}
        {showEditor&&<button className="button secondary" disabled={!input.trim()||working} onClick={()=>{setError("");setDone("");setResult(null);setPages([]);try{setResult(preview(JSON.parse(input)));}catch(e){setError(e instanceof Error?e.message:String(e));}}}>명령 검증</button>}
        <button className="button secondary" disabled={!result||working} onClick={()=>runReview(true)}>적용 전 렌더링</button>
        <button className="button primary" disabled={!result||working} onClick={()=>void run(async()=>{await apply();setResult(null);setPages([]);setShowEditor(true);},"편집 명령 적용 완료 · 실행 취소 가능")}>편집 명령 적용</button>
      </div>
    </>:tab==="review"?<>
      <p className="modal-desc">실제 PNG 출력과 같은 렌더러로 전체 슬라이드를 확인합니다. 텍스트 잘림·겹침·이미지 누락·대비·여백·구도 집중을 확인합니다. 디자인 판단은 직접 검수하세요.</p>
      <button className="button primary" disabled={working} onClick={()=>runReview(false)}>현재 초안 렌더링 검수</button>
    </>:<>
      <p className="modal-desc">선택형 로컬 MCP 서버를 실행한 후 연결 토큰을 입력하세요. 초안과 에셋 정보만 연결됩니다. 이미지 원본은 전송하지 않습니다.</p>
      <label className="text-edit-row"><span>로컬 연결 토큰</span><input aria-label="MCP 연결 토큰" type="password" autoComplete="off" value={token} disabled={bridge.connected} onChange={e=>setToken(e.target.value)} placeholder="서버 터미널에 표시된 토큰"/></label>
      <div className="ai-actions"><button className="button primary" disabled={bridge.connected||token.trim().length<32} onClick={()=>{bridge.connect(token);setToken("");}}>MCP 서버 연결</button><button className="button secondary" disabled={!bridge.connected} onClick={bridge.disconnect}>MCP 연결 해제</button></div>
      <div className="ai-preview" aria-live="polite"><strong>{bridge.status}</strong><span>기본은 읽기 및 검증만 허용합니다.</span></div>
      <label className="ai-permission"><input type="checkbox" disabled={!bridge.connected||bridge.status!=="연결됨"} checked={bridge.autoApply} onChange={e=>bridge.setAutoApply(e.target.checked)}/> AI 편집 명령 자동 적용 허용</label>
      <label className="ai-permission"><input type="checkbox" disabled={!bridge.connected||bridge.status!=="연결됨"} checked={bridge.shareReview} onChange={e=>bridge.setShareReview(e.target.checked)}/> 렌더링 검수 이미지 공유 허용</label>
      <p className="layer-control-note">검수 이미지는 요청한 슬라이드의 540px PNG만 공유됩니다. 원본 사진은 전송하지 않습니다. 연결 해제 시 권한이 즉시 종료됩니다. 페이지 새로고침 시 다시 연결해야 합니다.</p>
    </>}
    {progress&&<div className="ai-actions" role="status"><span>{progress}</span><button className="button secondary" onClick={()=>abort.current?.abort()}>취소</button></div>}
    {pages.length>0&&tab!=="mcp"&&<div className="ai-review-results" ref={reviewRef}><div className="ai-actions"><strong>{pages.length}장 · {pages.reduce((n,p)=>n+p.issues.length,0)}개 확인 항목</strong><button className="button secondary" onClick={()=>void save(report(),"carousel-review.json")}>검수 결과 JSON</button><button className="button secondary" onClick={()=>void run(exportReview,"검수 이미지와 결과 저장 완료")}>검수 ZIP</button></div>{tab==="plan"&&result&&pages.some(p=>p.issues.some(i=>i.kind==="overflow"||i.kind==="shrink"))&&<button className="button secondary" disabled={working} onClick={()=>void run(async()=>{setResult(await repair(pages));await renderReview(true);},"안전한 텍스트 박스 보정 및 재검수 완료")}>안전한 텍스트 박스 보정 · 재검수</button>}<ReviewGallery pages={pages}/></div>}
    {error&&<p className="ai-error" role="alert">{error}</p>}{done&&<p className="ai-success" role="status">{done}</p>}
  </div>;
}
