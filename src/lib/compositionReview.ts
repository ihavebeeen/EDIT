import { baseTextStyle, type Slide, type FloatingElement, type ShapeLayer, type TextLayer, type TextStyle } from "../types/schema";
import { shapeDefaults } from "./shapeGeometry";
import { parseHex,colorHex } from "./color";
const gray=(value:string,fallback="#bdbdbd")=>{
  const c=parseHex(value);if(!c)return fallback;
  const channel=Math.round(c.r*.2126+c.g*.7152+c.b*.0722);
  return colorHex({r:channel,g:channel,b:channel,a:c.a});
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
