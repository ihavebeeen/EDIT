import { memo } from "react";
import type { ShapeProps } from "../types/schema";
import {
  isArrow,
  estimateTextWidth,
  shapeTextLayout,
} from "../lib/shapeGeometry";
type Point = { x: number; y: number };
const n = (v: number) => Math.round(v * 100) / 100;
const point = (p: Point) => n(p.x) + " " + n(p.y);
function bubblePath(x: number, y: number, w: number, h: number, p: ShapeProps) {
  const right = x + w,
    bottom = y + h,
    dir = p.tailDirection,
    t = p.tailLength,
    tailW = Math.min(62, Math.max(6, Math.min(w, h) * 0.22)),
    r = Math.max(
      0,
      Math.min(
        p.radius,
        w / 2,
        h / 2,
        ((dir === "top" || dir === "bottom" ? w : h) - tailW) / 2,
      ),
    );
  const midX = x + w * 0.65,
    midY = y + h * 0.64;
  const mx = Math.min(right - r - tailW / 2, Math.max(x + r + tailW / 2, midX)),
    my = Math.min(bottom - r - tailW / 2, Math.max(y + r + tailW / 2, midY));
  const top =
    dir === "top"
      ? "L" +
        (mx - tailW / 2) +
        " " +
        y +
        " L" +
        mx +
        " " +
        (y - t) +
        " L" +
        (mx + tailW / 2) +
        " " +
        y
      : "";
  const rt =
    dir === "right"
      ? "L" +
        right +
        " " +
        (my - tailW / 2) +
        " L" +
        (right + t) +
        " " +
        my +
        " L" +
        right +
        " " +
        (my + tailW / 2)
      : "";
  const bot =
    dir === "bottom"
      ? "L" +
        (mx + tailW / 2) +
        " " +
        bottom +
        " L" +
        mx +
        " " +
        (bottom + t) +
        " L" +
        (mx - tailW / 2) +
        " " +
        bottom
      : "";
  const lt =
    dir === "left"
      ? "L" +
        x +
        " " +
        (my + tailW / 2) +
        " L" +
        (x - t) +
        " " +
        my +
        " L" +
        x +
        " " +
        (my - tailW / 2)
      : "";
  return `M ${x + r} ${y} ${top} H ${right - r} Q ${right} ${y} ${right} ${y + r} ${rt} V ${bottom - r} Q ${right} ${bottom} ${right - r} ${bottom} ${bot} H ${x + r} Q ${x} ${bottom} ${x} ${bottom - r} ${lt} V ${y + r} Q ${x} ${y} ${x + r} ${y} Z`;
}
function ShapeGraphic({
  width,
  height,
  props: p,
  opacity = 1,
}: {
  width: number;
  height: number;
  props: ShapeProps;
  opacity?: number;
}) {
  const { b, lines, lineHeight } = shapeTextLayout(width, height, p),
    { x, y, w, h } = b,
    cx = x + w / 2,
    cy = y + h / 2;
  const stroke = p.strokeWidth > 0 ? p.stroke : "none",
    paint = {
      fill: p.fill,
      stroke,
      strokeWidth: p.strokeWidth,
      strokeLinejoin: "round" as const,
    };
  const labelBlock = lines.length ? lines.length * lineHeight + 16 : 0;
  const labelY = isArrow(p.kind) && lines.length ? y + labelBlock / 2 : cy;
  const text = (
    <text
      x={cx}
      y={labelY - ((lines.length - 1) * lineHeight) / 2}
      fill={p.textColor}
      fontFamily="Pretendard Variable, Pretendard, sans-serif"
      fontSize={p.fontSize}
      fontWeight={650}
      textAnchor="middle"
      dominantBaseline="central"
    >
      {lines.map((line, i) => (
        <tspan x={cx} dy={i === 0 ? 0 : lineHeight} key={i}>
          {line || " "}
        </tspan>
      ))}
    </text>
  );
  let graphic;
  if (p.kind === "speech")
    graphic = <path d={bubblePath(x, y, w, h, p)} {...paint} />;
  else if (p.kind === "shout") {
    const points = Array.from({ length: 28 }, (_, i) => {
      const a = (i * Math.PI) / 14 - Math.PI / 2,
        r = i % 2 === 0 ? 1 : 0.83;
      return {
        x: cx + ((Math.cos(a) * w) / 2) * r,
        y: cy + ((Math.sin(a) * h) / 2) * r,
      };
    });
    const tip =
      p.tailDirection === "top"
        ? { x: cx, y: y - b.tail }
        : p.tailDirection === "bottom"
          ? { x: cx, y: y + h + b.tail }
          : p.tailDirection === "left"
            ? { x: x - b.tail, y: cy }
            : { x: x + w + b.tail, y: cy };
    const i =
      p.tailDirection === "top"
        ? 0
        : p.tailDirection === "right"
          ? 7
          : p.tailDirection === "bottom"
            ? 14
            : 21;
    points[i] = tip;
    graphic = <polygon points={points.map(point).join(" ")} {...paint} />;
  } else if (p.kind === "thought") {
    const a =
      p.tailDirection === "top"
        ? -Math.PI / 2
        : p.tailDirection === "right"
          ? 0
          : p.tailDirection === "left"
            ? Math.PI
            : Math.PI / 2;
    const boundary = {
      x: cx + (Math.cos(a) * w) / 2,
      y: cy + (Math.sin(a) * h) / 2,
    };
    graphic = (
      <>
        <ellipse cx={cx} cy={cy} rx={w / 2} ry={h / 2} {...paint} />
        {[0.3, 0.72].map((t, i) => (
          <circle
            key={i}
            cx={boundary.x + Math.cos(a) * b.tail * t}
            cy={boundary.y + Math.sin(a) * b.tail * t}
            r={Math.max(3, Math.min(b.tail * 0.16 * (1 - i * 0.35), 18))}
            {...paint}
          />
        ))}
      </>
    );
  } else if (isArrow(p.kind)) {
    const a =
      p.tailDirection === "left"
        ? Math.PI
        : p.tailDirection === "top"
          ? -Math.PI / 2
          : p.tailDirection === "bottom"
            ? Math.PI / 2
            : 0;
    // Direction is applied to a coordinate-space path, never by stretching an SVG.
    const horizontal =
      p.tailDirection === "left" || p.tailDirection === "right";
    const arrowHeight = Math.max(20, h - labelBlock);
    const len = Math.max(
        12,
        (horizontal ? w : arrowHeight) - p.strokeWidth - 8,
      ),
      head = Math.min(p.tailLength, Math.max(5, len * 0.3)),
      spread = Math.max(8, head * 0.53),
      dx = Math.cos(a),
      dy = Math.sin(a);
    const center = { x: cx, y: y + labelBlock + arrowHeight / 2 },
      start = { x: center.x - (dx * len) / 2, y: center.y - (dy * len) / 2 },
      end = { x: center.x + (dx * len) / 2, y: center.y + (dy * len) / 2 },
      base = { x: end.x - dx * head, y: end.y - dy * head };
    const bend =
      p.kind === "curve-arrow"
        ? Math.min(75, (horizontal ? arrowHeight : w) * 0.23)
        : 0;
    const path =
      p.kind === "arrow"
        ? `M ${point(start)} L ${point(base)}`
        : `M ${point(start)} Q ${point({ x: center.x + dy * bend, y: center.y - dx * bend })} ${point(base)}`;
    graphic = (
      <>
        <path
          d={path}
          fill="none"
          stroke={p.strokeWidth ? p.stroke : p.fill}
          strokeWidth={Math.max(2, p.strokeWidth)}
          strokeLinecap="round"
        />
        <polygon
          points={[
            end,
            { x: base.x - dy * spread, y: base.y + dx * spread },
            { x: base.x + dy * spread, y: base.y - dx * spread },
          ]
            .map(point)
            .join(" ")}
          fill={p.fill}
          stroke={stroke}
          strokeWidth={Math.min(p.strokeWidth, 4)}
          strokeLinejoin="round"
        />
      </>
    );
  } else if (p.kind === "underline") {
    const bars = lines.length ? lines : [""];
    graphic = (
      <g>
        {bars.map((line, i) => {
          const baseline =
            cy - ((bars.length - 1) * lineHeight) / 2 + i * lineHeight;
          const barWidth = line
            ? Math.min(w, estimateTextWidth(line, p.fontSize) + 18)
            : w;
          const left = cx - barWidth / 2,
            right = cx + barWidth / 2,
            bar = Math.max(10, Math.min(36, lineHeight * 0.36)),
            top = baseline + lineHeight * 0.13;
          return (
            <path
              key={i}
              d={`M ${left} ${top} Q ${cx} ${top - 5} ${right} ${top} L ${right} ${top + bar} Q ${cx} ${top + bar - 5} ${left} ${top + bar} Z`}
              {...paint}
            />
          );
        })}
      </g>
    );
  } else if (p.kind === "circle")
    graphic = <ellipse cx={cx} cy={cy} rx={w / 2} ry={h / 2} {...paint} />;
  else if (p.kind === "triangle")
    graphic = <polygon points={`${cx},${y} ${x + w},${y + h} ${x},${y + h}`} {...paint} />;
  else if (p.kind === "line")
    graphic = <line x1={x} y1={cy} x2={x + w} y2={cy} stroke={p.strokeWidth ? p.stroke : p.fill} strokeWidth={Math.max(1, p.strokeWidth)} strokeLinecap="round" />;
  else
    graphic = (
      <rect
        x={x}
        y={y}
        width={w}
        height={h}
        rx={Math.min(p.radius, h / 2, w / 2)}
        {...paint}
      />
    );
  return (
    <svg
      className="shape-graphic"
      xmlns="http://www.w3.org/2000/svg"
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      aria-label={p.text || p.kind}
      role="img"
      style={{
        opacity,
        display: "block",
        width: "100%",
        height: "100%",
        overflow: "hidden",
      }}
    >
      {graphic}
      {text}
    </svg>
  );
}

export default memo(ShapeGraphic);
