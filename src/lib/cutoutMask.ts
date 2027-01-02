/** Normalized mask strokes remain valid across candidate changes. */
export type MaskPoint={x:number;y:number};
export type MaskStroke={points:MaskPoint[];radius:number;restore:boolean};
function stamp(a:Uint8Array,w:number,h:number,p:MaskPoint,r:number,value:number){
 const x=p.x*(w-1),y=p.y*(h-1),rr=r*r;
 for(let yy=Math.max(0,Math.floor(y-r));yy<=Math.min(h-1,Math.ceil(y+r));yy++)
  for(let xx=Math.max(0,Math.floor(x-r));xx<=Math.min(w-1,Math.ceil(x+r));xx++)
   if((xx-x)**2+(yy-y)**2<=rr)a[yy*w+xx]=value;
}
export function paintMaskSegment(a:Uint8Array,w:number,h:number,from:MaskPoint,to:MaskPoint,radius:number,restore:boolean){
 const r=Math.max(.75,radius*Math.max(w,h)),dist=Math.hypot((to.x-from.x)*w,(to.y-from.y)*h),n=Math.max(1,Math.ceil(dist/Math.max(1,r*.5)));
 for(let i=0;i<=n;i++)stamp(a,w,h,{x:from.x+(to.x-from.x)*i/n,y:from.y+(to.y-from.y)*i/n},r,restore?255:0);
}
export function refineMask(a:Uint8Array,w:number,h:number,strokes:MaskStroke[]){
 if(!strokes.length)return a;
 const b=new Uint8Array(a);
 for(const s of strokes)for(let i=0;i<s.points.length;i++)paintMaskSegment(b,w,h,s.points[Math.max(0,i-1)],s.points[i],s.radius,s.restore);
 return b;
}
export function cropBounds(a:Uint8Array,w:number,h:number,ow:number,oh:number,trim:boolean,feather=0){
 let minX=w,minY=h,maxX=-1,maxY=-1;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(a[y*w+x]>0){minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);}
 if(maxX<0)return null;
 if(!trim)return {x:0,y:0,width:ow,height:oh};
 const pad=2+Math.ceil(feather*3),x=Math.max(0,Math.floor((minX-pad)*ow/w)),y=Math.max(0,Math.floor((minY-pad)*oh/h));
 return{x,y,width:Math.max(1,Math.min(ow,Math.ceil((maxX+1+pad)*ow/w))-x),height:Math.max(1,Math.min(oh,Math.ceil((maxY+1+pad)*oh/h))-y)};
}

/** Shift only uncertain pixels, keeping fully opaque and fully transparent regions intact. */
export function adjustMatte(alpha:Uint8Array,bias:number){
 if(!bias)return alpha;
 const b=new Uint8Array(alpha.length),strength=Math.max(-50,Math.min(50,bias))/50;
 for(let i=0;i<alpha.length;i++){const t=alpha[i]/255;
  b[i]=Math.round(255*Math.max(0,Math.min(1,t+strength*t*(1-t))));
 }
 return b;
}
