import type {Draft,FloatingElement} from "../types/schema";
import type {ReviewedPage} from "./aiReview";
type Box={x:number;y:number;width:number;height:number};
function intersects(a:Box,b:Box){return Math.min(a.x+a.width,b.x+b.width)-Math.max(a.x,b.x)>2&&Math.min(a.y+a.height,b.y+b.height)-Math.max(a.y,b.y)>2;}
/** Only grow a non-rotated, unlocked overflow box into unoccupied space.
 * Never shorten copy, shrink type, rearrange a photo, or change a committed draft. */
export function safeTextRepairs(d:Draft,pages:ReviewedPage[]){
  const summaries:string[]=[];
  const slides=d.slides.map(s=>{
    const page=pages.find(p=>p.id===s.id);if(!page)return s;
    let floating=s.floating;
    for(const issue of page.issues.filter(i=>i.kind==="overflow"||i.kind==="shrink")){
      const l=floating.find(x=>x.id===issue.layerId);
      if(!l||l.kind!=="text"||l.locked||l.hidden||l.rotation||l.lockAspect||l.groupId||l.opinionRole||!issue.requiredHeight)continue;
      const height=Math.ceil(issue.requiredHeight+8);
      if(height<=l.height||l.y+height>d.height-16||l.x<0||l.x+l.width>1080)continue;
      const added={x:l.x,y:l.y+l.height,width:l.width,height:height-l.height};
      // A full-page backdrop is intentional; all other newly crossed elements block auto-fix.
      const blocks=(other:FloatingElement)=>other.id!==l.id&&!other.hidden&&!(other.kind!=="text"&&other.x<=0&&other.y<=0&&other.x+other.width>=1080&&other.y+other.height>=d.height)&&intersects(added,other);
      if(floating.some(blocks))continue;
      floating=floating.map(x=>x.id===l.id?{...l,height}:x);
      summaries.push(`자동 보정 · ${page.index}번 ${l.name??l.text.slice(0,18)}: 높이 ${l.height} → ${height}px`);
    }
    return floating===s.floating?s:{...s,floating};
  });
  return {next:summaries.length?{...d,slides}:d,summaries};
}
