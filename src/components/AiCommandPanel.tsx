import { useState } from "react";
import { AI_PLAN_EXAMPLE, AI_COMMAND_GUIDE } from "../lib/aiCommands";
import type { useMcpBridge } from "../lib/mcpBridge";

export type PreviewInfo={commands:string[];before:number;after:number;changed:number};
export default function AiCommandPanel({bridge,preview,apply,copyState,copyGuide}:{
  bridge:ReturnType<typeof useMcpBridge>;
  preview:(raw:unknown)=>PreviewInfo;
  apply:()=>Promise<void>;
  copyState:()=>Promise<void>;
  copyGuide:()=>Promise<void>;
}) {
  const [tab,setTab]=useState<"plan"|"mcp">("plan");
  const [input,setInput]=useState("");
  const [token,setToken]=useState("");
  const [result,setResult]=useState<PreviewInfo|null>(null);
  const [error,setError]=useState("");
  const [working,setWorking]=useState(false);
  const [done,setDone]=useState("");
  const run=async(fn:()=>Promise<void>,message:string)=>{setError("");setDone("");setWorking(true);try{await fn();setDone(message);}catch(e){setError(e instanceof Error?e.message:String(e));}finally{setWorking(false);}};
  return <div className="ai-panel">
    <div className="segmented ai-tabs"><button className={tab==="plan"?"selected":""} onClick={()=>setTab("plan")}>JSON 명령</button><button className={tab==="mcp"?"selected":""} onClick={()=>setTab("mcp")}>MCP 연결</button></div>
    {tab==="plan"?<>
      <p className="modal-desc">ChatGPT에서 편집 명령을 생성하고 붙여넣으세요. 검증 후 현재 초안에 한 번에 적용됩니다.</p>
      <div className="ai-actions">
        <button className="button secondary" disabled={working} onClick={()=>void run(copyState,"현재 초안 정보 복사 완료")}>현재 편집 상태 복사</button>
        <button className="button secondary" disabled={working} onClick={()=>void run(copyGuide,"명령 규격 복사 완료")}>AI 명령 규격 복사</button>
        <button className="button secondary" onClick={()=>{setInput(AI_PLAN_EXAMPLE);setResult(null);setError("");setDone("");}}>예제 명령</button>
      </div>
      <textarea className="ai-json" aria-label="AI 편집 명령 JSON" placeholder={'{ "version": 1, "commands": [...] }'} rows={10} value={input} onChange={e=>{setInput(e.target.value);setResult(null);setError("");setDone("");}}/>
      <details><summary>지원 명령 목록</summary><pre className="ai-guide">{AI_COMMAND_GUIDE}</pre></details>
      {result&&<div className="ai-preview" aria-live="polite"><strong>검증 성공 · {result.commands.length}개 명령</strong><span>슬라이드 {result.before} → {result.after}장 · 변경 {result.changed}장</span><ol>{result.commands.map((c,i)=><li key={i}>{c.replace(/^\d+\. /,"")}</li>)}</ol></div>}
      <div className="modal-actions">
        <button className="button secondary" disabled={!input.trim()||working} onClick={()=>{setError("");setDone("");setResult(null);try{setResult(preview(JSON.parse(input)));}catch(e){setError(e instanceof Error?e.message:String(e));}}}>명령 검증</button>
        <button className="button primary" disabled={!result||working} onClick={()=>void run(async()=>{await apply();setResult(null);},"편집 명령 적용 완료 · 실행 취소 가능")}>편집 명령 적용</button>
      </div>
    </>:<>
      <p className="modal-desc">PC에서 선택형 MCP 서버를 실행한 후 출력된 브라우저 연결 토큰을 입력하세요. 현재 브라우저의 초안과 등록 에셋 정보만 연결됩니다. 이미지 원본은 전송하지 않습니다.</p>
      <label className="text-edit-row"><span>로컬 연결 토큰</span><input aria-label="MCP 연결 토큰" type="password" autoComplete="off" value={token} disabled={bridge.connected} onChange={e=>setToken(e.target.value)} placeholder="서버 터미널에 표시된 토큰"/></label>
      <div className="ai-actions">
        <button className="button primary" disabled={bridge.connected||token.trim().length<32} onClick={()=>{bridge.connect(token);setToken("");}}>MCP 서버 연결</button>
        <button className="button secondary" disabled={!bridge.connected} onClick={bridge.disconnect}>MCP 연결 해제</button>
      </div>
      <div className="ai-preview" aria-live="polite"><strong>{bridge.status}</strong><span>기본은 읽기 및 검증만 허용합니다.</span></div>
      <label className="ai-permission"><input type="checkbox" disabled={!bridge.connected||bridge.status!=="연결됨"} checked={bridge.autoApply} onChange={e=>bridge.setAutoApply(e.target.checked)}/> AI 편집 명령 자동 적용 허용</label>
      <p className="layer-control-note">활성화하면 연동된 ChatGPT 도구가 현재 초안을 수정할 수 있습니다. 변경은 실행 취소할 수 있으며 연결을 해제하면 권한이 즉시 종료됩니다. 페이지를 새로고침하면 다시 연결해야 합니다.</p>
    </>}
    {error&&<p className="ai-error" role="alert">{error}</p>}
    {done&&<p className="ai-success" role="status">{done}</p>}
  </div>;
}
