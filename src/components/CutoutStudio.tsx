import { useEffect, useImperativeHandle, useMemo, useRef, useState, type Ref, type PointerEvent as ReactPointerEvent } from "react";
import { Brush, Check, Download, Eraser, Hand, LoaderCircle, Maximize2, Minus, Plus, RotateCcw, Upload, Undo2, ZoomIn, ZoomOut } from "lucide-react";
import "./CutoutStudio.css";
import NumberScrub from "./NumberScrub";
import { prepareInpaint, composeInpaint } from "../lib/inpaint";
import { cropBounds, paintMaskSegment, refineMask, type MaskPoint, type MaskStroke } from "../lib/cutoutMask";

type Prompt={x:number;y:number;label:0|1};
type Candidate={score:number;alpha:Uint8Array;portrait?:boolean};
type MaskResult={width:number;height:number;candidates:Candidate[]};
export type CutoutSource={url:string;name:string};
type Effect="original"|"mono"|"halftone";
export type CutoutPair={foreground:File;background:File;original:File;bounds:{x:number;y:number;width:number;height:number};subjectBounds:{x:number;y:number;width:number;height:number};replace:boolean};
export type CutoutAvailability={subject:boolean;background:boolean;version:number};
export type CutoutOutputs={subject:File;mode:"replace"|"new";pair?:CutoutPair};
export type CutoutHandle={outputs:()=>Promise<CutoutOutputs>};
type Props={ref?:Ref<CutoutHandle>;tab:"cutout"|"background"|"effects";canTrimPair?:boolean;onApplyPair:(pair:CutoutPair)=>Promise<void>;source:CutoutSource;canReplace?:boolean;onPick:(file?:File)=>void;onChooseFile:()=>void;onTab:(tab:"cutout"|"background"|"effects")=>void;onEffect:(scope:"subject"|"background")=>void;onAvailability:(value:CutoutAvailability)=>void;onApplying:(value:boolean)=>void;onApply:(file:File,mode:"replace"|"new")=>Promise<void>};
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
function resizeAlpha(alpha:Uint8Array,w:number,h:number,dw:number,dh:number){
  if(w===dw&&h===dh)return alpha;
  const c=canvas(dw,dh),ctx=c.getContext("2d")!;
  ctx.drawImage(alphaCanvas({width:w,height:h,candidates:[]},{score:0,alpha}),0,0,dw,dh);
  const rgba=ctx.getImageData(0,0,dw,dh).data,result=new Uint8Array(dw*dh);
  for(let i=0;i<result.length;i++)result[i]=rgba[i*4+3];
  return result;
}
function coverage(alpha:Uint8Array){let area=0;for(const v of alpha)area+=v/255;return Math.round(area/alpha.length*1000)/10;}
function composePhoto(source:Loaded,mask:MaskResult,candidate:Candidate,trim:boolean,feather=0,effect:Effect="original"){
  const bounds=cropBounds(candidate.alpha,mask.width,mask.height,source.width,source.height,trim,feather);
  if(!bounds)throw Error("선택 영역이 비어 있습니다. 포함 또는 복원으로 피사체를 선택하세요.");
  const c=canvas(bounds.width,bounds.height),ctx=c.getContext("2d")!;
  if(effect!=="original")ctx.filter="grayscale(1)";
  ctx.drawImage(source.image,-bounds.x,-bounds.y,source.width,source.height);ctx.filter="none";
  let alpha=alphaCanvas(mask,candidate);
  if(feather){const blurred=canvas(mask.width,mask.height),b=blurred.getContext("2d")!;b.filter="blur("+feather+"px)";b.drawImage(alpha,0,0);alpha=blurred;}
  ctx.globalCompositeOperation="destination-in";ctx.imageSmoothingEnabled=true;
  ctx.drawImage(alpha,-bounds.x,-bounds.y,source.width,source.height);ctx.globalCompositeOperation="source-over";
  if(effect==="halftone"){const pixels=ctx.getImageData(0,0,c.width,c.height),bayer=[0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5];const step=Math.max(1,Math.round(Math.max(source.width,source.height)/1100));for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++){const k=(y*c.width+x)*4;if(!pixels.data[k+3])continue;const lum=pixels.data[k];const v=lum>(bayer[(Math.floor(y/step)%4)*4+Math.floor(x/step)%4]+.5)*16?247:18;pixels.data[k]=pixels.data[k+1]=pixels.data[k+2]=v;}ctx.putImageData(pixels,0,0);}
  return c;
}
function candidateThumbnail(source:Loaded,mask:MaskResult,candidate:Candidate){
  const bounds=cropBounds(candidate.alpha,mask.width,mask.height,source.width,source.height,true);
  if(!bounds)return canvas(1,1).toDataURL("image/png");
  const ratio=Math.min(1,96/Math.max(bounds.width,bounds.height)),c=canvas(Math.max(1,Math.round(bounds.width*ratio)),Math.max(1,Math.round(bounds.height*ratio))),ctx=c.getContext("2d")!;
  ctx.drawImage(source.image,-bounds.x*ratio,-bounds.y*ratio,source.width*ratio,source.height*ratio);
  ctx.globalCompositeOperation="destination-in";ctx.drawImage(alphaCanvas(mask,candidate),-bounds.x*ratio,-bounds.y*ratio,source.width*ratio,source.height*ratio);
  return c.toDataURL("image/png");
}
export default function CutoutStudio({ref,source,canReplace=false,onApply,canTrimPair=false,onApplyPair,tab,onPick,onChooseFile,onTab,onEffect,onAvailability,onApplying}:Props){
  const worker=useRef<Worker|null>(null), current=useRef(0),revision=useRef(0),original=useRef<Loaded|null>(null),live=useRef(true),outputVersion=useRef(0);
  const [loaded,setLoaded]=useState<Loaded|null>(null),[phase,setPhase]=useState<Phase>("empty"),[status,setStatus]=useState("사진을 선택하세요."),[detail,setDetail]=useState("");
  const [points,setPoints]=useState<Prompt[]>([]),[mode,setMode]=useState<0|1>(1),[mask,setMask]=useState<MaskResult|null>(null),[candidate,setCandidate]=useState(0),[preview,setPreview]=useState<"mask"|"cutout"|"original"|"background">("mask"),[applying,setApplying]=useState(false),[trim,setTrim]=useState(!canReplace);
  const [applyMode,setApplyMode]=useState<"replace"|"new">(canReplace?"replace":"new");
  const [background,setBackground]=useState<HTMLCanvasElement|null>(null),[inpaintStatus,setInpaintStatus]=useState(""),[restoring,setRestoring]=useState(false),[repairPadding,setRepairPadding]=useState(6);
  const portraitWorker=useRef<Worker|null>(null),portraitCache=useRef<{alpha:Uint8Array;width:number;height:number}|null>(null);
  const [portraitBusy,setPortraitBusy]=useState(false),[repairStrokes,setRepairStrokes]=useState<MaskStroke[]>([]),[repairBrushSize,setRepairBrushSize]=useState(80),[matteBg,setMatteBg]=useState<"grid"|"white"|"black">("grid"),[inspectLarge,setInspectLarge]=useState(false);
  const inpaintWorker=useRef<Worker|null>(null),backgroundView=useRef<HTMLCanvasElement>(null);
  const maskView=useRef<HTMLCanvasElement>(null),resultView=useRef<HTMLCanvasElement>(null),stageRef=useRef<HTMLDivElement>(null);
  const [pan,setPan]=useState(false),[zoom,setZoom]=useState(100),[available,setAvailable]=useState({w:1,h:1}),[brush,setBrush]=useState<"erase"|"restore"|null>(null),[brushSize,setBrushSize]=useState(36),[feather,setFeather]=useState(0),[strokes,setStrokes]=useState<MaskStroke[]>([]),[cursor,setCursor]=useState<MaskPoint|null>(null);
  const panDrag=useRef<{id:number;x:number;y:number;left:number;top:number}|null>(null);
  const painting=useRef<{id:number;stroke:MaskStroke;alpha:Uint8Array;scope:"subject"|"background"}|null>(null),paintFrame=useRef<number|null>(null);
  const choice=useMemo(()=>{const base=mask?.candidates[candidate];return mask&&base?{...base,alpha:refineMask(base.alpha,mask.width,mask.height,strokes)}:null;},[mask,candidate,strokes]);
  const repairAlpha=useMemo(()=>mask&&choice?refineMask(choice.alpha,mask.width,mask.height,repairStrokes):null,[mask,choice,repairStrokes]);
  const bounds=useMemo(()=>loaded&&mask&&choice?cropBounds(choice.alpha,mask.width,mask.height,loaded.width,loaded.height,trim,feather):null,[loaded,mask,choice,trim,feather]);
  const stopInpaint=()=>{inpaintWorker.current?.terminate();inpaintWorker.current=null;};
  useEffect(()=>{stopInpaint();setBackground(null);setRestoring(false);setInpaintStatus("");setPreview(p=>p==="background"?"mask":p);return stopInpaint;},[loaded,repairAlpha,repairPadding]);
  useEffect(()=>{if(background&&backgroundView.current){const c=backgroundView.current;c.width=background.width;c.height=background.height;c.getContext("2d")!.drawImage(background,0,0);}},[background,preview]);
  const coverages=useMemo(()=>mask?.candidates.map(c=>coverage(c.alpha))??[],[mask]);
  const thumbnails=useMemo(()=>loaded&&mask?mask.candidates.map(c=>candidateThumbnail(loaded,mask,c)):[],[loaded,mask]);
  useEffect(()=>{const el=stageRef.current;if(!el)return;const measure=()=>{const css=getComputedStyle(el);setAvailable({w:Math.max(1,el.clientWidth-parseFloat(css.paddingLeft)-parseFloat(css.paddingRight)),h:Math.max(1,el.clientHeight-parseFloat(css.paddingTop)-parseFloat(css.paddingBottom))});};measure();const ro=new ResizeObserver(measure);ro.observe(el);return()=>ro.disconnect();},[]);
  useEffect(()=>()=>{if(paintFrame.current!==null)cancelAnimationFrame(paintFrame.current);},[]);
  useEffect(()=>{if(zoom===100&&stageRef.current){stageRef.current.scrollTop=0;stageRef.current.scrollLeft=0;}},[zoom]);
  const displaySize=loaded?(preview==="cutout"&&bounds?bounds:{width:loaded.width,height:loaded.height}):null;
  const fit=displaySize?Math.min(available.w/displaySize.width,available.h/displaySize.height):0;
  const displayW=displaySize?Math.max(1,displaySize.width*fit*zoom/100):0,displayH=displaySize?Math.max(1,displaySize.height*fit*zoom/100):0;
  function drawOverlay(a:Uint8Array){const overlay=maskView.current;if(!overlay||!mask)return;overlay.width=mask.width;overlay.height=mask.height;overlay.getContext("2d")!.drawImage(alphaCanvas(mask,{score:0,alpha:a},tab==="background"?[230,116,44]:[71,170,120]),0,0);}

  function releaseWorker(){worker.current?.terminate();worker.current=null;}
  function stopPortrait(){portraitWorker.current?.terminate();portraitWorker.current=null;}
  function portraitCandidate(w:number,h:number):Candidate|null{
    const cached=portraitCache.current;
    return cached?{score:0,portrait:true,alpha:resizeAlpha(cached.alpha,cached.width,cached.height,w,h)}:null;
  }
  function runPortrait(){
    if(!loaded||phase!=="ready"||applying||restoring)return;
    if(portraitCache.current&&mask){
      const k=mask.candidates.findIndex(c=>c.portrait);
      if(k>=0){setCandidate(k);setBrush(null);setPreview("cutout");return;}
    }
    stopPortrait();setPortraitBusy(true);setPhase("selecting");setStatus("정밀 인물 누끼 준비 중");setDetail("");setBrush(null);
    try{
      const ratio=Math.min(1024/Math.max(loaded.width,loaded.height),512/Math.min(loaded.width,loaded.height));
      const w=Math.max(32,Math.round(loaded.width*ratio/32)*32),h=Math.max(32,Math.round(loaded.height*ratio/32)*32);
      const c=canvas(w,h),ctx=c.getContext("2d")!;ctx.drawImage(loaded.image,0,0,w,h);
      const rgba=ctx.getImageData(0,0,w,h).data;
      const worker=new Worker(new URL("../lib/portrait.worker.ts",import.meta.url),{type:"module"});portraitWorker.current=worker;
      const fail=(message:string)=>{if(portraitWorker.current!==worker)return;stopPortrait();setPortraitBusy(false);setPhase("ready");setStatus("정밀 인물 누끼 실패 · 클릭 선택을 계속할 수 있습니다.");setDetail(message);};
      worker.onmessage=e=>{
        if(portraitWorker.current!==worker||!live.current)return;
        const d=e.data;
        if(d.type==="status")setStatus(d.message);
        else if(d.type==="error")fail(d.message);
        else if(d.type==="result"){
          try{
            portraitCache.current={alpha:d.alpha,width:d.width,height:d.height};
            const scale=Math.min(1,maxInferenceSide/Math.max(loaded.width,loaded.height));
            const dw=mask?.width??Math.max(1,Math.round(loaded.width*scale)),dh=mask?.height??Math.max(1,Math.round(loaded.height*scale));
            const candidates=(mask?.candidates??[]).filter(c=>!c.portrait),matte=portraitCandidate(dw,dh)!;
            if(!cropBounds(matte.alpha,dw,dh,dw,dh,true))throw Error("인물을 찾지 못했습니다.");
            setMask({width:dw,height:dh,candidates:[...candidates,matte]});setCandidate(candidates.length);setStrokes([]);setBrush(null);stopPortrait();setPortraitBusy(false);setPhase("ready");setStatus("정밀 인물 경계를 확인하세요.");setPreview("cutout");
          }catch(err){fail(err instanceof Error?err.message:String(err));}
        }
      };
      worker.onerror=e=>fail(e.message||"인물 모델 실행 오류");
      worker.postMessage({rgba,width:w,height:h},[rgba.buffer]);
    }catch(err){stopPortrait();setPortraitBusy(false);setPhase("ready");setStatus("정밀 인물 누끼 실패");setDetail(err instanceof Error?err.message:String(err));}
  }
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
      if(d.type==="result"&&d.revision===revision.current){const portrait=portraitCandidate(d.width,d.height);setMask({width:d.width,height:d.height,candidates:portrait?[...d.candidates,portrait]:d.candidates});setCandidate(0);setPhase("ready");setStatus("선택 영역을 확인하세요.");}
      if(d.type==="error"&&(d.revision===undefined||d.revision===revision.current)){
        setPhase("error");setStatus("누끼 모델을 실행하지 못했습니다.");setDetail(d.message);
      }
    };
    w.onerror=()=>{if(live.current){setPhase("error");setStatus("모델 연결에 실패했습니다.");setDetail("네트워크 상태를 확인하고 다시 시도하세요.");}};
    worker.current=w;return w;
  }
  async function loadPhoto(url:string,name:string){
    const id=++current.current;stopPortrait();portraitCache.current=null;setPortraitBusy(false);setRepairStrokes([]);revision.current++;setPhase("loading");setStatus("사진 불러오는 중");setDetail("");setPoints([]);setMask(null);setPreview("mask");setMode(1);setBrush(null);setStrokes([]);setFeather(0);setZoom(100);setPan(false);painting.current=null;setCursor(null);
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
  useEffect(()=>{live.current=true;if(source)void loadPhoto(source.url,source.name);return()=>{live.current=false;current.current++;stopPortrait();releaseWorker();};},[]);
  useEffect(()=>{
    if(!mask||!loaded||!choice)return;
    if(maskView.current)drawOverlay(tab==="background"&&repairAlpha?repairAlpha:choice.alpha);
    const result=resultView.current;
    if(result&&bounds){const cut=composePhoto(loaded,mask,choice,trim,feather,"original");result.width=cut.width;result.height=cut.height;result.getContext("2d")!.drawImage(cut,0,0);}
  },[mask,choice,repairAlpha,loaded,preview,trim,feather,bounds,tab]);
  function normalizedPoint(e:ReactPointerEvent<HTMLDivElement>){
    const r=e.currentTarget.getBoundingClientRect(),clamp=(x:number)=>Math.max(0,Math.min(1,x));return {x:clamp((e.clientX-r.left)/r.width),y:clamp((e.clientY-r.top)/r.height)};
  }
  function pointerDown(e:ReactPointerEvent<HTMLDivElement>){
    if(!loaded||applying||restoring||!e.isPrimary)return;
    if(pan&&stageRef.current&&e.button===0){e.preventDefault();panDrag.current={id:e.pointerId,x:e.clientX,y:e.clientY,left:stageRef.current.scrollLeft,top:stageRef.current.scrollTop};e.currentTarget.setPointerCapture(e.pointerId);return;}
    if(phase!=="ready")return;
    const p=normalizedPoint(e);
    if(brush&&mask&&choice&&preview==="mask"&&e.button===0){
      e.preventDefault();const stroke:MaskStroke={points:[p],radius:(tab==="background"?repairBrushSize:brushSize)/2/Math.max(mask.width,mask.height),restore:brush==="restore"};
      const scope=tab==="background"?"background":"subject",alpha=new Uint8Array(scope==="background"&&repairAlpha?repairAlpha:choice.alpha);paintMaskSegment(alpha,mask.width,mask.height,p,p,stroke.radius,stroke.restore);painting.current={id:e.pointerId,stroke,alpha,scope};e.currentTarget.setPointerCapture(e.pointerId);drawOverlay(alpha);return;
    }
    if(tab==="background"||brush||points.length>=30||preview==="cutout"||preview==="background"||(e.button!==0&&e.button!==2))return;
    e.preventDefault();submitPoints([...points,{...p,label:e.button===2?0:mode}]);
  }
  function pointerMove(e:ReactPointerEvent<HTMLDivElement>){
    const panning=panDrag.current;if(panning&&panning.id===e.pointerId&&stageRef.current){stageRef.current.scrollLeft=panning.left+panning.x-e.clientX;stageRef.current.scrollTop=panning.top+panning.y-e.clientY;return;}
    if(!brush||preview!=="mask")return;const p=normalizedPoint(e);setCursor(p);
    const active=painting.current;if(!active||active.id!==e.pointerId||!mask)return;
    const last=active.stroke.points.at(-1)!;active.stroke.points.push(p);paintMaskSegment(active.alpha,mask.width,mask.height,last,p,active.stroke.radius,active.stroke.restore);
    if(paintFrame.current===null)paintFrame.current=requestAnimationFrame(()=>{paintFrame.current=null;if(painting.current)drawOverlay(painting.current.alpha);});
  }
  function finishPaint(e:ReactPointerEvent<HTMLDivElement>){
    if(panDrag.current?.id===e.pointerId){panDrag.current=null;if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId);return;}
    const active=painting.current;if(!active||active.id!==e.pointerId)return;painting.current=null;if(active.scope==="background")setRepairStrokes(s=>[...s,active.stroke]);else setStrokes(s=>[...s,active.stroke]);if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId);
  }
  function submitPoints(next:Prompt[]){
    setPoints(next);setPreview("mask");
    const rev=++revision.current;
    if(!next.some(p=>p.label===1)){setMask(null);setBrush(null);setPhase("ready");setStatus("사진에서 남길 대상을 클릭하세요.");return;}
    setPhase("selecting");setStatus("선택 영역 계산 중");
    worker.current?.postMessage({type:"segment",id:current.current,revision:rev,points:next});
  }
  const canApply=!!mask&&!!bounds&&phase==="ready"&&!applying&&!restoring;
  useEffect(()=>{onAvailability({subject:canApply,background:canApply&&!!background,version:++outputVersion.current});},[canApply,loaded,choice,background,trim,feather,applyMode,onAvailability]);
  useEffect(()=>{onApplying(applying);},[applying,onApplying]);
  useEffect(()=>{if(tab==="background"){setBrush(null);setPreview(background?"background":"mask");}else if(tab==="cutout"){setBrush(null);setPreview(v=>v==="background"?"mask":v);}},[tab]);

  function generateBackground(){
    if(!loaded||!mask||!choice||!repairAlpha||!canApply)return;
    stopInpaint();setBackground(null);setDetail("");setInpaintStatus("복원 영역 준비 중");setRestoring(true);
    try{
      const input=prepareInpaint(loaded.image,loaded.width,loaded.height,repairAlpha,mask.width,mask.height,repairPadding);
      const w=new Worker(new URL("../lib/inpaint.worker.ts",import.meta.url),{type:"module"});inpaintWorker.current=w;
      const fail=(message:string)=>{if(inpaintWorker.current!==w)return;stopInpaint();setRestoring(false);setInpaintStatus("배경 복원 실패: "+message);};
      w.onmessage=e=>{if(inpaintWorker.current!==w)return;const data=e.data;if(data.type==="status")setInpaintStatus(data.message);else if(data.type==="error")fail(data.message);else if(data.type==="result"){try{const c=composeInpaint(loaded.image,loaded.width,loaded.height,input.region,data.rgba,input.blend);stopInpaint();setBackground(c);setRestoring(false);setInpaintStatus("배경 복원 완료");setPreview("background");setBrush(null);}catch(err){fail(err instanceof Error?err.message:String(err));}}};
      w.onerror=e=>fail(e.message||"브라우저에서 복원 모델을 실행하지 못했습니다.");
      w.postMessage({rgb:input.rgb,mask:input.mask},[input.rgb.buffer,input.mask.buffer]);
    }catch(e){stopInpaint();setRestoring(false);setInpaintStatus("배경 복원 실패: "+(e instanceof Error?e.message:String(e)));}
  }
  async function makePair():Promise<CutoutPair>{
    if(!background||!loaded||!mask||!choice)throw Error("먼저 배경을 복원하세요.");
    const replace=canReplace&&applyMode==="replace",trimPair=!replace||canTrimPair;
    const rect=cropBounds(choice.alpha,mask.width,mask.height,loaded.width,loaded.height,trimPair,feather);
    if(!rect)throw Error("선택 영역이 비어 있습니다.");
    const base=loaded.name.replace(/\.[^.]+$/,""),fg=composePhoto(loaded,mask,choice,trimPair,feather,"original");
    const src=canvas(loaded.width,loaded.height);src.getContext("2d")!.drawImage(loaded.image,0,0,loaded.width,loaded.height);
    const [a,b,o]=await Promise.all([imageBlob(fg),imageBlob(background),imageBlob(src)]);
    return {foreground:new File([a],base+"-인물.png",{type:"image/png"}),background:new File([b],base+"-복원배경.png",{type:"image/png"}),original:new File([o],base+"-원본.png",{type:"image/png"}),bounds:rect,subjectBounds:cropBounds(choice.alpha,mask.width,mask.height,loaded.width,loaded.height,true,feather)??rect,replace};
  }
  async function applyPair(){
    if(!canApply||!background)return;setApplying(true);setDetail("");
    try{await onApplyPair(await makePair());}catch(e){if(live.current){setDetail(e instanceof Error?e.message:"두 레이어를 추가하지 못했습니다.");setApplying(false);}}
  }
  async function downloadBackground(){if(!background)return;try{const url=URL.createObjectURL(await imageBlob(background)),a=document.createElement("a");a.href=url;a.download=(loaded?.name??"사진").replace(/\.[^.]+$/,"")+"-복원배경.png";a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);}catch{setInpaintStatus("배경 PNG 저장 실패");}}
  async function makeFile(){const src=original.current;if(!src||!mask)throw Error("먼저 피사체를 선택해 주세요.");
    if(!choice)throw Error("피사체를 선택해 주세요.");const result=composePhoto(src,mask,choice,trim,feather,"original");
    const blob=await imageBlob(result);return new File([blob],src.name.replace(/\.[^.]+$/,"")+"-누끼.png",{type:"image/png"});}
  useImperativeHandle(ref,()=>({outputs:async()=>{if(!canApply)throw Error("누끼 선택이 완료되지 않았습니다.");const pair=background?await makePair():undefined;return {subject:pair?.foreground??await makeFile(),mode:applyMode,pair};}}));
  async function apply(){if(!canApply)return;setApplying(true);setDetail("");try{await onApply(await makeFile(),applyMode);}catch(error){if(live.current){setDetail(error instanceof Error?error.message:"레이어를 추가하지 못했습니다.");setApplying(false);}}}
  async function download(){if(!canApply)return;try{const f=await makeFile(),url=URL.createObjectURL(f);const a=document.createElement("a");a.href=url;a.download=f.name;a.click();window.setTimeout(()=>URL.revokeObjectURL(url),2000);}catch(error){setDetail(error instanceof Error?error.message:"저장하지 못했습니다.");}}
  const waiting=phase==="loading"||phase==="selecting";
  return <div className="cutout-studio image-editor-pane" hidden={tab==="effects"} aria-hidden={tab==="effects"} inert={tab==="effects"}>
    <div className={"cutout-body"+(inspectLarge?" cutout-large-preview":"")}>
      <main className="cutout-workspace">
        <div className="cutout-viewbar">
          <div className="segmented">{([["mask","선택 영역"],["cutout","누끼 미리보기"],["original","원본"],["background","복원 배경"]] as const).map(([v,label])=><button key={v} type="button" className={preview===v?"selected":""} hidden={v==="background"&&tab==="cutout"} disabled={(v==="cutout"&&!mask)||(v==="background"&&!background)} onClick={()=>{setPreview(v);if(v!=="mask")setBrush(null);}}>{v==="mask"&&tab==="background"?"복원 기준 영역":label}</button>)}</div>
          <div className="cutout-view-actions"><button hidden={tab==="background"} className="button secondary cutout-inpaint-jump" disabled={!mask} onClick={()=>onTab("background")}>배경 복원</button><div className="cutout-zoom" aria-label="누끼 확대/축소"><button type="button" title="축소" aria-label="누끼 축소" disabled={!loaded||zoom<=100} onClick={()=>setZoom(v=>Math.max(100,v-50))}><ZoomOut size={16}/></button><button type="button" title="화면에 맞춤" aria-label="누끼 화면에 맞춤" onClick={()=>setZoom(100)} disabled={!loaded}>{zoom}%</button><button type="button" title="확대" aria-label="누끼 확대" disabled={!loaded||zoom>=400} onClick={()=>setZoom(v=>Math.min(400,v+50))}><ZoomIn size={16}/></button><button type="button" title="확대한 화면 이동" aria-label="누끼 화면 이동" aria-pressed={pan} disabled={!loaded} onClick={()=>setPan(v=>!v)}><Hand size={16}/></button><button type="button" aria-label="검수 화면 확대" title="검수 화면 확대 / 닫기" aria-pressed={inspectLarge} disabled={!loaded} onClick={()=>setInspectLarge(v=>!v)}><Maximize2 size={15}/></button></div></div>
          {preview==="cutout"&&<div className="cutout-matte-bg" aria-label="누끼 검수 배경">{([["grid","체커"],["white","흰색"],["black","검정"]] as const).map(([v,label])=><button key={v} aria-pressed={matteBg===v} onClick={()=>setMatteBg(v)}>{label}</button>)}</div>}
        </div>
        <div className="cutout-stage" ref={stageRef} onDragOver={e=>{e.preventDefault();}} onDrop={e=>{e.preventDefault();if(!applying)onPick(e.dataTransfer.files[0]);}}>
          {!loaded?<button className="cutout-upload" onClick={onChooseFile} disabled={applying}><Upload size={32}/><strong>사진 선택</strong><span>이미지를 끌어 놓거나 붙여넣기 (Ctrl/⌘+V)</span></button>:
            <div className="cutout-image-area" style={{width:Math.max(available.w,displayW),height:Math.max(available.h,displayH)}}>
              <div className={"cutout-image "+(preview==="cutout"?(matteBg==="grid"?"checkerboard":matteBg==="white"?"matte-white":"matte-black"):"")+(pan?" pan-mode":brush?" brush-mode":"")} style={{width:displayW,height:displayH}}
                onPointerDown={(preview==="cutout"||preview==="background")&&!pan?undefined:pointerDown} onPointerMove={pointerMove} onPointerUp={finishPaint} onPointerCancel={finishPaint} onLostPointerCapture={finishPaint} onPointerLeave={()=>setCursor(null)} onContextMenu={e=>e.preventDefault()} aria-label="피사체 선택 이미지">
                <img src={loaded.image.src} alt="누끼 원본" style={{visibility:preview==="cutout"||preview==="background"?"hidden":"visible"}} draggable={false}/>
                {preview==="mask"&&mask&&<canvas ref={maskView} className="cutout-mask"/>}
                {preview==="cutout"&&mask&&bounds&&<canvas ref={resultView} className="cutout-result"/>}
                {preview==="background"&&background&&<canvas ref={backgroundView} className="cutout-result"/>}
                {preview==="mask"&&tab==="cutout"&&!brush&&points.map((p,i)=><span key={i} className={"cutout-point "+(p.label?"positive":"negative")} style={{left:p.x*100+"%",top:p.y*100+"%"}}>{p.label?"+":"−"}</span>)}
                {brush&&!pan&&cursor&&mask&&<span className="cutout-brush-cursor" style={{left:cursor.x*100+"%",top:cursor.y*100+"%",width:(tab==="background"?repairBrushSize:brushSize)*displayW/mask.width,height:(tab==="background"?repairBrushSize:brushSize)*displayH/mask.height}}/>}
              </div>
            </div>}
          {restoring&&<div className="cutout-stage-status" role="status"><LoaderCircle className="spin" size={20}/>{inpaintStatus}</div>}
          {waiting&&<div className="cutout-stage-status" role="status"><LoaderCircle className="spin" size={20}/>{status}</div>}
        </div>
        <footer className="cutout-footer"><span>{loaded?loaded.name+" · 원본 "+loaded.width+" × "+loaded.height+(bounds?" · 출력 "+bounds.width+" × "+bounds.height:""):"PNG, JPG 또는 WebP"}</span><span>원본 사진은 변경되지 않음</span></footer>
      </main>
      <aside className="cutout-inspector" inert={applying}>
        {tab!=="background"&&<>
        <div className="cutout-inspector-title"><h2>피사체 선택</h2><p>남길 부분은 +, 지울 부분은 −로 클릭하세요. 전체가 선택되지 않으면 머리·몸·다리처럼 빠진 부분에 +를 추가하세요.</p><div className="cutout-portrait"><button className="button secondary full" disabled={phase!=="ready"||applying||restoring} onClick={runPortrait}>인물 정밀 누끼 · 잔머리</button><p className="cutout-help">인물 전용 MODNet · 반투명 경계 유지 · 클릭 선택과 결과를 비교하세요.</p>{portraitBusy&&<button className="button secondary full" onClick={()=>{stopPortrait();setPortraitBusy(false);setPhase("ready");setStatus("정밀 인물 누끼 취소");}}>정밀 누끼 취소</button>}</div></div>
        <div className="cutout-tools">
          <button className={"cutout-tool "+(mode===1&&!brush?"active":"")} aria-pressed={mode===1&&!brush} onClick={()=>{setMode(1);setBrush(null);setPan(false);setPreview("mask");}}><span className="cutout-tool-mark positive"><Plus size={20}/></span><span><strong>포함</strong><small>남길 대상 클릭</small></span></button>
          <button className={"cutout-tool "+(mode===0&&!brush?"active":"")} aria-pressed={mode===0&&!brush} onClick={()=>{setMode(0);setBrush(null);setPan(false);setPreview("mask");}}><span className="cutout-tool-mark negative"><Minus size={20}/></span><span><strong>제외</strong><small>배경·불필요한 부분 클릭</small></span></button>
          <p className="cutout-prompt-count">{points.length} / 30개 선택점{points.length>=30?" · 마지막 선택을 취소하거나 초기화하세요.":""}</p><div className="cutout-action-row"><button className="button secondary" disabled={!points.length||waiting||phase==="error"} onClick={()=>submitPoints(points.slice(0,-1))}><Undo2 size={16}/> 마지막 취소</button><button className="button secondary" disabled={!points.length||waiting||phase==="error"} onClick={()=>{setStrokes([]);submitPoints([]);}}><RotateCcw size={16}/> 초기화</button></div>
        </div>
        <div className="cutout-inspector-section"><h3>선택 결과</h3>
          {mask?<><div className="cutout-candidates">{mask.candidates.map((c,i)=><button key={i} type="button" className={candidate===i?"selected":""} aria-pressed={candidate===i} aria-label={c.portrait?"정밀 인물 후보":("영역 "+(i+1)+" "+Math.round(c.score*100)+"%")} disabled={waiting} onClick={()=>{setCandidate(i);setBrush(null);}}>{thumbnails[i]&&<img className="candidate-thumbnail" src={thumbnails[i]} alt=""/>}{c.portrait?"정밀 인물":"영역 "+(i+1)}<small>{c.portrait?"MODNet":"점수 "+Math.round(c.score*100)+"%"}</small><small>면적 {coverages[i]}%</small></button>)}</div><p className="cutout-help">점수는 모델의 추정값이며 작은 부분이 최고점일 수도 있습니다. 썸네일과 면적을 함께 비교하세요.</p></>:<p className="cutout-help">피사체를 선택하면 최대 3가지 마스크 후보를 비교할 수 있어요.</p>}
          {mask&&<div className="cutout-refinement"><h3>경계 보정</h3><div className="cutout-brush-tools"><button type="button" aria-pressed={brush==="erase"} disabled={waiting||applying} onClick={()=>{setBrush("erase");setPan(false);setPreview("mask");}}><Eraser size={16}/> 지우기</button><button type="button" aria-pressed={brush==="restore"} disabled={waiting||applying} onClick={()=>{setBrush("restore");setPan(false);setPreview("mask");}}><Brush size={16}/> 복원</button></div><div className="cutout-number-row"><span>브러시 크기</span><NumberScrub label="브러시 크기" unit="px" min={4} max={200} value={brushSize} onChange={setBrushSize}/></div><div className="cutout-number-row"><span>경계 흐림</span><NumberScrub label="경계 흐림" unit="px" min={0} max={4} step={.5} value={feather} onChange={setFeather}/></div><div className="cutout-action-row"><button className="button secondary" disabled={!strokes.length||waiting} onClick={()=>setStrokes(s=>s.slice(0,-1))}><Undo2 size={15}/> 보정 취소</button><button className="button secondary" disabled={!strokes.length||waiting} onClick={()=>setStrokes([])}>보정 초기화</button></div><p className="cutout-help">확대 후 경계를 드래그하세요. AI 후보를 바꿔도 보정은 유지됩니다.</p></div>}
          <div className="cutout-output-controls">{canReplace&&<label>적용 방식<select aria-label="누끼 적용 방식" value={applyMode} onChange={e=>{const mode=e.target.value as "replace"|"new";setApplyMode(mode);setTrim(mode==="new");}}><option value="replace">기존 사진 교체 · 원본 보존</option><option value="new">새 레이어 추가</option></select></label>}</div><label className="cutout-checkbox"><input type="checkbox" disabled={applyMode==="replace"} checked={trim} onChange={e=>setTrim(e.target.checked)}/> 투명 여백 자르고 추가</label>{bounds&&<p className="cutout-output-size">출력 {bounds.width} × {bounds.height} px</p>}{mask&&!bounds&&<p className="cutout-error">선택 영역이 비어 있습니다. 복원 또는 다른 영역을 선택하세요.</p>}
        </div>
        </>}
        {tab==="background"&&<div className="cutout-inspector-section cutout-inpaint">
          <div className="cutout-background-subject"><span>{mask&&bounds?"피사체 선택 완료":"피사체 선택 필요"}</span><button className="button secondary" onClick={()=>onTab("cutout")}>누끼 수정</button></div>
          <h3>인물과 배경 분리</h3>
          <p className="cutout-help">선택한 대상을 지운 배경을 AI로 복원한 뒤 인물과 배경을 각각 레이어로 추가합니다.</p>
          {mask&&<div className="cutout-repair-tools">
            <p className="cutout-help">주황색 복원 기준 영역은 누끼와 별개입니다. 남은 머리카락·그림자·손 등을 더 칠해 제거하고, 보존할 배경은 제외하세요.</p>
            <div className="cutout-brush-tools"><button aria-pressed={brush==="restore"} disabled={restoring||waiting} onClick={()=>{setBrush("restore");setPan(false);setPreview("mask");}}><Brush size={16}/> 복원 영역 추가</button><button aria-pressed={brush==="erase"} disabled={restoring||waiting} onClick={()=>{setBrush("erase");setPan(false);setPreview("mask");}}><Eraser size={16}/> 복원 영역 제외</button></div>
            <div className="cutout-number-row"><span>복원 브러시</span><NumberScrub label="복원 브러시 크기" unit="px" min={4} max={240} value={repairBrushSize} onChange={setRepairBrushSize}/></div>
            <div className="cutout-action-row"><button className="button secondary" disabled={!repairStrokes.length||restoring} onClick={()=>setRepairStrokes(s=>s.slice(0,-1))}>영역 보정 취소</button><button className="button secondary" disabled={!repairStrokes.length||restoring} onClick={()=>setRepairStrokes([])}>복원 영역 초기화</button></div>
          </div>}
          <div className="cutout-number-row"><span>복원 여유</span><NumberScrub label="복원 여유" unit="px" min={2} max={64} value={repairPadding} onChange={setRepairPadding}/></div><p className="cutout-help">복원 여유는 모델 해상도 기준입니다. 누끼 투명도는 변경하지 않습니다.</p>
          {restoring?<button className="button secondary full" onClick={()=>{stopInpaint();setRestoring(false);setInpaintStatus("배경 복원을 취소했습니다.");}}>복원 취소</button>:<button className="button secondary full" disabled={!canApply} onClick={generateBackground}>{background?"배경 다시 복원":"인물 제거 · 배경 복원"}</button>}
          {inpaintStatus&&<p role="status" className={inpaintStatus.includes("실패")?"cutout-error":"cutout-help"}>{inpaintStatus}</p>}
          {background&&<><button className="button secondary full" disabled={!canApply} onClick={()=>onEffect("background")}>복원 배경에 효과 추가</button><button className="button secondary full" onClick={downloadBackground} disabled={applying}><Download size={16}/> 복원 배경 PNG 저장</button></>}
          <p className="cutout-help">LaMa · 사진은 브라우저에서 처리 · 최초 약 62 MB 모델 다운로드 · 복원은 실제 원래 배경이 아닌 추정입니다.</p>
          {!mask&&<button className="button secondary full" onClick={()=>onTab("cutout")}>누끼 탭에서 피사체 선택</button>}
          <div className="cutout-output-controls">{canReplace&&<label>적용 방식<select aria-label="배경 복원 적용 방식" value={applyMode} onChange={e=>{const mode=e.target.value as "replace"|"new";setApplyMode(mode);setTrim(mode==="new");}}><option value="replace">기존 사진 교체 · 원본 보존</option><option value="new">새 레이어 추가</option></select></label>}</div>
        </div>}
        <div className="cutout-inspector-section cutout-model-status"><h3>처리 상태</h3><p role="status">{waiting&&<LoaderCircle size={15} className="spin"/>}{status}</p>{detail&&<small className={phase==="error"?"cutout-error":""}>{detail}</small>}
          {phase==="error"&&<button className="button secondary full" onClick={()=>{const src=original.current;releaseWorker();if(src)void loadPhoto(src.image.src,src.name);else void loadPhoto(source.url,source.name);}}>다시 시도</button>}
          {phase==="loading"&&<button className="button secondary full" onClick={()=>{current.current++;releaseWorker();setPhase("empty");setLoaded(null);setMask(null);setPoints([]);setStrokes([]);setStatus("처리를 취소했습니다.");setDetail("");}}>처리 취소</button>}
          <p className="cutout-help">SlimSAM / MODNet · 브라우저에서 처리 · 최초 모델 다운로드에 시간이 걸릴 수 있습니다.</p>
        </div>
        <div className="cutout-bottom">{tab==="background"?<button className="button primary full" disabled={!canApply||!background} onClick={()=>void applyPair()}><Check size={16}/> 인물 + 배경 레이어로 추가</button>:<><button className="button secondary full" onClick={()=>onEffect("subject")} disabled={!canApply}>누끼에 효과 추가</button><button className="button secondary full" onClick={download} disabled={!canApply}><Download size={17}/> 투명 PNG 저장</button><button className="button primary full" onClick={()=>void apply()} disabled={!canApply}><Check size={17}/> {applyMode==="replace"?"기존 사진 교체":"슬라이드에 새 레이어 추가"}</button></>}</div>
      </aside>
    </div>
  </div>;
}
