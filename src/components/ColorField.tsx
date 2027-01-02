import { useEffect, useRef, useState } from "react";

/** Accept common pasted HEX forms, and store a canonical, opaque RGB color. */
export function normalizeHex(raw: string): string | null {
  const hex=raw.trim().replace(/^#/,"");
  if(/^[0-9a-f]{6}$/i.test(hex))return "#"+hex.toLowerCase();
  if(/^[0-9a-f]{3}$/i.test(hex))return "#"+[...hex].map(c=>c+c).join("").toLowerCase();
  return null;
}

export default function ColorField({label,ariaLabel=label,value,onChange,begin,end}:{
  label:string;ariaLabel?:string;value:string;onChange:(color:string)=>void;begin?:()=>void;end?:()=>void;
}){
  const display=(normalizeHex(value)??value).toUpperCase();
  const [draft,setDraft]=useState(display);
  const [editing,setEditing]=useState(false);
  const cancel=useRef(false);
  const pickerSession=useRef(false);
  const endRef=useRef(end);endRef.current=end;
  useEffect(()=>{if(!editing)setDraft(display);},[display,editing]);
  useEffect(()=>()=>{if(pickerSession.current)endRef.current?.();},[]);
  const openPicker=()=>{if(!pickerSession.current){pickerSession.current=true;begin?.();}};
  const closePicker=()=>{if(pickerSession.current){pickerSession.current=false;end?.();}};
  const commit=()=>{
    if(!cancel.current){
      const next=normalizeHex(draft);
      if(next&&next!==normalizeHex(value))onChange(next);
      setDraft((next??display).toUpperCase());
    }else setDraft(display);
    cancel.current=false;
    setEditing(false);
  };
  return <div className="color-row inspector-property-row">
    <span className="inspector-property-label">{label}</span>
    <div className="hex-color-field">
      <input type="color" className="color-swatch" aria-label={ariaLabel} title={label+" 선택"} value={normalizeHex(value)??"#000000"}
        onPointerDown={openPicker} onFocus={openPicker} onBlur={closePicker}
        onChange={e=>onChange(e.target.value)}/>
      <input type="text" className="hex-color-input" aria-label={ariaLabel+" HEX"} title="HEX 색상 코드 (예: #1A2B3C)" spellCheck={false} autoComplete="off" autoCapitalize="characters"
        value={editing?draft:display} aria-invalid={editing&&draft.length>=6&&!normalizeHex(draft)||undefined}
        onFocus={e=>{cancel.current=false;setDraft(display);setEditing(true);e.currentTarget.select();}}
        onChange={e=>setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={e=>{if(e.key==="Enter"||e.key==="Escape"){e.preventDefault();if(e.key==="Escape")cancel.current=true;e.currentTarget.blur();}}}/>
    </div>
  </div>;
}
