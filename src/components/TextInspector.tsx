import { useEffect } from "react";
import { ensureFontStyles } from "../lib/fontLoader";
import { type FontFamily, type TextStyle } from "../types/schema";
import { fontInfo, fontOptions, typePresets } from "../lib/textStyle";
import { Range, Section } from "./Controls";
import { AlignLeft, AlignCenter, AlignRight, Italic, Underline } from "lucide-react";

export default function TextInspector({ title, value, onChange, begin, end, onReset, onStraighten, box, hidePrimary }:{
  title: string;
  value: TextStyle;
  onChange: (patch: Partial<TextStyle>) => void;
  begin: () => void;
  end: () => void;
  onReset?: () => void;
  onStraighten?: () => void;
  box?: boolean;
  hidePrimary?: boolean;
}) {
  useEffect(()=>{void ensureFontStyles(value.fontFamily).catch(console.warn);},[value.fontFamily]);
  const font=fontInfo[value.fontFamily ?? "sans"]??fontInfo.sans;
  return <Section title={title} action={onReset && <button className="text-button" onClick={onReset}>스타일 초기화</button>}>
    <div className="type-preset-row" aria-label="타이포그래피 스타일">
      {typePresets.map(p=><button key={p.name} type="button" className="button secondary" onClick={()=>onChange(p.style)}>{p.name}</button>)}
    </div>
    {!hidePrimary&&<><label className="shape-direction-label">서체
      <select aria-label="서체" value={value.fontFamily ?? "sans"} onChange={e=>{
        const fontFamily=e.target.value as FontFamily, weights=fontInfo[fontFamily].weights;
        onChange({fontFamily,...(weights?{fontWeight:weights.reduce((best,w)=>Math.abs(w-value.fontWeight)<Math.abs(best-value.fontWeight)?w:best)}:{})});
      }}>
        {fontOptions.map(id=><option key={id} value={id}>{fontInfo[id].name}</option>)}
      </select>
    </label>
    <div className="font-preview" style={{fontFamily:font.stack,fontWeight:font.weights?.includes(value.fontWeight)?value.fontWeight:font.weights?.[0]??value.fontWeight}}>
      <span>한 장면, 하나의 이야기</span><small>{font.use}</small>
    </div>
    <Range label="개별 글자 크기" value={value.fontSize} min={12} max={240} unit="px" onChange={fontSize=>onChange({fontSize})} begin={begin} end={end} />
    </>}
    <label className="shape-direction-label">글자 굵기
      <select aria-label="글자 굵기" value={value.fontWeight} onChange={e=>onChange({fontWeight:Number(e.target.value)})}>
        {[...new Set([...(font.weights??[100,200,300,400,450,500,600,650,700,750,800,900]),value.fontWeight])].sort((a,b)=>a-b).map(n=><option key={n} value={n}>{n} {n===400?"Regular":n===700?"Bold":n===900?"Black":""}</option>)}
      </select>
    </label>
    <Range label="개별 자간" value={value.letterSpacing} min={-12} max={24} unit="px" step={0.5} onChange={letterSpacing=>onChange({letterSpacing})} begin={begin} end={end} />
    <Range label="개별 행간" value={value.lineHeight} min={0.8} max={3} step={0.05} onChange={lineHeight=>onChange({lineHeight})} begin={begin} end={end} />
    <label className="color-row"><span>개별 글자색</span><div><input type="color" aria-label="개별 글자색" value={value.color} onPointerDown={begin} onBlur={end} onChange={e=>onChange({color:e.target.value})}/><span>{value.color.toUpperCase()}</span></div></label>
    <div className="alignment-row"><label>텍스트 정렬</label><div className="segmented align-segment">
      {(["left","center","right"] as const).map(a=><button type="button" key={a} aria-label={"개별 "+a+" 정렬"} aria-pressed={value.align===a} className={value.align===a?"selected":""} onClick={()=>onChange({align:a})}>{a==="left"?<AlignLeft size={16}/>:a==="center"?<AlignCenter size={16}/>:<AlignRight size={16}/>}</button>)}
    </div></div>
    {box&&<><div className="alignment-row"><label>박스 세로 정렬</label><div className="segmented type-align">
      {(["top","center","bottom"] as const).map((a,i)=><button key={a} type="button" aria-pressed={(value.verticalAlign??"top")===a} onClick={()=>onChange({verticalAlign:a})}>{["상","중","하"][i]}</button>)}
    </div></div></>}
    <div className="alignment-row"><label>줄바꿈</label><div className="segmented type-align">
      <button type="button" aria-pressed={(value.wrap??(box?"natural":"balanced"))==="natural"} onClick={()=>onChange({wrap:"natural"})}>자연</button>
      <button type="button" aria-pressed={(value.wrap??(box?"natural":"balanced"))==="balanced"} onClick={()=>onChange({wrap:"balanced"})}>균형</button>
    </div></div>
    <div className="layer-tools text-format-buttons">
      <button className="button secondary" aria-pressed={value.italic} onClick={()=>onChange({italic:!value.italic})}><Italic size={15}/> 기울임</button>
      <button className="button secondary" aria-pressed={value.underline} onClick={()=>onChange({underline:!value.underline})}><Underline size={15}/> 밑줄</button>
      {onStraighten&&<button type="button" className="button secondary" onClick={onStraighten}>기울기 0°</button>}
    </div>
  </Section>;
}
