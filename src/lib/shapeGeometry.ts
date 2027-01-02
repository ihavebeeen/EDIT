import type { ShapeKind, ShapeProps, ShapeLayer } from "../types/schema";
export const shapeNames: Record<ShapeKind, string> = {
  speech: "일반 말풍선",
  shout: "외침 말풍선",
  thought: "생각 말풍선",
  arrow: "직선 화살표",
  "curve-arrow": "곡선 화살표",
  badge: "배지",
  "highlight-box": "강조 박스",
  underline: "형광펜 밑줄",
  rectangle: "사각형",
  circle: "원 / 타원",
  triangle: "삼각형",
  line: "구분선",
  paper: "찢은 종이",
  scallop: "물결 테두리",
  arch: "아치",
  sparkle: "반짝이",
  grid: "격자지",
  checker: "체커보드",
  plaid: "체크 패턴",
};
export const isBasicShape = (k: ShapeKind) => ["rectangle", "circle", "triangle", "line", "paper", "scallop", "arch", "sparkle", "grid", "checker", "plaid"].includes(k);
export const isBubble = (k: ShapeKind) =>
  ["speech", "shout", "thought"].includes(k);
export const isArrow = (k: ShapeKind) => k === "arrow" || k === "curve-arrow";
export const shapeDefaults = (kind: ShapeKind): ShapeProps => ({
  kind,
  text: isBubble(kind)
    ? "문구 입력"
    : kind === "badge"
      ? "NEW"
      : kind === "highlight-box"
        ? "강조할 내용"
        : kind === "underline"
          ? "강조 문구"
          : "",
  fontSize: 42,
  fill:
    kind === "underline" ? "#d6ff73" : isArrow(kind) ? "#ccef72" : "#ffffff",
  textColor: "#182821",
  stroke: "#182821",
  strokeWidth: kind === "underline" || ["paper","scallop","arch","sparkle"].includes(kind) ? 0 : isArrow(kind) || kind === "line" ? 12 : 5,
  radius: kind === "rectangle" ? 0 : kind === "badge" ? 60 : 28,
  tailDirection: isArrow(kind) ? "right" : "bottom",
  tailLength: isBubble(kind) ? 52 : 36,
});
const limit = (n: number, min: number, max: number) =>
  Math.max(min, Math.min(max, Number.isFinite(n) ? n : min));
export const normalizeShapeProps = (p: ShapeProps): ShapeProps => {
  const fontSize = Math.round(limit(p.fontSize, 12, 140)),
    strokeWidth = Math.round(limit(p.strokeWidth, 0, 40)),
    radius = Math.round(limit(p.radius, 0, 200)),
    tailLength = Math.round(limit(p.tailLength, 8, 180));
  // Preserve immutable style identity on position/rotation updates.
  return fontSize === p.fontSize && strokeWidth === p.strokeWidth &&
    radius === p.radius && tailLength === p.tailLength
    ? p : { ...p, fontSize, strokeWidth, radius, tailLength };
};
export function shapeBounds(width: number, height: number, p: ShapeProps) {
  const pad = (p.kind==="rectangle"||p.kind==="line")&&Math.min(width,height)<20?Math.min(p.strokeWidth/2,Math.max(0,(Math.min(width,height)-1)/2)):Math.max(3, p.strokeWidth / 2 + 2),
    tail = isBubble(p.kind) ? p.tailLength : 0;
  const x = pad + (p.tailDirection === "left" ? tail : 0),
    y = pad + (p.tailDirection === "top" ? tail : 0);
  const w = Math.max(
      1,
      width - x - pad - (p.tailDirection === "right" ? tail : 0),
    ),
    h = Math.max(
      1,
      height - y - pad - (p.tailDirection === "bottom" ? tail : 0),
    );
  return { x, y, w, h, pad, tail };
}
function charWidth(c: string) {
  return /[\u1100-\u11ff\u2e80-\uffff]/u.test(c) || c.codePointAt(0)! > 0xffff
    ? 1.08
    : /\s/.test(c)
      ? 0.36
      : /[MW@%#]/.test(c)
        ? 0.95
        : 0.72;
}
export const estimateTextWidth = (s: string, size: number) =>
  Array.from(s).reduce((n, c) => n + charWidth(c) * size, 0);
export function wrapShapeText(
  text: string,
  maxWidth: number,
  size: number,
): string[] {
  if (!text) return [];
  const result: string[] = [];
  for (const paragraph of text.split("\n")) {
    let line = "";
    for (const word of paragraph.split(/\s+/)) {
      const candidate = line ? line + " " + word : word;
      if (estimateTextWidth(candidate, size) <= maxWidth) {
        line = candidate;
        continue;
      }
      if (line) {
        result.push(line);
        line = "";
      }
      for (const char of Array.from(word)) {
        if (line && estimateTextWidth(line + char, size) > maxWidth) {
          result.push(line);
          line = "";
        }
        line += char;
      }
    }
    result.push(line);
  }
  return result;
}
const shapeLayoutCache = new WeakMap<ShapeProps, { width: number; height: number; value: { b: ReturnType<typeof shapeBounds>; lines: string[]; lineHeight: number; inset: number } }>();
export function shapeTextLayout(width: number, height: number, p: ShapeProps) {
  const cached = shapeLayoutCache.get(p);
  if (cached?.width === width && cached.height === height) return cached.value;
  const b = shapeBounds(width, height, p),
    inset =
      p.kind === "shout"
        ? 40
        : p.kind === "thought"
          ? Math.max(32, b.w * 0.15)
          : Math.max(16, p.strokeWidth + 12, Math.min(50, p.radius * 0.3)),
    lines = wrapShapeText(
      p.text,
      Math.max(p.fontSize * 1.08, b.w - 2 * inset),
      p.fontSize,
    ),
    lineHeight = p.fontSize * 1.25;
  const value = { b, lines, lineHeight, inset };
  shapeLayoutCache.set(p, { width, height, value });
  return value;
}
export function fitShape(layer: ShapeLayer): ShapeLayer {
  const p = normalizeShapeProps(layer.shape);
  if (p.artwork || (isBasicShape(p.kind) && !p.text))
    return { ...layer, shape: p, width: Math.max(p.artwork?20:1, p.strokeWidth, layer.width), height: Math.max(p.artwork?20:1, p.strokeWidth, layer.height) };
  const horizontal =
      isBubble(p.kind) && ["left", "right"].includes(p.tailDirection),
    vertical = isBubble(p.kind) && ["top", "bottom"].includes(p.tailDirection);
  const width = Math.max(
    60,
    Math.round(layer.width),
    Math.ceil(
      p.fontSize * 1.1 +
        Math.max(32, p.strokeWidth * 2 + 28) +
        (horizontal ? p.tailLength : 0),
    ),
  );
  const { lines, lineHeight, inset } = shapeTextLayout(width, layer.height, p);
  const textHeight =
    lines.length * lineHeight +
    inset * 2 +
    (vertical ? p.tailLength : 0) +
    p.strokeWidth +
    8;
  const extra = isArrow(p.kind)
    ? p.tailLength + 36
    : p.kind === "underline"
      ? Math.max(18, p.strokeWidth + 14)
      : 0;
  const minH = Math.max(
    48,
    (vertical ? p.tailLength : 0) + 40,
    textHeight + extra,
  );
  return {
    ...layer,
    shape: p,
    width,
    height: Math.max(Math.round(layer.height), Math.ceil(minH)),
  };
}
