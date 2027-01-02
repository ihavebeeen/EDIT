import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from "react";
import type {
  Field,
  FieldBox,
  FloatingElement,
  LayerPatch,
  Point,
  Selection,
  Slide,
  TextLayer,
  TextStyle,
  TextMark,
  TextRange,
} from "../types/schema";
import ShapeGraphic from "./ShapeGraphic";
import AlphaOutline from "./AlphaOutline";
import { textRuns, rebaseMarks } from "../lib/richText";
import { ensureFontStyles } from "../lib/fontLoader";
import { textCSS } from "../lib/textStyle";
import { legacyCrop, isImageLayer } from "../types/schema";
import { validSourceRegion, photoClip, sourceWindow, photoFrameStyle } from "../lib/photoWindow";
import { Move, ImagePlus } from "lucide-react";

export type CanvasHandlers = {
  select: (s: Selection) => void;
  pickLayer?: (id:string,extend:boolean)=>string[];
  moveLayers?: (patches:{id:string;x:number;y:number}[])=>void;
  begin: () => void;
  end: () => void;
  field: (field: Field, text: string) => void;
  offset: (field: Field, p: Point) => void;
  layer: (id: string, p: LayerPatch) => void;
  textLayer: (id: string, text: string) => void;
  textRange: (target: Exclude<Selection, { kind: "photo" } | null>, range: TextRange) => void;
  fitResult: (id: string, size: number, overflow: boolean) => void;
  photo: (x: number, y: number) => void;
  enterCrop?: (id:string)=>void;
  replacePhotoFrame?: (id:string)=>void;
};
type Props = {
  slide: Slide;
  height: number;
  urls: Record<string, string>;
  scale?: number;
  interactive?: boolean;
  guides?: boolean;
  selection?: Selection;
  selectedLayerIds?: string[];
  cropLayerId?:string;
  handlers?: CanvasHandlers;
  textSelection?: {kind:"field"|"layer";id:string;range:TextRange}|null;
};
type Guide = { axis: "x" | "y"; pos: number };
type Bounds = { x: number; y: number; w: number; h: number };
const editableMode = (() => {
  const el = document.createElement("div");
  try { el.contentEditable = "plaintext-only"; return "plaintext-only" as const; }
  catch { return "true" as const; }
})();
const clamp = (n: number, min: number, max: number) =>
  Math.min(max, Math.max(min, n));
/** Inline runs share the editor's base style; selection highlighting is display-only. */
function paintText(el:HTMLElement,text:string,marks?:TextMark[],range?:TextRange|null,baseSize?:number,baseUnderline=false){
  const active=range?.text===text&&range.end>range.start?range:null;
  const underlineOverride=!!marks?.some(m=>m.underline!==undefined);
  const nodes:Node[]=[];
  for(const run of textRuns(text,marks)){
    const points=[...new Set([run.start,run.end,...(active?[active.start,active.end].filter(n=>n>run.start&&n<run.end):[])])].sort((a,b)=>a-b);
    for(let i=0;i<points.length-1;i++){
      const start=points[i],end=points[i+1],highlight=!!active&&start>=active.start&&end<=active.end;
      const css=textCSS(run);
      if(run.fontSize!==undefined)css.fontSize=baseSize?(run.fontSize/baseSize)+"em":run.fontSize+"px";
      if(run.letterSpacing!==undefined)css.letterSpacing=run.letterSpacing+"px";
      if(underlineOverride)css.textDecoration=(run.underline??baseUnderline)?"underline":"none";
      const styled=Object.values(css).some(v=>v!==undefined)||highlight;
      if(!styled){nodes.push(document.createTextNode(text.slice(start,end)));continue;}
      const span=document.createElement("span");span.textContent=text.slice(start,end);
      Object.assign(span.style,Object.fromEntries(Object.entries(css).filter(([,v])=>v!==undefined)));
      if(highlight)span.className="retained-text-selection";
      // A stable hook for inspection/export parity; it never changes the document text.
      if(run.fontSize!==undefined)span.dataset.fontSize=String(run.fontSize);
      nodes.push(span);
    }
  }
  el.replaceChildren(...nodes);
}
function selectedRange(el: HTMLElement): TextRange | null {
  const selection = window.getSelection();
  if (!selection || !selection.rangeCount) return null;
  const range = selection.getRangeAt(0);
  if (!el.contains(range.startContainer) || !el.contains(range.endContainer)) return null;
  // Canonical text nodes preserve newlines. During browser-generated block edits,
  // measure rendered prefixes to account for line breaks as well.
  function offset(node: Node, n: number) {
    const prefix = document.createRange();
    prefix.selectNodeContents(el);
    prefix.setEnd(node, n);
    if (el.querySelector("div,br,p")) {
      const scratch = document.createElement("div");
      scratch.style.cssText = "position:fixed;left:-99999px;white-space:pre-wrap;visibility:hidden";
      scratch.append(prefix.cloneContents());
      document.body.append(scratch);
      const length = scratch.innerText.length;
      scratch.remove();
      return length;
    }
    return prefix.toString().length;
  }
  return { start: offset(range.startContainer, range.startOffset), end: offset(range.endContainer, range.endOffset), text: el.innerText.replace(/\r/g,"") };
}
function useTextPaint(text:string,marks:TextMark[]|undefined,editable:boolean,range?:TextRange|null,baseSize?:number,baseUnderline=false) {
  const ref=useRef<HTMLDivElement>(null),composing=useRef(false);
  useLayoutEffect(()=>{
    const el=ref.current;
    if(el&&document.activeElement!==el)paintText(el,text,marks,range,baseSize,baseUnderline);
  },[text,marks,editable,range,baseSize,baseUnderline]);
  return {ref,composing};
}
function fitText(el: HTMLElement, cap: number, enabled: boolean, minimum=1) {
  cap = Math.max(1, Math.round(cap));
  const set = (size: number) => { el.style.fontSize = size + "px"; };
  const fits = () => el.scrollHeight <= el.clientHeight && el.scrollWidth <= el.clientWidth;
  set(cap);
  let size = cap;
  if (enabled && !fits()) {
    let lo = Math.min(cap,Math.max(1,Math.round(minimum))), hi = cap - 1;
    size = lo;
    while (lo <= hi) {
      const mid = Math.floor((lo + hi) / 2);
      set(mid);
      if (fits()) { size = mid; lo = mid + 1; }
      else hi = mid - 1;
    }
    set(size);
  }
  const overflow = !fits();
  el.dataset.effectiveFontSize = String(size);
  el.dataset.textOverflow = String(overflow);
  return { size, overflow };
}
function TextField({
  field,
  text,
  offset,
  interactive,
  selected,
  handlers,
  onMove,
  list,
  typography,
  marks,
  box,
  range,
}: {
  field: Field;
  text: string;
  offset: Point;
  interactive: boolean;
  selected: boolean;
  handlers?: CanvasHandlers;
  onMove: (e: ReactPointerEvent, field: Field) => void;
  list?: boolean;
  typography?: Partial<TextStyle>;
  marks?: TextMark[];
  box?: FieldBox;
  range?: TextRange|null;
}) {
  const editable = interactive && !!handlers;
  const { ref, composing } = useTextPaint(text, marks, editable, range, undefined, !!typography?.underline);
  useEffect(()=>{void Promise.all([ensureFontStyles(typography?.fontFamily),...(marks??[]).map(m=>ensureFontStyles(m.fontFamily))]).catch(console.warn);},[typography?.fontFamily,marks]);
  const remember = () => {
    const range = ref.current && selectedRange(ref.current);
    if (range) handlers?.textRange({ kind: "field", id: field }, range);
  };
  useEffect(() => {
    if (!editable || !selected) return;
    const changed = () => {
      const r = ref.current && selectedRange(ref.current);
      if (r && r.end > r.start) handlers?.textRange({ kind: "field", id: field }, r);
    };
    document.addEventListener("selectionchange", changed);
    return () => document.removeEventListener("selectionchange", changed);
  }, [editable, selected, handlers, field]);
  const input = (el: HTMLElement) => handlers?.field(field, el.innerText.replace(/\r/g, ""));
  // Read-only and interactive modes have identical element structure and dimensions.
  return (
    <div
      className={
        "flow-field field-" +
        field +
        (list ? " field-list" : "") +
        (selected ? " element-selected" : "") +
        (!text ? " field-empty" : "")
      }
      data-element={field}
      style={{ transform: "translate(" + offset.x + "px," + offset.y + "px)", ...textCSS(typography), ...(marks?.some(m=>m.underline!==undefined)?{textDecoration:"none"}:{}), ...(box?.width?{width:box.width,maxWidth:"none"}:{}), ...(box?.height?{height:box.height}:{}) }}
      onPointerDown={(e) => {
        if (editable) {
          e.stopPropagation();
          handlers.select({ kind: "field", id: field });
          if (e.target === e.currentTarget) onMove(e, field);
        }
      }}
      onDoubleClick={(e) => {
        if (editable) {
          e.stopPropagation();
          handlers.begin();
          handlers.offset(field, { x: 0, y: 0 });
          handlers.end();
        }
      }}
    >
      <div
        ref={ref}
        className="field-text"
        style={{textWrap:typography?.wrap==="natural"?"wrap":typography?.wrap==="balanced"?"balance":undefined,...(box?.height?{height:"100%",overflow:"hidden"}:{})}}
        contentEditable={editable ? editableMode : false}
        suppressContentEditableWarning
        spellCheck={false}
        data-placeholder={
          field === "title"
            ? "제목"
            : field === "body"
              ? "본문"
              : field === "subtitle"
                ? "소제목"
                : "키워드"
        }
        onFocus={() => {
          if (editable) {
            handlers.select({ kind: "field", id: field });
            handlers.begin();
          }
        }}
        onBlur={() => {
          if (editable && ref.current) {
            const next = ref.current.innerText.replace(/\r/g, "");
            if (next !== text) input(ref.current);
            paintText(ref.current, next, rebaseMarks(text, next, marks), range, undefined, !!typography?.underline);
            handlers.end();
          }
        }}
        onInput={e => { if (editable && !composing.current) input(e.currentTarget); }}
        onCompositionStart={() => { composing.current = true; }}
        onCompositionEnd={e => { composing.current = false; if (editable) input(e.currentTarget); }}
        onMouseUp={editable ? remember : undefined}
        onKeyUp={editable ? remember : undefined}
        onPaste={(e) => {
          if (editable) {
            e.preventDefault();
            document.execCommand(
              "insertText",
              false,
              e.clipboardData.getData("text/plain"),
            );
          }
        }}
        onKeyDown={(e) => {
          if (editable) e.stopPropagation();
        }}
      />
      {editable && selected && (
        <button
          className="flow-move"
          aria-label="텍스트 이동"
          title="드래그하여 이동 · 더블클릭 초기화"
          contentEditable={false}
          onPointerDown={(e) => onMove(e, field)}
        >
          <Move size={28} />
        </button>
      )}
    </div>
  );
}
function FreeText({ layer, interactive, selected, handlers, range }: {
  layer: TextLayer; interactive: boolean; selected: boolean; handlers?: CanvasHandlers; range?:TextRange|null;
}) {
  const [editing, setEditing] = useState(false);
  const editable = interactive && selected && !layer.locked && editing;
  const { ref, composing } = useTextPaint(layer.text, layer.marks, editable, range, layer.textStyle.fontSize, layer.textStyle.underline);
  const report = useRef(handlers?.fitResult);
  report.current = handlers?.fitResult;
  useLayoutEffect(() => {
    let cancelled = false;
    const measure = () => {
      if (!ref.current || cancelled) return;
      const {size, overflow} = fitText(ref.current, layer.textStyle.fontSize, !!layer.autoFit,layer.minAutoFontSize);
      if (interactive && selected) report.current?.(layer.id, size, overflow);
    };
    measure();
    // Load the selected family before the final fit, not the fallback metrics.
    void Promise.all([ensureFontStyles(layer.textStyle.fontFamily),...(layer.marks??[]).map(m=>ensureFontStyles(m.fontFamily))]).then(async()=>{
      const el=ref.current;if(!el||cancelled)return;
      const css=getComputedStyle(el);
      await Promise.all([document.fonts.load(css.fontWeight+" "+css.fontSize+" "+css.fontFamily,layer.text||"한글"),...Array.from(el.querySelectorAll("span")).map(span=>{const c=getComputedStyle(span);return document.fonts.load(c.fontWeight+" "+c.fontSize+" "+c.fontFamily,span.textContent||"한글");})]);
      await document.fonts.ready;
      measure();
    }).catch(console.warn);
    return () => { cancelled = true; };
  }, [layer.text, layer.marks, layer.width, layer.height, layer.textStyle, layer.autoFit, layer.minAutoFontSize, editable, selected, interactive, layer.id]);
  useEffect(() => { if (editable) ref.current?.focus(); }, [editable]);
  useEffect(() => { if (!selected || layer.locked) setEditing(false); }, [selected, layer.locked]);
  const remember = () => {
    const range = ref.current && selectedRange(ref.current);
    if (range) handlers?.textRange({ kind: "layer", id: layer.id }, range);
  };
  useEffect(() => {
    if (!editable) return;
    const changed = () => {
      const r = ref.current && selectedRange(ref.current);
      if (r && r.end > r.start) handlers?.textRange({ kind: "layer", id: layer.id }, r);
    };
    document.addEventListener("selectionchange", changed);
    return () => document.removeEventListener("selectionchange", changed);
  }, [editable, handlers, layer.id]);
  const input = (el: HTMLElement) => handlers?.textLayer(layer.id, el.innerText.replace(/\r/g, ""));
  return <div
    ref={ref}
    className={"free-text-content" + (editable ? " editing" : "")}
    style={{ ...textCSS(layer.textStyle), ...(layer.marks?.some(m=>m.underline!==undefined)?{textDecoration:"none"}:{}), opacity: layer.opacity, transform: layer.flipX||layer.flipY?`scale(${layer.flipX?-1:1}, ${layer.flipY?-1:1})`:undefined }}
    aria-label={editable ? "자유 텍스트 직접 편집" : undefined}
    role={editable ? "textbox" : undefined}
    contentEditable={editable ? editableMode : false}
    suppressContentEditableWarning
    spellCheck={false}
    onDoubleClick={interactive && !layer.locked ? e => {
      e.stopPropagation(); handlers?.select({ kind: "layer", id: layer.id }); setEditing(true);
    } : undefined}
    onPointerDown={editable ? e => e.stopPropagation() : undefined}
    onFocus={editable ? () => handlers?.begin() : undefined}
    onBlur={editable ? () => {
      if (ref.current) {
        const text = ref.current.innerText.replace(/\r/g, "");
        if (text !== layer.text) input(ref.current);
        paintText(ref.current, text, rebaseMarks(layer.text, text, layer.marks), range, layer.textStyle.fontSize, layer.textStyle.underline);
      }
      handlers?.end(); setEditing(false);
    } : undefined}
    onInput={editable ? e => { if (!composing.current) input(e.currentTarget); } : undefined}
    onCompositionStart={() => { composing.current = true; }}
    onCompositionEnd={e => { composing.current = false; if (editable) input(e.currentTarget); }}
    onMouseUp={editable ? remember : undefined}
    onKeyUp={editable ? remember : undefined}
    onKeyDown={editable ? e => { e.stopPropagation(); if (e.key === "Escape") e.currentTarget.blur(); } : undefined}
    onPaste={editable ? e => { e.preventDefault(); document.execCommand("insertText", false, e.clipboardData.getData("text/plain")); } : undefined}
  />;
}
const MemoTextField = memo(TextField);
const MemoFreeText = memo(FreeText, (a, b) => {
  const x = a.layer, y = b.layer;
  return a.interactive === b.interactive && a.selected === b.selected && a.handlers === b.handlers && a.range===b.range &&
    x.id === y.id && x.text === y.text && x.marks === y.marks && x.textStyle === y.textStyle &&
    x.width === y.width && x.height === y.height && x.autoFit === y.autoFit && x.minAutoFontSize === y.minAutoFontSize &&
    x.opacity === y.opacity && x.locked === y.locked && x.flipX === y.flipX && x.flipY === y.flipY;
});
function SlideCanvas({
  slide,
  height,
  urls,
  scale = 1,
  interactive = false,
  guides = false,
  selection = null,
  selectedLayerIds,
  cropLayerId,
  handlers,
  textSelection,
}: Props) {
  const root = useRef<HTMLDivElement>(null);
  const [snapGuides, updateSnapGuides] = useState<Guide[]>([]);
  const setSnapGuides = useCallback((next: Guide[]) => {
    updateSnapGuides(prev => prev.length === next.length && prev.every((g, i) => g.axis === next[i].axis && g.pos === next[i].pos) ? prev : next);
  }, []);
  const cancelDrag = useRef<(() => void) | null>(null);
  useEffect(() => () => cancelDrag.current?.(), [slide.id]);
  const { style, layout } = slide;
  const isSelected = (kind: "field" | "layer", id: string) =>
    interactive && selection?.kind === kind && selection.id === id;
  const getBounds = (el: Element): Bounds => {
    const r = el.getBoundingClientRect(),
      base = root.current!.getBoundingClientRect();
    return {
      x: (r.left - base.left) / scale,
      y: (r.top - base.top) / scale,
      w: r.width / scale,
      h: r.height / scale,
    };
  };
  function targets(id: string) {
    const x = [60, 540, 1020],
      y = [75, height / 2, height - 75];
    root.current?.querySelectorAll("[data-element]").forEach((el) => {
      if (
        el.getAttribute("data-element") === id ||
        el.classList.contains("field-empty")
      )
        return;
      const b = getBounds(el);
      x.push(b.x, b.x + b.w / 2, b.x + b.w);
      y.push(b.y, b.y + b.h / 2, b.y + b.h);
    });
    return { x, y };
  }
  function snap(
    b: Bounds,
    dx: number,
    dy: number,
    t: { x: number[]; y: number[] },
    alt: boolean,
  ) {
    if (alt) {
      setSnapGuides([]);
      return { dx, dy };
    }
    const found: Guide[] = [];
    function axis(
      start: number,
      size: number,
      delta: number,
      values: number[],
      a: "x" | "y",
    ) {
      let best = 6.001,
        adjust = 0,
        pos = 0;
      for (const v of values)
        for (const p of [start, start + size / 2, start + size]) {
          const diff = v - (p + delta);
          if (Math.abs(diff) < best) {
            best = Math.abs(diff);
            adjust = diff;
            pos = v;
          }
        }
      if (best <= 6) {
        found.push({ axis: a, pos });
        return delta + adjust;
      }
      return delta;
    }
    const result = {
      dx: axis(b.x, b.w, dx, t.x, "x"),
      dy: axis(b.y, b.h, dy, t.y, "y"),
    };
    setSnapGuides(found);
    return result;
  }
  function drag(
    e: ReactPointerEvent,
    move: (dx: number, dy: number, ev: PointerEvent) => void,
  ) {
    if (!handlers || e.button !== 0 || !e.isPrimary) return;
    e.preventDefault();
    e.stopPropagation();
    (document.activeElement as HTMLElement)?.blur();
    cancelDrag.current?.();
    handlers.begin();
    const sx = e.clientX,
      sy = e.clientY;
    const pointerId = e.pointerId;
    const target = e.pointerType === "mouse" && e.target instanceof Element ? e.target : e.currentTarget;
    // Mouse double-click must reach the editable child, not the wrapper.
    // Preserve the wrapper capture for touch gestures.
    try { target.setPointerCapture(pointerId); } catch { /* window events remain the fallback */ }
    let pending: PointerEvent | null = null, frame = 0;
    const flush = () => {
      frame = 0;
      const ev = pending;
      pending = null;
      if (ev) move((ev.clientX - sx) / scale, (ev.clientY - sy) / scale, ev);
    };
    const onMove = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      pending = ev;
      if (!frame) frame = requestAnimationFrame(flush);
    };
    const cleanup = (commit: boolean) => {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      // Commit the last pointermove synchronously even if pointerup precedes rAF.
      if (commit) flush();
      else pending = null;
      try { if (target.hasPointerCapture(pointerId)) target.releasePointerCapture(pointerId); } catch {}
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      cancelDrag.current = null;
      if (commit) setSnapGuides([]);
      handlers.end();
    };
    const end = (ev: PointerEvent) => {
      if (ev.pointerId === pointerId) cleanup(true);
    };
    cancelDrag.current = () => cleanup(false);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
  }
  function moveField(e: ReactPointerEvent, field: Field) {
    if (!handlers) return;
    const el = root.current!.querySelector('[data-element="' + field + '"]')!;
    const b = getBounds(el),
      t = targets(field),
      p = slide.offsets[field];
    handlers.select({ kind: "field", id: field });
    drag(e, (dx, dy, ev) => {
      const s = snap(b, dx, dy, t, ev.altKey);
      handlers.offset(field, { x: p.x + s.dx, y: p.y + s.dy });
    });
  }
  function moveLayer(e: ReactPointerEvent, l: FloatingElement) {
    if (!handlers || l.locked || l.hidden) return;
    if(e.button!==0)return;
    const ids=handlers.pickLayer?handlers.pickLayer(l.id,e.shiftKey):(handlers.select({kind:"layer",id:l.id}),[l.id]);
    if(e.shiftKey){e.preventDefault();e.stopPropagation();return;}
    if(cropLayerId===l.id&&isImageLayer(l)){
      const crop=l.crop??legacyCrop,el=root.current?.querySelector<HTMLImageElement>('[data-element="'+l.id+'"] .layer-image-crop img');
      const ratio=el&&el.naturalWidth&&el.naturalHeight?(crop.fit==="contain"?Math.min(l.width/el.naturalWidth,l.height/el.naturalHeight):Math.max(l.width/el.naturalWidth,l.height/el.naturalHeight)):1;
      const wx=Math.max(1,(el?.naturalWidth||l.width)*ratio*crop.zoom-l.width),hy=Math.max(1,(el?.naturalHeight||l.height)*ratio*crop.zoom-l.height);
      const angle=l.rotation*Math.PI/180,cos=Math.cos(angle),sin=Math.sin(angle);
      drag(e,(dx,dy)=>handlers.layer(l.id,{crop:{...crop,x:clamp(crop.x-(dx*cos+dy*sin)*(l.flipX?-1:1)*100/wx,0,100),y:clamp(crop.y-(-dx*sin+dy*cos)*(l.flipY?-1:1)*100/hy,0,100)}}));
      return;
    }
    const group=slide.floating.filter(layer=>ids.includes(layer.id)&&!layer.locked&&!layer.hidden);
    if(group.length>1&&handlers.moveLayers){
      drag(e,(dx,dy)=>handlers.moveLayers?.(group.map(layer=>({id:layer.id,x:layer.x+dx,y:layer.y+dy}))));
      return;
    }
    const el = root.current!.querySelector('[data-element="' + l.id + '"]')!,
      b = getBounds(el),
      t = targets(l.id);
    drag(e, (dx, dy, ev) => {
      const s = snap(b, dx, dy, t, ev.altKey);
      handlers.layer(l.id, { x: l.x + s.dx, y: l.y + s.dy });
    });
  }
  function resize(
    e: ReactPointerEvent,
    l: FloatingElement,
    sx: number,
    sy: number,
  ) {
    if (!handlers || l.locked || l.hidden) return;
    const a = (l.rotation * Math.PI) / 180,
      c = Math.cos(a),
      s = Math.sin(a),
      ratio = l.width / l.height;
    const t = targets(l.id);
    drag(e, (dx, dy, ev) => {
      let localX = dx * c + dy * s,
        localY = -dx * s + dy * c;
      if (!ev.altKey && l.rotation % 360 === 0) {
        const gx = l.x + (sx > 0 ? l.width : 0) + dx,
          gy = l.y + (sy > 0 ? l.height : 0) + dy;
        const xx = t.x.reduce(
            (p, v) => (Math.abs(v - gx) < Math.abs(p - gx) ? v : p),
            Infinity,
          ),
          yy = t.y.reduce(
            (p, v) => (Math.abs(v - gy) < Math.abs(p - gy) ? v : p),
            Infinity,
          );
        const gs: Guide[] = [];
        if (Math.abs(xx - gx) <= 6) {
          localX += xx - gx;
          gs.push({ axis: "x", pos: xx });
        }
        if (Math.abs(yy - gy) <= 6) {
          localY += yy - gy;
          gs.push({ axis: "y", pos: yy });
        }
        setSnapGuides(gs);
      } else setSnapGuides([]);
      const min=l.kind==="shape"?1:20;
      let w = Math.max(min, l.width + sx * localX),
        h = Math.max(min, l.height + sy * localY);
      if (ev.shiftKey || l.lockAspect) {
        if (
          Math.abs(w - l.width) / l.width >
          Math.abs(h - l.height) / l.height
        ) {
          w = Math.max(min, min * ratio, w);
          h = w / ratio;
        } else {
          h = Math.max(min, min / ratio, h);
          w = h * ratio;
        }
      }
      const cx = (sx * (w - l.width)) / 2,
        cy = (sy * (h - l.height)) / 2;
      handlers.layer(l.id, {
        x: l.x + l.width / 2 + cx * c - cy * s - w / 2,
        y: l.y + l.height / 2 + cx * s + cy * c - h / 2,
        width: w,
        height: h,
      });
    });
  }
  function rotate(e: ReactPointerEvent, l: FloatingElement) {
    if (!handlers || l.locked || l.hidden) return;
    const r = root.current!.getBoundingClientRect(),
      cx = r.left + (l.x + l.width / 2) * scale,
      cy = r.top + (l.y + l.height / 2) * scale;
    const start = Math.atan2(e.clientY - cy, e.clientX - cx);
    drag(e, (_dx, _dy, ev) => {
      const angle =
        l.rotation +
        ((Math.atan2(ev.clientY - cy, ev.clientX - cx) - start) * 180) /
          Math.PI;
      handlers.layer(l.id, {
        rotation: ev.shiftKey ? Math.round(angle / 15) * 15 : angle,
      });
    });
  }
  function movePhoto(e: ReactPointerEvent) {
    if (!handlers) return;
    handlers.select({ kind: "photo" });
    const b = getBounds(e.currentTarget);
    drag(e, (dx, dy) =>
      handlers.photo(
        clamp(slide.photo.x - (dx / b.w) * 100 * (slide.photo.flipX ? -1 : 1), 0, 100),
        clamp(slide.photo.y - (dy / b.h) * 100 * (slide.photo.flipY ? -1 : 1), 0, 100),
      ),
    );
  }
  const moveFieldRef = useRef(moveField);
  useLayoutEffect(() => { moveFieldRef.current = moveField; });
  const moveFieldStable = useCallback((e: ReactPointerEvent, id: Field) => moveFieldRef.current(e, id), []);
  const field = (id: Field) => (
    <MemoTextField
      key={id + "-" + slide.id}
      field={id}
      text={slide.content[id]}
      offset={slide.offsets[id]}
      interactive={interactive}
      selected={isSelected("field", id)}
      handlers={handlers}
      onMove={moveFieldStable}
      list={layout === "list" && id === "body"}
      typography={slide.fieldStyles?.[id]}
      marks={slide.fieldMarks?.[id]}
      range={textSelection?.kind==="field"&&textSelection.id===id?textSelection.range:null}
      box={slide.fieldBoxes?.[id]}
    />
  );
  const hasSlot = [
    "split-top",
    "split-bottom",
    "split-left",
    "split-right",
    "full-bg",
  ].includes(layout);
  const photo = (
    <div
      className={
        "photo-slot" +
        (interactive && selection?.kind === "photo" ? " element-selected" : "")
      }
      data-element="photo"
      onPointerDown={interactive ? movePhoto : undefined}
    >
      {slide.photo.assetId && urls[slide.photo.assetId] ? (
        <div className="photo-image-flip" style={{ transform: `scale(${slide.photo.flipX ? -1 : 1}, ${slide.photo.flipY ? -1 : 1})` }}><img
          draggable={false}
          src={urls[slide.photo.assetId]}
          alt=""
          style={{
            objectPosition: slide.photo.x + "% " + slide.photo.y + "%",
            transform: "scale(" + slide.photo.zoom + ")",
            transformOrigin: slide.photo.x + "% " + slide.photo.y + "%",
          }}
        /></div>
      ) : (
        <div className="photo-placeholder">
          <ImagePlus size={64} />
          <span>사진을 추가하세요</span>
        </div>
      )}
    </div>
  );
  return (
    <div
      ref={root}
      className={
        "slide-canvas layout-" + layout + (interactive ? " interactive" : "")
      }
      style={
        {
          width: 1080,
          height,
          background: style.background,
          color: style.color,
          ...(interactive ? { "--touch-target": Math.min(240, Math.max(48, 34 / scale)) + "px", "--touch-visual": Math.min(90, Math.max(25, 11 / scale)) + "px" } : {}),
          "--slide-accent": style.accent,
          "--slide-title": style.titleSize + "px",
          "--slide-body": style.bodySize + "px",
          "--slide-letter": style.letterSpacing + "px",
          "--slide-line": style.lineHeight,
          "--slide-px": style.paddingX + "px",
          "--slide-py": style.paddingY + "px",
          "--slide-align": style.align,
        } as CSSProperties
      }
      onPointerDown={(e) => {
        if (interactive && e.target === e.currentTarget) handlers?.select(null);
      }}
    >
      {layout === "full-bg" && photo}
      {layout !== "freeform" && <div className="slide-inner">
        {hasSlot &&
          layout !== "full-bg" &&
          ["split-top", "split-left"].includes(layout) &&
          photo}
        <div
          className="slide-copy"
          onPointerDown={(e) => {
            if (interactive && e.target === e.currentTarget)
              handlers?.select(null);
          }}
        >
          <div className="slide-top">
            {field("subtitle")}
            <span className="slide-mark">
              <i />
              <i />
              <i />
            </span>
          </div>
          <div className="slide-main">
            {layout === "quote" && <div className="quote-mark">“</div>}
            {field("title")}
            {field("body")}
          </div>
          <div className="slide-footer">
            <div className="slide-rule" />
            {field("keyword")}
          </div>
        </div>
        {hasSlot &&
          layout !== "full-bg" &&
          ["split-bottom", "split-right"].includes(layout) &&
          photo}
      </div>}
      {slide.floating.filter(l => !l.hidden).map((l) => (
        <div
          key={l.id}
          data-element={l.id}
          className={
            "floating-layer" + (cropLayerId===l.id?" cropping-layer":"") + (l.locked ? " layer-locked" : "") +
            (isSelected("layer", l.id) && !(selectedLayerIds&&selectedLayerIds.length>1) ? " element-selected" : selectedLayerIds?.includes(l.id)&&selectedLayerIds.length>1?" layer-multiselected":"")
          }
          style={{
            left: l.x,
            top: l.y,
            width: l.width,
            height: l.height,
            transform: "rotate(" + l.rotation + "deg)",
          }}
          onPointerDown={interactive ? (e) => moveLayer(e, l) : undefined}
          onDoubleClick={interactive&&isImageLayer(l)&&!l.locked ? e=>{e.stopPropagation();if(urls[l.assetId])handlers?.enterCrop?.(l.id);else handlers?.replacePhotoFrame?.(l.id);} : undefined}
        >
          {l.kind === "text" ? (
            <MemoFreeText layer={l} interactive={interactive} selected={isSelected("layer", l.id)&&!(selectedLayerIds&&selectedLayerIds.length>1)} handlers={handlers} range={textSelection?.kind==="layer"&&textSelection.id===l.id?textSelection.range:null}/>
          ) : l.kind === "shape" ? (
            <div className="shape-layer-content" style={{transform:l.flipX||l.flipY?`scale(${l.flipX?-1:1}, ${l.flipY?-1:1})`:undefined}}>
              <ShapeGraphic width={l.width} height={l.height} props={l.shape} opacity={l.opacity}/>
            </div>
          ) : (
            <>
            {!!l.outline&&l.outline.width>0&&urls[l.assetId]&&<AlphaOutline layer={l} url={urls[l.assetId]}/>}
            <div className="layer-image-crop" style={{ opacity:l.opacity,clipPath:photoClip(l), ...photoFrameStyle(l), transform: `scale(${l.flipX ? -1 : 1}, ${l.flipY ? -1 : 1})` }}>
              {urls[l.assetId] ? (() => {
                const r=validSourceRegion(l.sourceRegion),crop=l.crop??legacyCrop;
                const origin=crop.x+"% "+crop.y+"%";
                return r?<div style={{position:"relative",width:"100%",height:"100%",overflow:"hidden",transform:"scale("+crop.zoom+")",transformOrigin:origin}}>
                  <img draggable={false} src={urls[l.assetId]} alt="" style={sourceWindow(r)}/>
                </div>:<img draggable={false} src={urls[l.assetId]} alt="" style={{objectFit:crop.fit,objectPosition:origin,transform:"scale("+crop.zoom+")",transformOrigin:origin}}/>;
              })() : l.frame ? <div className="native-photo-frame" aria-label="사진 프레임">
                <div className="native-photo-frame-art" />
                {interactive && !isSelected("layer",l.id) && <span><ImagePlus size={38}/> 사진 넣기</span>}
              </div> : <div className="missing-template-image"><span>{l.assetId.startsWith("template-slot-")?"사진 자리":"이미지 등록 필요"}</span></div>}

            </div></>
          )}
          {isSelected("layer",l.id)&&!(selectedLayerIds&&selectedLayerIds.length>1)&&!l.locked&&l.kind!=="shape"&&l.kind!=="text"&&l.frame&&!urls[l.assetId]&&
            <button type="button" className="frame-photo-action" onPointerDown={e=>e.stopPropagation()}
              onClick={e=>{e.stopPropagation();handlers?.replacePhotoFrame?.(l.id);}}>
              <ImagePlus size={32}/>{l.assetId?"사진 바꾸기":"사진 넣기"}
            </button>}
          {cropLayerId===l.id&&<span className="crop-mode-label">사진 위치 드래그 · Esc 완료</span>}
          {cropLayerId!==l.id&&isSelected("layer", l.id) && !(selectedLayerIds&&selectedLayerIds.length>1) && !l.locked && (
            <>
              <div className="rotate-stem" />
              <button
                className="rotate-handle"
                aria-label="회전"
                onPointerDown={(e) => rotate(e, l)}
              />
              {([-1, 1] as const).flatMap((x) =>
                ([-1, 1] as const).map((y) => (
                  <button
                    key={x + ":" + y}
                    className={
                      "resize-handle " +
                      (x < 0 ? "left" : "right") +
                      " " +
                      (y < 0 ? "top" : "bottom")
                    }
                    aria-label="크기 조절"
                    onPointerDown={(e) => resize(e, l, x, y)}
                  />
                )),
              )}
            </>
          )}
        </div>
      ))}
      {interactive && guides && (
        <div className="canvas-guides">
          <div className="safe-box" />
          {height === 1350 && (
            <>
              <div className="crop-line left" />
              <div className="crop-line right" />
            </>
          )}
          <div className="icon-zone">아이콘 회피</div>
        </div>
      )}
      {interactive &&
        snapGuides.map((g, i) => (
          <div
            key={i}
            className={"snap-guide " + g.axis}
            style={g.axis === "x" ? { left: g.pos } : { top: g.pos }}
          />
        ))}
    </div>
  );
}

export default memo(SlideCanvas);
