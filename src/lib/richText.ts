import { characterStyleKeys, fontFamilies, type CharacterStyle, type CharacterStyleKey, type TextStyle, type TextMark, type TextMarkPatch, type TextRange } from "../types/schema";
import { normalizeHex } from "./color";

const sameStyle=(a:Partial<CharacterStyle>,b:Partial<CharacterStyle>)=>characterStyleKeys.every(k=>a[k]===b[k]);
const hasStyle=(s:Partial<CharacterStyle>)=>characterStyleKeys.some(k=>s[k]!==undefined);
function characterStyle(mark?:Partial<CharacterStyle>):Partial<CharacterStyle> {
  return Object.fromEntries(characterStyleKeys.filter(k=>mark?.[k]!==undefined).map(k=>[k,mark![k]]));
}
function sanitize(patch: TextMarkPatch, previous?:TextMark):Partial<CharacterStyle>{
  const style=characterStyle(previous) as Record<CharacterStyleKey,unknown>;
  for(const key of characterStyleKeys){
    const v=patch[key];
    if(v===undefined)continue;
    if(v===null){delete style[key];continue;}
    if(key==="color"&&typeof v==="string"){const hex=normalizeHex(v);if(hex)style[key]=hex;continue;}
    if(key==="fontFamily"&&fontFamilies.includes(v as NonNullable<CharacterStyle["fontFamily"]>)){style[key]=v;continue;}
    if((key==="italic"||key==="underline")&&typeof v==="boolean"){style[key]=v;continue;}
    if(typeof v!=="number"||!Number.isFinite(v))continue;
    const limits:Partial<Record<CharacterStyleKey,[number,number]>>={fontSize:[12,240],fontWeight:[100,900],letterSpacing:[-12,24],lineHeight:[.8,3]};
    const range=limits[key];if(range&&v>=range[0]&&v<=range[1])style[key]=key==="fontWeight"?Math.round(v):v;
  }
  return style as Partial<CharacterStyle>;
}
// Ranges use UTF-16 offsets, matching browser selection APIs.
function compact(marks: TextMark[]): TextMark[] {
  const result: TextMark[] = [];
  for (const mark of marks) {
    if(mark.start>=mark.end||!hasStyle(mark))continue;
    const last=result.at(-1);
    if(last&&last.end===mark.start&&sameStyle(last,mark))last.end=mark.end;
    else result.push({...mark});
  }
  return result;
}
export function formatRange(text:string,marks:TextMark[]=[],start:number,end:number,patch:TextMarkPatch):TextMark[]{
  start=Math.max(0,Math.min(text.length,Math.round(start)));end=Math.max(start,Math.min(text.length,Math.round(end)));
  if(start===end)return marks;
  const boundaries=[...new Set([0,text.length,start,end,...marks.flatMap(m=>[m.start,m.end])])].filter(n=>n>=0&&n<=text.length).sort((a,b)=>a-b);
  return compact(boundaries.slice(0,-1).map((a,i)=>{
    const b=boundaries[i+1],previous=marks.find(m=>m.start<=a&&m.end>=b);
    return {start:a,end:b,...(a>=start&&b<=end?sanitize(patch,previous):characterStyle(previous))};
  }));
}
/** Whole-layer edits clear only overrides of the exact properties being changed. */
export function clearCharacterOverrides(text:string,marks:TextMark[]|undefined,patch:Partial<TextStyle>|null){
  if(!marks?.length)return marks;
  const keys=patch===null?characterStyleKeys:characterStyleKeys.filter(key=>patch[key]!==undefined);
  if(!keys.length)return marks;
  return formatRange(text,marks,0,text.length,Object.fromEntries(keys.map(k=>[k,null])) as TextMarkPatch);
}
export function splitTextStyle(patch:Partial<TextStyle>){
  const run:TextMarkPatch={},whole:Partial<TextStyle>={...patch};
  for(const k of characterStyleKeys)if(patch[k]!==undefined){Object.assign(run,{[k]:patch[k]});delete whole[k];}
  return {run,whole};
}
export function rebaseMarks(before:string,after:string,marks:TextMark[]=[]):TextMark[]{
  if(before===after||!marks.length)return marks;
  let start=0,suffix=0;
  while(start<Math.min(before.length,after.length)&&before[start]===after[start])start++;
  while(suffix<Math.min(before.length,after.length)-start&&before[before.length-1-suffix]===after[after.length-1-suffix])suffix++;
  const oldEnd=before.length-suffix,newEnd=after.length-suffix,delta=newEnd-oldEnd,pieces:TextMark[]=[];
  for(const m of marks){
    if(m.start<start)pieces.push({...m,end:Math.min(m.end,start)});
    if(m.start<start&&m.end>start&&newEnd>start)pieces.push({...m,start,end:newEnd});
    if(m.end>oldEnd)pieces.push({...m,start:Math.max(m.start,oldEnd)+delta,end:m.end+delta});
  }
  return compact(pieces.sort((a,b)=>a.start-b.start));
}
export function textRuns(text:string,marks:TextMark[]=[]){
  const runs:({text:string;start:number;end:number}&Partial<CharacterStyle>)[]=[];
  let at=0;
  for(const mark of marks){
    const start=Math.max(at,Math.min(text.length,mark.start)),end=Math.max(start,Math.min(text.length,mark.end));
    if(start>at)runs.push({text:text.slice(at,start),start:at,end:start});
    if(end>start)runs.push({text:text.slice(start,end),start,end,...characterStyle(mark)});
    at=end;
  }
  if(at<text.length)runs.push({text:text.slice(at),start:at,end:text.length});
  return runs;
}
export function rangeStyle(base:TextStyle,text:string,marks:TextMark[]|undefined,range:TextRange|null){
  const active=range&&range.text===text&&range.end>range.start?range:null;
  const selected=textRuns(text,marks).filter(r=>!active||r.start<active.end&&r.end>active.start);
  if(!selected.length)return {value:base,mixed:[] as CharacterStyleKey[],range:active};
  const value={...base,...characterStyle(selected[0])};
  const mixed=characterStyleKeys.filter(key=>selected.some(run=>(run[key]??base[key])!==value[key]));
  return {value,mixed,range:active};
}
