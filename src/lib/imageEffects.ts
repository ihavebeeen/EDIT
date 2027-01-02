// Non-destructive settings are stored next to the original asset ID. The
// flattened display PNG is regenerated only when the user applies an edit.
export const effectPresets = [
  {id:"adjust",label:"밝기 · 색 보정",family:"color",size:5,angle:0,contrast:0,amount:100,ink:"#151515",paper:"#FFFFFF"},
  {id:"manga",label:"만화 망점",family:"print",size:11,angle:45,contrast:15,amount:100,ink:"#171717",paper:"#FFFFFF"},
  {id:"cmyk",label:"CMYK 망점",family:"print",size:13,angle:0,contrast:8,amount:100,ink:"#151515",paper:"#FFFFFF"},
  {id:"newsprint",label:"신문 인쇄",family:"print",size:8,angle:30,contrast:28,amount:100,ink:"#24221E",paper:"#E9E0CC"},
  {id:"lines",label:"사선 스크린",family:"print",size:9,angle:45,contrast:20,amount:100,ink:"#232323",paper:"#FFFDF5"},
  {id:"riso",label:"리소그래프",family:"print",size:4,angle:30,contrast:14,amount:100,ink:"#233A79",paper:"#FFF3D7"},
  {id:"dither",label:"1비트 디더",family:"print",size:3,angle:0,contrast:18,amount:100,ink:"#111111",paper:"#FFFFFF"},
  {id:"duotone",label:"듀오톤",family:"color",size:5,angle:0,contrast:5,amount:100,ink:"#172D53",paper:"#F7BF88"},
  {id:"threshold",label:"흑백 실루엣",family:"color",size:50,angle:0,contrast:20,amount:100,ink:"#151515",paper:"#FFFFFF"},
  {id:"poster",label:"포스터라이즈",family:"color",size:5,angle:0,contrast:10,amount:100,ink:"#151515",paper:"#FFFFFF"},
  {id:"mono",label:"모노크롬",family:"color",size:5,angle:0,contrast:12,amount:100,ink:"#151515",paper:"#FFFFFF"},
  {id:"negative",label:"네거티브",family:"color",size:5,angle:0,contrast:0,amount:100,ink:"#151515",paper:"#FFFFFF"},
  {id:"grain",label:"필름 그레인",family:"digital",size:3,angle:0,contrast:0,amount:45,ink:"#151515",paper:"#FFFFFF"},
  {id:"rgb",label:"RGB 색 분리",family:"digital",size:12,angle:0,contrast:0,amount:100,ink:"#151515",paper:"#FFFFFF"},
  {id:"pixel",label:"픽셀 모자이크",family:"digital",size:20,angle:0,contrast:0,amount:100,ink:"#151515",paper:"#FFFFFF"},
  {id:"scan",label:"CRT 스캔라인",family:"digital",size:7,angle:0,contrast:0,amount:55,ink:"#151515",paper:"#FFFFFF"},
] as const;
export type EffectKind=typeof effectPresets[number]["id"];
export type EffectStep={id:string;kind:EffectKind;enabled:boolean;amount:number;size:number;angle:number;contrast:number;ink:string;paper:string;exposure?:number;saturation?:number};
export type PhotoEffectState={sourceAssetId:string;steps:EffectStep[]};
export const MAX_EFFECTS=5;
export const presetFor=(kind:EffectKind)=>effectPresets.find(p=>p.id===kind)??effectPresets[0];
export const newEffect=(kind:EffectKind,id:string):EffectStep=>{const p=presetFor(kind);return {id,kind,enabled:true,amount:p.amount,size:p.size,angle:p.angle,contrast:p.contrast,ink:p.ink,paper:p.paper,exposure:kind==="adjust"?20:0,saturation:0};};
const clamp=(v:number,min=0,max=1)=>Math.max(min,Math.min(max,v));
const finite=(n:number|undefined,d:number)=>Number.isFinite(n)?n!:d;
const color=(hex:string,fallback:string):[number,number,number]=>{const v=/^#[0-9a-f]{6}$/i.test(hex)?hex:fallback;return [parseInt(v.slice(1,3),16),parseInt(v.slice(3,5),16),parseInt(v.slice(5,7),16)];};
export function normalizeEffects(steps:EffectStep[]|undefined):EffectStep[]{
  return (Array.isArray(steps)?steps:[]).filter(s=>s&&effectPresets.some(p=>p.id===s.kind)).slice(0,MAX_EFFECTS).map((s,i)=>{
    const p=presetFor(s.kind);return {...newEffect(p.id,String(s.id??i)),enabled:s.enabled!==false,amount:clamp(finite(s.amount,p.amount),0,100),size:clamp(finite(s.size,p.size),1,100),angle:clamp(finite(s.angle,p.angle),-180,180),contrast:clamp(finite(s.contrast,p.contrast),-80,80),ink:/^#[0-9a-f]{6}$/i.test(s.ink)?s.ink:p.ink,paper:/^#[0-9a-f]{6}$/i.test(s.paper)?s.paper:p.paper,exposure:clamp(finite(s.exposure,p.id==="adjust"?20:0),-100,100),saturation:clamp(finite(s.saturation,0),-100,100)};});
}
export const activeEffects=(steps:EffectStep[])=>normalizeEffects(steps).filter(s=>s.enabled&&s.amount>0);
const lum=(r:number,g:number,b:number)=>(r*.2126+g*.7152+b*.0722)/255;
const adjusted=(v:number,c:number)=>clamp((v-.5)*(1+c/100*1.6)+.5);
const mix=(a:number,b:number,t:number)=>a+(b-a)*t;
const bayer=[0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5];
function noise(x:number,y:number,seed=0){let n=Math.imul(x+13,374761393)+Math.imul(y+37,668265263)+Math.imul(seed+1,1442695041);n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967295;}
/** Actual rotated halftone plates; tone is sampled at each screen cell centre.
 * Ink coverage is converted to a dot radius, with inverse white holes in
 * the darkest values. The alpha plane is never touched, including cutouts. */
export function renderEffectPixels(input:Uint8ClampedArray,w:number,h:number,steps:EffectStep[],reference=1080):Uint8ClampedArray{
  if(input.length!==w*h*4||w<1||h<1)throw Error("이미지 픽셀 크기가 올바르지 않습니다.");
  let src=new Uint8ClampedArray(input);
  const scale=Math.max(w,h)/reference;
  for(const s of activeEffects(steps)){
    const dst=new Uint8ClampedArray(src.length),strength=s.amount/100,step=Math.max(.85,s.size*scale),ink=color(s.ink,"#171717"),paper=color(s.paper,"#FFFFFF"),contrast=s.contrast;
    const theta=s.angle*Math.PI/180,co=Math.cos(theta),si=Math.sin(theta);
    const at=(x:number,y:number)=>4*(Math.min(h-1,Math.max(0,Math.round(y)))*w+Math.min(w-1,Math.max(0,Math.round(x))));
    function sampler(x:number,y:number,fallback:number){const i=at(x,y);return src[i+3]>32?i:fallback;}
    function screen(angle:number){
      const a=(angle+s.angle)*Math.PI/180,c=Math.cos(a),sn=Math.sin(a);
      return (x:number,y:number,i:number,channel:number)=>{
        const u=(x*c+y*sn)/step,v=(-x*sn+y*c)/step,ix=Math.floor(u),iy=Math.floor(v),du=u-ix-.5,dv=v-iy-.5;
        const cx=(ix+.5)*step,cy=(iy+.5)*step, j=sampler(cx*c-cy*sn,cx*sn+cy*c,i);
        let coverage:number;
        if(channel<0)coverage=1-adjusted(lum(src[j],src[j+1],src[j+2]),contrast);
        else{
          const r=adjusted(src[j]/255,contrast),g=adjusted(src[j+1]/255,contrast),b=adjusted(src[j+2]/255,contrast);
          const k=(1-Math.max(r,g,b))*.85;
          coverage=channel===3?k:clamp(((1-[r,g,b][channel])-k)/(1-k||1));
        }
        if(coverage<.002)return 0;if(coverage>.998)return 1;
        const aa=Math.min(.22,.65/step);
        if(coverage<.5){const radius=Math.sqrt(coverage/Math.PI);return clamp((radius-Math.hypot(du,dv))/aa+.5);}
        // In dense ink the remaining paper is a small dot at the lattice corner.
        const radius=Math.sqrt((1-coverage)/Math.PI);return 1-clamp((radius-Math.hypot(.5-Math.abs(du),.5-Math.abs(dv)))/aa+.5);
      };
    }
    const monoScreen=screen(0),cs=screen(15),ms=screen(75),ys=screen(0),ks=screen(45);
    // Riso's two intentional colour plates are offset, simulating registration.
    const offsetX=co*step,offsetY=si*step;
    const levels=Math.max(2,Math.min(16,Math.round(s.size))),noiseSize=Math.max(1,Math.round(step));
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const i=(y*w+x)*4,alpha=src[i+3],r=src[i],g=src[i+1],b=src[i+2];dst[i+3]=alpha;
      if(!alpha)continue;
      let R=r,G=g,B=b,t=adjusted(lum(r,g,b),contrast);
      const tone=(v:number)=>{R=mix(ink[0],paper[0],v);G=mix(ink[1],paper[1],v);B=mix(ink[2],paper[2],v);};
      switch(s.kind){
        case "adjust":{const gain=Math.pow(2,(s.exposure??0)/50),sat=1+(s.saturation??0)/100,gray=lum(r,g,b)*255;const f=(v:number)=>adjusted((gray+(v-gray)*sat)*gain/255,contrast)*255;R=f(r);G=f(g);B=f(b);break;}
        case "manga":tone(1-monoScreen(x,y,i,-1));break;
        case "newsprint":{const dot=monoScreen(x,y,i,-1),n=(noise(Math.floor(x/noiseSize),Math.floor(y/noiseSize),2)-.5)*.16;tone(clamp(1-dot+n));break;}
        case "cmyk":{
          // Four subtractive process-ink plates, not a grayscale CSS overlay.
          const c=cs(x,y,i,0),m=ms(x,y,i,1),Y=ys(x,y,i,2),k=ks(x,y,i,3);
          R=255*(1-.94*c)*(1-.1*m)*(1-.08*Y)*(1-.95*k);
          G=255*(1-.12*c)*(1-.88*m)*(1-.1*Y)*(1-.95*k);
          B=255*(1-.08*c)*(1-.17*m)*(1-.91*Y)*(1-.95*k);break;
        }
        case "lines":{const v=(x*co+y*si)/step,dist=Math.abs(v-Math.floor(v)-.5),coverage=1-t;tone(1-clamp((coverage*.5-dist)/Math.min(.22,.7/step)+.5));break;}
        case "riso":{
          const k=1-t,gridX=Math.floor(x/Math.max(1,step)),gridY=Math.floor(y/Math.max(1,step));
          const grain=(noise(gridX,gridY,4)-.5)*.28;
          const inkA=clamp(k+grain),j=sampler(x+offsetX,y+offsetY,i),inkB=clamp((1-src[j+2]/255)*.58+grain*.6);
          R=mix(paper[0],ink[0],inkA)*(1-.04*inkB);G=mix(paper[1],ink[1],inkA)*(1-.3*inkB);B=mix(paper[2],ink[2],inkA)*(1-.45*inkB);break;
        }
        case "dither":{const ix=Math.floor(x/step)&3,iy=Math.floor(y/step)&3;tone(t>(bayer[iy*4+ix]+.5)/16?1:0);break;}
        case "duotone":tone(t);break;
        case "threshold":tone(t>s.size/100?1:0);break;
        case "poster":{const q=(v:number)=>Math.round(adjusted(v/255,contrast)*(levels-1))/(levels-1)*255;R=q(r);G=q(g);B=q(b);break;}
        case "mono":R=G=B=t*255;break;
        case "negative":R=255-r;G=255-g;B=255-b;break;
        case "grain":{const n=(noise(Math.floor(x/noiseSize),Math.floor(y/noiseSize),7)-.5)*110;R=r+n;G=g+n;B=b+n;break;}
        case "rgb":{const rr=sampler(x-offsetX,y-offsetY,i),bb=sampler(x+offsetX,y+offsetY,i);R=src[rr];B=src[bb+2];break;}
        case "pixel":{const j=sampler(Math.floor(x/step)*step+step/2,Math.floor(y/step)*step+step/2,i);R=src[j];G=src[j+1];B=src[j+2];break;}
        case "scan":{const v=(x*si+y*co)/step,band=v-Math.floor(v),dark=band<.26?.55:1;R=r*dark;G=g*dark;B=b*dark;break;}
      }
      dst[i]=mix(r,R,strength);dst[i+1]=mix(g,G,strength);dst[i+2]=mix(b,B,strength);
    }
    src=dst;
  }
  return src;
}
export const effectControls=(kind:EffectKind)=>({
  size:["manga","cmyk","newsprint","lines","riso","dither","grain","rgb","pixel","scan","poster","threshold"].includes(kind),
  angle:["manga","cmyk","newsprint","lines","riso","rgb","scan"].includes(kind),
  contrast:["adjust","manga","cmyk","newsprint","lines","riso","dither","duotone","threshold","poster","mono"].includes(kind),
  colors:["manga","newsprint","lines","riso","dither","duotone","threshold"].includes(kind),
});
