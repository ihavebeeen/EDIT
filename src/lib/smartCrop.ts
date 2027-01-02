import type {Crop,Media} from "../types/schema";
export type ImageFocus={x:number;y:number;kind:"selection"|"alpha"|"saliency"};
const clamp=(n:number)=>Math.max(0,Math.min(1,n));
/** Local, lightweight visual focus heuristic. Transparent subjects use their alpha bounds.
 * Ordinary photos use contrast/saturation with a gentle center prior, not face recognition. */
export function estimateFocus(source:CanvasImageSource,w:number,h:number):ImageFocus|undefined{
  try{
    const c=document.createElement("canvas"),scale=Math.min(1,96/Math.max(w,h));c.width=Math.max(1,Math.round(w*scale));c.height=Math.max(1,Math.round(h*scale));
    const ctx=c.getContext("2d",{willReadFrequently:true});if(!ctx)return;ctx.drawImage(source,0,0,c.width,c.height);const {data}=ctx.getImageData(0,0,c.width,c.height),W=c.width,H=c.height;
    let left=W,right=-1,top=H,bottom=-1,clear=0;for(let y=0;y<H;y++)for(let x=0;x<W;x++){let a=data[(y*W+x)*4+3];if(a<24)clear++;if(a>96){left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);}}
    if(right>=left&&clear>W*H*.08)return {x:(left+right+1)/(2*W),y:(top+bottom+1)/(2*H),kind:"alpha"};
    const lum=(i:number)=>data[i]*.213+data[i+1]*.715+data[i+2]*.072;
    let sx=0,sy=0,total=0;for(let y=1;y<H-1;y++)for(let x=1;x<W-1;x++){
      const i=(y*W+x)*4,edge=Math.abs(lum(i-4)-lum(i+4))+Math.abs(lum(i-W*4)-lum(i+W*4));
      const sat=Math.max(data[i],data[i+1],data[i+2])-Math.min(data[i],data[i+1],data[i+2]);
      const nx=(x+.5)/W,ny=(y+.5)/H,prior=.5+.5*Math.exp(-3*((nx-.5)**2+(ny-.46)**2));
      const weight=(Math.min(130,edge)*.75+sat*.22+2)*prior;total+=weight;sx+=nx*weight;sy+=ny*weight;
    }
    if(total)return {x:clamp(sx/total),y:clamp(sy/total),kind:"saliency"};
  }catch{/* optional analysis never blocks importing */}
}
/** CSS object-position percentages that place the focus in the center of the visible crop.
 * Respect native source aspect. Never zoom or alter the layer's geometry. */
export function focusCrop(media:Pick<Media,"width"|"height"|"focus">,width:number,height:number,crop:Crop):Crop{
  if(!media.focus||crop.fit!=="cover"||!media.width||!media.height||width<=0||height<=0)return crop;
  const k=Math.max(width/media.width,height/media.height),rw=media.width*k,rh=media.height*k;
  const axis=(focus:number,draw:number,frame:number)=>draw-frame<.001?50:Math.round(clamp((focus*draw-frame/2)/(draw-frame))*1000)/10;
  return {...crop,x:axis(media.focus.x,rw,width),y:axis(media.focus.y,rh,height)};
}
export function chosenFocus(bounds:{x:number;y:number;width:number;height:number},w:number,h:number):ImageFocus{
  return {x:clamp((bounds.x+bounds.width/2)/w),y:clamp((bounds.y+bounds.height/2)/h),kind:"selection"};
}
