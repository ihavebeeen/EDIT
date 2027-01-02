import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";

type Props = {
  label: string;
  value?: number;
  min?: number;
  max?: number;
  step?: number;
  scrubStep?: number;
  unit?: string;
  prefix?: ReactNode;
  className?: string;
  placeholder?: string;
  fallback?: number;
  readOnly?: boolean;
  begin?: () => void;
  end?: () => void;
  onChange?: (value: number) => void;
  onEmpty?: () => void;
};
type Gesture = { id: number; x: number; y: number; prevX: number; raw: number; last: number; active: boolean };
export const shortNumber = (value: number) => Math.round((value+Number.EPSILON)*100)/100;

/** A click edits the number; horizontal dragging on the icon, value, or unit scrubs it.
 * A gesture is one history transaction, including pointer capture outside the field. */
export default function NumberScrub(props: Props) {
  const {label,value,min,max,step=1,unit,prefix,className="",placeholder,readOnly,onEmpty}=props;
  const latest=useRef(props);latest.current=props;
  const node=useRef<HTMLInputElement>(null);
  const drag=useRef<Gesture|null>(null);
  const [dragging,setDragging]=useState(false);
  const [blank,setBlank]=useState(false);
  // Keep a below-minimum prefix while the user types (e.g. 3 → 34 in a 12px-min field).
  const [prefixDraft,setPrefixDraft]=useState<string|null>(null);
  const prefixRef=useRef<string|null>(null);
  const setPrefixValue=(raw:string|null)=>{prefixRef.current=raw;setPrefixDraft(raw);};
  useEffect(()=>()=>{if(drag.current?.active)latest.current.end?.();},[]);
  const normalize=(n:number,p=latest.current)=>shortNumber(Math.min(p.max??Infinity,Math.max(p.min??-Infinity,n)));
  const disabled=()=>readOnly||!!node.current?.matches(":disabled");
  function down(e:ReactPointerEvent<HTMLDivElement>){
    if(e.button!==0||!e.isPrimary||disabled())return;
    const initial=normalize(prefixRef.current!==null?Number(prefixRef.current):value??props.fallback??min??0);
    drag.current={id:e.pointerId,x:e.clientX,y:e.clientY,prevX:e.clientX,raw:initial,last:initial,active:false};
    // Let touch scrolling cancel a vertical gesture; mouse clicks select for direct typing.
    if(e.pointerType!=="touch")e.preventDefault();
    try{e.currentTarget.setPointerCapture(e.pointerId);}catch{}
  }
  function move(e:ReactPointerEvent<HTMLDivElement>){
    const d=drag.current;
    if(!d||d.id!==e.pointerId)return;
    if(!d.active){
      if(Math.abs(e.clientX-d.x)<4||Math.abs(e.clientX-d.x)<Math.abs(e.clientY-d.y))return;
      d.active=true;
      if(document.activeElement instanceof HTMLElement)document.activeElement.blur();
      setBlank(false);
      latest.current.begin?.();
      setDragging(true);
    }
    e.preventDefault();
    const p=latest.current;
    const sensitivity=p.scrubStep??Math.min(1,p.step??1);
    const multiplier=(e.shiftKey?10:1)*(e.altKey?0.1:1);
    d.raw=Math.min(p.max??Infinity,Math.max(p.min??-Infinity,d.raw+(e.clientX-d.prevX)*sensitivity*multiplier));
    d.prevX=e.clientX;
    // Whole-number controls scrub at integer increments, decimal controls keep two digits.
    const candidate=normalize((p.step??1)>=1&&!e.altKey?Math.round(d.raw):d.raw,p);
    if(candidate!==d.last){d.last=candidate;p.onChange?.(candidate);}
  }
  function finish(e:ReactPointerEvent<HTMLDivElement>,cancel=false){
    const d=drag.current;
    if(!d||d.id!==e.pointerId)return;
    drag.current=null;
    if(d.active){latest.current.end?.();setDragging(false);}
    else if(!cancel&&!disabled()){
      node.current?.focus({preventScroll:true});
      try{node.current?.select();}catch{}
    }
    try{if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId);}catch{}
  }
  return <div className={"number-scrub "+className+(dragging?" scrubbing":"")+(readOnly?" readonly":"")}
    title={readOnly?label:`${label} · 클릭해 입력 / 좌우 드래그 · Shift 빠르게 · Alt 미세 조절`}
    onPointerDown={down} onPointerMove={move} onPointerUp={e=>finish(e)} onPointerCancel={e=>finish(e,true)} onLostPointerCapture={e=>finish(e,true)}>
    {prefix!=null&&<span className="scrub-prefix" aria-hidden="true">{prefix}</span>}
    <input ref={node} aria-label={label} type="number" inputMode={step<1||min===undefined||min<0?"decimal":"numeric"} value={prefixDraft??(blank?"":value===undefined?"":shortNumber(value))} min={min} max={max} step={step} placeholder={placeholder} readOnly={readOnly}
      onFocus={()=>{if(!readOnly)latest.current.begin?.();}}
      onBlur={()=>{
        if(!readOnly&&prefixRef.current!==null)latest.current.onChange?.(normalize(Number(prefixRef.current)));
        setPrefixValue(null);setBlank(false);if(!readOnly)latest.current.end?.();
      }}
      onChange={e=>{
        if(readOnly)return;
        if(e.target.value===""){setPrefixValue(null);setBlank(true);onEmpty?.();return;}
        const n=Number(e.target.value);
        if(Number.isFinite(n)){
          setBlank(false);
          if(min!==undefined&&n<min){setPrefixValue(e.target.value);return;}
          setPrefixValue(null);latest.current.onChange?.(normalize(n));
        }
      }}
      onKeyDown={e=>{
        if(e.key==="Enter"||e.key==="Escape"){e.preventDefault();e.currentTarget.blur();}
      }}/>
    {unit&&<span className="scrub-unit" aria-hidden="true">{unit}</span>}
  </div>;
}
