/** Canonical RGB/alpha colors. Persist alpha only when non-opaque (#RRGGBBAA). */
export type RGBA = { r:number; g:number; b:number; a:number };
export type HSV = { h:number; s:number; v:number; a:number };
export const clamp01=(v:number)=>Math.min(1,Math.max(0,v));
const byte=(v:number)=>Math.round(Math.min(255,Math.max(0,v))).toString(16).padStart(2,"0");
export function parseHex(raw:string):RGBA|null {
  let h=raw.trim().replace(/^#/,"");
  if(/^[0-9a-f]{3,4}$/i.test(h))h=[...h].map(c=>c+c).join("");
  if(!/^(?:[0-9a-f]{6}|[0-9a-f]{8})$/i.test(h))return null;
  return {r:parseInt(h.slice(0,2),16),g:parseInt(h.slice(2,4),16),b:parseInt(h.slice(4,6),16),a:h.length===8?parseInt(h.slice(6,8),16)/255:1};
}
export function rgbHex(c:RGBA):string {return "#"+byte(c.r)+byte(c.g)+byte(c.b);}
export function colorHex(c:RGBA):string {const rgb=rgbHex(c),a=byte(c.a*255);return a==="ff"?rgb:rgb+a;}
export function normalizeHex(raw:string):string|null {const c=parseHex(raw);return c?colorHex(c):null;}
export function rgbToHsv(c:RGBA,previousHue=0):HSV{
  const r=c.r/255,g=c.g/255,b=c.b/255,hi=Math.max(r,g,b),lo=Math.min(r,g,b),d=hi-lo;
  const h=d===0?previousHue:60*(hi===r?((g-b)/d+6)%6:hi===g?(b-r)/d+2:(r-g)/d+4);
  return {h,s:hi?d/hi:0,v:hi,a:c.a};
}
export function hsvToRgb(c:HSV):RGBA {
  const h=((c.h%360)+360)%360/60,sv=c.v*c.s,x=sv*(1-Math.abs(h%2-1)),m=c.v-sv;
  const [r,g,b]=h<1?[sv,x,0]:h<2?[x,sv,0]:h<3?[0,sv,x]:h<4?[0,x,sv]:h<5?[x,0,sv]:[sv,0,x];
  return {r:Math.round((r+m)*255),g:Math.round((g+m)*255),b:Math.round((b+m)*255),a:clamp01(c.a)};
}
