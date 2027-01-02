import {useEffect,useLayoutEffect,useMemo,useRef,useState} from "react";
import {ArrowUp,ArrowDown,Check,Eye,EyeOff,RotateCcw,Plus,Trash2,WandSparkles,ZoomIn,ZoomOut,LoaderCircle} from "lucide-react";
import NumberScrub from "./NumberScrub";
import ColorField from "./ColorField";
import {activeEffects,effectControls,effectPresets,MAX_EFFECTS,newEffect,normalizeEffects,presetFor,renderEffectPixels,type EffectKind,type EffectStep} from "../lib/imageEffects";
import {uid} from "../types/schema";
import "./EffectStudio.css";

export type EffectSource={url:string;name:string;steps:EffectStep[]};
export type EffectCommit={steps:EffectStep[];file?:File};
type Bounds={x:number;y:number;width:number;height:number};
export type EffectComposite={active:"subject"|"background";other:EffectSource;bounds:Bounds;defaultCombined:boolean;onViewChange:(combined:boolean)=>void};
type Props={composite?:EffectComposite;source:EffectSource;onApply:(steps:EffectStep[],file?:File)=>Promise<void>;onStepsChange:(steps:EffectStep[])=>void;onApplying:(value:boolean)=>void;applyDescription:string};
type Raster={width:number;height:number;rgba:Uint8ClampedArray};
const makeCanvas=(w:number,h:number)=>{const c=document.createElement("canvas");c.width=w;c.height=h;return c;};
function raster(image:HTMLImageElement,maxSide:number):Raster{
  const scale=Math.min(1,maxSide/Math.max(image.naturalWidth,image.naturalHeight)),width=Math.max(1,Math.round(image.naturalWidth*scale)),height=Math.max(1,Math.round(image.naturalHeight*scale));
  const c=makeCanvas(width,height),ctx=c.getContext("2d")!;ctx.drawImage(image,0,0,width,height);return {width,height,rgba:ctx.getImageData(0,0,width,height).data};
}
function paint(c:HTMLCanvasElement,r:Raster){
  c.width=r.width;c.height=r.height;const ctx=c.getContext("2d")!,pixels=ctx.createImageData(r.width,r.height);pixels.data.set(r.rgba);ctx.putImageData(pixels,0,0);
}
function renderWorker(source:Raster,steps:EffectStep[],worker:Worker):Promise<Raster>{
  return new Promise((resolve,reject)=>{worker.onmessage=e=>{if(e.data.error)reject(Error(e.data.error));else resolve({...source,rgba:e.data.rgba});};worker.onerror=e=>reject(Error(e.message||"효과 처리에 실패했습니다."));const rgba=new Uint8ClampedArray(source.rgba);worker.postMessage({width:source.width,height:source.height,rgba,steps},[rgba.buffer]);});
}
function png(c:HTMLCanvasElement){return new Promise<Blob>((resolve,reject)=>c.toBlob(b=>b?resolve(b):reject(Error("사진 PNG를 만들지 못했습니다.")),"image/png"));}
/** Render a second output plate from a shared edit session, preserving alpha and original. */
export async function renderFileEffects(file:File,steps:EffectStep[]):Promise<EffectCommit|undefined>{
  const normalized=normalizeEffects(steps);if(!normalized.length)return undefined;
  if(!activeEffects(normalized).length)return {steps:normalized};
  const url=URL.createObjectURL(file);let worker:Worker|undefined;
  try{
    const image=new Image();image.src=url;await image.decode();const original=raster(image,4096);
    worker=new Worker(new URL("../lib/imageEffects.worker.ts",import.meta.url),{type:"module"});
    const output=await renderWorker(original,normalized,worker),c=makeCanvas(output.width,output.height);paint(c,output);
    return {steps:normalized,file:new File([await png(c)],file.name.replace(/\.[^.]+$/,"")+"-효과.png",{type:"image/png"})};
  }finally{worker?.terminate();URL.revokeObjectURL(url);}
}
function thumbnails(image:HTMLImageElement):Record<string,string>{
  const w=240,h=144,c=makeCanvas(w,h),ctx=c.getContext("2d")!,ratio=Math.max(w/image.naturalWidth,h/image.naturalHeight),dw=image.naturalWidth*ratio,dh=image.naturalHeight*ratio;
  ctx.drawImage(image,(w-dw)/2,(h-dh)/2,dw,dh);const raw=ctx.getImageData(0,0,w,h).data,output:Record<string,string>={};
  for(const p of effectPresets){const pixels=renderEffectPixels(raw,w,h,[newEffect(p.id,p.id)],500);const out=makeCanvas(w,h);paint(out,{width:w,height:h,rgba:pixels});output[p.id]=out.toDataURL("image/png");}
  return output;
}
export default function EffectStudio({source,onApply,onStepsChange,onApplying,applyDescription,composite}:Props){
  const initial=useMemo(()=>normalizeEffects(source.steps),[source.steps]);
  const [steps,setSteps]=useState<EffectStep[]>(initial),[activeId,setActiveId]=useState(initial.at(-1)?.id??""),[family,setFamily]=useState<"all"|"print"|"color"|"digital">("all");
  const [image,setImage]=useState<HTMLImageElement|null>(null),[base,setBase]=useState<Raster|null>(null),[result,setResult]=useState<Raster|null>(null),[thumbs,setThumbs]=useState<Record<string,string>>({});
  const [status,setStatus]=useState("사진을 불러오는 중"),[error,setError]=useState(""),[processing,setProcessing]=useState(false),[applying,setApplying]=useState(false);
  const [renderedRevision,setRenderedRevision]=useState("");
  const revision=JSON.stringify(steps),pending=processing||!!base&&renderedRevision!==revision&&!error;
  type View="effect"|"original"|"compare"|"composite";
  const [view,setView]=useState<View>(composite?.defaultCombined?"composite":"effect"),[zoom,setZoom]=useState(100),[stageSize,setStageSize]=useState({w:600,h:400});
  const stage=useRef<HTMLDivElement>(null),preview=useRef<HTMLCanvasElement>(null),compositePreview=useRef<HTMLCanvasElement>(null),fullWorker=useRef<Worker|null>(null),alive=useRef(true);
  // Preview the other plate once per source/recipe. The active plate already
  // has its own live worker, so editing sliders never renders both plates again.
  const [otherPlate,setOtherPlate]=useState<{raster:Raster;naturalWidth:number;naturalHeight:number}|null>(null),[otherError,setOtherError]=useState("");
  const combined=view==="composite"&&!!composite;
  const otherUrl=composite?.other.url,otherRevision=JSON.stringify(composite?.other.steps??[]);
  useEffect(()=>{
    if(!otherUrl)return;
    let canceled=false,worker:Worker|undefined;
    setOtherPlate(null);setOtherError("");
    const other=new Image();other.crossOrigin="anonymous";other.src=otherUrl;
    (async()=>{try{
      await other.decode();if(canceled)return;
      let r=raster(other,1300);const recipe=normalizeEffects(JSON.parse(otherRevision));
      if(activeEffects(recipe).length){
        worker=new Worker(new URL("../lib/imageEffects.worker.ts",import.meta.url),{type:"module"});
        r=await renderWorker(r,recipe,worker);
      }
      if(!canceled)setOtherPlate({raster:r,naturalWidth:other.naturalWidth,naturalHeight:other.naturalHeight});
    }catch(e){if(!canceled)setOtherError(e instanceof Error?e.message:"다른 레이어를 불러오지 못했습니다.");}finally{worker?.terminate();}})();
    return()=>{canceled=true;worker?.terminate();};
  },[otherUrl,otherRevision]);
  const combinedPending=combined&&!otherPlate&&!otherError;
  const active=steps.find(s=>s.id===activeId),controls=active?effectControls(active.kind):null;
  const enabled=activeEffects(steps).length;
  useLayoutEffect(()=>{onStepsChange(steps);},[steps,onStepsChange]);
  useEffect(()=>{onApplying(applying);},[applying,onApplying]);
  useEffect(()=>{
    alive.current=true;const img=new Image();img.crossOrigin="anonymous";img.src=source.url;
    img.decode().then(()=>{if(!alive.current)return;setImage(img);const b=raster(img,1300);setBase(b);setResult(b);setStatus("효과를 선택하세요");try{setThumbs(thumbnails(img));}catch{}}).catch(()=>{if(alive.current){setError("사진을 읽지 못했습니다. 원본을 다시 불러와 주세요.");setStatus("사진 읽기 실패");}});
    return()=>{alive.current=false;fullWorker.current?.terminate();fullWorker.current=null;};
  },[source.url]);
  useEffect(()=>{const el=stage.current;if(!el)return;const measure=()=>{const css=getComputedStyle(el);setStageSize({w:Math.max(1,el.clientWidth-parseFloat(css.paddingLeft)-parseFloat(css.paddingRight)),h:Math.max(1,el.clientHeight-parseFloat(css.paddingTop)-parseFloat(css.paddingBottom))});};measure();const ro=new ResizeObserver(measure);ro.observe(el);return()=>ro.disconnect();},[]);
  useEffect(()=>{
    if(!base)return;
    if(!activeEffects(steps).length){setResult(base);setRenderedRevision(revision);setProcessing(false);setError("");setStatus("원본");return;}
    let canceled=false,worker:Worker|undefined;setProcessing(true);setError("");setStatus("미리보기 처리 중");
    const timer=window.setTimeout(async()=>{try{
      worker=new Worker(new URL("../lib/imageEffects.worker.ts",import.meta.url),{type:"module"});
      const next=await renderWorker(base,steps,worker);if(canceled)return;setResult(next);setRenderedRevision(revision);setStatus("미리보기 완료");setProcessing(false);
    }catch(e){if(!canceled){setProcessing(false);setError(e instanceof Error?e.message:"효과 처리 실패");setStatus("처리 실패");}}finally{worker?.terminate();}},70);
    return()=>{canceled=true;clearTimeout(timer);worker?.terminate();};
  },[base,steps,revision]);
  useLayoutEffect(()=>{if(result&&preview.current)paint(preview.current,result);},[result,view]);
  // The subject PNG may be tightly trimmed. Its bounds are expressed in
  // the full restored background's original pixel coordinates.
  useLayoutEffect(()=>{
    const canvas=compositePreview.current;
    if(!combined||!composite||!canvas||!result||!otherPlate||!image)return;
    const activeIsSubject=composite.active==="subject";
    const bg=activeIsSubject?otherPlate.raster:result,fg=activeIsSubject?result:otherPlate.raster;
    const originalW=activeIsSubject?otherPlate.naturalWidth:image.naturalWidth,originalH=activeIsSubject?otherPlate.naturalHeight:image.naturalHeight;
    const b=composite.bounds,plate=makeCanvas(fg.width,fg.height);paint(plate,fg);paint(canvas,bg);
    canvas.getContext("2d")!.drawImage(plate,b.x*bg.width/originalW,b.y*bg.height/originalH,b.width*bg.width/originalW,b.height*bg.height/originalH);
  },[combined,composite,result,otherPlate,image]);
  function selectView(next:View){setView(next);setZoom(100);if(composite)composite.onViewChange(next==="composite");}
  function append(kind:EffectKind){if(steps.length>=MAX_EFFECTS)return;const step=newEffect(kind,uid());setSteps(s=>[...s,step]);setActiveId(step.id);if(!combined){setView("effect");composite?.onViewChange(false);}}
  function change(patch:Partial<EffectStep>){setSteps(s=>s.map(v=>v.id===activeId?{...v,...patch}:v));}
  function remove(id:string){setSteps(s=>{const next=s.filter(v=>v.id!==id);if(activeId===id)setActiveId(next.at(-1)?.id??"");return next;});}
  function move(id:string,direction:number){setSteps(s=>{const i=s.findIndex(v=>v.id===id),j=i+direction;if(i<0||j<0||j>=s.length)return s;const next=[...s];[next[i],next[j]]=[next[j],next[i]];return next;});}
  async function apply(){
    if(!image||applying||pending||error)return;
    setApplying(true);setStatus("원본 해상도로 렌더링 중");setError("");
    let worker:Worker|undefined;
    try{
      const normalized=normalizeEffects(steps);
      if(!activeEffects(normalized).length){await onApply(normalized);return;}
      const original=raster(image,4096);worker=new Worker(new URL("../lib/imageEffects.worker.ts",import.meta.url),{type:"module"});fullWorker.current=worker;
      const output=await renderWorker(original,normalized,worker);if(!alive.current)return;
      const c=makeCanvas(output.width,output.height);paint(c,output);
      const file=new File([await png(c)],source.name.replace(/\.[^.]+$/,"")+"-효과.png",{type:"image/png"});
      await onApply(normalized,file);
    }catch(e){if(alive.current){setError(e instanceof Error?e.message:"효과를 적용하지 못했습니다.");setApplying(false);setStatus("적용 실패");}}
    finally{worker?.terminate();fullWorker.current=null;}
  }
  const displayRaster=combined&&composite?.active==="subject"?otherPlate?.raster:base;
  const ratio=displayRaster?displayRaster.width/displayRaster.height:1,fit=Math.max(1,Math.min(stageSize.w/(view==="compare"?2:1)-(view==="compare"?10:0),stageSize.h*ratio,displayRaster?.width??1)),width=fit*zoom/100,height=width/ratio;
  const showCombined=combined&&!!otherPlate&&!!result&&!!image,combinedReady=showCombined&&!pending&&!error;
  const displayStatus=error?error:combined&&otherError?"합성 미리보기 오류":pending||combinedPending?"미리보기 처리 중":combinedReady?"합성 미리보기 완료":status;
  const slider=(label:string,value:number,min:number,max:number,onChange:(v:number)=>void,unit?:string)=><div className="fx-number"><span>{label}</span><NumberScrub label={label} value={value} min={min} max={max} onChange={onChange} unit={unit}/></div>;
  const tile=(original:boolean)=><div key={original?"original":"effect"} className="fx-tile" style={{width,height}}>{original?<img src={source.url} alt="원본 사진" draggable={false}/>:<canvas ref={preview} aria-label="효과 미리보기 이미지"/>}{view==="compare"&&<span className="fx-preview-label">{original?"원본":"효과 적용"}</span>}</div>;
  return <div className="effect-studio image-editor-pane">
    <div className="fx-body">
      <main className="fx-workspace">
        <div className="fx-viewbar">
          <div className="fx-segments" aria-label="효과 미리보기 모드">{(composite?[["composite","합성"],["effect","개별"],["original","원본"],["compare","나란히 비교"]]:[["effect","효과"],["original","원본"],["compare","나란히 비교"]]).map(([v,label])=><button key={v} aria-pressed={view===v} aria-label={v==="composite"?"합성 미리보기":v==="effect"&&composite?"개별 효과 미리보기":label} onClick={()=>selectView(v as View)}>{label}</button>)}</div>
          <div className="fx-zoom"><button title="효과 축소" aria-label="효과 축소" disabled={zoom<=100} onClick={()=>setZoom(v=>Math.max(100,v-50))}><ZoomOut size={16}/></button><button title="화면에 맞춤" onClick={()=>setZoom(100)}>{zoom}%</button><button title="효과 확대" aria-label="효과 확대" disabled={zoom>=400} onClick={()=>setZoom(v=>Math.min(400,v+50))}><ZoomIn size={16}/></button></div>
        </div>
        <div className="fx-stage" ref={stage}>
          {combined&&otherError?<div className="fx-loading fx-composite-error" role="alert"><span>합성 미리보기를 불러오지 못했습니다.</span><button className="button secondary" onClick={()=>selectView("effect")}>개별 미리보기</button></div>:combined&&!showCombined?<div className="fx-loading"><LoaderCircle size={24} className="spin"/>합성 미리보기 준비 중</div>:base?<div className="fx-preview-wrap" style={{minWidth:Math.max(stageSize.w,(view==="compare"?2:1)*width+(view==="compare"?16:0)),minHeight:Math.max(stageSize.h,height)}}>{combined?<div className="fx-tile" style={{width,height}}><canvas ref={compositePreview} aria-label="인물과 배경 합성 미리보기"/></div>:<>{view!=="effect"&&tile(true)}{view!=="original"&&tile(false)}</>}</div>:<div className="fx-loading"><LoaderCircle size={24} className="spin"/>{pending&&!applying?"미리보기 처리 중":status}</div>}
          {(pending||combinedPending||applying)&&<div className="fx-processing" role="status"><LoaderCircle size={14} className="spin"/>{applying?status:"미리보기 처리 중"}</div>}
        </div>
        <footer className="fx-footer"><span>{combined?"인물 + 복원 배경":source.name}{displayRaster?" · "+(combined?(composite?.active==="subject"?otherPlate?.naturalWidth:image?.naturalWidth):image?.naturalWidth)+" × "+(combined?(composite?.active==="subject"?otherPlate?.naturalHeight:image?.naturalHeight):image?.naturalHeight)+" px":""}</span><span>{displayStatus} · 원본 보존</span></footer>
      </main>
      <aside className="fx-inspector" aria-label="효과 속성" inert={applying}>
        <div className="fx-section fx-stack">
          <div className="fx-section-head"><h2>적용 효과 <span>{steps.length}/{MAX_EFFECTS}</span></h2><button title="효과 모두 제거" aria-label="효과 모두 제거" disabled={!steps.length||applying} onClick={()=>{setSteps([]);setActiveId("");}}><RotateCcw size={15}/></button></div>
          {!steps.length?<p className="fx-muted">아래에서 적용할 효과를 선택하세요.</p>:steps.map((s,i)=><div key={s.id} className={"fx-stack-row"+(s.id===activeId?" is-active":"")+(s.enabled?"":" is-off")}>
            <button className="fx-stack-name" aria-pressed={s.id===activeId} onClick={()=>setActiveId(s.id)}><span className="fx-order">{i+1}</span>{presetFor(s.kind).label}</button>
            <button title={s.enabled?"효과 끄기":"효과 켜기"} aria-label={(s.enabled?"효과 끄기 · ":"효과 켜기 · ")+presetFor(s.kind).label} aria-pressed={s.enabled} disabled={applying} onClick={()=>setSteps(v=>v.map(x=>x.id===s.id?{...x,enabled:!x.enabled}:x))}>{s.enabled?<Eye size={14}/>:<EyeOff size={14}/>}</button>
            <button title="순서 위로" aria-label={presetFor(s.kind).label+" 순서 위로"} disabled={i===0||applying} onClick={()=>move(s.id,-1)}><ArrowUp size={13}/></button>
            <button title="순서 아래로" aria-label={presetFor(s.kind).label+" 순서 아래로"} disabled={i===steps.length-1||applying} onClick={()=>move(s.id,1)}><ArrowDown size={13}/></button>
            <button title="효과 삭제" aria-label={presetFor(s.kind).label+" 삭제"} disabled={applying} onClick={()=>remove(s.id)}><Trash2 size={14}/></button>
          </div>)}
        </div>
        {active&&controls&&<div className="fx-section fx-settings" aria-label="선택 효과 설정">
          <div className="fx-section-head"><h3>{presetFor(active.kind).label}</h3><button title="선택 효과 설정 초기화" aria-label="선택 효과 설정 초기화" disabled={applying} onClick={()=>{const next=newEffect(active.kind,active.id);change({...next,enabled:active.enabled});}}><RotateCcw size={14}/></button></div>
          <label className="fx-kind"><span>종류</span><select aria-label="효과 종류" value={active.kind} disabled={applying} onChange={e=>change({...newEffect(e.target.value as EffectKind,active.id),enabled:active.enabled})}>{effectPresets.map(p=><option key={p.id} value={p.id}>{p.label}</option>)}</select></label>
          {slider("효과 강도",active.amount,0,100,v=>change({amount:v}),"%")}
          {controls.size&&slider(active.kind==="threshold"?"임계값":active.kind==="poster"?"색상 단계":active.kind==="rgb"?"색 분리 거리":active.kind==="grain"?"입자 크기":"패턴 크기",active.size,active.kind==="poster"?2:1,active.kind==="poster"?16:100,v=>change({size:v}),active.kind==="threshold"?"%":active.kind==="poster"?undefined:"px")}
          {controls.angle&&slider("패턴 각도",active.angle,-180,180,v=>change({angle:v}),"°")}
          {active.kind==="adjust"&&slider("노출",active.exposure??20,-100,100,v=>change({exposure:v}))}
          {active.kind==="adjust"&&slider("채도",active.saturation??0,-100,100,v=>change({saturation:v}))}
          {controls.contrast&&slider("대비",active.contrast,-80,80,v=>change({contrast:v}))}
          {controls.colors&&<div className="fx-colors"><ColorField label="잉크" ariaLabel="효과 잉크 색상" value={active.ink} opaque onChange={v=>change({ink:v.slice(0,7)})}/><ColorField label="종이" ariaLabel="효과 종이 색상" value={active.paper} opaque onChange={v=>change({paper:v.slice(0,7)})}/></div>}
        </div>}
        <div className="fx-section fx-library">
          <div className="fx-section-head"><h3>효과 추가</h3><span className="fx-muted">{steps.length>=MAX_EFFECTS?"최대 5개":""}</span></div>
          <div className="fx-filters">{([["all","전체"],["print","인쇄"],["color","색감"],["digital","디지털"]] as const).map(([v,label])=><button key={v} aria-pressed={family===v} onClick={()=>setFamily(v)}>{label}</button>)}</div>
          <div className="fx-preset-grid">{effectPresets.filter(p=>family==="all"||family===p.family).map(p=><button className="fx-preset" key={p.id} disabled={!image||steps.length>=MAX_EFFECTS||applying} onClick={()=>append(p.id)} aria-label={p.label+" 추가"}><div className="fx-swatch">{thumbs[p.id]?<img src={thumbs[p.id]} alt="" draggable={false}/>:<WandSparkles size={18}/>}<span><Plus size={13}/></span></div><strong>{p.label}</strong></button>)}</div>
        </div>
        <div className="fx-inspector-footer">{error&&<p className="fx-error" role="alert">{error}</p>}<span>{applyDescription} · {enabled}개 효과 활성</span><button className="button primary full" disabled={!image||applying||pending||combinedPending||!!error} onClick={apply}><Check size={16}/> {applying?"적용 중…":"편집기에 적용"}</button></div>
      </aside>
    </div>
  </div>;
}
