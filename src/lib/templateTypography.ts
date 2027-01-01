import type { Slide, TextLayer, TextStyle } from "../types/schema";

/**
 * Each built-in Penpot deck opens as a fresh, upright, readable editing layout.
 * Photo slots, decorative artwork and every text box's geometry remain intact.
 * Existing user drafts and custom imported template files are not rewritten.
 */
export function refinePenpotTypography(slide:Slide, category:string):Slide {
  const editorial=category.startsWith("001");
  return {...slide,
    layout: Object.values(slide.content).every(v=>!v.trim())?"freeform":slide.layout,
    floating:slide.floating.map(l=>{
      if(l.kind!=="text")return l;
      const style=l.textStyle,size=style.fontSize,large=size>=62,
        label=size<30,lines=l.text.split("\n").filter(Boolean).length||1;
      const numeric=/^[\d\s/·.\-]+$/.test(l.text);
      // Light editorial pairing only for large display headings; paragraphs use readable sans.
      const fontFamily:TextStyle["fontFamily"]=numeric?"sans":large&&editorial?"serif":large?"sans":label?"sans":"noto-sans";
      const lineHeight=large?Math.max(1.14,style.lineHeight):label?Math.max(1.15,style.lineHeight):Math.max(1.35,style.lineHeight);
      const fontWeight=large?Math.min(780,Math.max(600,style.fontWeight)):label?Math.min(650,Math.max(400,style.fontWeight)):Math.min(600,Math.max(400,style.fontWeight));
      // Preserve designed dimensions; when a box cannot accommodate generous line height,
      // auto-fit measures the actual selected font. Do not push into adjoining elements.
      const cap=Math.min(size,Math.max(12,Math.floor(l.height/(lines*lineHeight)*.98)));
      const text=l.text.split("\n").map(line=>{
        if(!line.startsWith("핵심 내용을 입력하세요."))return line;
        if(line.endsWith(".")||line.endsWith("!"))return line;
        // The old sampler truncated Korean in the middle of a word.
        const sentence=line.lastIndexOf(".");
        if(sentence>=0&&sentence<line.length-1)return line.slice(0,sentence+1);
        return line;
      }).join("\n");
      const result:TextLayer={...l,text,rotation:0,autoFit:true,textStyle:{
        ...style,fontFamily,fontWeight,fontSize:cap,lineHeight,
        letterSpacing:large?Math.min(0,Math.max(-2,style.letterSpacing)):Math.min(.5,Math.max(-.5,style.letterSpacing)),
        italic:false,wrap:large?"balanced":"natural",
      }};
      return result;
    }),
  };
}
