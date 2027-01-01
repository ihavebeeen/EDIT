import { refinePenpotTypography } from "./templateTypography";
import type { Draft, Media, Slide } from "../types/schema";
import { newDraft, uid } from "../types/schema";
import { getBlob, saveBlob } from "./db";
import { sanitizeSvg } from "./assets";
import builtinIndex from "../data/builtinTemplates.json";

export type TemplateInfo = {
  id: string; name: string; category: string; count: number; images: number; file: string; slides: string[];
  source?: "builtin" | "custom";
};
type PenpotDeck = {
  id: string; name: string; category: string;
  slides: { name: string; slide: Slide }[];
  media: Media[]; graphics: Record<string, string>;
};
const prefix = "__carousel_templates__/";
const indexKey = "penpot-private-template-index";
const deckKey = (id:string) => "penpot-private-template-deck-"+id;
const jsonBlob = (obj:unknown) => new Blob([JSON.stringify(obj)],{type:"application/json"});
const validId = (id:unknown):id is string => typeof id==="string" && /^[\w-]{1,80}$/.test(id);
function validateInfo(info:TemplateInfo) {
  if(!info||!validId(info.id)||typeof info.name!=="string"||typeof info.category!=="string"||
    info.file!=="decks/"+info.id+".json"||!Number.isInteger(info.count)||info.count<1||info.count>100||
    !Array.isArray(info.slides)||info.slides.length!==info.count)
    throw Error("템플릿 목록 형식이 잘못되었습니다.");
}
function validateDeck(deck:PenpotDeck,info:TemplateInfo) {
  if(!deck||deck.id!==info.id||!Array.isArray(deck.slides)||deck.slides.length!==info.count||
    !Array.isArray(deck.media)||deck.media.length>2000||!deck.graphics||typeof deck.graphics!=="object")
    throw Error("템플릿 데이터 오류");
  for(const entry of deck.slides){
    const s=entry?.slide;
    if(!s||!Array.isArray(s.floating)||s.floating.length>1000||!s.style||!s.content||!s.offsets||!s.photo)
      throw Error("슬라이드 데이터 오류");
    for(const l of s.floating){
      if(!l||!["shape","text","image"].includes(l.kind??"")||
        ![l.x,l.y,l.width,l.height,l.rotation,l.opacity].every(Number.isFinite)||l.width<=0||l.height<=0||
        l.width>50000||l.height>50000||(l.kind==="text"&&(typeof l.text!=="string"||!l.textStyle))||
        (l.kind==="shape"&&!l.shape)||(l.kind==="image"&&typeof l.assetId!=="string"))
        throw Error("레이어 데이터 오류");
    }
  }
  for(const [id,file] of Object.entries(deck.graphics)){
    if(!/^penpot-vector-[a-f0-9]{24}$/.test(id)||file!==id+".svg")throw Error("템플릿 그래픽 오류");
  }
}
const builtins=builtinIndex as TemplateInfo[];
const builtinIds=new Set(builtins.map(i=>i.id));
export const listBuiltinTemplates=()=>builtins;
async function listStoredPenpotTemplates(): Promise<TemplateInfo[]> {
  const blob=await getBlob(indexKey);
  if(!blob)return [];
  const items=JSON.parse(await blob.text()) as TemplateInfo[];
  if(!Array.isArray(items)||items.length>200)throw Error("템플릿 목록 오류");
  items.forEach(validateInfo);
  return items;
}
export async function listPenpotTemplates(): Promise<TemplateInfo[]> {
  const stored=await listStoredPenpotTemplates().catch(()=>[]);
  // Built-in layout-only designs always win over obsolete photographed imports.
  return [...builtins,...stored.filter(i=>!builtinIds.has(i.id)).map(i=>({...i,source:"custom" as const}))];
}
async function readBuiltinFile(path:string) {
  const response=await fetch(new URL("./templates/"+path,window.location.href),{credentials:"same-origin",redirect:"error"});
  if(!response.ok)throw Error("기본 템플릿을 불러오지 못했습니다.");
  return response;
}
export async function loadPenpotTemplate(info: TemplateInfo): Promise<Draft> {
  validateInfo(info);
  const builtin=builtins.find(i=>i.id===info.id);
  let deck:PenpotDeck;
  if(builtin){
    deck=await (await readBuiltinFile(builtin.file)).json() as PenpotDeck;
    validateDeck(deck,builtin);
    await Promise.all(Object.entries(deck.graphics).map(async([id,file])=>{
      if(await getBlob(id))return;
      const blob=await (await readBuiltinFile("graphics/"+file)).blob();
      if(blob.size>5_000_000)throw Error("템플릿 그래픽 용량 제한");
      await saveBlob(id,await sanitizeSvg(new Blob([blob],{type:"image/svg+xml"})));
    }));
  }else{
    const blob=await getBlob(deckKey(info.id));
    if(!blob)throw Error("개인 템플릿 팩을 먼저 등록해 주세요.");
    deck=JSON.parse(await blob.text()) as PenpotDeck;
  }
  validateDeck(deck,info);
  const draft=newDraft(deck.name);
  return { ...draft, slides:deck.slides.map(({slide})=>{
    const refined=builtin?refinePenpotTypography(slide,deck.category):slide;
    return {...refined,id:uid(),floating:refined.floating.map(l=>({...l,id:uid()}))};
  }),media:deck.media };
}
export async function importPenpotTemplates(files:File[],progress?:(status:string)=>void):Promise<number> {
  let installed=0;
  const existing=await listStoredPenpotTemplates();
  const merged=new Map(existing.map(x=>[x.id,x]));
  for(const file of files){
    if(!/\.zip$/i.test(file.name))continue;
    // Normal ZIPs remain unchanged; only our reserved private-pack manifest is recognized.
    if(file.size>250*1024*1024)throw Error("ZIP은 250MB 이하로 나누어 주세요.");
    const {default:JSZip}=await import("jszip");
    const zip=await JSZip.loadAsync(await file.arrayBuffer());
    const manifest=zip.file(prefix+"manifest.json");
    if(!manifest)continue;
    const raw=await manifest.async("string");
    if(raw.length>500_000)throw Error("템플릿 목록 크기 제한");
    const allItems=JSON.parse(raw) as TemplateInfo[];
    if(!Array.isArray(allItems)||allItems.length>200)throw Error("템플릿 목록 형식 제한");
    const items=allItems.filter(i=>!builtinIds.has(i.id));
    const decks:PenpotDeck[]=[];
    const graphicFiles=new Map<string,string>();
    for(const info of items){
      validateInfo(info);
      const entry=zip.file(prefix+info.file);
      if(!entry)throw Error("템플릿 파일 누락: "+info.name);
      const text=await entry.async("string");
      if(text.length>3_000_000)throw Error("템플릿 크기 제한");
      const deck=JSON.parse(text) as PenpotDeck;
      validateDeck(deck,info);decks.push(deck);
      Object.entries(deck.graphics).forEach(([id,file])=>graphicFiles.set(id,file));
    }
    let i=0;
    for(const [id,file] of graphicFiles){
      progress?.("템플릿 그래픽 "+(++i)+"/"+graphicFiles.size);
      if(await getBlob(id))continue;
      const entry=zip.file(prefix+"graphics/"+file);
      if(!entry)throw Error("템플릿 그래픽 누락");
      const bytes=await entry.async("uint8array");
      if(bytes.length>5_000_000)throw Error("템플릿 그래픽 크기 제한");
      await saveBlob(id,await sanitizeSvg(new Blob([bytes as Uint8Array<ArrayBuffer>],{type:"image/svg+xml"})));
    }
    for(const deck of decks)await saveBlob(deckKey(deck.id),jsonBlob(deck));
    for(const item of items){merged.set(item.id,item);installed++;}
    // Publish the index only after all deck and graphics records are persisted.
    await saveBlob(indexKey,jsonBlob([...merged.values()]));
  }
  return installed;
}
