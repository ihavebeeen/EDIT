import { useState } from "react";
import type { TextMarkPatch, TextRange } from "../types/schema";
import { Section } from "./Controls";

export default function RichTextInspector({ text, label, range, onRange, onText, onFormat, begin, end }: {
  text: string;
  label: string;
  range: TextRange | null;
  onRange: (range: TextRange) => void;
  onText: (text: string) => void;
  onFormat: (patch: TextMarkPatch) => void;
  begin: () => void;
  end: () => void;
}) {
  const [color, setColor] = useState("#ceef6c");
  const [weight, setWeight] = useState(700);
  const valid = range && range.text === text && range.end > range.start;
  return <Section title="부분 텍스트 서식">
    <label className="text-edit-row"><span>문구 · 강조할 글자를 드래그해 선택</span>
      <textarea aria-label={label} rows={3} value={text} onFocus={begin} onBlur={end}
        onChange={e => onText(e.target.value)}
        onSelect={e => onRange({ start: e.currentTarget.selectionStart, end: e.currentTarget.selectionEnd, text: e.currentTarget.value })}/>
    </label>
    <div className="rich-selection" aria-live="polite" title={valid ? text.slice(range.start,range.end) : undefined}>
      {valid ? <>선택: <strong>{text.slice(range.start,range.end)}</strong></> : "캔버스 또는 문구에서 글자를 선택하세요."}
    </div>
    <div className="rich-format-row">
      <label className="color-row"><span>선택 색상</span><input type="color" aria-label="선택 색상" value={color} onChange={e=>setColor(e.target.value)}/></label>
      <button className="button secondary" disabled={!valid} onClick={()=>onFormat({color})}>선택 색상 적용</button>
    </div>
    <div className="rich-format-row">
      <label className="shape-direction-label">선택 굵기<select aria-label="선택 굵기" value={weight} onChange={e=>setWeight(Number(e.target.value))}>
        {[300,400,500,600,700,800,900].map(n=><option key={n} value={n}>{n}</option>)}
      </select></label>
      <button className="button secondary" disabled={!valid} onClick={()=>onFormat({fontWeight:weight})}>선택 굵기 적용</button>
    </div>
    <button className="button secondary rich-reset" disabled={!valid} onClick={()=>onFormat({color:null,fontWeight:null})}>선택 서식 초기화</button>
  </Section>;
}
