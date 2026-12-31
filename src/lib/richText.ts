import type { TextMark, TextMarkPatch } from "../types/schema";

// Ranges use UTF-16 offsets, matching the browser's Range and textarea selection APIs.
function compact(marks: TextMark[]): TextMark[] {
  const result: TextMark[] = [];
  for (const mark of marks) {
    if (mark.start >= mark.end || (!mark.color && !mark.fontWeight)) continue;
    const last = result.at(-1);
    if (last && last.end === mark.start && last.color === mark.color && last.fontWeight === mark.fontWeight)
      last.end = mark.end;
    else result.push({ ...mark });
  }
  return result;
}
export function formatRange(text: string, marks: TextMark[] = [], start: number, end: number, patch: TextMarkPatch): TextMark[] {
  start = Math.max(0, Math.min(text.length, Math.round(start)));
  end = Math.max(start, Math.min(text.length, Math.round(end)));
  if (start === end) return marks;
  const boundaries = [...new Set([0, text.length, start, end, ...marks.flatMap(m => [m.start, m.end])])].filter(n => n >= 0 && n <= text.length).sort((a,b) => a-b);
  return compact(boundaries.slice(0,-1).map((a,i) => {
    const b = boundaries[i+1], previous = marks.find(m => m.start <= a && m.end >= b);
    const active = a >= start && b <= end;
    const color = active && patch.color !== undefined ? patch.color && /^#[a-f\d]{6}$/i.test(patch.color) ? patch.color : undefined : previous?.color;
    const fontWeight = active && patch.fontWeight !== undefined ? patch.fontWeight && patch.fontWeight >= 100 && patch.fontWeight <= 900 ? Math.round(patch.fontWeight) : undefined : previous?.fontWeight;
    return { start: a, end: b, color, fontWeight };
  }));
}

// Preserve unchanged spans around a single contiguous edit; inserted text inherits
// the formatting only when it is inside an existing formatted range.
export function rebaseMarks(before: string, after: string, marks: TextMark[] = []): TextMark[] {
  if (before === after || !marks.length) return marks;
  let start = 0, suffix = 0;
  while (start < Math.min(before.length, after.length) && before[start] === after[start]) start++;
  while (suffix < Math.min(before.length, after.length) - start && before[before.length-1-suffix] === after[after.length-1-suffix]) suffix++;
  const oldEnd = before.length-suffix, newEnd = after.length-suffix, delta = newEnd-oldEnd;
  const pieces: TextMark[] = [];
  for (const m of marks) {
    if (m.start < start) pieces.push({ ...m, end: Math.min(m.end,start) });
    if (m.start < start && m.end > start && newEnd > start) pieces.push({ ...m, start, end:newEnd });
    if (m.end > oldEnd) pieces.push({ ...m, start: Math.max(m.start,oldEnd)+delta, end:m.end+delta });
  }
  return compact(pieces.sort((a,b) => a.start-b.start));
}
export function textRuns(text: string, marks: TextMark[] = []) {
  const runs: { text: string; color?: string; fontWeight?: number }[] = [];
  let at = 0;
  for (const mark of marks) {
    const start = Math.max(at, Math.min(text.length, mark.start)), end = Math.max(start, Math.min(text.length, mark.end));
    if (start > at) runs.push({ text: text.slice(at,start) });
    if (end > start) runs.push({ text: text.slice(start,end), color: mark.color, fontWeight: mark.fontWeight });
    at = end;
  }
  if (at < text.length) runs.push({ text: text.slice(at) });
  return runs;
}
