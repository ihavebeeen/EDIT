import { memo, useId } from "react";
import type { ShapeProps } from "../types/schema";

/** Authored, parameterized SVG. Each instance has isolated definitions so
 * copying, exporting, and showing multiple canvases never collide on IDs. */
function VectorGraphic({width,height,props:p,opacity}:{width:number;height:number;props:ShapeProps;opacity:number}){
  const id="art"+useId().replace(/[^a-zA-Z0-9_-]/g,"");
  const v=p.artwork!;
  const sw=p.strokeWidth*1000/Math.max(1,Math.min(width,height));
  const spacing=Math.max(8,v.patternSize??48);
  const sx=1000*spacing/Math.max(1,width),sy=1000*spacing/Math.max(1,height);
  const line=Math.max(1,p.strokeWidth||1.5);
  const px=line*1000/Math.max(1,width),py=line*1000/Math.max(1,height);
  const pat=v.pattern, texture=v.texture;
  const color=v.pattern?p.stroke:p.textColor;
  const paint=v.paint==="stroke"?"none":pat?"url(#"+id+"p)":v.gradient?"url(#"+id+"g)":p.fill;
  const strength=Math.max(0,Math.min(1,v.textureStrength??.32));
  const shadow=Math.max(0,Math.min(48,v.shadow??0))*1000/Math.max(1,Math.min(width,height));
  const alpha=v.gradientOpacity;
  const stops=<><stop stopColor={p.fill} stopOpacity={alpha?.from??1}/>
    {alpha?.mid!==undefined&&<stop offset={alpha.at??.5} stopColor={p.textColor} stopOpacity={alpha.mid}/>}
    <stop offset="1" stopColor={p.textColor} stopOpacity={alpha?.to??1}/></>;
  return <svg className="shape-graphic vector-graphic" xmlns="http://www.w3.org/2000/svg" width={width} height={height}
    viewBox="0 0 1000 1000" preserveAspectRatio="none" role="img" aria-label="SVG 디자인 요소"
    style={{opacity,display:"block",width:"100%",height:"100%",overflow:"visible"}}>
    <defs>
      <clipPath id={id+"c"}><path d={v.path}/></clipPath>
      {pat&&<pattern id={id+"p"} width={pat==="checker"?sx*2:sx} height={pat==="checker"?sy*2:sy} patternUnits="userSpaceOnUse">
        <rect width={pat==="checker"?sx*2:sx} height={pat==="checker"?sy*2:sy} fill={p.fill}/>
        {pat==="checker"?<><rect width={sx} height={sy} fill={color}/><rect x={sx} y={sy} width={sx} height={sy} fill={color}/></>:
          pat==="plaid"?<>
            <rect x={sx*.14} width={sx*.3} height={sy} fill={color} opacity=".65"/><rect y={sy*.14} width={sx} height={sy*.3} fill={color} opacity=".65"/>
            <path d={`M0 ${sy*.07}H${sx} M${sx*.07} 0V${sy}M0 ${sy*.5}H${sx} M${sx*.5} 0V${sy}`} stroke={p.textColor} strokeWidth={Math.max(px,py)} opacity=".85"/>
            <path d={`M0 ${sy*.75}H${sx}M${sx*.75} 0V${sy}`} stroke="#0E1E18" strokeWidth={Math.max(px,py)*2} opacity=".65"/>
          </>:<>
            {pat!=="stripe"&&<path d={`M0 ${sy/2}H${sx}`} stroke={color} strokeWidth={py} opacity=".76"/>}
            {pat!=="ruled"&&<path d={`M${sx/2} 0V${sy}`} stroke={color} strokeWidth={px} opacity=".76"/>}
          </>}
      </pattern>}
      {v.gradient==="radial"?<radialGradient id={id+"g"} cx="35%" cy="25%" r="82%">{stops}</radialGradient>:
        v.gradient&&<linearGradient id={id+"g"} x1="0" y1="0" x2={v.gradient==="vertical"?"0":"1"} y2="1">{stops}</linearGradient>}
      {texture&&strength>0&&<filter id={id+"t"} x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
        <feTurbulence type="fractalNoise" baseFrequency={texture==="fabric"?".27 .14":texture==="print"?".48":".16 .22"} numOctaves={texture==="paper"?3:2} seed={17} stitchTiles="stitch"/>
        <feColorMatrix type="saturate" values="0"/>
      </filter>}
      {shadow>0&&<filter id={id+"s"} x="-35%" y="-35%" width="170%" height="180%" colorInterpolationFilters="sRGB"><feDropShadow dx={shadow*.28} dy={shadow*.58} stdDeviation={shadow*.5} floodColor="#19120E" floodOpacity=".32"/></filter>}
    </defs>
    <path d={v.path} fill={paint} stroke={v.paint==="stroke"||(!pat&&sw>0)?p.stroke:"none"} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" filter={shadow>0?"url(#"+id+"s)":undefined}/>
    {texture&&strength>0&&v.paint!=="stroke"&&<g clipPath={"url(#"+id+"c)"} pointerEvents="none">
      <rect width="1000" height="1000" filter={"url(#"+id+"t)"} opacity={strength*.7} style={{mixBlendMode:"soft-light"}}/>
    </g>}
  </svg>;
}
export default memo(VectorGraphic);
