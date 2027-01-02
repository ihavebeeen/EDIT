// LaMa receives a square RGB patch and binary mask. Preserve the original pixels
// everywhere outside a small, feathered repair region.
export const INPAINT_SIZE = 512;
export const DETAIL_INPAINT_SIZE = 768;
export type InpaintResolution = 512 | 768;
export const REPAIR_ALPHA_THRESHOLD = 8;
type Region = {x:number;y:number;side:number};
export type InpaintInput = {size:InpaintResolution;region:Region; rgb:Uint8ClampedArray; mask:Uint8Array; blend:Uint8ClampedArray};
function canvas(w:number,h:number){const c=document.createElement("canvas");c.width=w;c.height=h;return c;}
export function prepareInpaint(image:CanvasImageSource,w:number,h:number,alpha:Uint8Array,mw:number,mh:number,padding=6,size:InpaintResolution=512,local=false):InpaintInput {
  let left=mw,top=mh,right=-1,bottom=-1;
  for(let y=0;y<mh;y++)for(let x=0;x<mw;x++)if(alpha[y*mw+x]>REPAIR_ALPHA_THRESHOLD){left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);}
  if(right<left)throw Error("복원할 영역이 없습니다. 피사체를 먼저 선택하세요.");
  const bw=(right-left+1)*w/mw,bh=(bottom-top+1)*h/mh;
  if(local&&Math.max(bw,bh)>Math.max(w,h)*.5)throw Error("부분 보정은 작은 영역씩 칠해 주세요.");
  const context=local?Math.min(512,Math.min(w,h)*.65):Math.min(w,h)*.65;
  const side=Math.ceil(Math.min(Math.max(w,h),Math.max(context,Math.max(bw,bh)*(local?2.2:1.65),128)));
  const axis=(mid:number,extent:number)=>Math.round(extent>=side?Math.max(0,Math.min(extent-side,mid-side/2)):(extent-side)/2);
  const region={x:axis((left+right+1)/2*w/mw,w),y:axis((top+bottom+1)/2*h/mh,h),side};
  const n=size,k=n/side;
  // Keep padding in equivalent 512-model pixels when using a higher resolution.
  padding=Math.round(padding*n/INPAINT_SIZE);
  const feather=Math.max(2,Math.round(2*n/INPAINT_SIZE));
  // Extend edge pixels into square padding, never distort the image aspect ratio.
  const full=canvas(w,h);full.getContext("2d")!.drawImage(image,0,0,w,h);
  const c=canvas(n,n),ctx=c.getContext("2d")!;
  const sx=Math.max(0,region.x),sy=Math.max(0,region.y),ex=Math.min(w,region.x+side),ey=Math.min(h,region.y+side);
  const dx=(sx-region.x)*k,dy=(sy-region.y)*k,dw=(ex-sx)*k,dh=(ey-sy)*k;
  ctx.drawImage(full,sx,sy,ex-sx,ey-sy,dx,dy,dw,dh);
  if(dx>0)ctx.drawImage(c,Math.ceil(dx),Math.floor(dy),1,Math.ceil(dh),0,dy,dx,dh);
  if(dx+dw<n)ctx.drawImage(c,Math.max(0,Math.floor(dx+dw)-1),Math.floor(dy),1,Math.ceil(dh),dx+dw,dy,n-dx-dw,dh);
  if(dy>0)ctx.drawImage(c,0,Math.ceil(dy),n,1,0,0,n,dy);
  if(dy+dh<n)ctx.drawImage(c,0,Math.max(0,Math.floor(dy+dh)-1),n,1,0,dy+dh,n,n-dy-dh);
  const rgb=ctx.getImageData(0,0,n,n).data;
  // Map each model pixel back to the refined selection. Sample padding at the nearest image edge.
  const selected=new Uint8Array(n*n);let count=0;
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const ax=Math.min(mw-1,Math.max(0,Math.floor((region.x+(x+.5)/k)*mw/w)));
    const ay=Math.min(mh-1,Math.max(0,Math.floor((region.y+(y+.5)/k)*mh/h)));
    if(alpha[ay*mw+ax]>REPAIR_ALPHA_THRESHOLD){selected[y*n+x]=1;count++;}
  }
  if(!count||count>n*n*.93)throw Error("배경을 추정할 영역이 부족합니다. 선택 범위를 좁혀 주세요.");
  // Two-pass distance transform (Chebyshev): expand to remove edge halos and
  // use the outer two pixels for seam blending.
  const distance=new Uint16Array(n*n);for(let i=0;i<distance.length;i++)distance[i]=selected[i]?0:1024;
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){const i=y*n+x;let d=distance[i];if(x)d=Math.min(d,distance[i-1]+1);if(y){d=Math.min(d,distance[i-n]+1);if(x)d=Math.min(d,distance[i-n-1]+1);if(x<n-1)d=Math.min(d,distance[i-n+1]+1);}distance[i]=d;}
  for(let y=n-1;y>=0;y--)for(let x=n-1;x>=0;x--){const i=y*n+x;let d=distance[i];if(x<n-1)d=Math.min(d,distance[i+1]+1);if(y<n-1){d=Math.min(d,distance[i+n]+1);if(x)d=Math.min(d,distance[i+n-1]+1);if(x<n-1)d=Math.min(d,distance[i+n+1]+1);}distance[i]=d;}
  const mask=new Uint8Array(n*n),blend=new Uint8ClampedArray(n*n);
  let expanded=0;for(let i=0;i<distance.length;i++){const d=distance[i];if(d<=padding+feather){mask[i]=1;expanded++;blend[i]=Math.round(255*Math.min(1,(padding+feather+1-d)/(feather+1)));}}
  if(expanded>n*n*.95)throw Error("복원 여유가 너무 넓어 배경 정보가 부족합니다. 여유나 영역을 줄여 주세요.");
  return {size,region,rgb,mask,blend};
}
export function composeInpaint(image:CanvasImageSource,w:number,h:number,region:Region,rgba:Uint8ClampedArray,blend:Uint8ClampedArray,size:InpaintResolution=512){
  const n=size,patch=canvas(n,n),p=patch.getContext("2d")!,pixels=p.createImageData(n,n);
  if(rgba.length!==n*n*4||blend.length!==n*n)throw Error("복원 결과 크기 오류");
  pixels.data.set(rgba);for(let i=0;i<blend.length;i++)pixels.data[i*4+3]=blend[i];p.putImageData(pixels,0,0);
  const result=canvas(w,h),ctx=result.getContext("2d")!;ctx.drawImage(image,0,0,w,h);ctx.drawImage(patch,region.x,region.y,region.side,region.side);
  return result;
}
