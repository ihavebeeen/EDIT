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
