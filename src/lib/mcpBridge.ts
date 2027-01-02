import { useEffect, useRef, useState } from "react";
const BASE = "http://127.0.0.1:8787/bridge/";
export type BridgeJob = { id:string; deadline:number; action:"state"|"assets"|"preview"|"apply"|"review"; args:Record<string,unknown> };
type Result = {ok:boolean; [key:string]:unknown};
export function useMcpBridge(handle:(job:BridgeJob,canWrite:()=>boolean,canShareImage:()=>boolean)=>Promise<Result>) {
  const [connection,setConnection]=useState<{token:string;session:string}|null>(null);
  const [status,setStatus]=useState("연결 해제");
  const [autoApply,setAutoApply]=useState(false);
  const [shareReview,setShareReview]=useState(false);
  const share=useRef(false);share.current=shareReview;
  const handler=useRef(handle);handler.current=handle;
  const write=useRef(false);write.current=autoApply;
  function connect(token:string) {
    if(connection||token.trim().length<32){setStatus("연결 토큰을 확인하세요.");return;}
    setAutoApply(false);setShareReview(false);share.current=false;write.current=false;setStatus("연결 중…");
    setConnection({token:token.trim(),session:crypto.randomUUID()});
  }
  function disconnect(){share.current=false;setShareReview(false);write.current=false;setAutoApply(false);setConnection(null);setStatus("연결 해제");}
  useEffect(()=>{
    if(!connection)return;
    const {token,session}=connection;
    let stopped=false, timer:number|undefined;
    const controller=new AbortController();
    const post=async(path:string,body:object,signal?:AbortSignal)=>{
      const response=await fetch(BASE+path,{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+token},body:JSON.stringify({session,...body}),cache:"no-store",signal});
      const data=await response.json();
      if(!response.ok)throw Error(data.error||"HTTP "+response.status);
      return data;
    };
    const loop=async()=>{
      try{
        const {job}=await post("poll",{},controller.signal);
        if(stopped)return;
        setStatus("연결됨");
        if(job){
          let result:Result;
          try{result=await handler.current(job,()=>!stopped&&write.current&&Date.now()<job.deadline,()=>!stopped&&share.current&&Date.now()<job.deadline);}
          catch(e){result={ok:false,error:e instanceof Error?e.message:String(e)};}
          if(stopped)return;
          await post("result",{id:job.id,result},controller.signal);
        }
      }catch(e){
        if(stopped)return;
        setStatus("연결 실패 · "+(e instanceof Error?e.message:"로컬 서버 확인")+" (자동 재시도)");
      }
      if(!stopped)timer=window.setTimeout(loop,750);
    };
    void loop();
    return ()=>{stopped=true;controller.abort();clearTimeout(timer);void post("disconnect",{}).catch(()=>{});};
  },[connection]);
  return {connected:!!connection,status,autoApply,setAutoApply,shareReview,setShareReview,connect,disconnect};
}
