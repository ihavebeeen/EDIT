import {
  blankSlide, newDraft, uid, baseTextStyle, defaultCrop,
  type Draft, type Slide, type ShapeKind, type ShapeLayer, type TextLayer, type TextStyle, type ImageLayer,
} from "../types/schema";
import { shapeDefaults } from "./shapeGeometry";

// The template is the editorial system, not a collection of stickers.
// Three typography roles, upright text, 80px shared safe margin, 24/40px gutters.
// Each page is composed from intentional content regions before adding decoration.
export const builtInPresets = [
  { id: "blue-journal", name: "블루 저널", description: "코발트·아이보리 / 인쇄 매거진", seamless: true },
  { id: "sage-story", name: "세이지 스토리", description: "세이지·페이퍼 / 차분한 사진 에세이", seamless: true },
  { id: "bold-brand", name: "볼드 브랜드", description: "블랙·오렌지 / 타이포그래픽 포스터", seamless: false },
  { id: "night-scrapbook", name: "나이트 스크랩북", description: "차콜·실버 / 야간 사진 아카이브", seamless: false },
  { id: "orange-editorial", name: "오렌지 에디토리얼", description: "오렌지·크림 / 레트로 그래픽", seamless: false },
  { id: "holiday-luxe", name: "홀리데이 럭스", description: "버건디·브라스 / 클래식 저널", seamless: true },
] as const;
export type PresetId = (typeof builtInPresets)[number]["id"];
const W=1080,H=1350;
type Box=[x:number,y:number,w:number,h:number];
type Role="headline"|"body"|"label";
type Font=NonNullable<TextStyle["fontFamily"]>;
type Theme={bg:string;ink:string;accent:string;paper:string;photo:string;display:Font;body:Font};
const geom=([x,y,width,height]:Box)=>({id:uid(),x,y,width,height,rotation:0,opacity:1});
const page=(t:Theme,bg=t.bg):Slide=>{
  const s=blankSlide("freeform");s.style={...s.style,background:bg,color:t.ink,accent:t.accent};return s;
};
function txt(s:Slide,t:Theme,role:Role,box:Box,value:string,size:number,color=t.ink,align:TextStyle["align"]="left",extra:Partial<TextStyle>={}) {
  const headline=role==="headline",label=role==="label";
  // Respect deliberately authored headline breaks. Do not make Korean words
  // split at a narrow column merely to keep an arbitrary display size.
  const units=Math.max(...value.split("\n").map(line=>Array.from(line).reduce((n,c)=>n+(/\s/.test(c)?.34:/[\u1100-\u11ff\u2e80-\uffff]/u.test(c)?.97:.54),0)),1);
  const fitSize=headline?Math.min(size,Math.floor(box[2]*.98/units)):size;
  const l:TextLayer={...geom(box),kind:"text",text:value,autoFit:true,textStyle:{
    ...baseTextStyle,fontFamily:headline?t.display:t.body,fontSize:fitSize,
    fontWeight:headline? (t.display==="serif"?700:800):label?600:450,
    lineHeight:headline?1.16:label?1.25:1.52,letterSpacing:headline?-1.8:label?.1:-.25,
    color,align,italic:false,wrap:"natural",verticalAlign:"top",...extra,
  }};
  s.floating.push(l);return l;
}
function shape(s:Slide,b:Box,kind:ShapeKind,fill:string,options:Partial<ShapeLayer["shape"]>={},opacity=1){
  const l:ShapeLayer={...geom(b),kind:"shape",opacity,shape:{...shapeDefaults(kind),text:"",fill,stroke:fill,strokeWidth:0,radius:0,...options}};
  s.floating.push(l);return l;
}
const block=(s:Slide,b:Box,c:string)=>shape(s,b,"rectangle",c);
const circle=(s:Slide,b:Box,c:string)=>shape(s,b,"circle",c);
// SVG rectangle bounds include an inset; use a true line for predictable thin rules.
const rule=(s:Slide,x:number,y:number,w:number,c:string,h=3,opacity=1)=>shape(s,[x,y-6,w,h+12],"line",c,{stroke:c,strokeWidth:h},opacity);
const rectOutline=(s:Slide,b:Box,c:string,stroke:string,width=3)=>shape(s,b,"rectangle",c,{stroke,strokeWidth:width});
function photo(s:Slide,t:Theme,b:Box,color=t.photo,border=t.paper,width=0,radius=0) {
  const l:ImageLayer={...geom(b),kind:"image",assetId:"",crop:{...defaultCrop},frame:{background:color,borderColor:border,borderWidth:width,radius}};
  s.floating.push(l);return l;
}
function header(s:Slide,t:Theme,label:string,c=t.ink,ruleColor=c){
  // No upper-right text: the Instagram overlay occupies that region.
  txt(s,t,"label",[80,87,740,42],label,27,c);
  rule(s,80,143,920,ruleColor,2);
}
function footer(s:Slide,t:Theme,i:number,c=t.ink,line=c){
  rule(s,80,1208,920,line,2);
  // Visual page progress instead of a repetitive call to swipe.
  rule(s,80,1246,215,c,6,.22);
  rule(s,80,1246,Math.round(215*(i+1)/5),c,6);
  txt(s,t,"label",[808,1232,192,43],String(i+1).padStart(2,"0")+" / 05",26,c,"right");
}
const pages=(fn:(i:number)=>Slide)=>Array.from({length:5},(_,i)=>fn(i));

function blueJournal(){
  const t:Theme={bg:"#F3F1E9",ink:"#173252",accent:"#315D99",paper:"#F8F7F0",photo:"#BCCBDC",display:"serif",body:"sans"};
  const blue=t.accent,navy=t.ink,cream=t.paper, pale="#DDE6EE";
  return pages(i=>{
    const s=page(t,i===4?blue:t.bg);
    if(i===0){
      // Large, unrotated title first. The image inhabits its own editorial band.
      block(s,[0,698,W,488],blue);
      shape(s,[0,698,228,488],"grid",blue,{stroke:"#557CAC",strokeWidth:2,radius:40});
      photo(s,t,[80,714,920,390],t.photo,cream,10);
      rule(s,100,1127,880,"#D5E2F1",2);
      txt(s,t,"label",[100,1140,880,40],"기록할 첫 장면",25,cream);
      header(s,t,"크리에이티브 노트",navy,blue);
      txt(s,t,"headline",[80,203,920,300],"조금 더\n창의적으로",128,navy);
      txt(s,t,"body",[84,537,860,133],"매일 만드는 나만의 콘텐츠.\n작은 관찰에서 시작하는 기록의 습관.",41,navy);
      footer(s,t,i,navy,blue);
    }else if(i===1){
      header(s,t,"크리에이티브 노트 / 아이디어",navy,blue);
      txt(s,t,"headline",[80,200,920,240],"무엇을 기록할까?",108,navy);
      block(s,[0,492,480,674],blue);
      shape(s,[0,492,80,674],"grid",blue,{stroke:"#6288B5",strokeWidth:2,radius:38});
      photo(s,t,[80,498,436,620],"#BCCBDC",cream,8);
      txt(s,t,"body",[556,522,444,348],"좋았던 장면,\n오래 남은 문장,\n그날의 작은 발견.\n\n평범한 순간도 기록의 이유가 될 수 있어요.",42,navy);
      rule(s,556,1005,444,blue,5);
      txt(s,t,"label",[556,1034,444,78],"기록은 관찰에서 시작된다.",28,navy);
      footer(s,t,i,navy,blue);
    }else if(i===2){
      header(s,t,"크리에이티브 노트 / 정리",navy,blue);
      txt(s,t,"headline",[80,205,920,210],"좋은 이야기는\n한 문장부터",94,navy);
      const rows=[["주제","지금 가장 전하고 싶은 이야기를 고르기"],["메시지","핵심을 한 문장으로 정리하기"],["순서","장면과 문장을 자연스럽게 연결하기"]];
      rows.forEach(([a,b],j)=>{
        const y=465+j*224;
        block(s,[80,y,160,178],blue);
        txt(s,t,"headline",[96,y+30,128,116],String(j+1).padStart(2,"0"),60,cream,"center");
        txt(s,t,"body",[276,y+8,724,70],a,47,navy,"left",{fontWeight:750});
        txt(s,t,"body",[276,y+86,724,92],b,38,navy);
        rule(s,276,y+183,724,"#A7B9CB",2);
      });
      footer(s,t,i,navy,blue);
    }else if(i===3){
      header(s,t,"크리에이티브 노트 / 장면",navy,blue);
      txt(s,t,"headline",[80,202,920,185],"나만의 시선",115,navy);
      block(s,[0,410,W,622],blue);
      photo(s,t,[80,430,448,530],"#C0CDD9",cream,8);
      photo(s,t,[552,430,448,530],"#D5DFE8",cream,8);
      txt(s,t,"label",[80,975,448,43],"한 장면의 인상",26,cream);
      txt(s,t,"label",[552,975,448,43],"또 다른 시선",26,cream);
      txt(s,t,"body",[80,1060,920,112],"같은 순간도 바라보는 사람에 따라 다른 이야기가 된다.",41,navy);
      footer(s,t,i,navy,blue);
    }else{
      block(s,[80,245,920,844],cream);
      shape(s,[80,245,920,75],"grid",pale,{stroke:"#9BAFC5",strokeWidth:2,radius:34});
      header(s,t,"크리에이티브 노트",cream,"#AFC3D9");
      txt(s,t,"headline",[132,408,816,315],"나만의 콘텐츠를\n만드는 시간",112,navy,"center");
      rule(s,430,780,220,blue,5);
      txt(s,t,"body",[152,845,776,165],"매일의 작은 발견을 한 장씩 모아\n당신만의 이야기를 만들어 보세요.",42,navy,"center");
      footer(s,t,i,cream,"#AFC3D9");
    }
    return s;
  });
}

function sageStory(){
  const t:Theme={bg:"#F2F0E6",ink:"#283B2D",accent:"#657A54",paper:"#FBF9F1",photo:"#AFC0AC",display:"serif",body:"sans"};
  const green=t.accent,ink=t.ink,paper=t.paper,mint="#DDE5D6",gold="#987248";
  return pages(i=>{
    const dark=i===4,s=page(t,dark?ink:t.bg);
    block(s,[0,0,24,H],dark?gold:green);
    if(i===0){
      block(s,[602,172,478,1006],mint);
      shape(s,[1000,172,80,1006],"grid",mint,{stroke:"#BCCAB5",strokeWidth:2,radius:28});
      photo(s,t,[580,232,420,772],t.photo,paper,12);
      rule(s,580,1034,420,green,3);
      txt(s,t,"label",[580,1053,420,50],"일상에서 발견한 장면",26,ink);
      header(s,t,"하루의 기록",ink,green);
      txt(s,t,"headline",[80,228,460,360],"나의\n이야기가\n시작될 때",100,ink);
      txt(s,t,"body",[80,698,460,230],"기억하고 싶은 순간을\n한 장씩 남겨보세요.\n작은 장면도 충분해요.",40,ink);
      rule(s,80,1001,140,green,6);
      footer(s,t,i,ink,green);
    }else if(i===1){
      header(s,t,"하루의 기록 / 순간",ink,green);
      txt(s,t,"headline",[80,205,920,265],"진짜 순간에서\n시작해 보세요",109,ink);
      block(s,[80,512,920,400],ink);
      for(let j=0;j<3;j++)photo(s,t,[96+j*299,530,284,360],["#C6BAA6","#AFC0AC","#B7C8C4"][j],paper,0);
      txt(s,t,"body",[80,967,920,164],"특별해 보이려고 애쓰지 않아도 좋아요.\n당신이 경험한 순간이 가장 좋은 출발점이에요.",41,ink);
      footer(s,t,i,ink,green);
    }else if(i===2){
      header(s,t,"하루의 기록 / 관찰",ink,green);
      block(s,[80,207,920,957],mint);
      txt(s,t,"headline",[128,263,824,260],"어떤 것이\n나를 닮았을까?",104,ink);
      const prompts=["오래 좋아해 온 것","반복해서 떠오르는 순간","기억하고 싶은 사람과 장면"];
      prompts.forEach((v,j)=>{
        const yy=585+j*158;
        rule(s,128,yy,824,green,2);
        txt(s,t,"label",[128,yy+32,95,55],String(j+1).padStart(2,"0"),32,"#425D39");
        txt(s,t,"body",[224,yy+25,728,110],v,45,ink);
      });
      footer(s,t,i,ink,green);
    }else if(i===3){
      header(s,t,"하루의 기록 / 사진",ink,green);
      photo(s,t,[80,206,570,684],"#C8BCA8",paper,8);
      photo(s,t,[674,206,326,470],"#B8C7AD",paper,8);
      block(s,[674,700,326,190],mint);
      txt(s,t,"body",[700,730,274,140],"작은 순간도\n오래 남아요.",37,ink);
      txt(s,t,"headline",[80,936,920,127],"일상의 의미",96,ink);
      txt(s,t,"body",[80,1084,920,95],"우리는 기록을 통해 평범한 순간을 다시 만난다.",39,ink);
      footer(s,t,i,ink,green);
    }else{
      rectOutline(s,[80,220,920,910],ink,"#96A68B",3);
      header(s,t,"하루의 기록",paper,"#96A68B");
      circle(s,[465,288,150,150],green);
      rule(s,502,362,76,paper,4);
      txt(s,t,"headline",[136,505,808,265],"당신의 이야기는\n지금부터",108,paper,"center");
      rule(s,435,822,210,gold,4);
      txt(s,t,"body",[144,882,792,160],"작은 시작이 우리를\n조금 더 멀리 데려다줘요.",43,paper,"center");
      footer(s,t,i,paper,"#96A68B");
    }
    return s;
  });
}

function boldBrand(){
  const t:Theme={bg:"#EDE8DF",ink:"#18191B",accent:"#ED5C24",paper:"#F8F5ED",photo:"#B9B4A7",display:"sans",body:"sans"};
  const black=t.ink,orange=t.accent,cream=t.paper;
  return pages(i=>{
    const dark=i===1||i===3||i===4,s=page(t,dark?black:t.bg),c=dark?cream:black;
    if(i===0){
      block(s,[620,165,460,1040],orange);
      photo(s,t,[644,448,356,648],"#C6BAAA",cream,0);
      header(s,t,"브랜드에 관한 노트",black,black);
      txt(s,t,"headline",[80,211,514,450],"더 좋은\n브랜드를\n만드는 법",126,black);
      rule(s,80,723,480,orange,12);
      txt(s,t,"body",[80,778,500,238],"좋은 디자인은\n한 가지 명확한 메시지에서\n시작된다.",44,black);
      footer(s,t,i,black,black);
    }else if(i===1){
      header(s,t,"브랜드에 관한 노트 / 메시지",cream,"#85817B");
      txt(s,t,"headline",[80,208,920,300],"생각하고,\n전달하기",134,cream);
      photo(s,t,[80,570,580,550],"#5C5D5D",cream,0);
      block(s,[684,570,316,550],orange);
      txt(s,t,"body",[716,622,252,408],"예쁜 이미지보다\n한 가지 분명한\n생각이 먼저다.",44,black,"left",{fontWeight:700});
      footer(s,t,i,cream,"#85817B");
    }else if(i===2){
      header(s,t,"브랜드에 관한 노트 / 핵심",black,black);
      txt(s,t,"headline",[80,204,920,350],"메시지를\n더 선명하게",145,black);
      block(s,[80,650,920,14],orange);
      txt(s,t,"body",[80,736,920,235],"핵심 한 문장만 남겨보세요.\n복잡한 메시지는 쉽게 기억되지 않습니다.",49,black);
      block(s,[80,1102,920,60],black);
      footer(s,t,i,black,black);
    }else if(i===3){
      header(s,t,"브랜드에 관한 노트 / 행동",cream,"#85817B");
      photo(s,t,[516,205,484,670],"#5C5D5D",cream,0);
      txt(s,t,"headline",[80,225,412,390],"생각을\n행동으로.",110,cream);
      txt(s,t,"body",[80,658,412,195],"지금 할 수 있는 작은 행동 하나를 제안하세요.",43,cream);
      block(s,[80,927,920,227],orange);
      txt(s,t,"body",[120,992,840,120],"한 가지 행동이 다음을 만든다.",54,black,"left",{fontWeight:750});
      footer(s,t,i,cream,"#85817B");
    }else{
      block(s,[0,180,W,1028],orange);
      header(s,t,"브랜드에 관한 노트",cream,"#85817B");
      txt(s,t,"headline",[80,297,920,450],"생각을\n현실로 만드는\n첫 걸음",132,black);
      rule(s,80,826,920,black,9);
      txt(s,t,"body",[80,880,920,190],"당신의 아이디어를\n세상에 보여주세요.",52,black);
      footer(s,t,i,cream,"#85817B");
    }
    return s;
  });
}

function nightScrap(){
  const t:Theme={bg:"#22252A",ink:"#F2EFE9",accent:"#A8B7C5",paper:"#E5E0D7",photo:"#555D66",display:"sans",body:"sans"};
  const dark=t.bg,cream=t.ink,steel=t.accent,blue="#363F4A";
  return pages(i=>{
    const s=page(t);
    if(i===0){
      header(s,t,"사진 아카이브",cream,"#737D88");
      txt(s,t,"headline",[80,199,920,270],"기억하고 싶은\n작은 순간들",111,cream);
      block(s,[0,499,W,664],blue);
      // A film-contact border, contained to the edge of its image group.
      for(let j=0;j<11;j++)block(s,[28,526+j*54,25,17],"#59646F");
      photo(s,t,[80,526,920,360],"#606B74",cream,0);
      photo(s,t,[80,910,448,218],"#56606A",cream,0);
      photo(s,t,[552,910,448,218],"#6D727A",cream,0);
      footer(s,t,i,cream,"#737D88");
    }else if(i===1){
      header(s,t,"사진 아카이브 / 기록",cream,"#737D88");
      photo(s,t,[80,209,430,610],"#5B646D",cream,0);
      txt(s,t,"headline",[550,210,450,275],"순간을\n기록하기",94,cream);
      txt(s,t,"body",[550,533,450,235],"일상의 작은 장면을\n사진 한 장으로\n남겨보세요.",42,cream);
      photo(s,t,[550,849,450,300],"#68737D",cream,0);
      txt(s,t,"body",[80,878,430,225],"사진을 찍는 것은\n지나갈 시간을\n잠깐 붙잡는 일.",40,steel);
      footer(s,t,i,cream,"#737D88");
    }else if(i===2){
      block(s,[80,222,920,928],"#2E333A");
      rule(s,80,222,920,steel,6);
      header(s,t,"사진 아카이브 / 메모",cream,"#737D88");
      txt(s,t,"label",[132,283,816,60],"나에게 남긴 메모",31,steel);
      txt(s,t,"headline",[132,410,816,355],"바쁜 하루에도\n나를 위한\n시간을 남기기",106,cream);
      rule(s,132,858,816,"#737D88",2);
      txt(s,t,"body",[132,923,816,144],"사진과 한 문장이면 충분해요.",45,cream);
      footer(s,t,i,cream,"#737D88");
    }else if(i===3){
      header(s,t,"사진 아카이브 / 장면",cream,"#737D88");
      photo(s,t,[80,205,920,580],"#525D68",cream,0);
      rule(s,80,817,920,steel,4);
      txt(s,t,"headline",[80,858,920,160],"소중한 기억",105,cream);
      txt(s,t,"body",[80,1052,920,116],"시간이 지나도 다시 꺼내 보고 싶은 장면을 남겨요.",41,steel);
      footer(s,t,i,cream,"#737D88");
    }else{
      block(s,[0,183,W,468],blue);
      photo(s,t,[80,205,920,424],"#5C6773",cream,0);
      header(s,t,"사진 아카이브",cream,"#737D88");
      txt(s,t,"headline",[80,702,920,252],"좋은 순간들을\n오래 간직하기",103,cream);
      txt(s,t,"body",[80,1010,920,136],"기억하고 싶은 순간을 저장해요.",45,steel);
      footer(s,t,i,cream,"#737D88");
    }
    return s;
  });
}

function orangeEditorial(){
  const t:Theme={bg:"#F7EBD4",ink:"#44271B",accent:"#BC3C13",paper:"#FFF6E4",photo:"#DCB49A",display:"sans",body:"sans"};
  const orange=t.accent,cream=t.paper,brown=t.ink,peach="#F1AD77";
  return pages(i=>{
    const hot=i===0||i===3||i===4,s=page(t,hot?orange:t.bg),c=hot?cream:brown;
    if(i===0){
      // One broad concentric graphic anchors the photograph rather than scattering stickers.
      block(s,[0,677,W,520],cream);
      circle(s,[598,193,438,438],peach);
      circle(s,[646,241,342,342],orange);
      header(s,t,"좋은 일의 시작",cream,cream);
      txt(s,t,"headline",[80,222,480,380],"용기 있게\n시작하기",126,cream);
      photo(s,t,[80,701,920,350],t.photo,brown,0);
      txt(s,t,"body",[80,1081,920,96],"작은 용기에서 시작되는 변화",44,brown);
      footer(s,t,i,cream,cream);
    }else if(i===1){
      header(s,t,"좋은 일의 시작 / 과정",brown,orange);
      txt(s,t,"headline",[80,209,920,254],"좋은 일에는\n시간이 필요해",115,brown);
      block(s,[80,537,458,620],orange);
      photo(s,t,[100,557,418,580],peach,cream,0);
      txt(s,t,"body",[578,571,422,433],"완벽한 때를 기다리기보다\n오늘 할 수 있는 일을 시작해요.\n\n작은 변화가 쌓이면 생각보다 멀리 갈 수 있어요.",42,brown);
      rule(s,578,1090,422,orange,7);
      footer(s,t,i,brown,orange);
    }else if(i===2){
      header(s,t,"좋은 일의 시작 / 반복",brown,orange);
      block(s,[80,208,920,948],peach);
      shape(s,[80,208,920,90],"checker",peach,{stroke:"#D79060",strokeWidth:0,radius:34});
      txt(s,t,"label",[130,334,820,56],"가장 중요한 건",31,brown);
      txt(s,t,"headline",[130,440,820,300],"매일\n꾸준하게",151,brown);
      rule(s,130,851,820,brown,6);
      txt(s,t,"body",[130,920,820,150],"꾸준함이 나를 조금씩 바꿔요.",49,brown);
      footer(s,t,i,brown,orange);
    }else if(i===3){
      header(s,t,"좋은 일의 시작 / 다음",cream,cream);
      txt(s,t,"headline",[80,197,920,240],"당신의\n다음 페이지",116,cream);
      block(s,[0,502,W,695],cream);
      photo(s,t,[80,526,920,490],"#DEB49A",brown,0);
      txt(s,t,"body",[80,1063,920,103],"조금 더 용기 있게, 다음 장면으로.",44,brown);
      footer(s,t,i,cream,cream);
    }else{
      block(s,[80,206,920,949],cream);
      circle(s,[681,268,248,248],peach);circle(s,[732,319,146,146],orange);
      header(s,t,"좋은 일의 시작",cream,cream);
      txt(s,t,"headline",[128,430,792,332],"바로 지금\n시작할 때",131,brown);
      rule(s,128,825,792,orange,8);
      txt(s,t,"body",[128,900,792,168],"새로운 시작에 필요한 건\n단 하나의 작은 결심.",45,brown);
      footer(s,t,i,cream,cream);
    }
    return s;
  });
}

function holidayLuxe(){
  const t:Theme={bg:"#F4E9D7",ink:"#682330",accent:"#A27D46",paper:"#FFF6E5",photo:"#C3A896",display:"serif",body:"sans"};
  const wine=t.ink,brass=t.accent,cream=t.paper,green="#34483C";
  return pages(i=>{
    const dark=i===0||i===2||i===4,s=page(t,dark?wine:t.bg),c=dark?cream:wine;
    // The shared graphic is a narrow printed binding; it never competes with text.
    block(s,[0,0,32,H],dark?green:brass);
    rule(s,80,1162,920,dark?"#D3B27D":brass,5);
    if(i===0){
      rectOutline(s,[80,220,920,912],wine,"#D3B27D",3);
      header(s,t,"겨울의 편지",cream,"#D3B27D");
      shape(s,[80,220,920,100],"plaid",green,{stroke:wine,textColor:"#D3B27D",strokeWidth:8,radius:52});
      txt(s,t,"headline",[132,404,816,318],"겨울의 온기\n소소한 행복",112,cream,"center");
      rule(s,420,790,240,"#D3B27D",4);
      txt(s,t,"body",[144,855,792,158],"소중한 순간을 마음에 담는\n겨울의 기록.",44,cream,"center");
      footer(s,t,i,cream,"#D3B27D");
    }else if(i===1){
      header(s,t,"겨울의 편지 / 쉼",wine,brass);
      txt(s,t,"headline",[80,210,920,252],"천천히\n나를 돌보기",112,wine);
      block(s,[580,510,420,618],wine);
      photo(s,t,[604,534,372,570],t.photo,cream,0);
      txt(s,t,"body",[80,565,454,330],"조금 여유로운 아침.\n좋아하는 향과 따뜻한 차.\n나만의 작은 휴식.",43,wine);
      rule(s,80,1014,454,brass,4);
      txt(s,t,"label",[80,1040,454,62],"오늘의 작은 의식",30,wine);
      footer(s,t,i,wine,brass);
    }else if(i===2){
      header(s,t,"겨울의 편지 / 일상",cream,"#D3B27D");
      txt(s,t,"headline",[80,210,920,205],"작은 일상의 의식",93,cream);
      photo(s,t,[80,438,448,526],"#BEA08F",cream,7);
      photo(s,t,[552,438,448,526],"#C5B49D",cream,7);
      txt(s,t,"body",[80,1014,920,125],"하루에 작은 설렘을 더해 보세요.",46,cream);
      footer(s,t,i,cream,"#D3B27D");
    }else if(i===3){
      header(s,t,"겨울의 편지 / 마음",wine,brass);
      txt(s,t,"headline",[80,212,920,251],"마음을\n전하는 일",110,wine);
      ["작은 관심","정성스러운 마음","함께하는 시간"].forEach((v,j)=>{
        const y=530+j*195;
        block(s,[80,y,20,158],brass);
        rule(s,124,y+157,876,brass,2);
        txt(s,t,"body",[124,y+39,836,102],v,54,wine,"left",{fontWeight:650});
      });
      footer(s,t,i,wine,brass);
    }else{
      header(s,t,"겨울의 편지",cream,"#D3B27D");
      rectOutline(s,[80,220,920,910],wine,"#D3B27D",4);
      block(s,[100,240,880,870],green);
      txt(s,t,"headline",[140,399,800,306],"따뜻한 마음을\n당신에게",112,cream,"center");
      rule(s,420,788,240,"#D3B27D",4);
      txt(s,t,"body",[150,862,780,155],"당신의 겨울이\n따뜻한 순간으로 가득하길.",44,cream,"center");
      footer(s,t,i,cream,"#D3B27D");
    }
    return s;
  });
}
const factories:Record<PresetId,()=>Slide[]>={
  "blue-journal":blueJournal,"sage-story":sageStory,"bold-brand":boldBrand,
  "night-scrapbook":nightScrap,"orange-editorial":orangeEditorial,"holiday-luxe":holidayLuxe,
};
export function makePresetDraft(id:PresetId,height:Draft["height"]=1350):Draft{
  const info=builtInPresets.find(p=>p.id===id);
  if(!info)throw Error("알 수 없는 프리셋입니다.");
  const draft=newDraft(info.name),scale=height/H;
  const slides=factories[id]().map(s=>height===H?s:{...s,floating:s.floating.map(l=>({...l,y:Math.round(l.y*scale),height:Math.round(l.height*scale)}))});
  return {...draft,height,slides};
}
