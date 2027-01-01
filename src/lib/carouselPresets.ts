import {
  blankSlide, newDraft, uid, baseTextStyle, defaultCrop,
  type Draft, type Slide, type ShapeLayer, type TextLayer, type TextStyle, type ImageLayer,
  type TextMark,
} from "../types/schema";
import { shapeDefaults } from "./shapeGeometry";
import { PRESET_PAGE_COUNT } from "./presetPhotography";
import { addPresetArtwork } from "./presetArtwork";
import { makeOpinionPages } from "./opinionLayout";

// Art direction and photographs are part of the page. Text remains live,
// including separately editable emphasis, notes, labels and sign-offs.
export const builtInPresets = [
  { id: "blue-journal", name: "블루 저널", description: "코발트 블루 · 포토 콜라주 · 스크랩북", seamless: false },
  { id: "sage-story", name: "세이지 스토리", description: "세이지 그린 · 아날로그 필름 · 빈티지 페이퍼", seamless: false },
  { id: "bold-brand", name: "볼드 브랜드", description: "크림 · 블랙 · 오렌지 · 광고 포스터", seamless: false },
  { id: "night-scrapbook", name: "나이트 스크랩북", description: "다크 라이프스타일 · 사진 스티커 · 손글씨", seamless: false },
  { id: "orange-editorial", name: "오렌지 에디토리얼", description: "오렌지 · 크림 · 레트로 패션 포스터", seamless: false },
  { id: "holiday-luxe", name: "홀리데이 럭스", description: "버건디 · 골드 · 홀리데이 포토 저널", seamless: false },
] as const;
type DesignTickId = (typeof builtInPresets)[number]["id"];
export const opinionPreset={id:"opinion",name:"사견형",description:"사진과 사견 · 7가지 자동 배치",seamless:false} as const;
export const allBuiltInPresets=[...builtInPresets,opinionPreset] as const;
export type PresetId=(typeof allBuiltInPresets)[number]["id"];
const W=1080,H=1350;
type Box=[x:number,y:number,w:number,h:number];
const geom=([x,y,width,height]:Box)=>({id:uid(),x,y,width,height,rotation:0,opacity:1});
const SERIF:Partial<TextStyle>={fontFamily:"editorial",fontWeight:700,lineHeight:1.02,letterSpacing:-2};
const SIGN:Partial<TextStyle>={fontFamily:"editorial",fontWeight:400,italic:true,lineHeight:1.08,letterSpacing:0};
const BOLD:Partial<TextStyle>={fontFamily:"sans",fontWeight:900,lineHeight:.94,letterSpacing:-5};
const POSTER:Partial<TextStyle>={fontFamily:"condensed",fontWeight:800,lineHeight:.98,letterSpacing:-1};
const ROUND:Partial<TextStyle>={fontFamily:"rounded",fontWeight:400,lineHeight:1.01,letterSpacing:-1};
const BODY:Partial<TextStyle>={fontFamily:"sans",fontWeight:550,lineHeight:1.27,letterSpacing:0};
const LABEL:Partial<TextStyle>={fontFamily:"sans",fontWeight:650,lineHeight:1.15,letterSpacing:2};
const CENTER:Partial<TextStyle>={align:"center"};
const cream="#FFF7E9",white="#FFFEF9",blue="#18477C",navy="#143B66",orange="#F3680D",black="#151410",green="#34432C",burgundy="#791B29";
function text(s:Slide, box:Box, value:string, size:number, color:string, style:Partial<TextStyle>=BODY, accent?:{text:string;color:string}):TextLayer {
  const at=accent?value.lastIndexOf(accent.text):-1;
  const marks:TextMark[]|undefined=accent&&at>=0?[{start:at,end:at+accent.text.length,color:accent.color}]:undefined;
  const t:TextLayer={...geom(box),kind:"text",text:value,autoFit:true,textStyle:{
    ...baseTextStyle,fontSize:size,color,verticalAlign:"top",wrap:"natural",...style
  },...(marks?{marks}:{})};
  s.floating.push(t);return t;
}
function rect(s:Slide,box:Box,fill:string,radius=0,opacity=1){
  const l:ShapeLayer={...geom(box),kind:"shape",opacity,shape:{...shapeDefaults("rectangle"),text:"",fill,stroke:fill,strokeWidth:0,radius}};
  s.floating.push(l);return l;
}
function tag(s:Slide,box:Box,value:string,fill:string,ink:string,size=32) {
  rect(s,box,fill,15);
  const [x,y,w,h]=box;
  text(s,[x+12,y+8,w-24,h-16],value,size,ink,{...SERIF,align:"center",verticalAlign:"center"});
}
function page(id:DesignTickId,i:number,bg:string,ink:string,accent:string):Slide{
  const s=blankSlide("freeform");
  s.style={...s.style,background:bg,color:ink,accent};
  addPresetArtwork(s,id,i);
  return s;
}
function pages(id:DesignTickId,paint:(s:Slide,i:number)=>void,bg:string,ink:string,accent:string) {
  return Array.from({length:PRESET_PAGE_COUNT},(_,i)=>{
    const s=page(id,i,bg,ink,accent);paint(s,i);return s;
  });
}
function blueJournal(){
  return pages("blue-journal",(s,i)=>{
    if(i===0){
      text(s,[78,190,785,260],"How I plan\nmy content",112,white,SERIF);
      tag(s,[80,510,310,70],"the weekly edit",white,navy,31);
      text(s,[85,610,485,104],"A little inspiration for\nyour creative week.",36,white,{...BODY,lineHeight:1.16});
    } else if(i===1){
      tag(s,[70,190,380,64],"the brainstorm",blue,white,32);
      text(s,[74,270,665,225],"Good ideas\nstart small.",98,navy,SERIF);
      text(s,[78,528,520,160],"Collect your thoughts,\ntrends and inspiration\nbefore you start.",38,navy,BODY);
    } else if(i===2){
      text(s,[165,290,750,206],"Make a plan\nwith intention.",94,navy,{...SERIF,...CENTER});
      rect(s,[308,525,464,5],blue);
      text(s,[175,573,730,278],"01   Pick a clear topic\n\n02   Outline the message\n\n03   Create your visuals",43,navy,{...BODY,lineHeight:1.08});
      text(s,[220,932,630,60],"one step at a time",42,blue,{...SIGN,...CENTER});
    } else if(i===3){
      tag(s,[65,87,430,68],"behind the scenes",blue,white,31);
      text(s,[65,190,540,260],"Make it\nfeel like\nyou.",101,navy,SERIF);
      text(s,[72,485,435,165],"Use colors, photos\nand details that\ntell your story.",38,navy,BODY);
    } else if(i===4){
      text(s,[68,155,510,285],"Create.\nEdit.\nShare.",112,white,SERIF);
      text(s,[640,343,370,224],"Small steps\nmake beautiful\nthings happen.",56,navy,SERIF);
      text(s,[72,484,434,90],"Make room for\ncreativity.",40,white,SIGN);
    } else {
      text(s,[135,442,790,220],"Your next\ncreative chapter",87,navy,{...SERIF,...CENTER});
      text(s,[175,699,730,110],"Keep these little ideas close.",38,navy,{...BODY,...CENTER});
      tag(s,[343,840,395,72],"save for later",blue,white,35);
    }
  },blue,navy,cream);
}
function sageStory(){
  return pages("sage-story",(s,i)=>{
    if(i===0){
      text(s,[77,126,625,56],"THE STORY EDIT",30,green,LABEL);
      text(s,[72,235,625,310],"Tell your\nown story.",118,green,SERIF);
      text(s,[79,565,510,113],"There's beauty in\nbeing yourself.",43,green,SIGN);
    }else if(i===1){
      text(s,[66,129,715,205],"It begins with\na small moment.",84,green,SERIF);
      text(s,[73,392,505,185],"Not every moment has\nto be extraordinary.\nLook closer.",38,green,BODY);
      tag(s,[76,631,300,64],"the little things",green,cream,32);
    }else if(i===2){
      text(s,[140,330,800,180],"What feels\nlike you?",94,green,{...SERIF,...CENTER});
      text(s,[185,540,710,220],"What are you drawn to?\nWhat makes you curious?\nWhat do you want to remember?",39,green,{...BODY,...CENTER,lineHeight:1.44});
      text(s,[210,793,660,70],"A story worth telling.",44,green,{...SIGN,...CENTER});
    }else if(i===3){
      text(s,[72,78,890,190],"Make room for\nwhat matters.",95,green,SERIF);
      text(s,[80,298,625,115],"The things you do every day\nare part of your story, too.",34,green,BODY);
    }else if(i===4){
      text(s,[60,75,640,230],"Hi, it's me.\nStill growing.",94,cream,SERIF);
      text(s,[65,338,484,127],"Learning to make\nspace for good things.",36,cream,SIGN);
    }else{
      text(s,[72,138,480,315],"Let's\nkeep in\ntouch.",104,green,SERIF);
      text(s,[76,505,425,148],"Good things start\nwith a conversation.",38,green,BODY);
      tag(s,[76,695,327,64],"say hello",green,cream,32);
    }
  },"#F1E8D6",green,"#B6C5AE");
}
function boldBrand(){
  const heads=[
    ["Ideas\nthat\nGrow.","Grow."],
    ["Create.\nPlan.\nExecute.","Execute."],
    ["Good\nBrands\nGet\nSeen.","Seen."],
    ["From\nScrolls\nto Sales.","Sales."],
    ["More\nthan\nIdeas.","Ideas."],
    ["Make\nYour Next\nMove.","Move."],
  ];
  const lines=[
    "Strategy.\nCreativity.\nReal impact.",
    "Your growth partner.",
    "Make a lasting impression.",
    "Turn attention\ninto action.",
    "A partner in your growth.",
    "Let's grow\ntogether.",
  ];
  return pages("bold-brand",(s,i)=>{
    const dark=i%2===1,ink=dark?white:black;
    text(s,[66,71,290,84],"STUDIO\nFORWARD ↗",34,ink,{...BOLD,lineHeight:.98,letterSpacing:-1.3},{text:"↗",color:orange});
    const headSize=[156,145,137,144,135,136][i];
    text(s,[61,i===4?340:260,i===2||i===4?550:740,600],heads[i][0],headSize,ink,BOLD,{text:heads[i][1],color:orange});
    text(s,[67,1005,490,158],lines[i],35,ink,{...BODY,lineHeight:1.12});
    rect(s,[67,1210,116,5],orange);
  },cream,black,orange);
}
function nightScrap(){
  const headings=[
    "LITTLE THINGS\nWORTH KEEPING",
    "CREATING MY\nDREAM LIFE",
    "WHEN WAS THE LAST\nTIME YOU SLOWED DOWN?",
    "A LITTLE\nTRAVEL DIARY",
    "THE BEAUTY OF\nAN ORDINARY DAY",
    "THE BEST PARTS\nOF MY DAY",
  ];
  const captions=[
    "a coffee & a moment to breathe",
    "one small moment at a time",
    "a reminder just for you",
    "collect memories, not things",
    "find joy in the little moments",
    "keep what makes you happy",
  ];
  return pages("night-scrapbook",(s,i)=>{
    // White lettering on dark film; a tiny shadow is furnished by the
    // art itself through its clear dark sky/interior, not a flat text panel.
    text(s,[82,155,916,330],headings[i],i===2?94:109,white,{...ROUND,...CENTER});
    text(s,[96,494,888,87],captions[i],41,white,{...SIGN,...CENTER});
  },"#292725",white,"#E6C9A3");
}
function orangeEditorial(){
  return pages("orange-editorial",(s,i)=>{
    if(i===0){
      text(s,[63,100,950,375],"HAPPY\nHOURS",218,cream,POSTER);
      text(s,[70,490,440,85],"START BEFORE YOU\nFEEL READY.",29,cream,LABEL);
    }else if(i===1){
      text(s,[62,25,956,92],"STEP INTO YOUR POWER",56,orange,{...POSTER,...CENTER});
      text(s,[80,1240,920,80],"A LITTLE COURAGE GOES A LONG WAY.",42,orange,{...POSTER,...CENTER});
    }else if(i===2){
      text(s,[63,92,850,396],"ABOUT\nME",222,cream,POSTER);
      text(s,[66,510,440,115],"A creative life\non my own terms.",39,cream,SIGN);
    }else if(i===3){
      text(s,[145,255,790,586],"THE FUTURE\nBELONGS TO\nTHOSE WHO\nDECIDE TO\nSTART NOW.",108,orange,{...POSTER,...CENTER});
      text(s,[190,902,700,74],"JUST BEGIN.",45,orange,{...LABEL,...CENTER});
    }else if(i===4){
      text(s,[58,140,515,425],"CREATE\nWITH\nCOURAGE.",116,orange,POSTER);
      text(s,[70,610,415,120],"BRING YOUR IDEAS\nTO LIFE.",39,orange,POSTER);
    }else{
      text(s,[140,326,800,495],"THERE IS\nNO PERFECT\nTIME.\nJUST START.",116,cream,{...POSTER,...CENTER});
      text(s,[200,890,680,100],"Your next chapter awaits.",46,cream,{...SIGN,...CENTER});
    }
  },orange,cream,black);
}
function holidayLuxe(){
  return pages("holiday-luxe",(s,i)=>{
    if(i===0){
      text(s,[135,275,710,320],"A season of\nsoftness &\nself-care",95,burgundy,{...SERIF,...CENTER});
      text(s,[170,620,610,104],"Give yourself a little extra love.",36,burgundy,{...SIGN,...CENTER});
    }else if(i===1){
      text(s,[135,180,635,230],"Keep your glow\nall winter long.",79,burgundy,{...SERIF,...CENTER});
      text(s,[155,454,565,250],"Make time for gentle care.\nKeep your routine simple,\nslow down, and give yourself\na moment of calm.",34,burgundy,{...BODY,lineHeight:1.45});
      text(s,[155,739,390,94],"A little ritual\njust for you.",38,burgundy,SIGN);
    }else if(i===2){
      text(s,[74,110,630,295],"The magic\nof little\nrituals.",102,cream,SERIF);
      text(s,[80,430,435,184],"A warm room, a favourite\nscent and a moment\nof peace.",41,cream,BODY);
    }else if(i===3){
      text(s,[76,215,480,270],"A little\nmore love\nfor yourself.",84,burgundy,SERIF);
      text(s,[79,525,455,188],"Take the time to\nrest, recharge,\nand feel like you.",39,burgundy,BODY);
    }else if(i===4){
      text(s,[190,335,700,350],"Wishing you\na beautiful\nseason of\nlittle joys.",91,burgundy,{...SERIF,...CENTER});
      text(s,[290,735,600,84],"From our home to yours.",39,burgundy,{...SIGN,...CENTER});
    }else{
      text(s,[438,192,570,239],"Give the gift\nof feeling good.",71,burgundy,{...SERIF,...CENTER});
      text(s,[510,575,435,204],"Kindness, comfort\nand care are\nalways in season.",35,burgundy,{...BODY,...CENTER});
      text(s,[510,802,435,71],"With love, always.",39,burgundy,{...SIGN,...CENTER});
    }
  },"#741F2B",cream,"#B8985D");
}
const factories:Record<DesignTickId,()=>Slide[]>={
  "blue-journal":blueJournal,"sage-story":sageStory,"bold-brand":boldBrand,
  "night-scrapbook":nightScrap,"orange-editorial":orangeEditorial,"holiday-luxe":holidayLuxe,
};
export function makePresetDraft(id:PresetId,height:Draft["height"]=1350):Draft{
  if(id==="opinion")return {...newDraft(opinionPreset.name),height,slides:makeOpinionPages(height)};
  const info=builtInPresets.find(p=>p.id===id);
  if(!info)throw Error("알 수 없는 프리셋입니다.");
  const draft=newDraft(info.name),scale=height/H;
  const slides=factories[id]().map(s=>height===H?s:{...s,floating:s.floating.map(l=>({...l,y:Math.round(l.y*scale),height:Math.round(l.height*scale)}))});
  // Bundled images are referenced directly by their image layer, not added to
  // the asset picker or the user's personal asset catalog.
  return {...draft,height,slides};
}
