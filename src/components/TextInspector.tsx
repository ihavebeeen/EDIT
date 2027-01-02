import { useEffect, type ReactNode } from "react";
import { ensureFontStyles } from "../lib/fontLoader";
import { type FontFamily, type TextStyle } from "../types/schema";
import { fontInfo, fontOptions, typePresets } from "../lib/textStyle";
import { Range, Section } from "./Controls";
import ColorField from "./ColorField";
import { AlignLeft, AlignCenter, AlignRight, AlignStartHorizontal, AlignCenterHorizontal, AlignEndHorizontal, Italic, Underline } from "lucide-react";

export default function TextInspector({ title, value, onChange, begin, end, onReset, onStraighten, box, extras }:{
  title: string;
  value: TextStyle;
  onChange: (patch: Partial<TextStyle>) => void;
  begin: () => void;
  end: () => void;
  onReset?: () => void;
  onStraighten?: () => void;
  box?: boolean;
  extras?: ReactNode;
}) {
  useEffect(()=>{void ensureFontStyles(value.fontFamily).catch(console.warn);},[value.fontFamily]);
  const font=fontInfo[value.fontFamily ?? "sans"]??fontInfo.sans;
  return <Section title={title} action={onReset && <button className="text-button" onClick={onReset}>스타일 초기화</button>}>
    <div className="type-preset-control">
      <div className="inspector-property-label">스타일 프리셋</div>
      <div className="type-preset-row" aria-label="타이포그래피 스타일">
        {typePresets.map(p=><button key={p.name} type="button" className="button secondary" onClick={()=>onChange(p.style)}>{p.name}</button>)}
      </div>
    </div>
    <label className="shape-direction-label">글꼴
      <select aria-label={box?"빠른 글꼴":"서체"} value={value.fontFamily ?? "sans"} onChange={e=>{
        const fontFamily=e.target.value as FontFamily, weights=fontInfo[fontFamily].weights;
        onChange({fontFamily,...(weights?{fontWeight:weights.reduce((best,w)=>Math.abs(w-value.fontWeight)<Math.abs(best-value.fontWeight)?w:best)}:{})});
      }}>
        {fontOptions.map(id=><option key={id} value={id}>{fontInfo[id].name}</option>)}
      </select>
    </label>
    <label className="shape-direction-label">굵기
      <select aria-label="글자 굵기" value={value.fontWeight} onChange={e=>onChange({fontWeight:Number(e.target.value)})}>
        {[...new Set([...(font.weights??[100,200,300,400,450,500,600,650,700,750,800,900]),value.fontWeight])].sort((a,b)=>a-b).map(n=><option key={n} value={n}>{n} {n===400?"Regular":n===700?"Bold":n===900?"Black":""}</option>)}
      </select>
    </label>
    <Range label="글자 크기" inputLabel={box?"글자 크기":"개별 글자 크기 값"} value={value.fontSize} min={12} max={240} unit="px" onChange={fontSize=>onChange({fontSize})} begin={begin} end={end}/>
    <Range label="자간" inputLabel="개별 자간 값" value={value.letterSpacing} min={-12} max={24} unit="px" step={0.5} onChange={letterSpacing=>onChange({letterSpacing})} begin={begin} end={end}/>
    <Range label="행간" inputLabel="개별 행간 값" value={value.lineHeight} min={0.8} max={3} step={0.05} onChange={lineHeight=>onChange({lineHeight})} begin={begin} end={end}/>
    <ColorField label="글자색" ariaLabel={box?"빠른 글자색":"개별 글자색"} value={value.color} onChange={color=>onChange({color})} begin={begin} end={end}/>
    <div className="alignment-row"><span>가로 정렬</span><div className="segmented align-segment">
      {(["left","center","right"] as const).map(a=><button type="button" key={a} title={a==="left"?"왼쪽":a==="center"?"가운데":"오른쪽"} aria-label={"개별 "+a+" 정렬"} aria-pressed={value.align===a} className={value.align===a?"selected":""} onClick={()=>onChange({align:a})}>{a==="left"?<AlignLeft size={16}/>:a==="center"?<AlignCenter size={16}/>:<AlignRight size={16}/>}</button>)}
    </div></div>
    {box&&<div className="alignment-row"><span>세로 정렬</span><div className="segmented type-align">
      {([[AlignStartHorizontal,"top","상"],[AlignCenterHorizontal,"center","중"],[AlignEndHorizontal,"bottom","하"]] as const).map(([Icon,a,label])=><button key={a} type="button" title={label} aria-label={label} aria-pressed={(value.verticalAlign??"top")===a} onClick={()=>onChange({verticalAlign:a})}><Icon size={16}/></button>)}
    </div></div>}
    <div className="alignment-row"><span>줄바꿈</span><div className="segmented type-align">
      <button type="button" aria-pressed={(value.wrap??(box?"natural":"balanced"))==="natural"} onClick={()=>onChange({wrap:"natural"})}>자연</button>
      <button type="button" aria-pressed={(value.wrap??(box?"natural":"balanced"))==="balanced"} onClick={()=>onChange({wrap:"balanced"})}>균형</button>
    </div></div>
    <div className="alignment-row"><span>서식</span><div className="segmented text-format-segment">
      <button type="button" aria-pressed={value.italic} aria-label="기울임" title="기울임" onClick={()=>onChange({italic:!value.italic})}><Italic size={15}/></button>
      <button type="button" aria-pressed={value.underline} aria-label="밑줄" title="밑줄" onClick={()=>onChange({underline:!value.underline})}><Underline size={15}/></button>
      {onStraighten&&<button type="button" title="기울기 초기화" aria-label="기울기 0°" onClick={onStraighten}>0°</button>}
    </div></div>
    {extras}
  </Section>;
}
