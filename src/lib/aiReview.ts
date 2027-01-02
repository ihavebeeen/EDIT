import {captureSlide} from "./export";
import {isImageLayer,type Draft,type Slide} from "../types/schema";
export type ReviewIssue={kind:"overflow"|"small"|"outside"|"overlap"|"missing"|"render"|"shrink"|"contrast"|"spacing"|"margin"|"balance";layer:string;message:string;layerId?:string;requiredHeight?:number};
export type ReviewedPage={index:number;id:string;issues:ReviewIssue[];image?:Blob;measurements:{layerId:string;name:string;fontSize:number;requestedSize:number;overflow:boolean;lines:number;requiredHeight:number}[]};
type Sample={name:string;layerId:string;color:string;size:number;rects:{x:number;y:number;width:number;height:number}[]};
function inspectText(page:Slide,target:Element,height:number,issues:ReviewIssue[],measurements:ReviewedPage["measurements"],samples:Sample[]){
  const origin=target.getBoundingClientRect(),occupied:{r:DOMRect;name:string}[]=[];
  for(const l of page.floating){
    if(l.hidden||l.kind!=="text"||!l.text.trim())continue;
    const el=Array.from(target.querySelectorAll<HTMLElement>("[data-element]")).find(node=>node.dataset.element===l.id)?.querySelector<HTMLElement>(".free-text-content");
    if(!el)continue;
    const name=l.name||l.text.slice(0,30),size=Number(el.dataset.effectiveFontSize)||l.textStyle.fontSize;
    const overflow=el.dataset.textOverflow==="true"||el.scrollHeight>el.clientHeight+1||el.scrollWidth>el.clientWidth+1;
    const range=document.createRange();range.selectNodeContents(el);const rects=Array.from(range.getClientRects()).filter(r=>r.width>0&&r.height>0);
    const bounds=range.getBoundingClientRect(),lineCount=new Set(rects.map(r=>Math.round(r.top/3))).size;
    samples.push({name,layerId:l.id,color:getComputedStyle(el).color,size,rects:rects.map(r=>({x:r.left-origin.left,y:r.top-origin.top,width:r.width,height:r.height}))});
    if(bounds.width&&bounds.left>=origin.left&&bounds.right<=origin.right&&bounds.top>=origin.top&&bounds.bottom<=origin.bottom&&Math.min(bounds.left-origin.left,origin.right-bounds.right,bounds.top-origin.top,origin.bottom-bounds.bottom)<20)issues.push({kind:"margin",layer:name,layerId:l.id,message:"글자가 화면 가장자리 20px 이내 · 여백 확인"});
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
      // Tiny gaps between independent text blocks are advisory only (adjacent same-name runs excluded).
      const near=occupied.find(old=>rects.some(r=>{const horizontal=Math.min(r.right,old.r.right)-Math.max(r.left,old.r.left),vertical=Math.max(r.top-old.r.bottom,old.r.top-r.bottom);return horizontal>Math.min(r.width,old.r.width)*.5&&vertical>=0&&vertical<12;}));
      if(near)issues.push({kind:"spacing",layer:name,layerId:l.id,message:`‘${near.name}’ 텍스트와 세로 간격 12px 미만 · 여백 확인`});
      for(const r of rects)occupied.push({r,name});
    }
  }
  // Legacy layout fields are checked for clipping too.
  for(const el of target.querySelectorAll<HTMLElement>(".field-text"))if(el.textContent?.trim()&&(el.scrollHeight>el.clientHeight+2||el.scrollWidth>el.clientWidth+2))issues.push({kind:"overflow",layer:el.textContent.slice(0,30),message:"기본 텍스트 영역 넘침 확인"});
}
const luminance=(r:number,g:number,b:number)=>[r,g,b].map(v=>{const x=v/255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4;}).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);
async function inspectContrast(page:Slide,height:number,urls:Record<string,string>,samples:Sample[],issues:ReviewIssue[],signal?:AbortSignal){
  if(!samples.length)return;
  // Capture the exact same composition without free text; this measures underlying photo/shape color,
  // rather than accidentally sampling the text's own pixels. Never mutate the real draft or cached PNG.
  const background=await captureSlide({...page},height,urls,.5,signal,target=>{for(const el of target.querySelectorAll<HTMLElement>(".free-text-content"))el.style.visibility="hidden";});
  const url=URL.createObjectURL(background);
  try{const img=new Image();img.src=url;await img.decode();const c=document.createElement("canvas");c.width=img.naturalWidth;c.height=img.naturalHeight;const ctx=c.getContext("2d",{willReadFrequently:true})!;ctx.drawImage(img,0,0);const pixels=ctx.getImageData(0,0,c.width,c.height).data;
    for(const sample of samples){const rgb=sample.color.match(/[\d.]+/g)?.map(Number);if(!rgb||rgb.length<3)continue;let low=0,total=0;
      for(const rect of sample.rects)for(const fx of [.1,.3,.5,.7,.9])for(const fy of [.25,.5,.75]){
        const x=Math.floor((rect.x+rect.width*fx)*.5),y=Math.floor((rect.y+rect.height*fy)*.5);if(x<0||x>=c.width||y<0||y>=c.height)continue;
        const i=(y*c.width+x)*4,bg=luminance(pixels[i],pixels[i+1],pixels[i+2]),fg=luminance(rgb[0],rgb[1],rgb[2]),ratio=(Math.max(bg,fg)+.05)/(Math.min(bg,fg)+.05);
        total++;if(ratio<(sample.size>=48?3:4.5))low++;
      }
      if(total&&low/total>=.35)issues.push({kind:"contrast",layer:sample.name,layerId:sample.layerId,message:`배경 대비가 낮은 표본 ${Math.round(low/total*100)}% · 배경 밝기/텍스트 색 확인`});
    }
  }finally{URL.revokeObjectURL(url);}
}
function inspectBalance(slide:Slide,height:number,issues:ReviewIssue[]){
  // Ignore full bleed backgrounds, rules, and very small decorative marks. Warn only severe concentration.
  const content=slide.floating.filter(l=>!l.hidden&&l.width*l.height>1080*height*.025&&!(l.kind!=="text"&&l.width>1020&&l.height>height*.85));
  if(content.length<3)return;
  const cells=content.reduce((a,l)=>{const weight=Math.min(l.width*l.height,1080*height*.3);a.total+=weight;a.x+=(l.x+l.width/2)*weight;a.y+=(l.y+l.height/2)*weight;return a;},{total:0,x:0,y:0});
  if(cells.total&&(Math.abs(cells.x/cells.total-540)>310||Math.abs(cells.y/cells.total-height/2)>height*.30))issues.push({kind:"balance",layer:"전체 구도",message:"큰 요소가 한쪽에 집중되어 있습니다 · 의도된 비대칭인지 확인"});
}
export async function reviewDraft(d:Draft,urls:Record<string,string>,ids:string[],signal?:AbortSignal,progress?:(done:number,total:number)=>void){
  const pages:ReviewedPage[]=[];
  const slides=d.slides.map((slide,i)=>({slide,index:i+1})).filter(({slide})=>ids.includes(slide.id));
  for(const {slide,index} of slides){
    if(signal?.aborted)throw new DOMException("취소","AbortError");
    const issues:ReviewIssue[]=[],measurements:ReviewedPage["measurements"]=[];
    if(slide.photo.assetId&&!urls[slide.photo.assetId])issues.push({kind:"missing",layer:"배경 사진",message:"이미지 원본 없음"});
    for(const l of slide.floating)if(!l.hidden&&isImageLayer(l)&&l.assetId&&!urls[l.assetId])issues.push({kind:"missing",layer:l.name||l.assetId,message:"이미지 원본 없음"});
    let image:Blob|undefined;const samples:Sample[]=[];
    try{image=await captureSlide(slide,d.height,urls,.5,signal,target=>inspectText(slide,target,d.height,issues,measurements,samples));inspectBalance(slide,d.height,issues);await inspectContrast(slide,d.height,urls,samples,issues,signal);}
    catch(e){if(signal?.aborted)throw e;issues.push({kind:"render",layer:"슬라이드",message:e instanceof Error?e.message:"렌더링 실패"});}
    pages.push({index,id:slide.id,issues,image,measurements});progress?.(pages.length,slides.length);
  }
  return pages;
}
