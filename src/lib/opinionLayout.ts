import {
  blankSlide, uid, baseTextStyle, defaultCrop, isImageLayer, opinionVariants,
  type Slide, type OpinionRole, type OpinionVariant, type TextLayer, type ImageLayer,
  type FloatingElement, type Draft, type Media, type ShapeLayer,
} from "../types/schema";
import { shapeDefaults } from "./shapeGeometry";
import { opinionPhotoId } from "./presetPhotography";

const W=1080, M=64, GAP=48, PW=952;
const PAPER="#F7F6F2", INK="#18191B", BLACK="#131416", WHITE="#F7F7F5";
const lines=["문화가 대중화됐다는 이유로","그 가치가 사라지는 건 아니다.","취향의 깊이는 발견한 순서보다","얼마나 오래 그걸 좋아했는지에","달려 있다고 생각한다."];
const copy=lines.join("\n");
const clamp=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,v));
const aspect=(v:number)=>Number.isFinite(v)&&v>0?clamp(v,.025,40):1;
const round=Math.round;
type Box={x:number;y:number;width:number;height:number};
const b=(x:number,y:number,width:number,height:number):Box=>({x:round(x),y:round(y),width:Math.max(1,round(width)),height:Math.max(1,round(height))});
const geometry=(role:OpinionRole,name:string)=>({id:uid(),name,opinionRole:role,x:0,y:0,width:100,height:100,opacity:1,rotation:0});
const byRole=(s:Slide,role:OpinionRole)=>s.floating.find(l=>l.opinionRole===role);
const textByRole=(s:Slide,role:OpinionRole)=>{const l=byRole(s,role);return l?.kind==="text"?l:undefined;};
export const opinionPhoto=(s:Slide)=>{const l=byRole(s,"photo");return l&&isImageLayer(l)?l:undefined;};
const isCover=(variant:OpinionVariant,sampleCrop=false)=>["text-first","right-bleed","full-bleed"].includes(variant)||(variant==="left-inset"&&sampleCrop);
export const opinionFit=(variant:OpinionVariant,sampleCrop=false):"cover"|"contain"=>isCover(variant,sampleCrop)?"cover":"contain";

/** Estimate real wrapped lines conservatively and deterministically, even in the
 * AI/JSON command path where there is no DOM. The canvas performs final font
 * fitting with actual loaded font metrics. Original copy is never rewritten. */
function textHeight(l:TextLayer,w:number,limit:number) {
  const size=Math.max(1,l.textStyle.fontSize);
  const letter=l.textStyle.letterSpacing||0;
  const charWidth=(c:string)=>Math.max(1,size*(/\s/u.test(c)?.28:/[\u1100-\u11ff\u2e80-\uffff]/u.test(c)||c.codePointAt(0)!>0xffff?.91:/[MW@%#]/.test(c)?.90:.57)+letter);
  const maxWidth=Math.max(1,w-3);
  const measure=(v:string)=>Array.from(v).reduce((n,c)=>n+charWidth(c),0);
  let rows=0;
  for(const paragraph of l.text.split("\n")){
    let used=0;rows++;
    for(const word of paragraph.match(/\S+\s*|\s+/gu)??[]){
      const ww=measure(word.trimEnd()), sp=measure(word)-ww;
      if(used&&used+ww>maxWidth){rows++;used=0;}
      if(ww<=maxWidth){used+=ww+sp;continue;}
      for(const c of Array.from(word)){
        const cw=charWidth(c);
        if(used&&used+cw>maxWidth){rows++;used=0;}
        used+=cw;
      }
    }
  }
  return clamp(Math.ceil(rows*size*Math.max(.8,l.textStyle.lineHeight)+5),Math.min(limit,Math.ceil(size*Math.max(.8,l.textStyle.lineHeight)+5)),limit);
}
const fitted=(a:number,maxW:number,maxH:number)=>{
  const w=Math.min(maxW,maxH*a);
  return {w:Math.max(20,w),h:Math.max(20,Math.min(maxH,w/a))};
};
function bodyLayer(role:OpinionRole,value:string,color:string):TextLayer {
  const first=lines.slice(0,2).join("\n");
  return {...geometry(role,role==="lead"?"앞 문장":role==="tail"?"뒷 문장":"사견 본문"),kind:"text",
    text:value,autoFit:true,minAutoFontSize:30,textStyle:{...baseTextStyle,fontFamily:"sans",fontSize:38,fontWeight:400,color,align:"left",lineHeight:55/38,letterSpacing:0,verticalAlign:"top",wrap:"natural"},
    ...(role!=="tail"?{marks:[{start:0,end:first.length,fontWeight:500}]}:{})};
}
const photos={
  market:{id:opinionPhotoId("market"),aspect:1080/720},
  records:{id:opinionPhotoId("records"),aspect:864/1080},
  station:{id:opinionPhotoId("station"),aspect:1}
};
const opinionPages=()=>opinionVariants.map(variant=>{
  const photo=variant==="left-inset"||variant==="right-bleed"?photos.records:variant==="staggered"||variant==="full-bleed"?photos.station:photos.market;
  const dark=variant==="right-bleed"||variant==="full-bleed";
  const slide=blankSlide("freeform");
  const sampleCrop=variant==="left-inset";
  slide.opinionLayout={variant,photoAspect:photo.aspect,auto:true,...(sampleCrop?{sampleCrop:true}:{})};
  slide.style={...slide.style,background:dark?BLACK:PAPER,color:dark?WHITE:INK,accent:dark?WHITE:INK,bodySize:38};
  const image:ImageLayer={...geometry("photo","사견 사진"),kind:"image",assetId:photo.id,crop:{...defaultCrop,fit:opinionFit(variant,sampleCrop)},frame:{background:"transparent",borderColor:"#000000",borderWidth:0,radius:0}};
  slide.floating=[image];
  if(variant==="full-bleed"){
    const scrim:ShapeLayer={...geometry("scrim","본문 가독성 그라데이션"),kind:"shape",locked:true,shape:{...shapeDefaults("rectangle"),fill:"#000000",textColor:"#000000",strokeWidth:0,artwork:{path:"M0 0H1000V1000H0Z",gradient:"vertical",gradientOpacity:{from:0,mid:.76,at:.5,to:.94}}}};
    slide.floating.push(scrim);
  }
  if(variant==="sentence-break"){
    slide.floating.push(bodyLayer("lead",lines.slice(0,2).join("\n"),INK),bodyLayer("tail",lines.slice(2).join("\n"),INK));
  }else slide.floating.push(bodyLayer("body",copy,dark?WHITE:INK));
  return slide;
});
// A fresh set of IDs on every use (including duplicated or inserted pages).
export function makeOpinionPages(height:Draft["height"]=1350):Slide[]{
  return opinionPages().map(page=>reflowOpinionSlide(page,height));
}

export function hasOpinionSlots(s:Slide){
  const c=s.opinionLayout;
  if(!c||s.layout!=="freeform")return false;
  const p=opinionPhoto(s);
  const texts=c.variant==="sentence-break"?[textByRole(s,"lead"),textByRole(s,"tail")]:[textByRole(s,"body")];
  return !!p&&!p.locked&&!p.hidden&&texts.every(t=>!!t&&!t.locked&&!t.hidden)&&
    (c.variant!=="full-bleed"||byRole(s,"scrim")?.kind==="shape");
}
/** Geometry is recalculated only for the authored roles, never extra layers.
 * Bleed variants intentionally crop; inset variants match the source ratio. */
export function reflowOpinionSlide(s:Slide,H:Draft["height"]):Slide{
  const c=s.opinionLayout;
  if(!c?.auto||!hasOpinionSlots(s))return s;
  const a=aspect(c.photoAspect),body=textByRole(s,"body"),lead=textByRole(s,"lead"),tail=textByRole(s,"tail");
  const boxes:Partial<Record<OpinionRole,Box>>={};
  const th=(w:number,max=H-2*M)=>textHeight(body!,w,max);
  switch(c.variant){
    case "stack":{
      let ph=fitted(a,PW,800),bw=Math.max(540,ph.w),bh=th(bw,Math.floor(H*.51));
      // A photo's actual edge, not an invisible fixed frame, anchors the copy.
      for(let i=0;i<4;i++){
        ph=fitted(a,PW,Math.min(800,H-2*M-GAP-bh));
        bw=Math.max(540,ph.w);bh=th(bw,Math.floor(H*.51));
      }
      ph=fitted(a,PW,Math.min(800,H-2*M-GAP-bh));
      const x=(W-Math.max(bw,ph.w))/2,y=(H-ph.h-GAP-bh)/2;
      boxes.photo=b(x,y,ph.w,ph.h);boxes.body=b(x,y+ph.h+GAP,bw,bh);
      break;
    }
    case "left-inset":{
      const pw=440, bx=552,bw=W-M-bx,bh=th(bw);
      const ph=c.sampleCrop?{w:pw,h:780}:fitted(a,pw,780);
      boxes.photo=b(M+(pw-ph.w), (H-ph.h)/2,ph.w,ph.h);
      boxes.body=b(bx,(H-bh)/2,bw,bh);break;
    }
    case "text-first":{
      const bw=928,bh=th(bw,Math.floor(H*.53));
      const ph=clamp(W/a,360,Math.min(850,H-bh-2*M));
      const y=H-ph;
      boxes.body=b(76,(y-bh)/2,bw,bh);
      boxes.photo=b(0,y,W,ph);break;
    }
    case "right-bleed":{
      const x=592,bw=x-M-GAP,bh=th(bw);
      boxes.body=b(M,(H-bh)/2,bw,bh);
      boxes.photo=b(x,0,W-x,H);break;
    }
    case "staggered":{
      const bw=PW,bh=th(bw,Math.floor(H*.51));
      const ph=fitted(a,672,Math.min(672,H-2*M-GAP-bh-40));
      const y=Math.max(M,Math.min(104+(H-1350)/2,(H-ph.h-GAP-bh)/2));
      boxes.photo=b(W-M-ph.w,y,ph.w,ph.h);
      boxes.body=b(M,y+ph.h+GAP,bw,bh);break;
    }
    case "sentence-break":{
      const gap=56;
      const lh=textHeight(lead!,PW,Math.floor(H*.25)),rh=textHeight(tail!,PW,Math.floor(H*.30));
      const ph=fitted(a,PW,Math.min(730,H-2*M-gap*2-lh-rh));
      const y=(H-lh-rh-gap*2-ph.h)/2;
      boxes.lead=b(M,y,PW,lh);
      boxes.photo=b((W-ph.w)/2,y+lh+gap,ph.w,ph.h);
      boxes.tail=b(M,y+lh+gap+ph.h+gap,PW,rh);break;
    }
    case "full-bleed":{
      const bw=928,bh=th(bw,Math.floor(H*.67)),y=H-84-bh;
      boxes.photo=b(0,0,W,H);boxes.body=b(76,y,bw,bh);
      const top=Math.max(0,Math.min(H*.493,y-345));
      boxes.scrim=b(0,top,W,H-top);break;
    }
  }
  return {...s,floating:s.floating.map(l=>{
    const box=l.opinionRole&&boxes[l.opinionRole];
    if(!box)return l;
    const next={...l,...box,rotation:0};
    if(next.kind==="shape"&&next.opinionRole==="scrim"&&next.shape.artwork?.gradientOpacity&&boxes.body){
      const at=clamp((boxes.body.y-box.y)/box.height,.02,.98);
      return {...next,shape:{...next.shape,artwork:{...next.shape.artwork,gradientOpacity:{...next.shape.artwork.gradientOpacity,at}}}};
    }
    return next;
  })};
}
/** Photo edits use image dimensions (not the old frame ratio); manual mode
 * keeps the existing frame and simply replaces its image. */
export function replaceOpinionPhoto(s:Slide,layerId:string,media:Media,H:Draft["height"]):Slide|undefined{
  const p=opinionPhoto(s),c=s.opinionLayout;
  if(!c||!p||p.id!==layerId||p.locked||p.hidden)return;
  const next={...c,photoAspect:aspect(media.width/media.height),sampleCrop:undefined};
  const fit=c.auto?opinionFit(c.variant):p.crop?.fit??"cover";
  return reflowOpinionSlide({...s,opinionLayout:next,floating:s.floating.map(l=>l.id===layerId?{...p,assetId:media.id,photoEffects:media.photoEffects,originalAssetId:undefined,originalFrame:undefined,originalMask:undefined,crop:{...defaultCrop,fit},sourceRegion:undefined}:l)},H);
}
export function pauseOpinionLayout(s:Slide,layer?:FloatingElement):Slide {
  return s.opinionLayout?.auto&&(!layer||layer.opinionRole)?{...s,opinionLayout:{...s.opinionLayout,auto:false}}:s;
}
