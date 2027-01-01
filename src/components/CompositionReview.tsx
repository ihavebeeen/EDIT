import {useEffect,useMemo,useRef,useState} from "react";
import type {Slide,Draft} from "../types/schema";
import {compositionSlide} from "../lib/compositionReview";
import SlideCanvas from "./SlideCanvas";
const EMPTY_URLS:Record<string,string>={};
export default function CompositionReview({slide,height}:{slide:Slide;height:Draft["height"]}){
  const review=useMemo(()=>compositionSlide(slide),[slide]);
  const host=useRef<HTMLDivElement>(null);
  const [scale,setScale]=useState(.3);
  useEffect(()=>{
    const el=host.current;if(!el)return;
    const resize=()=>setScale(Math.min(el.clientWidth/1080,420/1080));
    resize();const observer=new ResizeObserver(resize);observer.observe(el);
    return()=>observer.disconnect();
  },[]);
  return <section className="composition-review">
    <p className="modal-desc">사진과 장식을 단순한 도형으로 바꾸고 색을 제거합니다. 제목의 무게, 여백, 정렬과 텍스트의 흐름만 확인하세요. 실제 초안과 내보내기 결과는 변경되지 않습니다.</p>
    <div ref={host} className="composition-review-host">
      <div className="composition-review-frame" style={{width:1080*scale,height:height*scale}}>
        <div className="composition-review-inner" style={{transform:`scale(${scale})`}}><SlideCanvas slide={review} height={height} urls={EMPTY_URLS}/></div>
      </div>
    </div>
  </section>;
}
