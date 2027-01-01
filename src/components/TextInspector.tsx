import { fontFamilies, type FontFamily, type TextStyle } from "../types/schema";
import { Range, Section } from "./Controls";
import { AlignLeft, AlignCenter, AlignRight, Italic, Underline } from "lucide-react";

export default function TextInspector({ title, value, onChange, begin, end, onReset }:{
  title: string;
  value: TextStyle;
  onChange: (patch: Partial<TextStyle>) => void;
  begin: () => void;
  end: () => void;
  onReset?: () => void;
}) {
  return <Section title={title} action={onReset && <button className="text-button" onClick={onReset}>스타일 초기화</button>}>
    <label className="shape-direction-label">서체
      <select aria-label="서체" value={value.fontFamily ?? "sans"} onChange={e=>onChange({fontFamily:e.target.value as FontFamily})}>
        {fontFamilies.map((font,i)=><option key={font} value={font}>{["산세리프","세리프","볼드 디스플레이","모노스페이스","라운드","스크립트"][i]}</option>)}
      </select>
    </label>
    <Range label="개별 글자 크기" value={value.fontSize} min={12} max={240} unit="px" onChange={fontSize=>onChange({fontSize})} begin={begin} end={end} />
    <label className="shape-direction-label">글자 굵기
      <select aria-label="글자 굵기" value={value.fontWeight} onChange={e=>onChange({fontWeight:Number(e.target.value)})}>
        {[300,400,450,500,600,650,700,800,900].map(n=><option key={n} value={n}>{n} {n===400?"Regular":n===700?"Bold":n===900?"Black":""}</option>)}
      </select>
    </label>
    <Range label="개별 자간" value={value.letterSpacing} min={-12} max={24} unit="px" step={0.5} onChange={letterSpacing=>onChange({letterSpacing})} begin={begin} end={end} />
    <Range label="개별 행간" value={value.lineHeight} min={0.8} max={3} step={0.05} onChange={lineHeight=>onChange({lineHeight})} begin={begin} end={end} />
    <label className="color-row"><span>개별 글자색</span><div><input type="color" aria-label="개별 글자색" value={value.color} onPointerDown={begin} onBlur={end} onChange={e=>onChange({color:e.target.value})}/><span>{value.color.toUpperCase()}</span></div></label>
    <div className="alignment-row"><label>텍스트 정렬</label><div className="segmented align-segment">
      {(["left","center","right"] as const).map(a=><button type="button" key={a} aria-label={"개별 "+a+" 정렬"} aria-pressed={value.align===a} className={value.align===a?"selected":""} onClick={()=>onChange({align:a})}>{a==="left"?<AlignLeft size={16}/>:a==="center"?<AlignCenter size={16}/>:<AlignRight size={16}/>}</button>)}
    </div></div>
    <div className="layer-tools text-format-buttons">
      <button className="button secondary" aria-pressed={value.italic} onClick={()=>onChange({italic:!value.italic})}><Italic size={15}/> 기울임</button>
      <button className="button secondary" aria-pressed={value.underline} onClick={()=>onChange({underline:!value.underline})}><Underline size={15}/> 밑줄</button>
    </div>
  </Section>;
}
