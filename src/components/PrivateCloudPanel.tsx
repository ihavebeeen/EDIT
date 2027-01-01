import { useRef, useState } from "react";
import { CheckCircle2, CloudDownload, Lock, ExternalLink } from "lucide-react";
import { HOSTED_PRIVATE, PRIVATE_EDITOR_URL, PRIVATE_PACK_INFO, PRIVATE_REPO, PRIVATE_TOKEN_URL } from "../lib/privateCloud";

export default function PrivateCloudPanel({ready,onConnect,onTemplates,busy,hostedError}:{
  ready:boolean;onConnect:(token?:string)=>Promise<void>;onTemplates:()=>void;busy:boolean;hostedError:string
}) {
  const input=useRef<HTMLInputElement>(null);
  const [error,setError]=useState(""),[working,setWorking]=useState(false),[reconnect,setReconnect]=useState(false),[legacy,setLegacy]=useState(false);
  const retry=async()=>{
    setError("");setWorking(true);
    try{await onConnect();setReconnect(false);}catch(err){setError(err instanceof Error?err.message:"개인 에셋 등록 실패");}finally{setWorking(false);}
  };
  return <div className="cloud-panel">
    <div className="cloud-summary">
      {ready?<CheckCircle2 size={26}/>:<CloudDownload size={26}/>}
      <div><strong>{ready?"이 기기에 등록 완료":"개인 에셋 자동 등록"}</strong>
        <p>에셋 {PRIVATE_PACK_INFO.assets}개 · 디자인 {PRIVATE_PACK_INFO.slides}장</p></div>
    </div>
    {!HOSTED_PRIVATE&&PRIVATE_EDITOR_URL&&<>
      <p className="modal-desc">ChatGPT 계정으로 보호된 개인 편집기에서는 PC·Mac·아이폰에서 에셋이 자동 등록됩니다. GitHub 토큰은 필요하지 않습니다.</p>
      <a className="button primary full" href={PRIVATE_EDITOR_URL} target="_blank" rel="noopener noreferrer"><Lock size={16}/> 개인 편집기 열기 <ExternalLink size={14}/></a>
      <p className="cloud-security">기존 초안은 현재 주소에 그대로 유지됩니다. 비공개 편집기의 초안은 별도로 저장됩니다.</p>
    </>}
    {ready&&!reconnect?<><p className="modal-desc">현재 브라우저에 원본을 저장했습니다. 다시 다운로드하거나 인증할 필요 없이 계속 편집할 수 있습니다.</p>
      <button className="button primary full" onClick={onTemplates}>Penpot 템플릿 열기</button>
      <button className="button secondary full" onClick={()=>setReconnect(true)}>개인 팩 다시 동기화</button>
    </>:HOSTED_PRIVATE?<>
      <p className="modal-desc">개인 계정 인증이 완료된 편집기입니다. 에셋은 자동 등록되며, GitHub 토큰을 입력하지 않아도 됩니다.</p>
      {(error||hostedError)&&<p className="cloud-error" role="alert">{error||hostedError}</p>}
      <button className="button primary full" type="button" disabled={working||busy} onClick={()=>void retry()}><CloudDownload size={17}/>{busy||working?"자동 등록 중…":"개인 에셋 등록 다시 시도"}</button>
    </>:<>
      {PRIVATE_EDITOR_URL&&!legacy?<button className="button secondary full" onClick={()=>setLegacy(true)}>현재 주소에 수동 연결 (기존 방식)</button>:<>
      <p className="modal-desc">새 PC나 아이폰에서는 최초 한 번만 읽기 전용 인증을 하면 파일 선택 없이 자동 다운로드·등록됩니다. 기존 초안과 에셋은 유지됩니다.</p>
      <ol className="cloud-steps">
        <li><a href={PRIVATE_TOKEN_URL} target="_blank" rel="noopener noreferrer">GitHub 읽기 전용 토큰 만들기 (권한 미리 설정됨) <ExternalLink size={13}/></a></li>
        <li>Repository access: <strong>Only select repositories</strong> → <strong>EDIT-assets</strong></li>
        <li>Repository permissions: <strong>Contents · Read-only</strong>로 생성하고 아래에 붙여 넣으세요.</li>
      </ol>
      <form className="cloud-form" onSubmit={async e=>{
        e.preventDefault();if(working||busy)return;
        const token=input.current?.value.trim()||"";
        if(input.current)input.current.value="";
        setError("");setWorking(true);
        try{await onConnect(token);setReconnect(false);}catch(err){setError(err instanceof Error?err.message:"개인 팩 연결을 완료하지 못했습니다.");}
        finally{setWorking(false);}
      }}>
        <label htmlFor="private-cloud-token">읽기 전용 토큰</label>
        <input ref={input} id="private-cloud-token" type="password" placeholder="github_pat_…" autoComplete="off" spellCheck={false} required disabled={working||busy}/>
        {error&&<p className="cloud-error" role="alert">{error}</p>}
        <button className="button primary full" type="submit" disabled={working||busy}><CloudDownload size={17}/>{working?"자동 등록 중…":"연결하고 자동 등록"}</button>
      </form>
      <p className="cloud-security"><Lock size={14}/> 토큰은 이 다운로드에만 사용하며 저장·공개하지 않습니다. {PRIVATE_REPO}의 원본은 비공개입니다.</p>
      </>}
    </>}
  </div>;
}
