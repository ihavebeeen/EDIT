import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { ArrowLeft, Check, Download, ImagePlus, LoaderCircle, Minus, Plus, RotateCcw, Scissors, Upload, Undo2 } from "lucide-react";
import "./CutoutStudio.css";

type Prompt={x:number;y:number;label:0|1};
type Candidate={score:number;alpha:Uint8Array};
type MaskResult={width:number;height:number;candidates:Candidate[]};
export type CutoutSource={url:string;name:string};
type Props={source?:CutoutSource;slideNumber:number;onClose:()=>void;onApply:(file:File)=>Promise<void>};
type Loaded={image:HTMLImageElement;name:string;width:number;height:number};
type Phase="empty"|"loading"|"ready"|"selecting"|"error";
const maxImageSide=4096;
const maxInferenceSide=1024;
function canvas(w:number,h:number){const c=document.createElement("canvas");c.width=w;c.height=h;return c;}
function imageFrom(url:string):Promise<HTMLImageElement>{return new Promise((resolve,reject)=>{
  const image=new Image(); image.crossOrigin="anonymous";image.onload=()=>resolve(image);image.onerror=()=>reject(Error("사진을 열지 못했습니다."));image.src=url;
});}
function imageBlob(c:HTMLCanvasElement):Promise<Blob>{return new Promise((resolve,reject)=>c.toBlob(b=>b?resolve(b):reject(Error("PNG를 만들지 못했습니다.")),"image/png"));}
function alphaCanvas(mask:MaskResult,candidate:Candidate,color:[number,number,number]=[255,255,255]){
  const c=canvas(mask.width,mask.height),ctx=c.getContext("2d")!,data=ctx.createImageData(mask.width,mask.height);
  for(let i=0;i<candidate.alpha.length;i++){const j=i*4;data.data[j]=color[0];data.data[j+1]=color[1];data.data[j+2]=color[2];data.data[j+3]=candidate.alpha[i];}
  ctx.putImageData(data,0,0);return c;
}
function composePhoto(source:Loaded,mask:MaskResult,candidate:Candidate,trim:boolean){
  const c=canvas(source.width,source.height),ctx=c.getContext("2d")!;
  ctx.drawImage(source.image,0,0,c.width,c.height);
  ctx.globalCompositeOperation="destination-in";ctx.imageSmoothingEnabled=true;
  ctx.drawImage(alphaCanvas(mask,candidate),0,0,c.width,c.height);
  ctx.globalCompositeOperation="source-over";
  if(!trim)return c;
  let minX=mask.width,minY=mask.height,maxX=-1,maxY=-1;
  for(let y=0;y<mask.height;y++)for(let x=0;x<mask.width;x++)if(candidate.alpha[y*mask.width+x]>0){
    minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);
  }
  if(maxX<0)throw Error("선택된 피사체가 없습니다. 사진 위를 다시 클릭하세요.");
  const pad=2,sx=Math.max(0,Math.floor((minX-pad)*c.width/mask.width)),sy=Math.max(0,Math.floor((minY-pad)*c.height/mask.height));
  const ex=Math.min(c.width,Math.ceil((maxX+1+pad)*c.width/mask.width)),ey=Math.min(c.height,Math.ceil((maxY+1+pad)*c.height/mask.height));
  const cropped=canvas(Math.max(1,ex-sx),Math.max(1,ey-sy));cropped.getContext("2d")!.drawImage(c,sx,sy,cropped.width,cropped.height,0,0,cropped.width,cropped.height);return cropped;
}
export default function CutoutStudio({source,slideNumber,onClose,onApply}:Props){
  const worker=useRef<Worker|null>(null), current=useRef(0),revision=useRef(0),fileInput=useRef<HTMLInputElement>(null),fileUrl=useRef<string|null>(null),original=useRef<Loaded|null>(null),live=useRef(true);
  const [loaded,setLoaded]=useState<Loaded|null>(null),[phase,setPhase]=useState<Phase>("empty"),[status,setStatus]=useState("사진을 선택하세요."),[detail,setDetail]=useState("");
  const [points,setPoints]=useState<Prompt[]>([]),[mode,setMode]=useState<0|1>(1),[mask,setMask]=useState<MaskResult|null>(null),[candidate,setCandidate]=useState(0),[preview,setPreview]=useState<"mask"|"cutout"|"original">("mask"),[applying,setApplying]=useState(false),[trim,setTrim]=useState(true);
  const maskView=useRef<HTMLCanvasElement>(null),resultView=useRef<HTMLCanvasElement>(null);
  function releaseWorker(){worker.current?.terminate();worker.current=null;}
  function getWorker(){
    if(worker.current)return worker.current;
    // ES worker keeps inference from blocking canvas interactions or panel rendering.
    const w=new Worker(new URL("../lib/cutout.worker.ts",import.meta.url),{type:"module"});
    w.onmessage=(event)=>{
      const d=event.data;
      if(!live.current||d.id!==current.current)return;
      if(d.type==="status"){setStatus(d.status);setDetail("");}
      if(d.type==="progress"){setStatus("AI 모델 다운로드 중");setDetail(d.file+" · "+d.progress+"%");}
      if(d.type==="ready"){setPhase("ready");setStatus("사진에서 남길 대상을 클릭하세요.");setDetail("");}
      if(d.type==="result"&&d.revision===revision.current){setMask({width:d.width,height:d.height,candidates:d.candidates});setCandidate(0);setPhase("ready");setStatus("선택 영역을 확인하세요.");}
      if(d.type==="error"&&(d.revision===undefined||d.revision===revision.current)){
        setPhase("error");setStatus("누끼 모델을 실행하지 못했습니다.");setDetail(d.message);
      }
    };
    w.onerror=()=>{if(live.current){setPhase("error");setStatus("모델 연결에 실패했습니다.");setDetail("네트워크 상태를 확인하고 다시 시도하세요.");}};
    worker.current=w;return w;
  }
  async function loadPhoto(url:string,name:string){
    const id=++current.current;revision.current++;setPhase("loading");setStatus("사진 불러오는 중");setDetail("");setPoints([]);setMask(null);setPreview("mask");
    original.current=null;setLoaded(null);
    try{
      const image=await imageFrom(url);
      if(!live.current||id!==current.current)return;
      const ratio=Math.min(1,maxImageSide/Math.max(image.naturalWidth,image.naturalHeight));
      const item={image,name,width:Math.max(1,Math.round(image.naturalWidth*ratio)),height:Math.max(1,Math.round(image.naturalHeight*ratio))};
      original.current=item;setLoaded(item);
      const scale=Math.min(1,maxInferenceSide/Math.max(item.width,item.height));
      const c=canvas(Math.max(1,Math.round(item.width*scale)),Math.max(1,Math.round(item.height*scale)));
      c.getContext("2d")!.drawImage(image,0,0,c.width,c.height);
      getWorker().postMessage({type:"prepare",id,image:c.toDataURL("image/png")});
    }catch(error){if(id===current.current&&live.current){setPhase("error");setStatus("사진을 분석하지 못했습니다.");setDetail(error instanceof Error?error.message:"다른 사진으로 다시 시도하세요.");}}
  }
  useEffect(()=>{live.current=true;if(source)void loadPhoto(source.url,source.name);return()=>{live.current=false;current.current++;releaseWorker();if(fileUrl.current)URL.revokeObjectURL(fileUrl.current);};},[]);
  useEffect(()=>{
    const onKey=(e:KeyboardEvent)=>{if(e.key==="Escape"&&!applying){e.preventDefault();onClose();}};
    window.addEventListener("keydown",onKey);return()=>window.removeEventListener("keydown",onKey);
  },[applying,onClose]);
  useEffect(()=>{
    if(!mask||!loaded)return;
    const choice=mask.candidates[candidate];if(!choice)return;
    const overlay=maskView.current,result=resultView.current;
    if(overlay){overlay.width=mask.width;overlay.height=mask.height;overlay.getContext("2d")!.drawImage(alphaCanvas(mask,choice,[71,170,120]),0,0);}
    if(result){const cut=composePhoto(loaded,mask,choice,false);result.width=cut.width;result.height=cut.height;result.getContext("2d")!.drawImage(cut,0,0);}
  },[mask,candidate,loaded,preview]);
  function submitPoints(next:Prompt[]){
    setPoints(next);setPreview("mask");
    const rev=++revision.current;
    if(!next.some(p=>p.label===1)){setMask(null);setPhase("ready");setStatus("사진에서 남길 대상을 클릭하세요.");return;}
    setPhase("selecting");setStatus("선택 영역 계산 중");
    worker.current?.postMessage({type:"segment",id:current.current,revision:rev,points:next});
  }
  function clickImage(e:ReactPointerEvent<HTMLDivElement>){
    if(!loaded||phase!=="ready"||applying||points.length>=30)return;
    e.preventDefault();const r=e.currentTarget.getBoundingClientRect(),clamp=(x:number)=>Math.max(0,Math.min(1,x));
    submitPoints([...points,{x:clamp((e.clientX-r.left)/r.width),y:clamp((e.clientY-r.top)/r.height),label:e.button===2?0:mode}]);
  }
  function pick(file?:File){
    if(!file)return;
    if(fileUrl.current)URL.revokeObjectURL(fileUrl.current);const url=URL.createObjectURL(file);fileUrl.current=url;void loadPhoto(url,file.name);
  }
  const canApply=!!mask&&phase==="ready"&&!applying;
  async function makeFile(){const src=original.current;if(!src||!mask)throw Error("먼저 피사체를 선택해 주세요.");
    const result=composePhoto(src,mask,mask.candidates[candidate],trim);
    const blob=await imageBlob(result);return new File([blob],src.name.replace(/\.[^.]+$/,"")+"-누끼.png",{type:"image/png"});}
  async function apply(){if(!canApply)return;setApplying(true);setDetail("");try{await onApply(await makeFile());}catch(error){if(live.current){setDetail(error instanceof Error?error.message:"레이어를 추가하지 못했습니다.");setApplying(false);}}}
  async function download(){if(!canApply)return;try{const f=await makeFile(),url=URL.createObjectURL(f);const a=document.createElement("a");a.href=url;a.download=f.name;a.click();window.setTimeout(()=>URL.revokeObjectURL(url),2000);}catch(error){setDetail(error instanceof Error?error.message:"저장하지 못했습니다.");}}
  const waiting=phase==="loading"||phase==="selecting";
  return <div className="cutout-studio" role="dialog" aria-modal="true" aria-label="이미지 누끼 작업실">
    <header className="cutout-header">
      <button className="button secondary cutout-back" onClick={onClose} disabled={applying}><ArrowLeft size={17}/> 편집기로 돌아가기</button>
      <div className="cutout-heading"><Scissors size={20}/><h1>이미지 누끼 작업실</h1></div>
      <button className="button primary" onClick={apply} disabled={!canApply}><Check size={17}/>{applying?"추가 중…":slideNumber+"번 슬라이드에 추가"}</button>
    </header>
    <div className="cutout-body">
      <main className="cutout-workspace">
        <div className="cutout-viewbar">
          <div className="segmented">{([["mask","선택 영역"],["cutout","누끼 미리보기"],["original","원본"]] as const).map(([v,label])=><button key={v} type="button" className={preview===v?"selected":""} disabled={v==="cutout"&&!mask} onClick={()=>setPreview(v)}>{label}</button>)}</div>
          <button className="button secondary" disabled={applying} onClick={()=>fileInput.current?.click()}><ImagePlus size={16}/> 사진 바꾸기</button>
        </div>
        <div className="cutout-stage" onDragOver={e=>{e.preventDefault();}} onDrop={e=>{e.preventDefault();if(!applying)pick(e.dataTransfer.files[0]);}}>
          {!loaded?<button className="cutout-upload" onClick={()=>fileInput.current?.click()} disabled={applying}><Upload size={32}/><strong>사진 선택</strong><span>이미지를 끌어 놓거나 눌러 불러오기</span></button>:
            <div className="cutout-image-area">
              <div className={"cutout-image "+(preview==="cutout"?"checkerboard":"")} style={{aspectRatio:loaded.width+"/"+loaded.height,
                width:"min(100%, calc(var(--cutout-image-height, 60vh) * "+(loaded.width/loaded.height)+"))"}}
                onPointerDown={preview==="cutout"?undefined:clickImage} onContextMenu={e=>e.preventDefault()} aria-label="피사체 선택 이미지">
                <img src={loaded.image.src} alt="누끼 원본" style={{visibility:preview==="cutout"?"hidden":"visible"}} draggable={false}/>
                {preview==="mask"&&mask&&<canvas ref={maskView} className="cutout-mask"/>}
                {preview==="cutout"&&mask&&<canvas ref={resultView} className="cutout-result"/>}
                {preview!=="cutout"&&points.map((p,i)=><span key={i} className={"cutout-point "+(p.label?"positive":"negative")} style={{left:p.x*100+"%",top:p.y*100+"%"}}>{p.label?"+":"−"}</span>)}
              </div>
            </div>}
          {waiting&&<div className="cutout-stage-status" role="status"><LoaderCircle className="spin" size={20}/>{status}</div>}
        </div>
        <footer className="cutout-footer"><span>{loaded?loaded.name+" · "+loaded.width+" × "+loaded.height:"PNG, JPG 또는 WebP"}</span><span>원본 사진은 변경되지 않음</span></footer>
      </main>
      <aside className="cutout-inspector">
        <div className="cutout-inspector-title"><h2>피사체 선택</h2><p>남길 부분은 +, 지울 부분은 −로 클릭하세요.</p></div>
        <div className="cutout-tools">
          <button className={"cutout-tool "+(mode===1?"active":"")} aria-pressed={mode===1} onClick={()=>{setMode(1);setPreview("mask");}}><span className="cutout-tool-mark positive"><Plus size={20}/></span><span><strong>포함</strong><small>남길 대상 클릭</small></span></button>
          <button className={"cutout-tool "+(mode===0?"active":"")} aria-pressed={mode===0} onClick={()=>{setMode(0);setPreview("mask");}}><span className="cutout-tool-mark negative"><Minus size={20}/></span><span><strong>제외</strong><small>배경·불필요한 부분 클릭</small></span></button>
          <div className="cutout-action-row"><button className="button secondary" disabled={!points.length||waiting||phase==="error"} onClick={()=>submitPoints(points.slice(0,-1))}><Undo2 size={16}/> 마지막 취소</button><button className="button secondary" disabled={!points.length||waiting||phase==="error"} onClick={()=>submitPoints([])}><RotateCcw size={16}/> 초기화</button></div>
        </div>
        <div className="cutout-inspector-section"><h3>선택 결과</h3>
          {mask?<><div className="cutout-candidates">{mask.candidates.map((c,i)=><button key={i} type="button" className={candidate===i?"selected":""} aria-pressed={candidate===i} disabled={waiting} onClick={()=>setCandidate(i)}>영역 {i+1}<small>{Math.round(c.score*100)}%</small></button>)}</div><p className="cutout-help">여러 영역 후보 중 피사체 전체에 가장 잘 맞는 결과를 선택하세요. 점수는 모델의 추정값입니다.</p></>:<p className="cutout-help">피사체를 선택하면 최대 3가지 마스크 후보를 비교할 수 있어요.</p>}
          <label className="cutout-checkbox"><input type="checkbox" checked={trim} onChange={e=>setTrim(e.target.checked)}/> 투명 여백 자르고 추가</label>
        </div>
        <div className="cutout-inspector-section cutout-model-status"><h3>처리 상태</h3><p role="status">{waiting&&<LoaderCircle size={15} className="spin"/>}{status}</p>{detail&&<small className={phase==="error"?"cutout-error":""}>{detail}</small>}
          {phase==="error"&&<button className="button secondary full" onClick={()=>{const src=original.current;releaseWorker();if(src)void loadPhoto(src.image.src,src.name);else fileInput.current?.click();}}>다시 시도</button>}
          {phase==="loading"&&<button className="button secondary full" onClick={()=>{current.current++;releaseWorker();setPhase("empty");setLoaded(null);setStatus("처리를 취소했습니다.");setDetail("");}}>처리 취소</button>}
          <p className="cutout-help">SlimSAM · 브라우저에서 처리 · 최초 모델 다운로드에 시간이 걸릴 수 있습니다.</p>
        </div>
        <div className="cutout-bottom"><button className="button secondary full" onClick={download} disabled={!canApply}><Download size={17}/> 투명 PNG 저장</button><button className="button primary full" onClick={apply} disabled={!canApply}><Check size={17}/> 슬라이드에 새 레이어 추가</button></div>
      </aside>
    </div>
    <input type="file" ref={fileInput} accept="image/png,image/jpeg,image/webp,image/avif,image/gif" hidden onChange={e=>{pick(e.target.files?.[0]);e.target.value="";}}/>
  </div>;
}
