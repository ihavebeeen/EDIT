import {useEffect,useMemo,useRef,useState} from "react";
import type {Draft} from "../types/schema";
import {compositionSlide} from "../lib/compositionReview";
import {slideWarnings,slideTitle} from "../lib/workspaceTools";
import SlideCanvas from "./SlideCanvas";
export default function CompositionReview({draft,index,urls,onNavigate}:{draft:Draft;index:number;urls:Record<string,string>;onNavigate:(id:string)=>void}){
 const [page,setPage]=useState(index),[mode,setMode]=useState<"actual"|"shape">("actual"),[scale,setScale]=useState(.3),[overflow,setOverflow]=useState(false);
 const slide=draft.slides[page],review=useMemo(()=>compositionSlide(slide),[slide]),host=useRef<HTMLDivElement>(null),frame=useRef<HTMLDivElement>(null);
 useEffect(()=>{const el=host.current;if(!el)return;const resize=()=>setScale(Math.max(.05,Math.min(el.clientWidth/1080,340/draft.height)));resize();const ro=new ResizeObserver(resize);ro.observe(el);return()=>ro.disconnect();},[draft.height]);
 useEffect(()=>{setOverflow(false);let active=true;const check=()=>{if(!active)return;const els=frame.current?.querySelectorAll<HTMLElement>(".free-text-content,.flow-field,[contenteditable]");setOverflow(!!els&&Array.from(els).some(el=>el.clientHeight>0&&el.scrollHeight>el.clientHeight+4));};const t=window.setTimeout(check,200);void document.fonts.ready.then(check);return()=>{active=false;clearTimeout(t);};},[slide,mode]);
 const warnings=slideWarnings(slide,urls);
 return <section className="composition-review">
 <div className="review-nav"><button className="button secondary" disabled={page===0} onClick={()=>setPage(p=>p-1)}>‹</button><strong>{page+1} / {draft.slides.length}</strong><button className="button secondary" disabled={page===draft.slides.length-1} onClick={()=>setPage(p=>p+1)}>›</button><button className="text-button" onClick={()=>onNavigate(slide.id)}>편집하기</button></div>
 <div className="segmented content-mode"><button className={mode==="actual"?"selected":""} onClick={()=>setMode("actual")}>실제 디자인</button><button className={mode==="shape"?"selected":""} onClick={()=>setMode("shape")}>흑백 구도</button></div>
 <div ref={host} className="composition-review-host"><div ref={frame} className="composition-review-frame" style={{width:1080*scale,height:draft.height*scale}}><div className="composition-review-inner" style={{transform:`scale(${scale})`}}><SlideCanvas slide={mode==="actual"?slide:review} height={draft.height} urls={mode==="actual"?urls:{}}/></div></div></div>
 <div className="review-warnings"><strong>{slideTitle(slide).slice(0,50)}</strong>{warnings.length||overflow?<ul>{warnings.map(w=><li key={w}>{w}</li>)}{overflow&&<li>텍스트가 박스를 넘칠 수 있습니다.</li>}</ul>:<p>누락된 원고·사진 없음</p>}<small>사진 위 글자 대비, 실제 잘림과 여백은 미리보기에서 확인하세요.</small></div>
 <div className="review-page-list">{draft.slides.map((s,i)=><button key={s.id} aria-pressed={i===page} className={i===page?"selected":""} onClick={()=>setPage(i)}>{i+1}{slideWarnings(s,urls).length?" !":""}</button>)}</div></section>
}
