import { useState, type ReactNode } from "react";
import { ChevronDown, ChevronRight, CornerDownRight, Square, Crop, MoveHorizontal, MoveVertical, ZoomIn, Type } from "lucide-react";
import NumberScrub from "./NumberScrub";
import { layouts, type Layout } from "../types/schema";
export const layoutNames: Record<Layout, string> = {
  cover: "표지",
  "text-only": "텍스트",
  "split-top": "상단 이미지",
  "split-bottom": "하단 이미지",
  "split-left": "좌측 이미지",
  "split-right": "우측 이미지",
  "full-bg": "전체 배경",
  list: "리스트",
  quote: "인용",
  outro: "마무리",
  freeform: "자유 배치",
};
export function LayoutIcon({ layout }: { layout: Layout }) {
  return (
    <span className={"layout-icon mini-" + layout}>
      <i />
      <b />
      <em />
    </span>
  );
}
export function Range({
  label,
  inputLabel,
  mixed = false,
  value,
  min,
  max,
  step = 1,
  onChange,
  unit = "",
  begin,
  end,
}: {
  label: string;
  inputLabel?: string;
  mixed?: boolean;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
  unit?: string;
  begin?: () => void;
  end?: () => void;
}) {
  const Icon=label.includes("곡률")?CornerDownRight:label.includes("테두리")||label.includes("두께")?Square:label==="크롭 X"||label==="X 위치"?MoveHorizontal:label==="크롭 Y"||label==="Y 위치"?MoveVertical:label.includes("확대")?ZoomIn:label.includes("글자 크기")||label.endsWith("크기")?Type:label.includes("크롭")?Crop:undefined;
  return <div className="range-control scrub-property-row">
    <span className="scrub-label">{label}</span>
    <NumberScrub label={inputLabel??label+" 값"} value={mixed?undefined:value} fallback={value} placeholder={mixed?"혼합":undefined} min={min} max={max} step={step} scrubStep={step<1?Math.min(step,.01):step} unit={unit}
      prefix={Icon?<Icon size={13}/>:undefined} onChange={onChange} begin={begin} end={end}/>
  </div>;
}
export function Section({
  title,
  action,
  children,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  const [open,setOpen]=useState(true);
  return (
    <section className="inspector-section">
      <div className="section-heading">
        <h3><button type="button" className="section-collapse" aria-expanded={open} onClick={()=>setOpen(v=>!v)}>{title}{open?<ChevronDown size={12}/>:<ChevronRight size={12}/>}</button></h3>
        {action}
      </div>
      {open&&children}
    </section>
  );
}
export function LayoutPicker({
  value,
  onChange,
}: {
  value: Layout;
  onChange: (v: Layout) => void;
}) {
  return (
    <label className="layout-select-row">
      <span className="layout-select-preview" aria-hidden="true"><LayoutIcon layout={value}/></span>
      <select aria-label="배치 프리셋" value={value} onChange={e=>onChange(e.target.value as Layout)}>
        {layouts.map(l=><option key={l} value={l}>{layoutNames[l]}</option>)}
      </select>
    </label>
  );
}
