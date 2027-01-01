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
/** A real transparent image needs neither a polygon approximation nor an opaque
 * frame. Its editable border follows the image's rendered alpha, not its box. */
export function photoFrameStyle(l:ImageLayer){
  const f=l.frame;
  if(!f)return {};
  if(!f.cutout)return {background:f.background,borderRadius:f.radius,border:f.borderWidth+"px solid "+f.borderColor};
  const d=Math.max(0,Math.min(60,f.borderWidth));
  const shadow=(x:number,y:number)=>"drop-shadow("+x+"px "+y+"px 0 "+f.borderColor+")";
  return {background:"transparent",border:"none",borderRadius:0,
    filter:d?[shadow(d,0),shadow(-d,0),shadow(0,d),shadow(0,-d)].join(" "):undefined};
}
export function sourceWindow(r:SourceRegion){
  return {position:"absolute" as const,left:(-r.x/r.width*100)+"%",top:(-r.y/r.height*100)+"%",
    width:(100/r.width)+"%",height:(100/r.height)+"%",maxWidth:"none",objectFit:"fill" as const};
}
