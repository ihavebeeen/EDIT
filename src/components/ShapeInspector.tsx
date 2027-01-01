import type { ShapeLayer, ShapeProps } from "../types/schema";
import { Range, Section } from "./Controls";
import { isArrow, isBubble, shapeNames } from "../lib/shapeGeometry";
export default function ShapeInspector({
  layer,
  onChange,
  begin,
  end,
}: {
  layer: ShapeLayer;
  onChange: (patch: Partial<ShapeProps>) => void;
  begin: () => void;
  end: () => void;
}) {
  const p = layer.shape;
  const a=p.artwork;
  if(a){
    const art=(patch:Partial<NonNullable<ShapeProps["artwork"]>>)=>onChange({artwork:{...a,...patch}});
    return <Section title={(layer.name??"SVG 디자인")+" · 속성"}>
      <div className="color-options">
        {([["fill","채우기"],["stroke",a.pattern?"패턴 색":"선 색"],["textColor","보조색"]] as const).filter(([key])=>key!=="textColor"||a.gradient||a.pattern==="plaid").map(([key,label])=>
          <label className="color-row" key={key}><span>{label}</span><div><input type="color" aria-label={"SVG "+label} value={p[key]} onPointerDown={begin} onBlur={end} onChange={e=>onChange({[key]:e.target.value})}/><span>{p[key].toUpperCase()}</span></div></label>)}
      </div>
      {a.pattern&&<Range label="패턴 간격" value={a.patternSize??48} min={8} max={180} unit="px" onChange={patternSize=>art({patternSize})} begin={begin} end={end}/>}
      <Range label={a.pattern?"패턴 선 두께":"선 두께"} value={p.strokeWidth} min={0} max={40} unit="px" onChange={strokeWidth=>onChange({strokeWidth})} begin={begin} end={end}/>
      {a.paint!=="stroke"&&<><label className="shape-direction-label">표면 질감
        <select aria-label="SVG 표면 질감" value={a.texture??"none"} onChange={e=>art({texture:e.target.value==="none"?undefined:e.target.value as NonNullable<typeof a.texture>})}>
          <option value="none">없음</option><option value="paper">종이</option><option value="print">인쇄 입자</option><option value="fabric">직물</option>
        </select></label>
        {a.texture&&<Range label="질감 강도" value={Math.round((a.textureStrength??.32)*100)} min={0} max={100} unit="%" onChange={v=>art({textureStrength:v/100})} begin={begin} end={end}/>}
      </>}
      <Range label="그림자" value={a.shadow??0} min={0} max={48} unit="px" onChange={shadow=>art({shadow})} begin={begin} end={end}/>
    </Section>;
  }
  return (
    <Section title={shapeNames[p.kind] + " 속성"}>
      <label className="text-edit-row">
        <span>문구</span>
        <textarea
          aria-label="도형 문구"
          value={p.text}
          rows={3}
          onFocus={begin}
          onBlur={end}
          onChange={(e) => onChange({ text: e.target.value })}
        />
      </label>
      <Range
        label="글자 크기"
        value={p.fontSize}
        min={12}
        max={140}
        unit="px"
        onChange={(fontSize) => onChange({ fontSize })}
        begin={begin}
        end={end}
      />
      <div className="color-options">
        {(
          [
            ["fill", "배경색"],
            ["textColor", "글자색"],
            ["stroke", "테두리 색"],
          ] as const
        ).map(([key, label]) => (
          <label className="color-row" key={key}>
            <span>{label}</span>
            <div>
              <input
                type="color"
                aria-label={"도형 " + label}
                value={p[key]}
                onPointerDown={begin}
                onBlur={end}
                onChange={(e) => onChange({ [key]: e.target.value })}
              />
              <span>{p[key].toUpperCase()}</span>
            </div>
          </label>
        ))}
      </div>
      <Range
        label="테두리 두께"
        value={p.strokeWidth}
        min={0}
        max={40}
        unit="px"
        onChange={(strokeWidth) => onChange({ strokeWidth })}
        begin={begin}
        end={end}
      />
      {["speech", "badge", "highlight-box", "rectangle", "grid","checker","plaid"].includes(p.kind) && (
        <Range
          label={["grid","checker","plaid"].includes(p.kind)?"패턴 간격":"모서리 곡률"}
          value={p.radius}
          min={0}
          max={200}
          unit="px"
          onChange={(radius) => onChange({ radius })}
          begin={begin}
          end={end}
        />
      )}
      {(isBubble(p.kind) || isArrow(p.kind)) && (
        <>
          <label className="shape-direction-label">
            {isArrow(p.kind) ? "화살표 방향" : "꼬리 방향"}
            <select
              aria-label="꼬리 또는 화살표 방향"
              value={p.tailDirection}
              onChange={(e) =>
                onChange({
                  tailDirection: e.target.value as ShapeProps["tailDirection"],
                })
              }
            >
              <option value="top">위</option>
              <option value="right">오른쪽</option>
              <option value="bottom">아래</option>
              <option value="left">왼쪽</option>
            </select>
          </label>
          <Range
            label={isArrow(p.kind) ? "화살촉 길이" : "꼬리 길이"}
            value={p.tailLength}
            min={8}
            max={180}
            unit="px"
            onChange={(tailLength) => onChange({ tailLength })}
            begin={begin}
            end={end}
          />
        </>
      )}
    </Section>
  );
}
