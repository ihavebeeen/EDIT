import { useRef, useState } from "react";
import { CheckCircle2, CloudDownload, Lock, ExternalLink, Upload, LayoutTemplate } from "lucide-react";
import { PRIVATE_ARCHIVE_URL, PRIVATE_PACK_INFO, PRIVATE_TOKEN_URL } from "../lib/privateCloud";

export default function PrivateCloudPanel({ready,onConnect,onArchive,onTemplates,busy}:{
  ready:boolean;onConnect:(token:string)=>Promise<void>;onArchive:(file:File)=>Promise<void>;onTemplates:()=>void;busy:boolean
}) {
  const input=useRef<HTMLInputElement>(null),file=useRef<HTMLInputElement>(null);
  const [error,setError]=useState(""),[working,setWorking]=useState(false),[reconnect,setReconnect]=useState(false),[tokenMode,setTokenMode]=useState(false);
  const run=async(action:()=>Promise<void>)=>{
    setError("");setWorking(true);
    try{await action();setReconnect(false);}catch(err){setError(err instanceof Error?err.message:"개인 팩 등록 실패");}finally{setWorking(false);}
  };
  return <div className="cloud-panel">
    <div className="cloud-summary">
      {ready?<CheckCircle2 size={26}/>:<CloudDownload size={26}/>}
      <div><strong>{ready?"개인 에셋 등록 완료":"개인 에셋 팩"}</strong><p>독립 에셋 {PRIVATE_PACK_INFO.assets}개 (일러스트·말풍선·밈)</p></div>
    </div>
    <button className="button primary full" onClick={onTemplates}><LayoutTemplate size={17}/> 기본 디자인 템플릿 {PRIVATE_PACK_INFO.templates}종 · {PRIVATE_PACK_INFO.slides}장 열기</button>
    <p className="modal-desc">디자인 템플릿은 모든 기기에 기본 제공됩니다. 사진·만화 원본과 관계없이 바로 편집할 수 있습니다.</p>
    {ready&&!reconnect?<><p className="modal-desc">독립 에셋은 현재 브라우저에 저장되었습니다. 다시 다운로드할 필요 없습니다.</p>
      <button className="button secondary full" onClick={()=>setReconnect(true)}>개인 에셋 팩 다시 등록</button>
    </>:<>
      <p className="modal-desc">선택 사항: 비공개 독립 에셋 팩을 새 기기에 최초 한 번만 등록하세요. 별도 서버와 토큰 없이 GitHub 로그인으로 ZIP을 받아 가져올 수 있습니다.</p>
      <a className="button secondary full" href={PRIVATE_ARCHIVE_URL} target="_blank" rel="noopener noreferrer"><ExternalLink size={16}/> 1. 비공개 GitHub 에셋 ZIP 받기</a>
      <button className="button secondary full" type="button" disabled={busy||working} onClick={()=>file.current?.click()}><Upload size={16}/> 2. 받은 ZIP 등록하기</button>
      <input ref={file} type="file" accept=".zip" hidden onChange={e=>{const selected=e.target.files?.[0];e.target.value="";if(selected)void run(()=>onArchive(selected));}}/>
      <button className="button secondary full" onClick={()=>setTokenMode(v=>!v)} disabled={busy||working}>{tokenMode?"토큰 방식 닫기":"선택: 기존 읽기 전용 토큰으로 등록"}</button>
      {tokenMode&&<form className="cloud-form" onSubmit={e=>{
        e.preventDefault();if(busy||working)return;
        const token=input.current?.value.trim()||"";if(input.current)input.current.value="";
        void run(()=>onConnect(token));
      }}>
        <a href={PRIVATE_TOKEN_URL} target="_blank" rel="noopener noreferrer">읽기 전용 토큰 만들기 <ExternalLink size={13}/></a>
        <label htmlFor="private-cloud-token">읽기 전용 토큰</label>
        <input ref={input} id="private-cloud-token" type="password" placeholder="github_pat_…" autoComplete="off" spellCheck={false} required disabled={busy||working}/>
        <button className="button secondary full" type="submit" disabled={busy||working}>토큰으로 등록</button>
      </form>}
      {error&&<p className="cloud-error" role="alert">{error}</p>}
      <p className="cloud-security"><Lock size={14}/> 독립 에셋은 비공개 저장소에만 보관합니다. 사진 원본은 에셋 팩에 포함되지 않습니다.</p>
    </>}
  </div>;
}
