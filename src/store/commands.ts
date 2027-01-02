import {
  blankSlide,
  defaultStyle,
  uid,
  type Draft,
  type TemplateRef,
  type Slide,
  type Layout,
  type Field,
  type FieldBox,
  type Point,
  type SlideStyle,
  type FloatingElement,
  type Media,
  type Photo,
  type LayerPatch,
  type ShapeKind,
  type ShapeProps,
  type ShapeLayer,
  type AssetCatalog,
  type AssetMeta,
  type ImportMode,
  defaultCrop,
  legacyCrop,
  baseTextStyle,
  characterStyleKeys,
  isImageLayer,
  type TextStyle,
  type TextLayer,
  type TextMarkPatch,
  type AlignTarget,
} from "../types/schema";
import { focusCrop } from "../lib/smartCrop";
import { fitShape, shapeDefaults } from "../lib/shapeGeometry";
import { formatRange, rebaseMarks, clearCharacterOverrides, splitTextStyle } from "../lib/richText";
import { reflowOpinionSlide, opinionPhoto, pauseOpinionLayout, replaceOpinionPhoto, hasOpinionSlots } from "../lib/opinionLayout";
const rounded = (n: number) => Math.round(n);
const roundedAngle = (n:number) => Math.round(n*100)/100;
const change = (d: Draft, id: string, fn: (s: Slide) => Slide): Draft => ({
  ...d,
  slides: d.slides.map((s) => (s.id === id ? fn(s) : s)),
});
export const addSlide = (
  d: Draft,
  afterId?: string,
  slide = blankSlide(),
): Draft => {
  const i = afterId
    ? d.slides.findIndex((s) => s.id === afterId) + 1
    : d.slides.length;
  return {
    ...d,
    slides: [...d.slides.slice(0, i), slide, ...d.slides.slice(i)],
  };
};
/** Add chosen template pages as a single undo step, keeping current edited pages. */
export const applyTemplatePages = (d:Draft, source:Draft, ref:TemplateRef, afterId:string|undefined, replace=false):Draft => {
  const resized=setRatio(source,d.height);
  if(!resized.slides.length)return d;
  const newSlides=resized.slides.map(s=>({...structuredClone(s),id:uid(),floating:s.floating.map(l=>({...structuredClone(l),id:uid()}))}));
  const i=d.slides.findIndex(s=>s.id===afterId);
  const pos=i<0?d.slides.length:replace?i:i+1;
  return {...addMedia(d,resized.media),template:ref,slides:[
    ...d.slides.slice(0,pos),...newSlides,...d.slides.slice(pos+(replace&&i>=0?1:0))
  ]};
};
export const createTemplateDraft = (source:Draft,ref:TemplateRef,name:string):Draft =>
  ({...source,template:ref,name});
export const duplicateSlide = (d: Draft, id: string): Draft => {
  const s = d.slides.find((s) => s.id === id);
  return s
    ? addSlide(d, id, {
        ...structuredClone(s),
        id: uid(),
        floating: s.floating.map((x) => ({ ...x, id: uid() })),
      })
    : d;
};
export const deleteSlide = (d: Draft, id: string): Draft =>
  d.slides.length > 1
    ? { ...d, slides: d.slides.filter((s) => s.id !== id) }
    : d;
export const reorderSlides = (d: Draft, from: number, to: number): Draft => {
  if (
    from === to ||
    from < 0 ||
    to < 0 ||
    from >= d.slides.length ||
    to >= d.slides.length
  )
    return d;
  const slides = [...d.slides];
  slides.splice(to, 0, slides.splice(from, 1)[0]);
  return { ...d, slides };
};
export const updateSlideContent = (
  d: Draft,
  id: string,
  patch: Partial<Slide["content"]>,
) => change(d, id, (s) => {
  const fieldMarks = { ...s.fieldMarks };
  for (const field of Object.keys(patch) as Field[]) {
    if (patch[field] !== undefined && fieldMarks[field]?.length)
      fieldMarks[field] = rebaseMarks(s.content[field], patch[field]!, fieldMarks[field]);
  }
  return { ...s, content: { ...s.content, ...patch }, fieldMarks };
});
export const applyLayoutPreset = (d: Draft, id: string, layout: Layout) =>
  change(d, id, (s) => ({ ...(layout!=="freeform"?pauseOpinionLayout(s):s), layout }));
export const updateSlideStyle = (
  d: Draft,
  id: string,
  patch: Partial<SlideStyle>,
) => change(d, id, (s) => ({ ...s, style: { ...s.style, ...patch } }));
export const resetSlideStyle = (d: Draft, id: string) =>
  change(d, id, (s) => ({
    ...s,
    style: { ...defaultStyle },
    offsets: blankSlide().offsets,
    fieldStyles: {},
    fieldMarks: {},
    fieldBoxes: {},
  }));
export const setFieldBox=(d:Draft,id:string,field:Field,patch:FieldBox|null):Draft=>
  change(d,id,s=>{
    const boxes={...s.fieldBoxes};
    if(patch===null){delete boxes[field];}
    else{
      const box={...boxes[field]};
      for(const k of ["width","height"] as const)if(k in patch){
        const value=patch[k];if(value===undefined)delete box[k];
        else if(Number.isFinite(value))box[k]=Math.max(20,Math.min(2880,rounded(value)));
      }
      boxes[field]=box;
    }
    return {...s,fieldBoxes:boxes};
  });
export const setElementOffset = (
  d: Draft,
  id: string,
  field: Field,
  p: Point,
) =>
  change(d, id, (s) => ({
    ...s,
    offsets: { ...s.offsets, [field]: { x: rounded(p.x), y: rounded(p.y) } },
  }));
const normalize = (l: FloatingElement): FloatingElement => {
  const geometry = {
    ...l,
    x: rounded(l.x),
    y: rounded(l.y),
    width: Math.max(l.kind==="shape"?1:20, rounded(l.width)),
    height: Math.max(l.kind==="shape"?1:20, rounded(l.height)),
    rotation: roundedAngle(l.rotation),
    opacity: Math.max(0, Math.min(1, l.opacity)),
  };
  if (geometry.kind === "shape") return fitShape(geometry);
  if (geometry.kind === "text") return geometry;
  const crop = geometry.crop ?? legacyCrop;
  return {
    ...geometry,
    kind: "image",
    crop: {
      ...crop,
      x: Math.max(0, Math.min(100, rounded(crop.x))),
      y: Math.max(0, Math.min(100, rounded(crop.y))),
      zoom: Math.max(1, Math.min(5, crop.zoom)),
    },
  };
};
export const addFloatingElement = (
  d: Draft,
  id: string,
  element: FloatingElement,
) =>
  change(d, id, (s) => ({
    ...s,
    floating: [...s.floating, normalize(isImageLayer(element)&&!element.photoEffects?{...element,photoEffects:d.media.find(m=>m.id===element.assetId)?.photoEffects}:element)],
  }));
export const updateFloatingElement = (
  d: Draft,
  id: string,
  layerId: string,
  patch: LayerPatch,
) => {
  const { crop, flipX, flipY, frame, mask, sourceRegion, outline, ...geometryPatch } = patch;
  return change(d, id, (s) => {
    const target=s.floating.find(l=>l.id===layerId);
    const manual=target&&!target.locked&&!target.hidden&&(["x","y","width","height","rotation"] as const).some(k=>geometryPatch[k]!==undefined&&(k==="rotation"?roundedAngle(geometryPatch[k]!):rounded(geometryPatch[k]!))!==target[k]);
    return {
    ...(manual?pauseOpinionLayout(s,target):s),
    floating: s.floating.map((l) => {
      if (l.id !== layerId || l.locked || l.hidden) return l;
      const next = { ...geometryPatch };
      // Numeric input and pointer resizing use the same persistent ratio.
      if (l.lockAspect && (next.width !== undefined || next.height !== undefined)) {
        const ratio = l.width / l.height, min=l.kind==="shape"?1:20;
        if (next.width !== undefined) {
          next.width = Math.max(min, min * ratio, next.width);
          next.height = next.width / ratio;
        } else {
          next.height = Math.max(min, min / ratio, next.height!);
          next.width = next.height * ratio;
        }
      }
      let updated = normalize(isImageLayer(l)
        ? { ...l, ...next, crop: crop ?? l.crop, flipX: flipX ?? l.flipX, flipY: flipY ?? l.flipY, frame: frame ?? l.frame, ...(mask===undefined?{}:{mask:mask??undefined}), ...(sourceRegion===undefined?{}:{sourceRegion:sourceRegion??undefined}), ...(outline===undefined?{}:{outline:outline??undefined}) }
        : { ...l, ...next, ...(flipX===undefined?{}:{flipX}), ...(flipY===undefined?{}:{flipY}) });
      if (l.lockAspect && (next.width !== undefined || next.height !== undefined)) {
        const ratio = l.width / l.height;
        const w = Math.max(updated.width, updated.height * ratio);
        updated = normalize({ ...updated, width: w, height: w / ratio });
      }
      return updated;
    }),
  };});
};
export const setLayerFlags = (d: Draft, id: string, layerId: string, patch: Pick<LayerPatch, "locked" | "hidden" | "lockAspect">) =>
  change(d, id, (s) => {
    const target=s.floating.find(l=>l.id===layerId);
    const paused=target&&(patch.locked!==undefined||patch.hidden!==undefined||patch.lockAspect!==undefined)?pauseOpinionLayout(s,target):s;
    return {...paused,floating:s.floating.map(l=>l.id===layerId?{...l,...patch}:l)};
  });
export const setOpinionAutoLayout=(d:Draft,id:string,auto:boolean):Draft=>
  change(d,id,s=>{
    if(!s.opinionLayout||!hasOpinionSlots(s))return s;
    return reflowOpinionSlide({...s,opinionLayout:{...s.opinionLayout,auto}},d.height);
  });
export const addTextLayer = (d: Draft, id: string, layerId = uid()): Draft => {
  const slide = d.slides.find(s => s.id === id);
  if (!slide) return d;
  const layer: TextLayer = { id: layerId, kind: "text", text: "텍스트 입력", autoFit: true, textStyle: { ...baseTextStyle, color: slide.style.color },
    width: 600, height: 150, x: 240, y: Math.round((d.height - 150) / 2), rotation: 0, opacity: 1 };
  return addFloatingElement(d, id, layer);
};
export const addPhotoFrame = (d:Draft,id:string,layerId=uid()):Draft =>
  addFloatingElement(d,id,{
    id:layerId,kind:"image",assetId:"",x:250,y:Math.round((d.height-700)/2),
    width:580,height:700,rotation:0,opacity:1,crop:{...defaultCrop},
    frame:{background:"#D9D5CD",borderColor:"#FFFFFF",borderWidth:12,radius:0},
  });
export const updateTextLayer = (d: Draft, id: string, layerId: string, text?: string, patch?: Partial<TextStyle>): Draft =>
  change(d, id, s => {
    const target=s.floating.find(l=>l.id===layerId);
    const next={...s,floating:s.floating.map(l=>l.kind==="text"&&l.id===layerId&&!l.locked&&!l.hidden
      ? {...l,text:text??l.text,marks:text===undefined?l.marks:rebaseMarks(l.text,text,l.marks),textStyle:{...l.textStyle,...patch}}:l)};
    return target?.opinionRole?reflowOpinionSlide(next,d.height):next;
  });
export const formatFieldText = (d: Draft, id: string, field: Field, start: number, end: number, patch: TextMarkPatch) =>
  change(d, id, s => ({ ...s, fieldMarks: { ...s.fieldMarks, [field]: formatRange(s.content[field], s.fieldMarks?.[field], start, end, patch) } }));
export const formatTextLayer = (d: Draft, id: string, layerId: string, start: number, end: number, patch: TextMarkPatch) =>
  change(d, id, s => ({ ...s, floating: s.floating.map(l => l.kind === "text" && l.id === layerId && !l.locked && !l.hidden
    ? { ...l, marks: formatRange(l.text, l.marks, start, end, patch) } : l) }));
export const setTextAutoFit = (d: Draft, id: string, layerId: string, autoFit: boolean, minAutoFontSize?:number) =>
  change(d, id, s => ({ ...s, floating: s.floating.map(l => l.kind === "text" && l.id === layerId && !l.locked && !l.hidden ? { ...l, autoFit, ...(minAutoFontSize===undefined?{}:{minAutoFontSize}) } : l) }));
export const updateFieldStyle = (d: Draft, id: string, field: Field, patch: Partial<TextStyle> | null): Draft =>
  change(d, id, s => ({ ...s, fieldStyles: { ...s.fieldStyles, [field]: patch === null ? undefined : { ...s.fieldStyles?.[field], ...patch } } }));
/** Inspector style edits use the selected character range, or the whole layer when no range is selected. */
export const editTextLayerStyle=(d:Draft,id:string,layerId:string,patch:Partial<TextStyle>,range?:{start:number;end:number;text:string}|null):Draft=>
  change(d,id,s=>{
    const target=s.floating.find(l=>l.id===layerId);
    if(target?.kind!=="text"||target.locked||target.hidden)return s;
    const {run,whole}=splitTextStyle(patch);
    const partial=!!range&&range.text===target.text&&range.end>range.start&&(range.start>0||range.end<target.text.length);
    const marks=partial?formatRange(target.text,target.marks,range!.start,range!.end,run):clearCharacterOverrides(target.text,target.marks,patch);
    const next={...s,floating:s.floating.map(l=>l.id===layerId?{...target,marks,textStyle:{...target.textStyle,...(partial?whole:patch)}}:l)};
    return target.opinionRole?reflowOpinionSlide(next,d.height):next;
  });
export const editFieldStyle=(d:Draft,id:string,field:Field,patch:Partial<TextStyle>|null,range?:{start:number;end:number;text:string}|null):Draft=>
  change(d,id,s=>{
    const text=s.content[field],marks=s.fieldMarks?.[field];
    const partial=!!range&&range.text===text&&range.end>range.start&&(range.start>0||range.end<text.length);
    if(partial){
      const {run,whole}=patch===null?{run:Object.fromEntries(characterStyleKeys.map(k=>[k,null])) as TextMarkPatch,whole:{}}:splitTextStyle(patch);
      return {...s,fieldMarks:{...s.fieldMarks,[field]:formatRange(text,marks,range!.start,range!.end,run)},fieldStyles:{...s.fieldStyles,[field]:{...s.fieldStyles?.[field],...whole}}};
    }
    return {...s,fieldMarks:{...s.fieldMarks,[field]:clearCharacterOverrides(text,marks,patch)},fieldStyles:{...s.fieldStyles,[field]:patch===null?undefined:{...s.fieldStyles?.[field],...patch}}};
  });
export const pasteLayer = (d: Draft, id: string, layer: FloatingElement, newId: string, media?: Media): Draft =>
  addFloatingElement(media ? addMedia(d, [media]) : d, id, { ...structuredClone(layer), id: newId, opinionRole:undefined, x: layer.x + 24, y: layer.y + 24, locked: false, hidden: false });
export const duplicateLayer = (d: Draft, id: string, layerId: string, newId = uid()): Draft => {
  const layer = d.slides.find(s => s.id === id)?.floating.find(l => l.id === layerId);
  return layer ? pasteLayer(d, id, layer, newId) : d;
};
export const alignLayer = (d: Draft, id: string, layerId: string, target: AlignTarget): Draft => {
  const l = d.slides.find(s => s.id === id)?.floating.find(l => l.id === layerId);
  if (!l) return d;
  const a = l.rotation * Math.PI / 180;
  const w = Math.abs(l.width * Math.cos(a)) + Math.abs(l.height * Math.sin(a));
  const h = Math.abs(l.width * Math.sin(a)) + Math.abs(l.height * Math.cos(a));
  const dx = (w - l.width) / 2, dy = (h - l.height) / 2;
  const patch: LayerPatch = target === "left" ? { x: dx } : target === "center-x" ? { x: (1080 - l.width) / 2 } :
    target === "right" ? { x: 1080 - l.width - dx } : target === "top" ? { y: dy } :
    target === "center-y" ? { y: (d.height - l.height) / 2 } : { y: d.height - l.height - dy };
  return updateFloatingElement(d, id, layerId, patch);
};
export const removeFloatingElement = (d: Draft, id: string, layerId: string) =>
  change(d,id,s=>{
    const target=s.floating.find(l=>l.id===layerId&&!l.locked);
    return {...(target?pauseOpinionLayout(s,target):s),floating:s.floating.filter(l=>l.id!==layerId||l.locked)};
  });
/** Move a freeform layer to a precise stack position (0 = bottom). */
export const moveFloatingElementTo=(d:Draft,id:string,layerId:string,position:number):Draft=>
  change(d,id,s=>{
    const from=s.floating.findIndex(l=>l.id===layerId);
    if(from<0||s.floating[from].locked||s.floating[from].hidden||!Number.isFinite(position))return s;
    const to=Math.max(0,Math.min(s.floating.length-1,Math.round(position)));
    if(from===to)return s;
    const floating=[...s.floating];
    const [moved]=floating.splice(from,1);floating.splice(to,0,moved);
    return {...s,floating};
  });
export const reorderFloatingElement = (
  d: Draft,
  id: string,
  layerId: string,
  direction: -1 | 1,
) =>
  change(d, id, (s) => {
    const floating = [...s.floating],
      i = floating.findIndex((l) => l.id === layerId),
      j = i + direction;
    if (i < 0 || j < 0 || j >= floating.length || floating[i].locked || floating[i].hidden) return s;
    [floating[i], floating[j]] = [floating[j], floating[i]];
    return { ...s, floating };
  });
export const updatePhoto = (d: Draft, id: string, p: Partial<Photo>) =>
  change(d, id, (s) => ({
    ...s,
    photo: {
      ...s.photo,
      ...(p.assetId!==undefined&&p.assetId!==s.photo.assetId&&!("originalAssetId" in p)?{originalAssetId:undefined}:{}),
      ...(p.assetId!==undefined&&p.assetId!==s.photo.assetId&&!("photoEffects" in p)?{photoEffects:d.media.find(m=>m.id===p.assetId)?.photoEffects}:{}),
      ...p,
      x: Math.max(0, Math.min(100, rounded(p.x ?? s.photo.x))),
      y: Math.max(0, Math.min(100, rounded(p.y ?? s.photo.y))),
    },
  }));
export const setRatio = (d: Draft, height: Draft["height"]): Draft => {
  if(d.height===height)return d;
  const k=height/d.height;
  return {...d,height,slides:d.slides.map(s=>s.opinionLayout?.auto&&hasOpinionSlots(s)?reflowOpinionSlide(s,height):s.layout!=="freeform"?s:{
    ...s,floating:s.floating.map(l=>({...l,y:rounded(l.y*k),height:Math.max(l.kind==="shape"?1:20,rounded(l.height*k))}))
  })};
};
export const renameDraft = (d: Draft, name: string): Draft => ({
  ...d,
  name: name.trim() || "제목 없는 초안",
});
export const addMedia = (d: Draft, media: Media[]): Draft => ({
  ...d,
  media: [
    ...d.media,
    ...media.filter((m) => !d.media.some((old) => old.id === m.id)),
  ],
});
export const replaceSlides = (d: Draft, slides: Slide[]): Draft => ({
  ...d,
  slides,
});
export const stamp = (d: Draft): Draft => ({ ...d, updatedAt: Date.now() });
export const duplicateDraft = (d: Draft): Draft => ({
  ...structuredClone(d),
  id: uid(),
  name: d.name + " 복사본",
  updatedAt: Date.now(),
});
export const autoMatch = (d: Draft): Draft => {
  const images = d.media
    .filter((m) => m.source !== "asset")
    .sort((a, b) => a.name.localeCompare(b.name, "ko", { numeric: true }));
  return {
    ...d,
    slides: d.slides.map((s, i) =>
      images[i]
        ? (s.opinionLayout&&opinionPhoto(s)?replaceOpinionPhoto(s,opinionPhoto(s)!.id,images[i],d.height)??s:{
            ...s,
            layout: ["cover", "text-only", "list", "quote", "outro"].includes(
              s.layout,
            )
              ? "split-top"
              : s.layout,
            photo: { assetId: images[i].id, x: 50, y: 50, zoom: 1 },
          })
        : s,
    ),
  };
};

export const addShape = (
  d: Draft,
  id: string,
  kind: ShapeKind,
  layerId = uid(),
): Draft => {
  const width = kind === "badge" ? 300 : kind === "underline" ? 420 : kind === "circle" ? 280 : kind === "triangle" ? 320 : 460;
  const height =
    kind === "line" ? 44 : kind === "circle" ? 280 : kind === "triangle" ? 280 : kind === "arrow" || kind === "curve-arrow"
      ? 160
      : kind === "underline"
        ? 120
        : kind === "badge"
          ? 130
          : 280;
  const layer: ShapeLayer = {
    id: layerId,
    kind: "shape",
    shape: shapeDefaults(kind),
    lockAspect: kind === "circle",
    width,
    height,
    x: Math.round((1080 - width) / 2),
    y: Math.round((d.height - height) / 2),
    rotation: 0,
    opacity: 1,
  };
  return addFloatingElement(d, id, layer);
};
export const updateShapeProps = (
  d: Draft,
  slideId: string,
  layerId: string,
  patch: Partial<ShapeProps>,
) =>
  change(d, slideId, (s) => ({
    ...s,
    floating: s.floating.map((l) =>
      l.id === layerId && l.kind === "shape" && !l.locked && !l.hidden
        ? normalize({ ...l, shape: { ...l.shape, ...patch } })
        : l,
    ),
  }));
export const removeShape = (d: Draft, slideId: string, layerId: string) =>
  change(d, slideId, (s) => ({
    ...s,
    floating: s.floating.filter(
      (l) => !(l.id === layerId && l.kind === "shape" && !l.locked),
    ),
  }));
// The original Penpot design image files are not reusable library assets.
// Keep their stable IDs and underlying blobs for existing drafts and templates.
export const isOriginalDesignPhoto = (path:string,id?:string):boolean => !!id?.startsWith("penpot-img-") && path.replace(/\\/g,"/").normalize("NFC").startsWith("원본 디자인 사진/");
export const isTemplateOnlyAsset = (a: AssetMeta): boolean => a.templateOnly === true || isOriginalDesignPhoto(a.path,a.id) || (a.id.startsWith("penpot-img-")&&a.category==="원본 디자인 사진");
export const separateTemplateAssets = (catalog: AssetCatalog): AssetCatalog => {
  const assets=catalog.assets.filter(a=>!isTemplateOnlyAsset(a));
  return assets.length!==catalog.assets.length?{...catalog,assets}:catalog;
};
// Library is global. Replacing hides old entries, but retains originals for drafts/undo.
export const importAssetPack = (
  catalog: AssetCatalog,
  assets: AssetMeta[],
  mode: ImportMode,
): AssetCatalog => {
  const ids = new Set(assets.map((a) => a.id));
  return separateTemplateAssets({
    version: 1,
    assets: [
      ...catalog.assets
        .filter((a) => !ids.has(a.id))
        .map((a) => (mode === "replace" ? { ...a, visible: false } : a)),
      ...assets.map((a) => ({ ...a, visible: !isTemplateOnlyAsset(a) })),
    ],
  });
};
export function placeAsset(
  d: Draft,
  slideId: string,
  m: Media,
  layerId: string,
  point?: Point,
): Draft {
  const scale = Math.min(
    1,
    420 / Math.max(1, m.width),
    500 / Math.max(1, m.height),
  );
  const width = Math.max(20, rounded(m.width * scale)),
    height = Math.max(20, rounded(m.height * scale));
  return addFloatingElement(
    addMedia(d, [
      {
        ...m,
        source: m.source,
      },
    ]),
    slideId,
    {
      id: layerId,
      kind: "image",
      assetId: m.id,
      x: rounded((point?.x ?? 540) - width / 2),
      y: rounded((point?.y ?? d.height / 2) - height / 2),
      width,
      height,
      rotation: 0,
      opacity: 1,
      crop: focusCrop(m,width,height,{...defaultCrop}),
      photoEffects:m.photoEffects,
    },
  );
}

// Preserve the template photo frame and replace only its local image reference.
export const replaceImageLayer = (d: Draft, slideId: string, layerId: string, media: Media): Draft =>
  change(addMedia(d,[media]),slideId,s=>replaceOpinionPhoto(s,layerId,media,d.height)??({...s,floating:s.floating.map(l=>
    l.id===layerId&&isImageLayer(l)&&!l.locked&&!l.hidden
      ? {...l,assetId:media.id,photoEffects:media.photoEffects,originalAssetId:undefined,originalFrame:undefined,originalMask:undefined,crop:focusCrop(media,l.width,l.height,{...(l.crop??defaultCrop),fit:l.frame?.cutout?"contain":l.crop?.fit??"cover",zoom:1,x:50,y:50}),sourceRegion:undefined} : l
  )}));
