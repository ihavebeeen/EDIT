import type { ImageLayer, SourceRegion } from "../types/schema";
const finite=(v:number,fallback:number)=>Number.isFinite(v)?v:fallback;
const unit=(v:number)=>Math.min(1,Math.max(0,finite(v,0)));
export function validSourceRegion(r?:SourceRegion):SourceRegion|undefined{
  if(!r)return;
  const x=unit(r.x),y=unit(r.y),width=Math.min(1-x,unit(r.width)),height=Math.min(1-y,unit(r.height));
  return width>.0001&&height>.0001?{x,y,width,height}:undefined;
}
export function photoClip(l:ImageLayer):string|undefined{
  const points=l.mask?.points;
  if(!points||points.length<3)return;
  return "polygon("+points.map(p=>(unit(p.x)*100).toFixed(4)+"% "+(unit(p.y)*100).toFixed(4)+"%").join(",")+")";
}
export function sourceWindow(r:SourceRegion){
  return {position:"absolute" as const,left:(-r.x/r.width*100)+"%",top:(-r.y/r.height*100)+"%",
    width:(100/r.width)+"%",height:(100/r.height)+"%",maxWidth:"none",objectFit:"fill" as const};
}
