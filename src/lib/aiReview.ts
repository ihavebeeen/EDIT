import {captureSlide} from "./export";
import {isImageLayer,type Draft,type Slide} from "../types/schema";
export type ReviewIssue={kind:"overflow"|"small"|"outside"|"overlap"|"missing"|"render"|"shrink";layer:string;message:string;layerId?:string;requiredHeight?:number};
export type ReviewedPage={index:number;id:string;issues:ReviewIssue[];image?:Blob;measurements:{layerId:string;name:string;fontSize:number;requestedSize:number;overflow:boolean;lines:number;requiredHeight:number}[]};
function inspectText(page:Slide,target:Element,height:number,issues:ReviewIssue[],measurements:ReviewedPage["measurements"]){
  const origin=target.getBoundingClientRect(),occupied:{r:DOMRect;name:string}[]=[];
  for(const l of page.floating){
    if(l.hidden||l.kind!=="text"||!l.text.trim())continue;
    const el=Array.from(target.querySelectorAll<HTMLElement>("[data-element]")).find(node=>node.dataset.element===l.id)?.querySelector<HTMLElement>(".free-text-content");
    if(!el)continue;
    const name=l.name||l.text.slice(0,30),size=Number(el.dataset.effectiveFontSize)||l.textStyle.fontSize;
    const overflow=el.dataset.textOverflow==="true"||el.scrollHeight>el.clientHeight+1||el.scrollWidth>el.clientWidth+1;
    const range=document.createRange();range.selectNodeContents(el);const rects=Array.from(range.getClientRects()).filter(r=>r.width>0&&r.height>0);
    const bounds=range.getBoundingClientRect(),lineCount=new Set(rects.map(r=>Math.round(r.top/3))).size;
    // Natural height at the requested font size (not the shrunk preview size).
    const clone=el.cloneNode(true) as HTMLElement;
    Object.assign(clone.style,{position:"absolute",height:"auto",minHeight:"0",maxHeight:"none",width:l.width+"px",fontSize:l.textStyle.fontSize+"px",visibility:"hidden",overflow:"visible",alignContent:"start",top:"0",left:"0"});
    el.parentElement?.appendChild(clone);const requiredHeight=Math.ceil(Math.max(clone.scrollHeight,clone.offsetHeight))+2;clone.remove();
    measurements.push({layerId:l.id,name,fontSize:size,requestedSize:l.textStyle.fontSize,overflow,lines:lineCount,requiredHeight});
    if(overflow)issues.push({kind:"overflow",layer:name,layerId:l.id,requiredHeight,message:"텍스트가 박스에서 잘립니다."});
    else if(size<l.textStyle.fontSize-1)issues.push({kind:"shrink",layer:name,layerId:l.id,requiredHeight,message:`자동 축소 ${l.textStyle.fontSize} → ${size}px`});
    if(size<22)issues.push({kind:"small",layer:name,layerId:l.id,message:`작은 글자 ${size}px · 모바일 가독성 확인`});
    if(bounds.width&&(bounds.left<origin.left-2||bounds.right>origin.right+2||bounds.top<origin.top-2||bounds.bottom>origin.top+height+2))issues.push({kind:"outside",layer:name,layerId:l.id,message:"글자 일부가 슬라이드 밖에 있습니다."});
    // Only text-to-text, not deliberate photo/shape intersections.
    if(!l.rotation&&bounds.width){
      for(const old of occupied)if(rects.some(r=>Math.min(r.right,old.r.right)-Math.max(r.left,old.r.left)>5&&Math.min(r.bottom,old.r.bottom)-Math.max(r.top,old.r.top)>5)){
        issues.push({kind:"overlap",layer:name,layerId:l.id,message:`‘${old.name}’ 텍스트와 겹침 · 의도 확인`});break;
      }
      for(const r of rects)occupied.push({r,name});
    }
  }
  // Legacy layout fields are checked for clipping too.
  for(const el of target.querySelectorAll<HTMLElement>(".field-text"))if(el.textContent?.trim()&&(el.scrollHeight>el.clientHeight+2||el.scrollWidth>el.clientWidth+2))issues.push({kind:"overflow",layer:el.textContent.slice(0,30),message:"기본 텍스트 영역 넘침 확인"});
}
export async function reviewDraft(d:Draft,urls:Record<string,string>,ids:string[],signal?:AbortSignal,progress?:(done:number,total:number)=>void){
  const pages:ReviewedPage[]=[];
  const slides=d.slides.map((slide,i)=>({slide,index:i+1})).filter(({slide})=>ids.includes(slide.id));
  for(const {slide,index} of slides){
    if(signal?.aborted)throw new DOMException("취소","AbortError");
    const issues:ReviewIssue[]=[],measurements:ReviewedPage["measurements"]=[];
    if(slide.photo.assetId&&!urls[slide.photo.assetId])issues.push({kind:"missing",layer:"배경 사진",message:"이미지 원본 없음"});
    for(const l of slide.floating)if(!l.hidden&&isImageLayer(l)&&l.assetId&&!urls[l.assetId])issues.push({kind:"missing",layer:l.name||l.assetId,message:"이미지 원본 없음"});
    let image:Blob|undefined;
    try{image=await captureSlide(slide,d.height,urls,.5,signal,target=>inspectText(slide,target,d.height,issues,measurements));}
    catch(e){if(signal?.aborted)throw e;issues.push({kind:"render",layer:"슬라이드",message:e instanceof Error?e.message:"렌더링 실패"});}
    pages.push({index,id:slide.id,issues,image,measurements});progress?.(pages.length,slides.length);
  }
  return pages;
}
