import {useEffect,useState} from "react";
import {legacyCrop,type ImageLayer} from "../types/schema";
import {validSourceRegion} from "../lib/photoWindow";
import {dilateAlpha} from "../lib/alphaOutline";

type Raster={url:string;pad:number;width:number;height:number};
const cache=new Map<string,Promise<Raster>>();
function raster(key:string,l:ImageLayer,url:string) {
  const old=cache.get(key);if(old)return old;
  const task=(async()=>{
    const image=new Image();image.src=url;await image.decode();
    const o=l.outline!,scale=Math.min(1,1600/Math.max(l.width,l.height)),w=l.width*scale,h=l.height*scale;
    const pad=Math.ceil(o.width*scale+2),cw=Math.ceil(w)+2*pad,ch=Math.ceil(h)+2*pad;
    const canvas=document.createElement("canvas");canvas.width=cw;canvas.height=ch;
    const ctx=canvas.getContext("2d",{willReadFrequently:true});if(!ctx)throw Error("Canvas unavailable");
    ctx.translate(pad,pad);
    const c=l.crop??legacyCrop,px=c.x/100,py=c.y/100;
    ctx.beginPath();ctx.rect(0,0,w,h);ctx.clip();
    if(l.mask?.points&&l.mask.points.length>=3){ctx.beginPath();l.mask.points.forEach((p,i)=>i?ctx.lineTo(p.x*w,p.y*h):ctx.moveTo(p.x*w,p.y*h));ctx.closePath();ctx.clip();}
    ctx.translate(px*w,py*h);ctx.scale(c.zoom,c.zoom);ctx.translate(-px*w,-py*h);
    const r=validSourceRegion(l.sourceRegion);
    if(r)ctx.drawImage(image,r.x*image.naturalWidth,r.y*image.naturalHeight,r.width*image.naturalWidth,r.height*image.naturalHeight,0,0,w,h);
    else {
      const fit=c.fit==="cover"?Math.max(w/image.naturalWidth,h/image.naturalHeight):Math.min(w/image.naturalWidth,h/image.naturalHeight);
      const iw=c.fit==="fill"?w:image.naturalWidth*fit,ih=c.fit==="fill"?h:image.naturalHeight*fit;
      ctx.drawImage(image,(w-iw)*px,(h-ih)*py,iw,ih);
    }
    const pixels=ctx.getImageData(0,0,cw,ch);
    pixels.data.set(dilateAlpha(pixels.data,cw,ch,o.width*scale,o.color));ctx.putImageData(pixels,0,0);
    return {url:canvas.toDataURL("image/png"),pad:pad/scale,width:cw/scale,height:ch/scale};
  })();
  cache.set(key,task);task.catch(()=>cache.delete(key));while(cache.size>20)cache.delete(cache.keys().next().value!);
  return task;
}
export default function AlphaOutline({layer:l,url}:{layer:ImageLayer;url:string}){
  const o=l.outline!,key=JSON.stringify([url,l.width,l.height,l.crop,l.sourceRegion,l.mask,o.width,o.color]);
  const [result,setResult]=useState<{key:string;r?:Raster;error?:boolean}>();
  useEffect(()=>{let alive=true;raster(key,l,url).then(r=>{if(alive)setResult({key,r});},()=>{if(alive)setResult({key,error:true});});return()=>{alive=false;};},[key]);
  const r=result?.key===key?result.r:undefined;
  return <div data-outline-state={result?.key===key?(result.error?"error":"ready"):"pending"} aria-hidden="true" style={{position:"absolute",inset:0,pointerEvents:"none",opacity:l.opacity,transform:`scale(${l.flipX?-1:1},${l.flipY?-1:1})`}}>
    {r&&<img draggable={false} alt="" src={r.url} style={{position:"absolute",left:-r.pad+o.offsetX*(l.flipX?-1:1),top:-r.pad+o.offsetY*(l.flipY?-1:1),width:r.width,height:r.height,maxWidth:"none"}}/>}
  </div>;
}
