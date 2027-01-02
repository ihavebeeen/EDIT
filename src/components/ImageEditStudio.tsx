import {useCallback,useEffect,useRef,useState,type DragEvent} from "react";
import {ImagePlus,Scissors,Sparkles,Scan,Upload,X,LoaderCircle} from "lucide-react";
import ImageEditorModal from "./ImageEditorModal";
import CutoutStudio,{type CutoutAvailability,type CutoutHandle,type CutoutOutputs,type CutoutPair} from "./CutoutStudio";
import EffectStudio,{renderFileEffects,type EffectCommit,type EffectSource,type EffectComposite} from "./EffectStudio";
import {clipboardImages} from "../lib/assets";
import {normalizeEffects,type EffectStep} from "../lib/imageEffects";
import "./ImageEditStudio.css";

export type ImageEditTab="cutout"|"background"|"effects";
type Scope="original"|"subject"|"background";
type Props={
  source?:EffectSource;initialTab:ImageEditTab;canReplace:boolean;canTrimPair?:boolean;
  onClose:()=>void;
  onApplyOriginal:(steps:EffectStep[],file:File|undefined,source:EffectSource,newSource?:File)=>Promise<void>;
  onApplyCutout:(raw:File,mode:"replace"|"new",effect?:EffectCommit)=>Promise<void>;
  onApplyPair:(pair:CutoutPair,foreground?:EffectCommit,background?:EffectCommit)=>Promise<void>;
};
type Snapshot=CutoutOutputs&{version:number;subjectUrl:string;backgroundUrl?:string};
const emptyAvailability:CutoutAvailability={subject:false,background:false,version:0};
const tabs=[["cutout","누끼",Scissors],["background","배경 복원",Scan],["effects","효과",Sparkles]] as const;
const scopeLabels:Record<Scope,string>={original:"원본 사진",subject:"누끼 인물",background:"복원 배경"};

export default function ImageEditStudio({source:initialSource,initialTab,canReplace,canTrimPair,onClose,onApplyOriginal,onApplyCutout,onApplyPair}:Props){
  const [tab,setTab]=useState<ImageEditTab>(initialTab),[visited,setVisited]=useState(initialTab!=="effects"),[source,setSource]=useState(initialSource);
  const [newSource,setNewSource]=useState<File>(),[availability,setAvailability]=useState<CutoutAvailability>(emptyAvailability),[scope,setScope]=useState<Scope>("original");
  const [snapshot,setSnapshot]=useState<Snapshot|null>(null),[preparing,setPreparing]=useState(false),[applying,setApplying]=useState(false),[notice,setNotice]=useState("");
  const cutout=useRef<CutoutHandle>(null),fileInput=useRef<HTMLInputElement>(null),ownedSource=useRef<string|undefined>(undefined),derived=useRef<Snapshot|null>(null);
  const recipes=useRef<Record<Scope,EffectStep[]>>({original:normalizeEffects(initialSource?.steps),subject:[],background:[]});
  const [sourceRevision,setSourceRevision]=useState(0);
  const preferCombined=useRef(true);
  const releaseDerived=()=>{if(derived.current){URL.revokeObjectURL(derived.current.subjectUrl);if(derived.current.backgroundUrl)URL.revokeObjectURL(derived.current.backgroundUrl);derived.current=null;}};
  useEffect(()=>()=>{releaseDerived();if(ownedSource.current)URL.revokeObjectURL(ownedSource.current);},[]);
  const pick=useCallback((file?:File)=>{
    if(!file)return;if(!file.type.startsWith("image/")&&!/\.(png|jpe?g|webp|avif|gif)$/i.test(file.name)){setNotice("PNG, JPG, WebP 등 이미지 파일을 선택하세요.");return;}
    if(ownedSource.current)URL.revokeObjectURL(ownedSource.current);releaseDerived();
    const url=URL.createObjectURL(file);ownedSource.current=url;
    preferCombined.current=true;recipes.current={original:[],subject:[],background:[]};setSource({url,name:file.name,steps:[]});setNewSource(file);setSourceRevision(v=>v+1);
    setSnapshot(null);setAvailability(emptyAvailability);setScope("original");setNotice("");setPreparing(false);setVisited(tab!=="effects");
  },[tab]);
  useEffect(()=>{
    const paste=(e:ClipboardEvent)=>{if(applying)return;const files=clipboardImages(e.clipboardData);if(files.length){e.preventDefault();e.stopPropagation();pick(files[0]);}};
    window.addEventListener("paste",paste,true);return()=>window.removeEventListener("paste",paste,true);
  },[applying,pick]);
  const chooseFile=()=>fileInput.current?.click();
  function switchTab(next:ImageEditTab,desired?:Scope){
    if(applying)return;setNotice("");
    if(next!=="effects")setVisited(true);
    else if(tab!=="effects")setScope(desired??(availability.subject?tab==="background"&&availability.background?"background":"subject":"original"));
    setTab(next);
  }
  useEffect(()=>{
    if(tab!=="effects"||!availability.subject||!cutout.current){setPreparing(false);return;}
    if(derived.current?.version===availability.version){setSnapshot(derived.current);setPreparing(false);return;}
    let canceled=false;setPreparing(true);setNotice("");
    cutout.current.outputs().then(outputs=>{
      if(canceled)return;releaseDerived();
      const next:Snapshot={...outputs,version:availability.version,subjectUrl:URL.createObjectURL(outputs.subject),backgroundUrl:outputs.pair?URL.createObjectURL(outputs.pair.background):undefined};
      derived.current=next;setSnapshot(next);setPreparing(false);
    }).catch(e=>{if(!canceled){setNotice(e instanceof Error?e.message:"편집 대상을 준비하지 못했습니다.");setPreparing(false);}});
    return()=>{canceled=true;};
  },[tab,availability.subject,availability.version,sourceRevision]);
  useEffect(()=>{if(!availability.subject&&scope!=="original"&&!preparing)setScope("original");else if(scope==="background"&&!availability.background&&!preparing)setScope(availability.subject?"subject":"original");},[availability.subject,availability.background,scope,preparing]);
  const remember=useCallback((steps:EffectStep[])=>{recipes.current[scope]=steps;},[scope]);
  async function commitCutout(raw:File,mode:"replace"|"new",effect?:EffectCommit){
    await onApplyCutout(raw,mode,effect??await renderFileEffects(raw,recipes.current.subject));
  }
  async function commitPair(pair:CutoutPair,foreground?:EffectCommit,background?:EffectCommit){
    const [fg,bg]=await Promise.all([foreground??renderFileEffects(pair.foreground,recipes.current.subject),background??renderFileEffects(pair.background,recipes.current.background)]);
    await onApplyPair(pair,fg,bg);
  }
  async function applyEffects(steps:EffectStep[],file?:File){
    if(!source)throw Error("사진을 먼저 선택하세요.");recipes.current[scope]=steps;
    if(scope==="original"){await onApplyOriginal(steps,file,source,newSource);return;}
    if(!snapshot||snapshot.version!==availability.version)throw Error("선택 결과를 다시 준비해 주세요.");
    const effect=steps.length?{steps,file}:undefined;
    if(snapshot.pair){await commitPair(snapshot.pair,scope==="subject"?effect:undefined,scope==="background"?effect:undefined);return;}
    await commitCutout(snapshot.subject,snapshot.mode,effect);
  }
  const currentSnapshot=snapshot?.version===availability.version?snapshot:null;
  const effectSource=scope==="original"?source:scope==="subject"&&currentSnapshot?{url:currentSnapshot.subjectUrl,name:currentSnapshot.subject.name,steps:recipes.current.subject}:scope==="background"&&currentSnapshot?.pair&&currentSnapshot.backgroundUrl?{url:currentSnapshot.backgroundUrl,name:currentSnapshot.pair.background.name,steps:recipes.current.background}:undefined;
  const composite:EffectComposite|undefined=currentSnapshot?.pair&&currentSnapshot.backgroundUrl&&scope!=="original"?{
    active:scope,other:scope==="subject"?{url:currentSnapshot.backgroundUrl,name:currentSnapshot.pair.background.name,steps:recipes.current.background}:{url:currentSnapshot.subjectUrl,name:currentSnapshot.subject.name,steps:recipes.current.subject},
    bounds:currentSnapshot.pair.bounds,defaultCombined:preferCombined.current,onViewChange:value=>{preferCombined.current=value;}
  }:undefined;
  function drop(e:DragEvent){if(e.defaultPrevented)return;e.preventDefault();if(!applying&&e.dataTransfer.files.length)pick(e.dataTransfer.files[0]);}
  return <ImageEditorModal className="image-edit-studio" label="이미지 편집" onClose={onClose} applying={applying}>
    <header className="image-edit-header">
      <button className="button secondary" disabled={applying} onClick={onClose}><X size={16}/> 취소</button>
      <h1>이미지 편집{applying&&<small role="status"> · 적용 중…</small>}</h1>
      <button className="button secondary" disabled={applying} onClick={chooseFile}><ImagePlus size={15}/> {source?"사진 바꾸기":"사진 선택"}</button>
    </header>
    <div className="image-edit-tools">
      <div className="image-edit-tabs" role="tablist" aria-label="이미지 편집 도구" onKeyDown={e=>{if(applying||!["ArrowLeft","ArrowRight","Home","End"].includes(e.key))return;e.preventDefault();const index=tabs.findIndex(([v])=>v===tab),next=e.key==="Home"?0:e.key==="End"?tabs.length-1:(index+(e.key==="ArrowLeft"?-1:1)+tabs.length)%tabs.length;switchTab(tabs[next][0]);document.getElementById("image-edit-tab-"+tabs[next][0])?.focus();}}>{tabs.map(([value,label,Icon])=>
        <button key={value} role="tab" aria-label={label} id={"image-edit-tab-"+value} aria-controls={"image-edit-panel-"+(value==="effects"?"effects":"cutout")} aria-selected={tab===value} tabIndex={tab===value?0:-1} disabled={applying} onClick={()=>switchTab(value)}><Icon size={15}/>{label}{value==="cutout"&&availability.subject&&<i aria-label="선택 완료"/>}{value==="background"&&availability.background&&<i aria-label="복원 완료"/>}</button>
      )}</div>
      {tab==="effects"&&source?<label className="image-edit-scope"><span>효과 적용 대상</span><select aria-label="효과 적용 대상" value={scope} disabled={applying} onChange={e=>{setScope(e.target.value as Scope);setNotice("");}}><option value="original">{scopeLabels.original}</option>{availability.subject&&<option value="subject">{scopeLabels.subject}</option>}{availability.background&&<option value="background">{scopeLabels.background}</option>}</select></label>:source?<span className="image-edit-filename" title={source.name}>{source.name}</span>:null}
    </div>
    {notice&&<div className="image-edit-notice" role="alert">{notice}</div>}
    <div className="image-edit-workarea" onDragOver={e=>{if(e.dataTransfer.types.includes("Files"))e.preventDefault();}} onDrop={drop}>
      {!source?<div className="image-edit-empty"><button className="cutout-upload" onClick={chooseFile}><Upload size={30}/><strong>사진 선택</strong><span>끌어 놓거나 붙여넣기 (Ctrl/⌘+V)</span></button></div>:<>
        {visited&&<div id="image-edit-panel-cutout" role="tabpanel" aria-labelledby={"image-edit-tab-"+(tab==="background"?"background":"cutout")} className="image-edit-panel" hidden={tab==="effects"} inert={tab==="effects"}>
          <CutoutStudio key={sourceRevision} ref={cutout} source={source} canReplace={canReplace&&!newSource} canTrimPair={canTrimPair&&!newSource} tab={tab} onPick={pick} onChooseFile={chooseFile} onTab={switchTab} onEffect={s=>switchTab("effects",s)} onAvailability={setAvailability} onApplying={setApplying} onApply={commitCutout} onApplyPair={commitPair}/>
        </div>}
        {tab==="effects"&&<div id="image-edit-panel-effects" role="tabpanel" aria-labelledby="image-edit-tab-effects" className="image-edit-panel">
          {effectSource?<EffectStudio key={scope+"-"+effectSource.url} composite={composite} source={{...effectSource,steps:recipes.current[scope]}} onStepsChange={remember} onApplying={setApplying} onApply={applyEffects} applyDescription={scope==="original"?"원본 사진 효과 적용":currentSnapshot?.pair?"인물 + 배경 레이어 적용":"누끼와 효과 적용"}/>:<div className="image-edit-loading">{notice?<><p>{notice}</p><button className="button secondary" onClick={()=>setScope("original")}>원본 사진 편집</button></>:<><LoaderCircle className="spin" size={22}/> {preparing?"선택 결과 준비 중…":"효과 적용 대상 불러오는 중…"}</>}</div>}
        </div>}
      </>}
    </div>
    <input ref={fileInput} hidden type="file" accept="image/png,image/jpeg,image/webp,image/avif,image/gif" onChange={e=>{pick(e.target.files?.[0]);e.target.value="";}}/>
  </ImageEditorModal>;
}
