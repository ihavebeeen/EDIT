import { createContext,useContext,useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { Pipette, X } from "lucide-react";
import NumberScrub from "./NumberScrub";
import { clamp01, colorHex, hsvToRgb, normalizeHex, parseHex, rgbHex, rgbToHsv, type HSV } from "../lib/color";
export { normalizeHex } from "../lib/color";

export const DocumentColors=createContext<string[]>([]);
const recentKey="carousel-recent-colors";
function recentColors():string[]{try{return (JSON.parse(localStorage.getItem(recentKey)||"[]") as string[]).filter(c=>!!parseHex(c)).slice(0,12);}catch{return [];}}
function rememberColor(value:string){try{const v=normalizeHex(value);if(!v)return;localStorage.setItem(recentKey,JSON.stringify([v,...recentColors().filter(c=>c!==v)].slice(0,12)));}catch{}}
const fallback={r:0,g:0,b:0,a:1};
/** Direct RGB input preserves the current alpha unless the pasted code contains its own alpha. */
function mergeHex(raw:string,value:string){
  const parsed=parseHex(raw);
  if(!parsed)return null;
  const digits=raw.trim().replace(/^#/,"").length;
  if(digits===3||digits===6)parsed.a=(parseHex(value)??fallback).a;
  return colorHex(parsed);
}
function HexInput({value,label,onChange,mixed=false,className=""}:{
  value:string;label:string;onChange:(v:string)=>void;mixed?:boolean;className?:string;
}){
  const display=rgbHex(parseHex(value)??fallback).toUpperCase();
  const [draft,setDraft]=useState(display);
  const [editing,setEditing]=useState(false);
  const cancel=useRef(false);
  useEffect(()=>{if(!editing)setDraft(display);},[display,editing]);
  const commit=()=>{
    if(!cancel.current){
      const next=mergeHex(draft,mixed?"#000000":value);
      if(next&&(mixed||next!==normalizeHex(value))){onChange(next);rememberColor(next);}
      setDraft(next?rgbHex(parseHex(next)??fallback).toUpperCase():display);
    }else setDraft(display);
    cancel.current=false;setEditing(false);
  };
  return <input type="text" className={"hex-color-input "+className} aria-label={label} title="HEX 색상 코드"
    spellCheck={false} autoComplete="off" autoCapitalize="characters" placeholder={mixed?"혼합":undefined}
    value={editing?draft:mixed?"":display} aria-invalid={editing&&draft.length>=6&&!parseHex(draft)||undefined}
    onFocus={e=>{cancel.current=false;setDraft(mixed?"":display);setEditing(true);e.currentTarget.select();}}
    onChange={e=>setDraft(e.target.value)} onBlur={commit}
    onKeyDown={e=>{if(e.key==="Enter"||e.key==="Escape"){e.stopPropagation();e.preventDefault();if(e.key==="Escape")cancel.current=true;e.currentTarget.blur();}}}/>;
}
type PickerProps={opaque?:boolean;value:string;label:string;displayLabel:string;mixed?:boolean;anchor:HTMLButtonElement;onChange:(v:string)=>void;onClose:()=>void;begin?:()=>void;end?:()=>void};
type Channel="sv"|"hue"|"alpha";
function ColorPopover({value,label,displayLabel,anchor,onChange,onClose,begin,end,mixed,opaque}:PickerProps){
  const docColors=useContext(DocumentColors),[recent,setRecent]=useState(recentColors);
  const root=useRef<HTMLDivElement>(null);
  const [pos,setPos]=useState({left:0,top:0,ready:false});
  const [hsv,setHsv]=useState<HSV>(()=>rgbToHsv(parseHex(value)??fallback));
  const hsvRef=useRef(hsv);const emitted=useRef(normalizeHex(value));
  const gesture=useRef<{id:number;channel:Channel}|null>(null);
  const callbacks=useRef({onChange,onClose,begin,end});callbacks.current={onChange,onClose,begin,end};
  const current=normalizeHex(value);
  useEffect(()=>{
    if(current!==emitted.current){const next=rgbToHsv(parseHex(value)??fallback,hsvRef.current.h);hsvRef.current=next;setHsv(next);emitted.current=current;}
  },[value,current]);
  useLayoutEffect(()=>{
    function position(){
      const el=root.current;if(!el)return;
      if(!anchor.isConnected){callbacks.current.onClose();return;}
      const ar=anchor.getBoundingClientRect(),panel=anchor.closest(".right-panel")?.getBoundingClientRect(),r=el.getBoundingClientRect();
      // Remain inside the inspector column where possible; use the viewport on narrow layouts.
      const maxLeft=window.innerWidth-r.width-8, minLeft=8;
      const desired=panel&&panel.width>=r.width+12?panel.right-r.width-8:ar.left;
      let left=Math.max(minLeft,Math.min(maxLeft,desired));
      let top=ar.bottom+6;
      if(top+r.height>window.innerHeight-8)top=ar.top-r.height-6;
      top=Math.max(8,Math.min(window.innerHeight-r.height-8,top));
      setPos({left,top,ready:true});
    }
    position();window.addEventListener("resize",position);window.addEventListener("scroll",position,true);
    const ro=new ResizeObserver(position);if(anchor.closest(".right-panel"))ro.observe(anchor.closest(".right-panel")!);
    return()=>{window.removeEventListener("resize",position);window.removeEventListener("scroll",position,true);ro.disconnect();};
  },[anchor]);
  useEffect(()=>{
    function outside(e:globalThis.PointerEvent){if(e.target instanceof Node&&!root.current?.contains(e.target)&&!anchor.parentElement?.contains(e.target))callbacks.current.onClose();}
    function esc(e:globalThis.KeyboardEvent){if(e.key==="Escape"&&!e.defaultPrevented){e.preventDefault();e.stopPropagation();callbacks.current.onClose();anchor.focus({preventScroll:true});}}
    document.addEventListener("pointerdown",outside,true);document.addEventListener("keydown",esc);
    return()=>{document.removeEventListener("pointerdown",outside,true);document.removeEventListener("keydown",esc);if(gesture.current)callbacks.current.end?.();};
  },[anchor]);
  const update=(next:HSV)=>{
    hsvRef.current=next;setHsv(next);const color=colorHex(hsvToRgb(next));
    if(color!==emitted.current||mixed){emitted.current=color;callbacks.current.onChange(color);}
  };
  const point=(channel:Channel,e:PointerEvent<HTMLDivElement>)=>{
    const r=e.currentTarget.getBoundingClientRect(),x=clamp01((e.clientX-r.left)/Math.max(1,r.width)),y=clamp01((e.clientY-r.top)/Math.max(1,r.height));
    const old=hsvRef.current;
    update(channel==="sv"?{...old,s:x,v:1-y}:channel==="hue"?{...old,h:Math.min(359.999,x*360)}:{...old,a:x});
  };
  function track(channel:Channel){
    return {
      onPointerDown:(e:PointerEvent<HTMLDivElement>)=>{if(e.button!==0)return;e.preventDefault();e.stopPropagation();(document.activeElement as HTMLElement)?.blur();gesture.current={id:e.pointerId,channel};callbacks.current.begin?.();e.currentTarget.setPointerCapture(e.pointerId);point(channel,e);},
      onPointerMove:(e:PointerEvent<HTMLDivElement>)=>{if(gesture.current?.id===e.pointerId&&gesture.current.channel===channel){e.preventDefault();point(channel,e);}},
      onPointerUp:(e:PointerEvent<HTMLDivElement>)=>{if(gesture.current?.id===e.pointerId){gesture.current=null;callbacks.current.end?.();if(emitted.current)rememberColor(emitted.current);setRecent(recentColors());}},
      onPointerCancel:(e:PointerEvent<HTMLDivElement>)=>{if(gesture.current?.id===e.pointerId){gesture.current=null;callbacks.current.end?.();if(emitted.current)rememberColor(emitted.current);setRecent(recentColors());}},
      onLostPointerCapture:(e:PointerEvent<HTMLDivElement>)=>{if(gesture.current?.id===e.pointerId){gesture.current=null;callbacks.current.end?.();if(emitted.current)rememberColor(emitted.current);setRecent(recentColors());}},
      onKeyDown:(e:KeyboardEvent<HTMLDivElement>)=>{
        if(!["ArrowLeft","ArrowRight","ArrowUp","ArrowDown","Home","End"].includes(e.key))return;
        e.preventDefault();e.stopPropagation();const old=hsvRef.current,step=e.shiftKey?.1:.01,d=e.key==="ArrowLeft"||e.key==="ArrowDown"?-step:step,edge=e.key==="Home"?0:e.key==="End"?1:null;
        update(channel==="hue"?{...old,h:edge===null?Math.min(359.999,Math.max(0,old.h+d*360)):edge*359.999}:channel==="alpha"?{...old,a:edge??clamp01(old.a+d)}:{...old,...(e.key==="ArrowUp"||e.key==="ArrowDown"?{v:clamp01(old.v+d)}:{s:edge??clamp01(old.s+d)})});
      },
    };
  }
  const rgb=rgbHex(hsvToRgb(hsv)),alpha=Math.round(hsv.a*100);
  return createPortal(<div className="color-popover" role="dialog" aria-label={label+" 색상 편집"} ref={root} style={{left:pos.left,top:pos.top,visibility:pos.ready?"visible":"hidden"}} onKeyDown={e=>{if(e.key!=="Escape")e.stopPropagation();}}>
    <div className="color-popover-header"><strong>{displayLabel}</strong><button type="button" className="color-popover-close" aria-label="색상 편집 닫기" onClick={()=>{onClose();anchor.focus({preventScroll:true});}}><X size={15}/></button></div>
    <div className="color-sv" role="group" aria-label="채도 및 명도" tabIndex={0} style={{"--hue":`hsl(${hsv.h} 100% 50%)`} as CSSProperties} {...track("sv")}><i style={{left:hsv.s*100+"%",top:(1-hsv.v)*100+"%",background:rgb}}/></div>
    <div className="color-track-row">
      <div className="color-preview checker-bg"><i style={{background:colorHex(hsvToRgb(hsv))}}/></div>
      <div className="color-channel-stack">
        <div className="color-hue" role="slider" tabIndex={0} aria-label="색상 계열" aria-valuemin={0} aria-valuemax={360} aria-valuenow={Math.round(hsv.h)} {...track("hue")}><i style={{left:hsv.h/360*100+"%",background:`hsl(${hsv.h} 100% 50%)`}}/></div>
        {!opaque&&<div className="color-alpha checker-bg" role="slider" tabIndex={0} aria-label="색상 불투명도" aria-valuemin={0} aria-valuemax={100} aria-valuenow={alpha} {...track("alpha")}><b style={{background:`linear-gradient(90deg, transparent, ${rgb})`}}/><i style={{left:alpha+"%",background:colorHex(hsvToRgb(hsv))}}/></div>}
      </div>
    </div>
    <div className="color-popover-values"><label><span>HEX</span><HexInput value={value} label={label+" 팝오버 HEX"} onChange={onChange}/></label>
      {!opaque&&<div className="alpha-input-row"><span>불투명도</span><NumberScrub label={label+" 불투명도 %"} min={0} max={100} unit="%" value={alpha} begin={begin} end={end} onChange={a=>update({...hsvRef.current,a:a/100})}/></div>}
    </div>
    <div className="color-palette-section"><strong>최근 사용</strong><div className="color-palette-row">{(recent.length?recent:[value]).map(c=><button type="button" aria-label={"최근 색 "+c} title={c} key={c} style={{background:c}} onClick={()=>{onChange(c);rememberColor(c);setRecent(recentColors());}}/>)}</div></div>
    {!!docColors.length&&<div className="color-palette-section"><strong>문서 색상</strong><div className="color-palette-row">{docColors.map(c=><button type="button" aria-label={"문서 색 "+c} title={c} key={c} style={{background:c}} onClick={()=>{onChange(c);rememberColor(c);setRecent(recentColors());}}/>)}</div></div>}
    <div className="color-palette-section"><button className="color-eye" type="button" disabled={!("EyeDropper" in window)} title={"EyeDropper" in window?"화면에서 색상 추출":"이 브라우저는 화면 색상 추출을 지원하지 않습니다."} onClick={async()=>{try{const Eye=(window as unknown as {EyeDropper:new()=>{open:()=>Promise<{sRGBHex:string}>}}).EyeDropper;const {sRGBHex}=await new Eye().open();onChange(sRGBHex);rememberColor(sRGBHex);setRecent(recentColors());}catch{}}}><Pipette size={13}/> 화면 색상 추출</button></div>
  </div>,document.body);
}
export default function ColorField({label,ariaLabel=label,value,onChange,begin,end,mixed=false,opaque=false}:{
  opaque?:boolean;label:string;ariaLabel?:string;value:string;onChange:(color:string)=>void;begin?:()=>void;end?:()=>void;mixed?:boolean;
}){
  const swatch=useRef<HTMLButtonElement>(null);
  const [open,setOpen]=useState(false);
  const rgba=parseHex(value)??fallback;
  const close=()=>setOpen(false);
  return <div className="color-row inspector-property-row">
    <span className="inspector-property-label">{label}</span>
    <div className="hex-color-field">
      <button type="button" ref={swatch} className="color-swatch checker-bg" aria-label={ariaLabel} aria-haspopup="dialog" aria-expanded={open} title={label+" 선택"} onClick={()=>setOpen(v=>!v)}>
        <i style={{background:mixed?"transparent":colorHex(rgba)}}/>
      </button>
      <HexInput value={value} mixed={mixed} label={ariaLabel+" HEX"} onChange={onChange}/>
      {!opaque&&<button type="button" className="color-alpha-trigger" aria-label={ariaLabel+" 투명도"} title="색상 및 불투명도 조절" onClick={()=>setOpen(v=>!v)}>{mixed?"—":Math.round(rgba.a*100)+"%"}</button>}
    </div>
    {open&&swatch.current&&<ColorPopover opaque={opaque} value={value} label={ariaLabel} displayLabel={label} mixed={mixed} anchor={swatch.current} onChange={onChange} onClose={close} begin={begin} end={end}/>}
  </div>;
}
