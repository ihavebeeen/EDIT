import { baseTextStyle, type Slide, type FloatingElement, type ShapeLayer, type TextLayer, type TextStyle } from "../types/schema";
import { shapeDefaults } from "./shapeGeometry";
const gray=(value:string,fallback="#bdbdbd")=>{
  const raw=value.trim();
  if(!/^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(raw))return fallback;
  const hex=raw.length===4?raw.slice(1).split("").map(c=>c+c).join(""):raw.slice(1);
  const r=parseInt(hex.slice(0,2),16),g=parseInt(hex.slice(2,4),16),b=parseInt(hex.slice(4,6),16);
  const channel=Math.round(r*.2126+g*.7152+b*.0722).toString(16).padStart(2,"0");
  return "#"+channel.repeat(3);
};
const grayType=(style:Partial<TextStyle>)=>({...style,...(style.color?{color:gray(style.color,"#252525")}:{})});
/** A read-only diagnostic projection. Every placed picture or decoration becomes a flat
 * rectangle with the same bounds, rotation and opacity. Existing text uses actual
 * typography and line breaks. No asset bytes, stored JSON, or export state changes. */
export function compositionSlide(s:Slide):Slide{
  const floating:FloatingElement[]=s.floating.flatMap(l=>{
    if(l.hidden)return [];
    if(l.kind==="text")return [{...l,textStyle:{...l.textStyle,...grayType(l.textStyle)},marks:l.marks?.map(m=>({...m,...(m.color?{color:gray(m.color)}:{})}))}];
    const geometry={id:l.id,x:l.x,y:l.y,width:l.width,height:l.height,rotation:l.rotation,opacity:l.opacity,locked:l.locked};
    const fill=l.kind==="shape"?gray(l.shape.fill):"#a7a7a7";
    const block:ShapeLayer={...geometry,kind:"shape",shape:{...shapeDefaults("rectangle"),text:"",fill,stroke:l.kind==="shape"?gray(l.shape.stroke):"#777777",strokeWidth:l.kind==="shape"?l.shape.strokeWidth:3,radius:0}};
    if(l.kind!=="shape"||!l.shape.text)return [block];
    // Speech/badge copy still contributes to hierarchy after artwork is abstracted.
    const label:TextLayer={...geometry,id:l.id+"-review-copy",kind:"text",text:l.shape.text,autoFit:true,textStyle:{...baseTextStyle,fontSize:l.shape.fontSize,color:gray(l.shape.textColor,"#252525"),align:"center",verticalAlign:"center"}};
    return [block,label];
  });
  const fieldStyles=s.fieldStyles?Object.fromEntries(Object.entries(s.fieldStyles).map(([k,v])=>[k,grayType(v??{})])):undefined;
  const fieldMarks=s.fieldMarks?Object.fromEntries(Object.entries(s.fieldMarks).map(([k,marks])=>[k,marks?.map(m=>({...m,...(m.color?{color:gray(m.color)}:{})}))])):undefined;
  return {...s,style:{...s.style,background:gray(s.style.background,"#eeeeee"),color:gray(s.style.color,"#222222"),accent:gray(s.style.accent)},
    photo:{...s.photo,assetId:""},floating,fieldStyles,fieldMarks};
}
