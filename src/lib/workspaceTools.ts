import {uid,blankSlide,baseTextStyle,isImageLayer,type Draft,type Slide,type FloatingElement,type TextLayer,type TextStyle,type Field} from "../types/schema";
import * as cmd from "../store/commands";
import {parseHex} from "./color";
import {resolvedFieldStyle} from "./textStyle";

export type LayerBlock={key:string;name?:string;members:FloatingElement[];manual?:boolean};
export function layerBlocks(layers:FloatingElement[]):LayerBlock[]{
  const rows:LayerBlock[]=[];
  for(const l of [...layers].reverse()){
    const auto=l.kind==="shape"&&!!l.shape.artwork&&!l.shape.text&&!l.opinionRole;
    const key=l.groupId?"g:"+l.groupId:auto?"decor":"l:"+l.id, last=rows.at(-1);
    if(last&&last.key===key&&(auto||l.groupId)){last.members.push(l);continue;}
    rows.push({key,name:l.groupId?l.groupName||"그룹":auto?"장식 요소":undefined,members:[l],manual:!!l.groupId});
  }
  return rows.map((r,i)=>({...r,key:r.key+":"+i,name:r.members.length>1||r.manual?r.name:undefined}));
}
export function groupLayers(d:Draft,sid:string,ids:string[],name:string):Draft{
  const groupId=uid(),set=new Set(ids);
  return {...d,slides:d.slides.map(s=>s.id!==sid?s:{...s,floating:s.floating.map(l=>set.has(l.id)?{...l,groupId,groupName:name.trim()||"그룹"}:l)})};
}
export function ungroupLayers(d:Draft,sid:string,ids:string[]):Draft{
  const set=new Set(ids);return {...d,slides:d.slides.map(s=>s.id!==sid?s:{...s,floating:s.floating.map(l=>set.has(l.id)?{...l,groupId:undefined,groupName:undefined}:l)})};
}
export function renameLayer(d:Draft,sid:string,id:string,name:string):Draft{
  return {...d,slides:d.slides.map(s=>s.id!==sid?s:{...s,floating:s.floating.map(l=>l.id===id?{...l,name:name.trim()||undefined}:l)})};
}
export function slideTitle(s:Slide){return s.layout==="freeform"?[...s.floating].filter((l):l is TextLayer=>l.kind==="text"&&!l.hidden).sort((a,b)=>b.textStyle.fontSize-a.textStyle.fontSize)[0]?.text||"제목 없음":s.content.title||"제목 없음";}
export function contentSlots(s:Slide):{id:string;label:string;text:string;kind:"field"|"layer";locked?:boolean}[]{
  return s.layout!=="freeform"?(["title","body","subtitle","keyword"] as const).map(id=>({id,label:{title:"제목",body:"본문",subtitle:"소제목",keyword:"키워드"}[id],text:s.content[id],kind:"field" as const})):
   s.floating.filter((l):l is TextLayer=>l.kind==="text"&&!l.hidden).map(l=>({id:l.id,label:l.name|| (l.opinionRole?"본문 · "+l.opinionRole:"텍스트"),text:l.text,kind:"layer" as const,locked:l.locked}));
}
// Apply to existing slots only; all supplied title/body text must be represented.
// Other labels/photo/decorative layers are retained. Explicit fallback for textless slides.
export function mapScript(d:Draft,blocks:Slide[]):Draft{
  if(blocks.length!==d.slides.length)throw Error("대본과 슬라이드 수를 맞춰 주세요.");
  let next=d;
  for(let i=0;i<blocks.length;i++){
    const s=next.slides[i],{title,body}=blocks[i].content;
    if(s.layout!=="freeform"){next=cmd.updateSlideContent(next,s.id,{title,body});continue;}
    const texts=s.floating.filter((l):l is TextLayer=>l.kind==="text"&&!l.hidden&&!l.locked);
    const opinion=texts.filter(l=>l.opinionRole==="body"||l.opinionRole==="lead"||l.opinionRole==="tail");
    if(opinion.length){
      const content=[title,body].filter(Boolean).join("\n");
      const lead=opinion.find(l=>l.opinionRole==="lead"),tail=opinion.find(l=>l.opinionRole==="tail");
      if(lead&&tail){
        next=cmd.updateTextLayer(next,s.id,lead.id,title);
        next=cmd.updateTextLayer(next,s.id,tail.id,body);
      }else next=cmd.updateTextLayer(next,s.id,opinion[0].id,content);
      continue;
    }
    const ordered=[...texts].sort((a,b)=>b.textStyle.fontSize-a.textStyle.fontSize);
    const main=ordered[0],second=ordered.slice(1).sort((a,b)=>b.width*b.height-a.width*a.height)[0];
    if(main){
      next=cmd.updateTextLayer(next,s.id,main.id,second?title:[title,body].filter(Boolean).join("\n"));
      if(second)next=cmd.updateTextLayer(next,s.id,second.id,body);
    }else{
      const l:TextLayer={id:uid(),kind:"text",name:"원고",text:[title,body].filter(Boolean).join("\n"),textStyle:{...baseTextStyle,fontSize:36,color:s.style.color,lineHeight:1.5},x:80,y:100,width:920,height:next.height-200,rotation:0,opacity:1,autoFit:true,minAutoFontSize:32};
      next=cmd.addFloatingElement(next,s.id,l);
    }
  }
  return next;
}
export function formatSlides(d:Draft,ids:string[],patch:Partial<TextStyle>,role:"all"|"body"|"title"):Draft{
  let next=d;
  for(const s of d.slides.filter(s=>ids.includes(s.id))){
    if(s.layout!=="freeform"){for(const id of (role==="all"?["title","body","subtitle","keyword"]: [role]) as Field[])next=cmd.editFieldStyle(next,s.id,id,patch,null);continue;}
    const texts=s.floating.filter((l):l is TextLayer=>l.kind==="text"&&!l.hidden&&!l.locked);
    const title=[...texts].sort((a,b)=>b.textStyle.fontSize-a.textStyle.fontSize)[0];
    const target=role==="all"?texts:role==="title"?title?[title]:[]:texts.filter(l=>l.opinionRole==="body"||l.opinionRole==="lead"||l.opinionRole==="tail"||(!l.opinionRole&&l.id!==title?.id));
    for(const l of target)next=cmd.editTextLayerStyle(next,s.id,l.id,patch,null);
  }
  return next;
}
export function slideWarnings(s:Slide,urls:Record<string,string>):string[]{
  const warnings:string[]=[];
  const placeholder=/^(텍스트 입력|제목을 입력하세요|본문을 입력하세요[.]?|제목 입력|핵심 제목 입력)$/;
  const texts=contentSlots(s);
  if(texts.some(t=>placeholder.test(t.text.trim())))warnings.push("미입력 원고");
  if(!texts.some(t=>t.text.trim()&&!placeholder.test(t.text.trim())))warnings.push("내용 없음");
  if(s.floating.some(l=>isImageLayer(l)&&!l.hidden&&(!l.assetId||!urls[l.assetId])))warnings.push("사진 미입력 또는 누락");
  if(s.photo.assetId&&!urls[s.photo.assetId])warnings.push("사진 누락");
  // Only report contrast where the underlying fill can be established.
  const contrast=(fg:string,bg:string,opacity=1)=>{
    const f=parseHex(fg),b=parseHex(bg);if(!f||!b||b.a<.99)return null;
    const channel=(n:number)=>n/255<=.04045?n/255/12.92:Math.pow((n/255+.055)/1.055,2.4);
    const lum=(r:number,g:number,b:number)=>.2126*channel(r)+.7152*channel(g)+.0722*channel(b);
    const a=f.a*opacity, fl=lum(f.r*a+b.r*(1-a),f.g*a+b.g*(1-a),f.b*a+b.b*(1-a)), bl=lum(b.r,b.g,b.b);
    return (Math.max(fl,bl)+.05)/(Math.min(fl,bl)+.05);
  };
  const low=(color:string,bg:string,size:number,weight:number,opacity=1)=>{const ratio=contrast(color,bg,opacity);return ratio!==null&&ratio<(size>=32||(size>=25&&weight>=700)?3:4.5);};
  let contrastWarning=false;
  if(s.layout!=="freeform"&&s.layout!=="full-bg"&&!s.floating.some(l=>!l.hidden)){
    contrastWarning=(["title","body","subtitle","keyword"] as const).some(f=>{const st=resolvedFieldStyle(s,f);return !!s.content[f].trim()&&low(st.color,s.style.background,st.fontSize,st.fontWeight);});
  }else if(s.layout==="freeform")for(let i=0;i<s.floating.length;i++){
    const l=s.floating[i];if(l.kind!=="text"||l.hidden||!l.text.trim()||l.rotation!==0)continue;
    let bg=s.style.background,known=true;
    for(const b of s.floating.slice(0,i)){
      if(b.hidden||b.x>=l.x+l.width||b.x+b.width<=l.x||b.y>=l.y+l.height||b.y+b.height<=l.y)continue;
      if(b.kind==="shape"&&b.shape.kind==="rectangle"&&b.rotation===0&&b.opacity===1&&!b.shape.artwork&&b.x<=l.x&&b.y<=l.y&&b.x+b.width>=l.x+l.width&&b.y+b.height>=l.y+l.height){bg=b.shape.fill;known=true;}else known=false;
    }
    if(known&&low(l.textStyle.color,bg,l.textStyle.fontSize,l.textStyle.fontWeight,l.opacity)){contrastWarning=true;break;}
  }
  if(contrastWarning)warnings.push("텍스트 대비 부족 가능성");
  return warnings;
}
