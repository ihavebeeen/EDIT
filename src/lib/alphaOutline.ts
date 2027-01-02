// Raster dilation of the actual (cropped) alpha mask. The source pixels remain
// untouched. A two-pass chamfer distance approximates a circular stroke.
export function dilateAlpha(src:Uint8ClampedArray,w:number,h:number,radius:number,color:string):Uint8ClampedArray {
  const d=new Float32Array(w*h),out=new Uint8ClampedArray(src.length);
  const diag=Math.SQRT2;
  for(let i=0;i<d.length;i++)d[i]=src[i*4+3]>=32?0:Infinity;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const i=y*w+x;let v=d[i];
    if(x)v=Math.min(v,d[i-1]+1);
    if(y){v=Math.min(v,d[i-w]+1);if(x)v=Math.min(v,d[i-w-1]+diag);if(x<w-1)v=Math.min(v,d[i-w+1]+diag);}
    d[i]=v;
  }
  for(let y=h-1;y>=0;y--)for(let x=w-1;x>=0;x--){
    const i=y*w+x;let v=d[i];
    if(x<w-1)v=Math.min(v,d[i+1]+1);
    if(y<h-1){v=Math.min(v,d[i+w]+1);if(x)v=Math.min(v,d[i+w-1]+diag);if(x<w-1)v=Math.min(v,d[i+w+1]+diag);}
    d[i]=v;
  }
  const hex=/^#[\da-f]{6}([\da-f]{2})?$/i.test(color)?color:"#FFFFFF";
  const rgba=[1,3,5,7].map(i=>i===7&&hex.length===7?255:parseInt(hex.slice(i,i+2),16));
  for(let i=0;i<d.length;i++){const a=Math.max(0,Math.min(1,radius+.5-d[i]));if(a){out[i*4]=rgba[0];out[i*4+1]=rgba[1];out[i*4+2]=rgba[2];out[i*4+3]=Math.round(a*rgba[3]);}}
  return out;
}
export async function waitForAlphaOutlines(target:Element,signal?:AbortSignal) {
  const deadline=Date.now()+20000;
  while(target.querySelector('[data-outline-state="pending"]')){
    if(signal?.aborted)throw new DOMException("취소","AbortError");
    if(Date.now()>deadline)throw Error("피사체 외곽선 생성 시간이 초과되었습니다.");
    await new Promise(r=>setTimeout(r,40));
  }
  if(target.querySelector('[data-outline-state="error"]'))throw Error("피사체 외곽선 생성 실패");
}
