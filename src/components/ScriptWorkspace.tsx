import {useMemo,useState} from "react";
import type {Draft,Slide,Field,TextStyle,FontFamily} from "../types/schema";
import * as cmd from "../store/commands";
import {contentSlots,formatSlides,mapScript,slideTitle} from "../lib/workspaceTools";
import {parseScript} from "../lib/sample";
import {fontInfo,fontOptions} from "../lib/textStyle";
import SlideThumb from "./SlideThumb";
type Props={draft:Draft;urls:Record<string,string>;onApply:(next:Draft)=>void;onNew:(next:Draft)=>void;onClose:()=>void};
export default function ScriptWorkspace({draft,urls,onApply,onNew,onClose}:Props){
 const [tab,setTab]=useState<"edit"|"paste">("edit"),[editing,setEditing]=useState<Record<string,string>>({}),[raw,setRaw]=useState(""),[mode,setMode]=useState<"map"|"append"|"new">("map");
 const blocks=useMemo(()=>parseScript(raw),[raw]);
 const [expanded,setExpanded]=useState<Set<string>>(new Set([draft.slides[0]?.id]));
 const slots=draft.slides.map(s=>({s,slots:contentSlots(s)}));
 const key=(sid:string,id:string)=>sid+"::"+id;
 const applySlots=()=>{
  let next=draft;
  for(const {s,slots:items} of slots)for(const t of items){
   const v=editing[key(s.id,t.id)];if(v===undefined||v===t.text||t.locked)continue;
   next=t.kind==="layer"?cmd.updateTextLayer(next,s.id,t.id,v):cmd.updateSlideContent(next,s.id,{[t.id as Field]:v});
  }
  onApply(next);
 };
 return <div className="script-workspace">
 <div className="segmented content-mode"><button className={tab==="edit"?"selected":""} onClick={()=>setTab("edit")}>기존 원고 편집</button><button className={tab==="paste"?"selected":""} onClick={()=>setTab("paste")}>대본 붙여넣기</button></div>
 {tab==="edit"?<>
 <p className="modal-desc">각 텍스트 레이어의 내용을 직접 수정합니다. 디자인과 사진은 유지됩니다.</p>
 <div className="script-slot-list">{slots.map(({s,slots:items},i)=><section className="script-slide" key={s.id}>
 <button className="script-slide-header" aria-expanded={expanded.has(s.id)} onClick={()=>setExpanded(old=>{const n=new Set(old);n.has(s.id)?n.delete(s.id):n.add(s.id);return n;})}><SlideThumb slide={s} height={draft.height} urls={urls} width={42} selected/><div><strong>{i+1}. {slideTitle(s).replace(/\n/g," ").slice(0,80)}</strong><small>{items.length}개 텍스트</small></div><span>{expanded.has(s.id)?"⌃":"⌄"}</span></button>
 {expanded.has(s.id)&&<div className="script-slide-fields">{items.map((t,j)=><label key={t.id}><span>{t.label} {j+1}{t.locked?" · 잠김":""}</span><textarea aria-label={`슬라이드 ${i+1} 텍스트 ${j+1}`} rows={Math.max(2,Math.min(6,t.text.split("\n").length+1))} value={editing[key(s.id,t.id)]??t.text} disabled={t.locked} onChange={e=>setEditing(old=>({...old,[key(s.id,t.id)]:e.target.value}))}/></label>)}{!items.length&&<p className="empty-note">텍스트 레이어가 없습니다.</p>}</div>}
 </section>)}</div>
 <div className="modal-actions"><button className="button secondary" onClick={onClose}>취소</button><button className="button primary" disabled={!Object.keys(editing).length} onClick={applySlots}>원고 적용</button></div>
 </>:<>
 <p className="modal-desc">빈 줄, 구분선 --- 또는 번호로 페이지를 나눕니다. 첫 줄은 제목, 나머지는 본문입니다.</p>
 <div className="script-apply-modes">{([["map","기존 디자인 유지"],["append","뒤에 새 페이지 추가"],["new","새 초안"]] as const).map(([v,label])=><label key={v}><input type="radio" name="script-mode" checked={mode===v} onChange={()=>setMode(v)}/>{label}</label>)}</div>
 <textarea className="script-input" aria-label="대본" rows={9} placeholder={"1. 첫 번째 제목\n본문 내용\n\n2. 두 번째 제목\n다음 본문"} value={raw} onChange={e=>setRaw(e.target.value)}/>
 <div className="script-preview"><strong>{blocks.length}장 · 현재 {draft.slides.length}장</strong><span>{mode==="map"?(blocks.length!==draft.slides.length?"페이지 수가 같아야 적용됩니다.":"제목과 본문을 기존 텍스트 슬롯에 매핑"):mode==="append"?"기존 페이지를 유지하고 뒤에 추가":"기존 초안을 보존"}</span></div>
 {blocks.length>0&&<div className="script-block-preview">{blocks.map((b,i)=><article key={i}><strong>{i+1}. {b.content.title}</strong><p>{b.content.body}</p></article>)}</div>}
 <div className="modal-actions"><button className="button secondary" onClick={onClose}>취소</button><button className="button primary" disabled={!blocks.length||(mode==="map"&&blocks.length!==draft.slides.length)} onClick={()=>mode==="map"?onApply(mapScript(draft,blocks)):mode==="append"?onApply({...draft,slides:[...draft.slides,...blocks]}):onNew({...draft,id:crypto.randomUUID(),name:draft.name+" · 새 원고",template:undefined,slides:blocks,media:[],updatedAt:Date.now()})}>{mode==="map"?"디자인 유지하고 적용":mode==="append"?"페이지 추가":"새 초안 만들기"}</button></div>
 </>}
 </div>
}
export function BatchStyle({draft,urls,onApply,onClose,initialIds}:{draft:Draft;urls:Record<string,string>;initialIds:string[];onApply:(next:Draft)=>void;onClose:()=>void}){
 const [ids,setIds]=useState(initialIds.length?initialIds:draft.slides.map(s=>s.id)),[font,setFont]=useState<FontFamily| "">(""),[size,setSize]=useState(""),[line,setLine]=useState(""),[color,setColor]=useState(""),[role,setRole]=useState<"all"|"title"|"body">("body"),[layout,setLayout]=useState("");
 const toggle=(id:string)=>setIds(v=>v.includes(id)?v.filter(x=>x!==id):[...v,id]);
 const valid=(!size||(+size>=12&&+size<=240))&&(!line||(+line>=.8&&+line<=3))&&(!color||/^#[0-9a-f]{6}$/i.test(color));
 return <div className="batch-workspace"><p className="modal-desc">필요한 슬라이드를 선택하고 변경할 속성만 입력합니다. 나머지 스타일은 유지됩니다.</p>
 <div className="section-heading"><strong>{ids.length}장 선택</strong><button className="text-button" onClick={()=>setIds(ids.length===draft.slides.length?[]:draft.slides.map(s=>s.id))}>{ids.length===draft.slides.length?"선택 해제":"전체 선택"}</button></div>
 <div className="batch-slide-grid">{draft.slides.map((s,i)=><button key={s.id} className={"batch-slide "+(ids.includes(s.id)?"chosen":"")} aria-pressed={ids.includes(s.id)} onClick={()=>toggle(s.id)}><SlideThumb slide={s} height={draft.height} urls={urls} width={64} selected/><span>{String(i+1).padStart(2,"0")} {ids.includes(s.id)?"✓":""}</span></button>)}</div>
 <div className="batch-fields"><label>대상 텍스트<select value={role} onChange={e=>setRole(e.target.value as typeof role)}><option value="body">본문</option><option value="title">제목</option><option value="all">전체 텍스트</option></select></label><label>글꼴<select value={font} onChange={e=>setFont(e.target.value as FontFamily|"")}><option value="">유지</option>{fontOptions.map(f=><option key={f} value={f}>{fontInfo[f].name}</option>)}</select></label><label>글자 크기 (px)<input type="number" min="12" max="240" placeholder="유지" value={size} onChange={e=>setSize(e.target.value)}/></label><label>행간 (배)<input type="number" min=".8" max="3" step=".05" placeholder="유지" value={line} onChange={e=>setLine(e.target.value)}/></label><label>글자색<input placeholder="#RRGGBB" value={color} onChange={e=>setColor(e.target.value)}/></label><label>배치 프리셋<select value={layout} onChange={e=>setLayout(e.target.value)}><option value="">유지</option><option value="text-only">텍스트</option><option value="split-top">상단 이미지</option><option value="split-bottom">하단 이미지</option><option value="split-left">좌측 이미지</option><option value="split-right">우측 이미지</option></select></label></div>
 {layout&&<p className="layer-control-note">배치 변경은 일반 슬라이드에만 적용됩니다. 자유 배치 템플릿은 보존합니다.</p>}
 <div className="modal-actions"><button className="button secondary" onClick={onClose}>취소</button><button className="button primary" disabled={!ids.length||!valid||!(font||size||line||color||layout)} onClick={()=>{let patch:Partial<TextStyle>={...(font?{fontFamily:font}:{}),...(size?{fontSize:+size}:{}),...(line?{lineHeight:+line}:{}),...(color?{color}: {})};let next=Object.keys(patch).length?formatSlides(draft,ids,patch,role):draft;if(layout)for(const s of next.slides)if(ids.includes(s.id)&&s.layout!=="freeform")next=cmd.applyLayoutPreset(next,s.id,layout as Slide["layout"]);onApply(next);}}>선택 {ids.length}장에 적용</button></div>
 </div>
}
