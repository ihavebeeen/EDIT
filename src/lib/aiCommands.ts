import {focusCrop} from "./smartCrop";
import { opinionPhoto } from "./opinionLayout";
import * as cmd from "../store/commands";
import { blankSlide, layouts, shapeKinds, fontFamilies, uid, isImageLayer, type AssetCatalog, type Draft, type Slide, type Field, type FloatingElement, type Layout, type ShapeKind, type TextMarkPatch, type TextStyle, type SlideStyle, type ShapeProps, type LayerPatch, type Photo, type AlignTarget, type AlphaOutline } from "../types/schema";

type Obj = Record<string, unknown>;
const fields = ["title","subtitle","body","keyword"] as const;
const aligns = ["left","center","right"] as const;
const alignTargets = ["left","center-x","right","top","center-y","bottom"] as const;
const tails = ["top","right","bottom","left"] as const;
const bad = (message: string): never => { throw new Error(message); };
const obj = (v: unknown, name: string): Obj => v && typeof v === "object" && !Array.isArray(v) ? v as Obj : bad(name + "은 객체여야 합니다.");
const keys = (o: Obj, allowed: string[]) => { for (const k of Object.keys(o)) if (!allowed.includes(k)) bad("지원하지 않는 속성: " + k); };
const enumeration = <T extends string>(v: unknown, values: readonly T[], name: string): T =>
  typeof v === "string" && values.includes(v as T) ? v as T : bad(name + " 값이 잘못되었습니다: " + String(v));
const str = (v: unknown, name: string, max=10000): string => typeof v === "string" && v.length <= max ? v : bad(name + "은 최대 " + max + "자의 문자열이어야 합니다.");
const num = (v: unknown, min: number, max: number, name: string): number => typeof v === "number" && Number.isFinite(v) && v >= min && v <= max ? v : bad(name + " 범위: " + min + "–" + max);
const int = (v: unknown, min: number, max: number, name: string) => { const n=num(v,min,max,name); return Number.isInteger(n) ? n : bad(name+"은 정수여야 합니다."); };
const bool = (v: unknown, name: string): boolean => typeof v === "boolean" ? v : bad(name + "은 true/false여야 합니다.");
const color = (v: unknown, name: string): string => typeof v === "string" && /^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(v) ? v : bad(name + "은 #RRGGBB 또는 #RRGGBBAA 형식이어야 합니다.");
type Validator = (v: unknown, name: string) => unknown;
const n = (a:number,b:number): Validator => (v,k)=>num(v,a,b,k);
const i = (a:number,b:number): Validator => (v,k)=>int(v,a,b,k);
const e = <T extends string>(vs: readonly T[]): Validator => (v,k)=>enumeration(v,vs,k);
function patch<T>(v: unknown, rules: Record<string, Validator>, name: string): T {
  const o=obj(v,name); keys(o,Object.keys(rules));
  return Object.fromEntries(Object.entries(o).map(([k,value])=>[k,rules[k](value,k)])) as T;
}
const contentRules=Object.fromEntries(fields.map(k=>[k,str as Validator]));
const styleRules={titleSize:n(12,240),bodySize:n(8,160),letterSpacing:n(-12,24),lineHeight:n(.8,3),paddingX:n(0,500),paddingY:n(0,650),align:e(aligns),accent:color,background:color,color};
const textRules={fontFamily:e(fontFamilies),verticalAlign:e(["top","center","bottom"]),wrap:e(["natural","balanced"]),fontSize:n(12,240),fontWeight:i(100,900),color,align:e(aligns),letterSpacing:n(-12,24),lineHeight:n(.8,3),italic:bool,underline:bool};
const geometryRules={x:i(-2160,2160),y:i(-2880,2880),width:i(1,2160),height:i(1,2880),rotation:n(-360,360),opacity:n(0,1),flipX:bool,flipY:bool,crop:(v:unknown)=>patch(v,{x:n(0,100),y:n(0,100),zoom:n(1,5),fit:e(["cover","fill","contain"] as const)},"crop")};
const shapeRules={text:str,fontSize:n(12,200),fill:color,textColor:color,stroke:color,strokeWidth:n(0,50),radius:n(0,250),tailDirection:e(tails),tailLength:n(0,500)};
const flagsRules={locked:bool,hidden:bool,lockAspect:bool};
const markRules=Object.fromEntries(Object.entries({fontFamily:textRules.fontFamily,fontSize:textRules.fontSize,fontWeight:textRules.fontWeight,color:textRules.color,letterSpacing:textRules.letterSpacing,lineHeight:textRules.lineHeight,italic:textRules.italic,underline:textRules.underline}).map(([k,rule])=>[k,(v:unknown,name:string)=>v===null?null:rule(v,name)]));
export const AI_PLAN_EXAMPLE = JSON.stringify({version:1,commands:[
  {op:"set_content",slide:1,content:{title:"작은 습관이 큰 변화를 만든다"}},
  {op:"emphasize",slide:1,field:"title",phrase:"작은 습관",style:{color:"#ff639a",fontWeight:900}},
  {op:"add_text",slide:1,text:"오늘부터 실천하세요",geometry:{x:90,y:1000,width:900,height:130},style:{fontSize:72},autoFit:true}
]},null,2);
export const AI_COMMAND_GUIDE = `version: 1; commands: 최대 512개 (중첩 포함 2048개). slide: 1부터 시작하는 현재 순서 또는 슬라이드 ID. layer: 레이어 ID, 고유 이름 또는 아래에서 위로 1부터 시작하는 순서.
add_slide: after?, layout?, content?, style?, layers? (add_text/add_shape/add_asset 배열; slide 생략); duplicate_slide / delete_slide / reset_style: slide
move_slide: slide, to (1부터 시작); set_ratio: height (1350 또는 1440)
set_content: slide, content; set_layout: slide, layout; set_slide_style: slide, style
set_field_style: slide, field, style (null이면 초기화); offset_field: slide, field, x, y
emphasize: slide, field 또는 layer, phrase (정확히 일치), occurrence? (1부터 시작; 생략 시 모두), style (fontFamily/fontSize/fontWeight/color/letterSpacing/lineHeight/italic/underline, null로 해제)
add_layers: slide, layers (add_text/add_shape/add_asset 배열; slide 생략)
add_text: slide, text, geometry?, style?, autoFit?, minAutoFontSize?, name?; add_shape: slide, kind, geometry?, shape?, name?
add_asset: slide, assetId 또는 assetName (정확한 고유 이름), geometry?, name?, outline?, smartCrop? (true: 사진의 저장된 중심을 cover 배치에 맞춤; 명시 crop 우선)
smart_crop: slide, layer (기존 사진 프레임에서 중심 자동 크롭); replace_asset: slide, layer, assetId 또는 assetName (기존 프레임 유지); set_outline: slide, layer, outline (null로 제거 또는 {width,color,offsetX,offsetY})
move_layer: slide, layer, to (1=맨 뒤); rename_layer: slide, layer, name
stack_layers: slide, layers (ID/이름/순서 배열), gap, x?, y? (배열 순서대로 위에서 아래로 배치)
set_layer: slide, layer, geometry; set_text: slide, layer, text?, style?, autoFit?, minAutoFontSize?; set_shape: slide, layer, shape
set_flags: slide, layer, flags; delete_layer / duplicate_layer: slide, layer; align_layer: slide, layer, target; reorder_layer: slide, layer, direction (-1 또는 1)
set_photo: slide, assetId (사진 슬롯 사용; null로 제거), crop? (x,y,zoom,flipX,flipY)
auto_match: 추가 인자 없음. rename_draft: name.
content: title/subtitle/body/keyword. slide style: titleSize,bodySize,letterSpacing,lineHeight,paddingX,paddingY,align,accent,background,color.
text style: fontFamily (sans=프리텐다드/noto-sans=Noto Sans KR/serif=Noto Serif KR/script=고운바탕/gowun-dodum=고운돋움/display=검은고딕/rounded=주아/mono=IBM Plex Mono),verticalAlign(top/center/bottom),wrap(natural/balanced),fontSize,fontWeight,color,align,letterSpacing,lineHeight,italic,underline. geometry: x,y,width,height,rotation,opacity,flipX,flipY,crop (crop은 이미지 전용). shape: text,fontSize,fill,textColor,stroke,strokeWidth,radius,tailDirection,tailLength. 색상은 #RRGGBB 또는 #RRGGBBAA. 좌표는 원본 px. flags: locked,hidden,lockAspect.
layout: ${layouts.join(", ")}. kind: ${shapeKinds.join(", ")}. align target: ${alignTargets.join(", ")}.`;
export type PlanPreview = { next: Draft; summaries: string[]; affectedSlideId: string; assetIds: string[] };
function slideOf(d:Draft, ref:unknown):Slide {
  const s=typeof ref==="number" && Number.isInteger(ref)?d.slides[ref-1]:d.slides.find(s=>s.id===ref);
  return s??bad("슬라이드를 찾을 수 없습니다: "+String(ref));
}
function layerOf(s:Slide, ref:unknown):FloatingElement {
  const named=s.floating.filter(l=>l.name===ref && typeof ref==="string");
  const l=typeof ref==="number"&&Number.isInteger(ref)?s.floating[ref-1]:s.floating.find(l=>l.id===ref)??(named.length===1?named[0]:undefined);
  if(!l&&named.length>1)bad("레이어 이름이 중복됩니다: "+String(ref));
  return l??bad("레이어를 찾을 수 없습니다: "+String(ref));
}
const editableLayer=(s:Slide,ref:unknown)=>{const l=layerOf(s,ref);if(l.locked||l.hidden)bad("잠금/숨김 레이어를 먼저 해제하세요: "+l.id);return l;};
function applyGeometry(d:Draft,s:Slide,l:FloatingElement,value:unknown) {
  const p=patch<LayerPatch>(value,geometryRules,"geometry");
  if(l.kind!=="shape"&&((p.width!==undefined&&p.width<20)||(p.height!==undefined&&p.height<20)))bad("텍스트/사진의 최소 크기는 20px입니다.");
  if(!isImageLayer(l)&&p.crop!==undefined) bad("이미지 레이어만 크롭할 수 있습니다.");
  if(p.crop) {
    const c=p.crop;
    if(c.x===undefined||c.y===undefined||c.zoom===undefined||c.fit===undefined) bad("crop에는 x, y, zoom, fit이 모두 필요합니다.");
  }
  if(l.lockAspect&&p.width!==undefined&&p.height!==undefined) bad("비율 고정 레이어의 너비와 높이는 하나만 지정하세요.");
  return cmd.updateFloatingElement(d,s.id,l.id,p);
}
export function buildPlan(raw: unknown, base: Draft, catalog: AssetCatalog, revision: string, requireTarget=false): PlanPreview {
  if(JSON.stringify(raw)?.length>2000000)bad("명령은 2MB 이하로 나누어 주세요.");
  const plan=obj(raw,"계획"); keys(plan,["version","expectedDraftId","expectedRevision","commands"]);
  if(plan.version!==1)bad("version은 1이어야 합니다.");
  if(requireTarget && (plan.expectedDraftId!==base.id || plan.expectedRevision!==revision))bad("현재 초안/리비전이 바뀌었습니다. 먼저 get_editor_state를 다시 호출하세요.");
  if(plan.expectedDraftId!==undefined&&plan.expectedDraftId!==base.id)bad("대상 초안이 일치하지 않습니다.");
  if(plan.expectedRevision!==undefined&&plan.expectedRevision!==revision)bad("초안이 변경되었습니다. 최신 상태에서 다시 계획하세요.");
  if(!Array.isArray(plan.commands)||plan.commands.length<1||plan.commands.length>512)bad("commands는 1–512개의 명령이어야 합니다.");
  let d=base, affected=base.slides[0].id;
  const summaries:string[]=[], assetIds=new Set<string>();
  let expanded=0;
  const execute=(value:unknown,index:string,nested=false)=>{
    if(++expanded>2048)bad("중첩 명령 최대 2048개");
    try{
      const c=obj(value,"명령"),op=str(c.op,"op",40);
      const allow=(...ks:string[])=>keys(c,["op",...ks]);
      const s=()=>{const slide=slideOf(d,c.slide);affected=slide.id;return slide;};
      const layers=(refs:unknown,slide:string)=>{if(!Array.isArray(refs)||refs.length<1||refs.length>100)bad("layers는 1–100개 배열입니다.");(refs as unknown[]).forEach((value,i)=>{const item=obj(value,"레이어");if(!["add_text","add_shape","add_asset"].includes(String(item.op))||"slide" in item)bad("중첩 레이어에는 add_text/add_shape/add_asset만 허용됩니다.");execute({...item,slide},index+"."+(i+1),true);});};
      const outline=(v:unknown):AlphaOutline|null=>{if(v===null)return null;const o=obj(v,"outline");keys(o,["width","color","offsetX","offsetY"]);return {width:num(o.width,0,80,"width"),color:color(o.color,"color"),offsetX:num(o.offsetX??0,-120,120,"offsetX"),offsetY:num(o.offsetY??0,-120,120,"offsetY")};};
      const m=(ref:unknown,name?:unknown)=>{
        if((ref===undefined)===(name===undefined))bad("assetId 또는 assetName 중 하나를 지정하세요.");
        const all=[...new Map([...catalog.assets.filter(a=>a.visible),...d.media].map(a=>[a.id,a])).values()];
        const matches=name!==undefined?all.filter(a=>a.name.toLowerCase()===str(name,"assetName",500).toLowerCase()):all.filter(a=>a.id===str(ref,"assetId",200));
        if(matches.length!==1)return bad(matches.length?"에셋 이름이 중복됩니다. ID를 사용하세요: "+String(name):"등록 이미지가 없습니다: "+String(ref??name));
        assetIds.add(matches[0].id);if(matches[0].photoEffects?.sourceAssetId)assetIds.add(matches[0].photoEffects.sourceAssetId);return matches[0];
      };
      if(op==="add_slide"){
        allow("after","layout","content","style","layers"); if(d.slides.length>=100)bad("슬라이드 최대 100장");
        const after=c.after===undefined?undefined:slideOf(d,c.after).id;
        const slide=blankSlide(c.layout===undefined?"text-only":enumeration(c.layout,layouts,"layout"));
        d=cmd.addSlide(d,after,slide);affected=slide.id;
        if(c.content!==undefined)d=cmd.updateSlideContent(d,slide.id,patch(c.content,contentRules,"content"));
        if(c.style!==undefined)d=cmd.updateSlideStyle(d,slide.id,patch(c.style,styleRules,"style"));
        if(c.layers!==undefined)layers(c.layers,slide.id);
      }else if(op==="add_layers"){allow("slide","layers");layers(c.layers,s().id);
      }else if(op==="duplicate_slide"){allow("slide");if(d.slides.length>=100)bad("슬라이드 최대 100장");const t=s();d=cmd.duplicateSlide(d,t.id);affected=d.slides[d.slides.findIndex(x=>x.id===t.id)+1].id;
      }else if(op==="delete_slide"){allow("slide");if(d.slides.length<=1)bad("슬라이드는 최소 1장");const t=s();d=cmd.deleteSlide(d,t.id);affected=d.slides[0].id;
      }else if(op==="move_slide"){allow("slide","to");const t=s();d=cmd.reorderSlides(d,d.slides.findIndex(x=>x.id===t.id),int(c.to,1,d.slides.length,"to")-1);
      }else if(op==="set_ratio"){allow("height");if(c.height!==1350&&c.height!==1440)bad("height는 1350 또는 1440");d=cmd.setRatio(d,c.height as Draft["height"]);
      }else if(op==="set_content"){allow("slide","content");d=cmd.updateSlideContent(d,s().id,patch(c.content,contentRules,"content"));
      }else if(op==="set_layout"){allow("slide","layout");d=cmd.applyLayoutPreset(d,s().id,enumeration(c.layout,layouts,"layout"));
      }else if(op==="set_slide_style"){allow("slide","style");d=cmd.updateSlideStyle(d,s().id,patch<Partial<SlideStyle>>(c.style,styleRules,"style"));
      }else if(op==="reset_style"){allow("slide");d=cmd.resetSlideStyle(d,s().id);
      }else if(op==="set_field_style"){allow("slide","field","style");d=cmd.updateFieldStyle(d,s().id,enumeration(c.field,fields,"field"),c.style===null?null:patch<Partial<TextStyle>>(c.style,textRules,"style"));
      }else if(op==="offset_field"){allow("slide","field","x","y");d=cmd.setElementOffset(d,s().id,enumeration(c.field,fields,"field"),{x:int(c.x,-2160,2160,"x"),y:int(c.y,-2880,2880,"y")});
      }else if(op==="emphasize"){
        allow("slide","field","layer","phrase","occurrence","style");const t=s();if((c.field===undefined)===(c.layer===undefined))bad("field 또는 layer 중 하나만 지정하세요.");
        const f=c.field===undefined?undefined:enumeration(c.field,fields,"field"), l=c.layer===undefined?undefined:editableLayer(t,c.layer);
        if(l&&l.kind!=="text") bad("자유 텍스트 레이어만 부분 서식을 변경할 수 있습니다.");
        const text=f?t.content[f]:l?.kind==="text"?l.text:"", phrase=str(c.phrase,"phrase");
        if(!phrase)bad("phrase는 비어 있을 수 없습니다.");
        const p=patch<TextMarkPatch>(c.style,markRules,"style"), starts:number[]=[];
        let j=0;while((j=text.indexOf(phrase,j))!==-1){starts.push(j);j+=phrase.length;}
        if(!starts.length)bad("강조 문구를 찾을 수 없습니다: "+phrase);
        const hits=c.occurrence===undefined?starts:[starts[int(c.occurrence,1,starts.length,"occurrence")-1]];
        for(const start of hits)d=f?cmd.formatFieldText(d,t.id,f,start,start+phrase.length,p):cmd.formatTextLayer(d,t.id,l!.id,start,start+phrase.length,p);
      }else if(op==="add_text"||op==="add_shape"||op==="add_asset"){
        const t=s();if(t.floating.length>=100)bad("레이어 최대 100개");const id=uid();
        if(op==="add_text"){allow("slide","text","geometry","style","autoFit","minAutoFontSize","name");d=cmd.addTextLayer(d,t.id,id);d=cmd.updateTextLayer(d,t.id,id,str(c.text,"text"),c.style===undefined?undefined:patch(c.style,textRules,"style"));if(c.autoFit!==undefined||c.minAutoFontSize!==undefined)d=cmd.setTextAutoFit(d,t.id,id,c.autoFit===undefined?true:bool(c.autoFit,"autoFit"),c.minAutoFontSize===undefined?undefined:int(c.minAutoFontSize,8,240,"minAutoFontSize"));}
        else if(op==="add_shape"){allow("slide","kind","geometry","shape","name");d=cmd.addShape(d,t.id,enumeration(c.kind,shapeKinds,"kind"),id);if(c.shape!==undefined)d=cmd.updateShapeProps(d,t.id,id,patch(c.shape,shapeRules,"shape"));}
        else{allow("slide","assetId","assetName","geometry","name","outline","smartCrop");const media=m(c.assetId,c.assetName);d=cmd.placeAsset(d,t.id,media,id);if(c.outline!==undefined)d=cmd.updateFloatingElement(d,t.id,id,{outline:outline(c.outline)});}
        if(c.name!==undefined)d=cmd.updateFloatingElement(d,t.id,id,{name:str(c.name,"name",160)});
        if(c.geometry!==undefined){const ns=slideOf(d,t.id);d=applyGeometry(d,ns,layerOf(ns,id),c.geometry);}
        if(op==="add_asset"&&!(c.geometry&&"crop" in obj(c.geometry,"geometry"))&&(c.smartCrop===undefined||bool(c.smartCrop,"smartCrop"))){const l=layerOf(slideOf(d,t.id),id);if(isImageLayer(l)){const media=d.media.find(m=>m.id===l.assetId);if(media)d=cmd.updateFloatingElement(d,t.id,id,{crop:focusCrop(media,l.width,l.height,l.crop??{x:50,y:50,zoom:1,fit:"cover"})});}}
      }else if(op==="smart_crop"){allow("slide","layer");const t=s(),l=editableLayer(t,c.layer);if(!isImageLayer(l))bad("사진 레이어만 가능");else{const media=d.media.find(m=>m.id===l.assetId);if(!media?.focus)bad("사진 중심 정보가 없습니다. 속성에서 사진 중심 자동 크롭을 실행하세요.");else d=cmd.updateFloatingElement(d,t.id,l.id,{crop:focusCrop(media,l.width,l.height,{x:50,y:50,zoom:1,fit:"cover"})});}
      }else if(op==="move_layer"){allow("slide","layer","to");const t=s(),l=editableLayer(t,c.layer);d=cmd.moveFloatingElementTo(d,t.id,l.id,int(c.to,1,t.floating.length,"to")-1);
      }else if(op==="rename_layer"){allow("slide","layer","name");const t=s(),l=editableLayer(t,c.layer);d=cmd.updateFloatingElement(d,t.id,l.id,{name:str(c.name,"name",160)});
      }else if(op==="replace_asset"){allow("slide","layer","assetId","assetName");const t=s(),l=editableLayer(t,c.layer);if(!isImageLayer(l))bad("사진 레이어가 아닙니다.");d=cmd.replaceImageLayer(d,t.id,l.id,m(c.assetId,c.assetName));
      }else if(op==="set_outline"){allow("slide","layer","outline");const t=s(),l=editableLayer(t,c.layer);if(!isImageLayer(l))bad("사진 레이어가 아닙니다.");d=cmd.updateFloatingElement(d,t.id,l.id,{outline:outline(c.outline)});
      }else if(op==="stack_layers"){allow("slide","layers","gap","x","y");const t=s();if(!Array.isArray(c.layers)||c.layers.length<1||c.layers.length>100)bad("layers는 1–100개 배열입니다.");const ls=(c.layers as unknown[]).map(ref=>editableLayer(t,ref));if(new Set(ls.map(l=>l.id)).size!==ls.length)bad("중복 레이어입니다.");const gap=int(c.gap,0,500,"gap");let y=c.y===undefined?ls[0].y:int(c.y,-2880,2880,"y");const x=c.x===undefined?undefined:int(c.x,-2160,2160,"x");for(const l of ls){d=cmd.updateFloatingElement(d,t.id,l.id,{y,...(x===undefined?{}:{x})});y+=l.height+gap;}
      }else if(op==="set_photo"){
        allow("slide","assetId","crop");const t=s();const media=c.assetId===null?null:m(c.assetId);
        if(media&&!d.media.some(x=>x.id===media.id))d=cmd.addMedia(d,[media]);
        const p=c.crop===undefined?{}:patch<Partial<Photo>>(c.crop,{x:n(0,100),y:n(0,100),zoom:n(1,5),flipX:bool,flipY:bool},"crop");
        const opinion=opinionPhoto(t);
        if(t.opinionLayout&&opinion){
          if(!media)bad("사견형 사진은 사진 레이어를 편집하거나 다른 사진으로 교체하세요.");
          if(opinion.locked||opinion.hidden)bad("사견형 사진의 잠금 또는 숨김을 해제하세요.");
          d=cmd.replaceImageLayer(d,t.id,opinion.id,media!);
          const next=opinionPhoto(slideOf(d,t.id))!;
          if(c.crop!==undefined){const {flipX,flipY,...crop}=p;d=cmd.updateFloatingElement(d,t.id,next.id,{crop:{...next.crop!,...crop},flipX,flipY});}
        }else{
          if(media&&!["split-top","split-bottom","split-left","split-right","full-bg"].includes(t.layout))d=cmd.applyLayoutPreset(d,t.id,"split-top");
          d=cmd.updatePhoto(d,t.id,{assetId:media?.id??null,...p});
        }
      }else if(op==="set_flags"){allow("slide","layer","flags");const t=s(),l=layerOf(t,c.layer);d=cmd.setLayerFlags(d,t.id,l.id,patch(c.flags,flagsRules,"flags"));
      }else if(op==="set_layer"){allow("slide","layer","geometry");const t=s();d=applyGeometry(d,t,editableLayer(t,c.layer),c.geometry);
      }else if(op==="set_text"){allow("slide","layer","text","style","autoFit","minAutoFontSize");const t=s(),l=editableLayer(t,c.layer);if(l.kind!=="text")bad("텍스트 레이어가 아닙니다.");d=cmd.updateTextLayer(d,t.id,l.id,c.text===undefined?undefined:str(c.text,"text"),c.style===undefined?undefined:patch(c.style,textRules,"style"));if(c.autoFit!==undefined||c.minAutoFontSize!==undefined)d=cmd.setTextAutoFit(d,t.id,l.id,c.autoFit===undefined?(l.kind==="text"?l.autoFit!==false:true):bool(c.autoFit,"autoFit"),c.minAutoFontSize===undefined?undefined:int(c.minAutoFontSize,8,240,"minAutoFontSize"));
      }else if(op==="set_shape"){allow("slide","layer","shape");const t=s(),l=editableLayer(t,c.layer);if(l.kind!=="shape")bad("도형 레이어가 아닙니다.");d=cmd.updateShapeProps(d,t.id,l.id,patch<Partial<ShapeProps>>(c.shape,shapeRules,"shape"));
      }else if(op==="delete_layer"){allow("slide","layer");const t=s(),l=editableLayer(t,c.layer);d=cmd.removeFloatingElement(d,t.id,l.id);
      }else if(op==="duplicate_layer"){allow("slide","layer");const t=s(),l=editableLayer(t,c.layer);if(t.floating.length>=100)bad("레이어 최대 100개");d=cmd.duplicateLayer(d,t.id,l.id);
      }else if(op==="align_layer"){allow("slide","layer","target");const t=s(),l=editableLayer(t,c.layer);d=cmd.alignLayer(d,t.id,l.id,enumeration(c.target,alignTargets,"target") as AlignTarget);
      }else if(op==="reorder_layer"){allow("slide","layer","direction");const t=s(),l=editableLayer(t,c.layer);if(c.direction!==1&&c.direction!==-1)bad("direction은 1 또는 -1");d=cmd.reorderFloatingElement(d,t.id,l.id,c.direction as 1|-1);
      }else if(op==="auto_match"){allow();d=cmd.autoMatch(d);
      }else if(op==="rename_draft"){allow("name");d=cmd.renameDraft(d,str(c.name,"name",120));
      }else bad("지원하지 않는 op: "+op);
      summaries.push(index+". "+op+(c.slide!==undefined?" · 슬라이드 "+String(c.slide):""));
    }catch(error){bad("명령 "+index+": "+(error instanceof Error?error.message:String(error)));}
  };
  (plan.commands as unknown[]).forEach((value,index)=>execute(value,String(index+1)));
  return {next:d,summaries,affectedSlideId:affected,assetIds:[...assetIds]};
}
export function editorState(d:Draft,revision:string,catalog:AssetCatalog,selectedId:string) {
  return {version:1,draftId:d.id,revision,name:d.name,height:d.height,selectedSlideId:selectedId,slides:d.slides.map((slide,index)=>({...slide,index:index+1})),media:d.media,assetCount:catalog.assets.filter(a=>a.visible).length,commandGuide:AI_COMMAND_GUIDE};
}
export function searchAssets(catalog:AssetCatalog,query:string,media:Draft["media"]=[]) {
  const q=query.trim().toLowerCase();
  const entries=[...media.map(a=>({...a,category:"현재 초안",path:""})),...catalog.assets.filter(a=>a.visible)];
  return [...new Map(entries.reverse().map(a=>[a.id,a])).values()].reverse().filter(a=>!q||[a.name,a.category,a.path].some(s=>s.toLowerCase().includes(q))).slice(0,500).map(({id,name,category,width,height,focus,photoEffects})=>({id,name,category,width,height,focus,photoEffects}));
}
