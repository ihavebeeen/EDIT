import { type ReactNode } from "react";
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
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
  unit?: string;
  begin?: () => void;
  end?: () => void;
}) {
  return (
    <div className="range-control">
      <div className="range-label">
        <label>{label}</label>
        <div className="number-field">
          <input
            aria-label={label + " 값"}
            type="number"
            value={Math.round(value*100)/100}
            min={min}
            max={max}
            step={step}
            onFocus={begin}
            onBlur={end}
            onChange={(e) => {
              if (e.target.value !== "") {
                const n = Number(e.target.value);
                if (Number.isFinite(n))
                  onChange(Math.max(min, Math.min(max, n)));
              }
            }}
          />
          {unit && <span>{unit}</span>}
        </div>
      </div>
      <input
        aria-label={label}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onPointerDown={begin}
        onPointerUp={end}
        onPointerCancel={end}
        onKeyDown={begin}
        onKeyUp={end}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </div>
  );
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
  return (
    <section className="inspector-section">
      <div className="section-heading">
        <h3>{title}</h3>
        {action}
      </div>
      {children}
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
    <div className="layout-options">
      {layouts.map((l) => (
        <button
          key={l}
          className={"layout-option" + (l === value ? " chosen" : "")}
          onClick={() => onChange(l)}
          title={l}
        >
          <LayoutIcon layout={l} />
          <span>{layoutNames[l]}</span>
        </button>
      ))}
    </div>
  );
}
