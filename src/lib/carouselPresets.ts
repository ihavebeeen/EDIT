import {
  blankSlide, newDraft, uid, baseTextStyle, defaultCrop,
  type Draft, type Slide, type ShapeKind, type ShapeLayer, type TextLayer, type TextStyle, type ImageLayer,
} from "../types/schema";
import { shapeDefaults } from "./shapeGeometry";

export const builtInPresets = [
  { id: "blue-journal", name: "블루 저널", description: "블루 · 체크 · 노트 콜라주", seamless: true },
  { id: "sage-story", name: "세이지 스토리", description: "세이지 · 빈티지 페이퍼 · 필름", seamless: true },
  { id: "bold-brand", name: "볼드 브랜드", description: "크림 · 블랙 · 오렌지 포인트", seamless: false },
  { id: "night-scrapbook", name: "나이트 스크랩북", description: "다크 무드 · 스티커 · 사진 프레임", seamless: false },
  { id: "orange-editorial", name: "오렌지 에디토리얼", description: "레트로 포스터 · 강렬한 타이포", seamless: false },
  { id: "holiday-luxe", name: "홀리데이 럭스", description: "버건디 · 골드 · 홀리데이 저널", seamless: true },
] as const;
export type PresetId = (typeof builtInPresets)[number]["id"];
const W=1080,H=1350;
type Box=[x:number,y:number,w:number,h:number];
const geometry=([x,y,width,height]:Box,rotation=0)=>({id:uid(),x,y,width,height,rotation,opacity:1});
// Consistent text hierarchy: no rotated or faux-italic template text.
function text(s:Slide, box:Box, value:string, size:number, color:string, extra:Partial<TextStyle>={}, _rotation=0) {
  const title=size>=60, label=size<=30, lines=value.split("\n").length;
  const lineHeight=title?Math.max(extra.lineHeight??1.16,1.13):label?1.22:Math.max(extra.lineHeight??1.4,1.38);
  const fontFamily=extra.fontFamily??(title?"sans":label?"mono":"noto-sans");
  const fixed=fontFamily==="display"||fontFamily==="rounded"||fontFamily==="gowun-dodum";
  const weight=extra.fontWeight??(title?750:label?600:450);
  const fontWeight=fixed?400:fontFamily==="script"?(weight>=600?700:400):weight;
  // Leave room for descenders and keep a shared headline baseline across the deck.
  const cap=Math.max(12,Math.min(size,Math.floor(box[3]/(lines*lineHeight)*.965),title?128:size));
  const l:TextLayer={...geometry(box,0),kind:"text",text:value,autoFit:true,textStyle:{
    ...baseTextStyle,...extra,fontFamily,fontSize:cap,color,lineHeight,fontWeight,
    letterSpacing:label?Math.min(extra.letterSpacing??.3,1):title?Math.max(-2,Math.min(0,extra.letterSpacing??-1)):Math.max(-.5,Math.min(.2,extra.letterSpacing??0)),
    italic:false,wrap:title?"balanced":"natural",
    verticalAlign:lines===1&&box[3]<125?"center":"top",
  }};
  s.floating.push(l); return l;
}
function shape(s:Slide,box:Box,kind:ShapeKind,fill:string, options:Partial<ShapeLayer["shape"]>={},rotation=0,opacity=1) {
  const l:ShapeLayer={...geometry(box,rotation),kind:"shape",opacity,shape:{
    ...shapeDefaults(kind),text:"",fill,stroke:fill,strokeWidth:0,radius:0,...options
  }};
  s.floating.push(l);return l;
}
function frame(s:Slide,box:Box,background:string,borderColor:string,radius=0,rotation=0,borderWidth=10) {
  // No asset pack or remote request: the user can fill the native frame directly.
  const l:ImageLayer={...geometry(box,rotation),kind:"image",assetId:"",crop:{...defaultCrop},
    frame:{background,borderColor,borderWidth,radius}};
  s.floating.push(l);return l;
}
const rect=(s:Slide,b:Box,c:string,rot=0)=>shape(s,b,"rectangle",c,{},rot);
const circle=(s:Slide,b:Box,c:string)=>shape(s,b,"circle",c);
const spark=(s:Slide,x:number,y:number,size:number,c:string)=>shape(s,[x,y,size,size],"sparkle",c);
const serif:Partial<TextStyle>={fontFamily:"serif",fontWeight:650,lineHeight:1.17};
const sans:Partial<TextStyle>={fontFamily:"sans",fontWeight:760,lineHeight:1.15,letterSpacing:-2};
const display:Partial<TextStyle>={fontFamily:"display",fontWeight:400,lineHeight:1.14,letterSpacing:-1};
const script:Partial<TextStyle>={fontFamily:"script",italic:false,fontWeight:400,lineHeight:1.3};
const small:Partial<TextStyle>={fontFamily:"noto-sans",fontWeight:450,lineHeight:1.46,letterSpacing:0};
const caps:Partial<TextStyle>={fontFamily:"mono",fontWeight:600,letterSpacing:1,lineHeight:1.22};
const center:Partial<TextStyle>={align:"center"};
function page(bg:string,ink:string,accent:string):Slide{
  const s=blankSlide("freeform");s.style={...s.style,background:bg,color:ink,accent};return s;
}
function top(s:Slide,label:string,c:string,idx:number) {
  text(s,[58,48,780,46],label,26,c,caps);
  text(s,[890,48,132,46],String(idx+1).padStart(2,"0")+" / 05",26,c,{...caps,align:"right"});
}
function bottom(s:Slide,label:string,c:string){
  text(s,[58,1260,840,50],label,24,c,{...caps,fontWeight:600});
  shape(s,[924,1255,104,40],"arrow",c,{stroke:c,strokeWidth:3,tailDirection:"right",tailLength:25});
}
function tape(s:Slide,b:Box,c:string,r=-8){shape(s,b,"paper",c,{},r,.86);}
function seamlessBand(s:Slide,c:string,y=1178,h=45){
  // Same baseline and color on every slide: no external image or slicing required.
  rect(s,[-8,y,W+16,h],c);
}
function pages(factory:(i:number)=>Slide){return Array.from({length:5},(_,i)=>factory(i));}

function blueJournal(){
 const blue="#315F9B",cream="#FBF9F0",ink="#173B65",sky="#C3D6E5",soft="#D9E5EE";
 return pages(i=>{
  const bg=i===0||i===2||i===4?blue:cream,s=page(bg,ink,sky);
  if(i===1||i===3)shape(s,[-4,-4,1088,1358],"grid",cream,{stroke:"#CAD8DB",strokeWidth:2,radius:52});
  seamlessBand(s,sky,1192,30);
  if(i===0){
    shape(s,[-100,780,700,440],"scallop",cream,{},-8);
    frame(s,[623,412,395,620],sky,cream,10,7,16);
    tape(s,[740,382,180,62],"#EBD9AC",12);
    text(s,[72,150,930,260],"조금 더\n창의적으로",135,cream,serif);
    text(s,[85,820,435,220],"매일 만드는\n나만의 콘텐츠",65,ink,{...serif,fontWeight:700});
    spark(s,500,565,95,cream);spark(s,432,642,48,sky);
  }else if(i===1){
    shape(s,[78,180,680,790],"paper","#FFFFFF",{},-5);
    frame(s,[555,567,440,500],sky,cream,4,9,18);
    tape(s,[590,537,182,58],"#C9AD73",7);
    text(s,[120,240,565,210],"01.\n아이디어 모으기",100,ink,serif);
    text(s,[127,510,400,205],"떠오르는 아이디어를\n작은 메모에 모아요.\n나중에 꺼내 쓸 수 있게.",36,ink,small);
    for(let x=150;x<670;x+=55)circle(s,[x,193,14,14],blue);
    spark(s,835,234,95,blue);
  }else if(i===2){
    shape(s,[75,170,930,880],"scallop",cream);
    text(s,[130,255,815,250],"02.\n계획을 세우기",120,ink,{...serif,...center});
    for(let n=0;n<3;n++){shape(s,[160,570+n*135,760,91],"rectangle",soft,{radius:20});text(s,[185,589+n*135,700,66],["✓  주제 정하기","✓  핵심 메시지 정리","✓  게시 순서 정하기"][n],45,ink);}
    spark(s,899,970,91,sky);
  }else if(i===3){
    shape(s,[60,145,420,300],"checker",cream,{stroke:blue,radius:70},-4);
    frame(s,[75,425,455,630],sky,"#FFFFFF",0,-7,17);
    frame(s,[570,150,425,545],soft,"#FFFFFF",0,6,16);
    tape(s,[650,130,190,65],"#EAD8AD",8);
    shape(s,[506,770,505,300],"paper",blue,{},-3);
    text(s,[550,802,425,120],"03.\n나만의 방식으로",62,cream,serif);
    text(s,[552,945,420,86],"컬러와 사진으로 개성을 담아요.",31,cream,small);
  }else{
    shape(s,[94,190,890,865],"scallop",cream);
    text(s,[140,277,800,335],"나만의 콘텐츠를\n만드는 시간",137,ink,{...serif,...center});
    text(s,[170,705,740,150],"나만의 콘텐츠를 오늘부터\n차근차근 만들어 보세요.",46,ink,{...small,...center});
    shape(s,[322,930,436,90],"rectangle",blue,{radius:45});
    text(s,[350,948,380,57],"저장하고 시작하기",36,cream,center);
    spark(s,65,120,100,sky);spark(s,920,1070,85,cream);
  }
  top(s,"CREATIVE NOTES",bg===blue?cream:ink,i);bottom(s,i===4?"SAVE FOR LATER":"SWIPE TO CONTINUE",bg===blue?cream:ink);return s;
 });
}
function sageStory(){
 const sage="#6A8049",mint="#D6E4D8",paper="#F5F1E6",ink="#303429",gold="#B99B5D",light="#FAF8F1";
 return pages(i=>{
  const bg=[mint,paper,sage,paper,mint][i],s=page(bg,ink,gold);
  // A narrow album binding joins every page along the bottom.
  seamlessBand(s,sage,1150,70);rect(s,[-5,1173,1090,8],gold);
  if(i===0){
    shape(s,[545,105,515,1015],"grid",mint,{stroke:"#AFC6B1",strokeWidth:3,radius:30});
    frame(s,[560,305,440,610],"#9EAF95",light,0,8,18);tape(s,[695,273,185,64],gold,8);
    text(s,[70,180,473,345],"나의 이야기를\n시작하는 순간",151,ink,serif);
    text(s,[80,744,460,200],"당신의 이야기에는\n이미 시작할 이유가 있어요.",46,ink,small);
    text(s,[80,573,435,90],"작은 이야기의 시작",54,sage,script);
  }else if(i===1){
    rect(s,[65,151,952,372],"#282B23",-5);
    for(let j=0;j<3;j++)frame(s,[100+j*305,190,277,290],["#CDBDA6","#9AA890","#A8B8B3"][j],"#282B23",0,-5,8);
    text(s,[78,606,930,225],"진짜 순간에서\n시작해 보세요",110,ink,serif);
    text(s,[85,900,850,185],"특별해 보이려고 애쓰지 않아도 좋아요. 당신만이 경험한 순간이 가장 좋은 출발점이에요.",43,ink,small);
  }else if(i===2){
    shape(s,[92,166,900,856],"paper",light,{},-3);tape(s,[406,135,270,70],gold,-4);
    text(s,[152,255,773,230],"어떤 것이\n나를 닮았을까?",118,ink,{...serif,...center});
    text(s,[175,571,720,250],"01  당신의 관심사\n02  반복하는 일상\n03  오래 기억하고 싶은 순간",50,ink,{...small,lineHeight:1.55});
    text(s,[230,858,650,90],"좋아하는 것을 간직하기",52,sage,{...script,...center});
  }else if(i===3){
    frame(s,[90,163,464,633],"#C5BAA9",light,7,-7,18);
    frame(s,[548,355,435,580],"#BCCAB5",light,7,8,18);
    tape(s,[170,143,176,65],gold,-8);tape(s,[657,325,182,65],gold,12);
    shape(s,[140,820,780,255],"paper",sage,{},-2);
    text(s,[180,855,700,111],"작은 순간이\n큰 의미가 될 때",60,light,serif);
    text(s,[183,1001,680,52],"일상을 기록하고 이야기를 이어가요.",34,light,small);
  }else{
    shape(s,[125,160,830,923],"arch",sage);
    text(s,[175,350,730,290],"당신의 이야기는\n이곳에서 시작됩니다",127,light,{...serif,...center});
    text(s,[205,730,670,130],"작은 시작이 우리를\n조금 더 멀리 데려다줘요.",45,light,{...small,...center});
    spark(s,490,190,100,gold);text(s,[245,926,590,85],"오늘, 한 걸음",52,light,{...script,...center});
  }
  top(s,"THE STORY STUDIO",bg===sage?light:ink,i);bottom(s,i===4?"KEEP THIS CLOSE":"TURN THE PAGE",ink);return s;
 });
}
function boldBrand(){
 const cream="#FFF3E1",black="#171714",orange="#F46A19",warm="#D6B79A",white="#FFF9F3";
 return pages(i=>{
  const dark=i===1||i===3,s=page(dark?black:cream,dark?white:black,orange);
  const ink=dark?white:black;
  if(i===0){
    circle(s,[585,230,630,670],orange);
    frame(s,[623,350,408,665],warm,"#F8E1C0",200,0,0);
    text(s,[65,190,550,460],"더 좋은\n브랜드를\n만드는 법",160,black,sans);
    text(s,[73,685,510,140],"명확한 메시지부터",65,orange,sans);
    text(s,[75,1030,810,100],"전략과 크리에이티브가 만나는 지점",36,black,small);
  }else if(i===1){
    frame(s,[476,270,575,700],"#514637","#514637",0,0,0);
    shape(s,[790,1005,230,230],"circle",orange);
    text(s,[65,175,850,340],"생각하고\n디자인하고\n전달하기",132,white,sans);
    rect(s,[65,624,650,111],orange);
    text(s,[84,641,612,90],"메시지가 먼저입니다.",52,black,sans);
    text(s,[70,825,390,255],"좋은 콘텐츠는\n예쁜 이미지보다\n한 가지 분명한\n생각에서 시작돼요.",43,white,small);
  }else if(i===2){
    text(s,[68,173,942,400],"메시지를\n더 선명하게",151,black,sans);
    circle(s,[695,800,320,320],orange);
    shape(s,[733,869,242,135],"arrow",black,{stroke:black,strokeWidth:13,tailDirection:"right",tailLength:75},-40);
    text(s,[75,780,565,210],"핵심 한 문장만 남겨보세요.\n복잡한 메시지는 기억되기 어렵습니다.",47,black,small);
    rect(s,[73,1070,480,12],orange);
  }else if(i===3){
    frame(s,[520,200,510,890],"#4C3B32","#4C3B32",0,0,0);
    text(s,[72,230,820,182],"아이디어를",139,white,sans);
    text(s,[72,430,820,190],"행동으로.",132,orange,sans);
    text(s,[76,780,425,250],"지금 당장 할 수 있는\n작은 행동 하나를\n제안하세요.",45,white,small);
    shape(s,[855,1080,140,125],"arrow",orange,{stroke:orange,strokeWidth:10,tailLength:42,tailDirection:"right"});
  }else{
    shape(s,[55,156,970,995],"rectangle",orange,{radius:16});
    text(s,[105,258,870,375],"생각을\n현실로 만드는\n첫 걸음",150,black,{...sans,...center});
    text(s,[150,780,780,130],"당신의 아이디어를 세상에 보여주세요.",47,black,{...small,...center});
    rect(s,[324,970,432,90],black);
    text(s,[348,982,384,60],"오늘부터 시작",39,white,{...caps,...center});
  }
  top(s,"BRAND / STUDIO",ink,i);bottom(s,i===4?"YOUR NEXT MOVE":"STRATEGY INTO ACTION",ink);return s;
 });
}
function nightScrap(){
 const charcoal="#302E29",cream="#F8EDE0",pink="#DBA9AE",honey="#D6AD66",sage="#9BADA0";
 return pages(i=>{
  const s=page(charcoal,cream,pink);
  // Photographic compositions still work as native layouts when no photos are supplied.
  // Frames have neutral, intentionally styled fills and accept photos locally.
  if(i===0){
    frame(s,[0,0,1080,1350],"#56584B","#56584B",0,0,0);
    rect(s,[0,0,1080,1350],"#211E1B").opacity=.39;
    frame(s,[67,745,382,420],"#A98B73",cream,24,-9,12);
    frame(s,[700,865,326,320],"#A6A99B",cream,20,10,12);
    text(s,[72,193,936,430],"기억하고 싶은\n작은 순간들",115,cream,{fontFamily:"sans",fontWeight:750,lineHeight:1.04,...center});
    text(s,[180,655,725,78],"나만의 기록을 만드는 방법",42,cream,{...script,...center});
    spark(s,80,130,91,honey);spark(s,896,666,100,cream);
  }else if(i===1){
    frame(s,[75,175,440,537],"#A3A79A",cream,16,-7,14);
    frame(s,[560,575,440,550],"#B79C83",cream,16,8,14);
    tape(s,[185,140,190,62],pink,-7);tape(s,[700,537,186,60],honey,6);
    text(s,[535,207,445,275],"01.\n순간을\n기록하기",89,cream,{fontFamily:"sans",fontWeight:750});
    text(s,[80,846,441,235],"일상의 작은 장면을\n사진 한 장으로\n남겨보세요.",48,cream,small);
    spark(s,489,716,92,cream);
  }else if(i===2){
    shape(s,[105,204,870,940],"paper",cream,{},-3);
    text(s,[169,286,730,180],"나에게 남긴 메모",106,charcoal,{...script,...center});
    text(s,[155,550,770,220],"바쁜 하루에도\n나를 위한 시간을\n남겨 두기.",76,charcoal,{...sans,...center});
    shape(s,[310,891,460,98],"rectangle",pink,{radius:40});
    text(s,[330,913,420,60],"작은 다짐",40,charcoal,{...center,fontFamily:"gowun-dodum",fontWeight:400});
    spark(s,869,141,130,honey);spark(s,60,1067,90,pink);
  }else if(i===3){
    frame(s,[73,130,914,610],"#716F65",cream,20,-3,12);
    tape(s,[430,99,220,62],honey,4);
    text(s,[84,796,920,210],"03. 소중한\n기억 만들기",100,cream,{fontFamily:"sans",fontWeight:750,lineHeight:1.02});
    text(s,[90,1057,860,106],"사진과 짧은 한 줄이면 충분해요.",41,cream,small);
    spark(s,826,798,114,pink);spark(s,899,929,55,cream);
  }else{
    frame(s,[110,260,860,840],"#746C60",cream,330,0,12);
    rect(s,[70,605,940,422],charcoal).opacity=.88;
    text(s,[120,643,840,210],"좋은 순간들을\n오래 간직하기",115,cream,{fontFamily:"sans",fontWeight:750,...center});
    text(s,[180,893,720,88],"기억하고 싶은 순간을 저장해요.",40,cream,{...small,...center});
    spark(s,480,160,120,honey);spark(s,896,1050,90,pink);
  }
  top(s,"THE DAILY ARCHIVE",cream,i);bottom(s,i===4?"KEEP IT CLOSE":"A LITTLE DIARY",cream);return s;
 });
}
function orangeEditorial(){
 const orange="#E96721",cream="#FFF2DB",dark="#973C16",ink="#352418",peach="#F4B78D";
 return pages(i=>{
  const hot=i===0||i===2||i===4,s=page(hot?orange:cream,hot?cream:orange,cream);
  const c=hot?cream:orange;
  if(i===0){
    shape(s,[140,165,800,960],"arch",cream);
    text(s,[185,270,710,280],"용기 있게\n시작하기",168,orange,{...display,...center});
    frame(s,[341,610,398,420],peach,orange,195,-6,12);
    spark(s,150,740,100,orange);spark(s,820,580,95,orange);
    text(s,[190,1070,700,70],"작은 용기에서 시작되는 변화",38,dark,{...small,...center});
  }else if(i===1){
    text(s,[66,180,948,350],"좋은 일에는\n시간이 필요해",137,orange,display);
    rect(s,[73,640,934,8],orange);
    frame(s,[72,704,465,460],peach,cream,0,-3,12);
    text(s,[587,734,418,310],"완벽한 때를 기다리기보다\n오늘 할 수 있는 일을 시작해요.",48,ink,{...small,fontWeight:650});
    text(s,[588,1062,400,80],"일단 시작해 보기",54,orange,script);
  }else if(i===2){
    shape(s,[94,192,892,875],"scallop",cream);
    text(s,[140,248,800,160],"가장 중요한 건",80,orange,{...display,...center});
    text(s,[144,470,792,290],"매일\n꾸준하게",143,orange,{...display,...center});
    text(s,[180,860,720,100],"꾸준함이 나를 조금씩 바꿔요.",43,dark,{...small,...center});
    spark(s,486,1070,104,cream);
  }else if(i===3){
    text(s,[60,160,958,175],"당신의",122,orange,display);
    text(s,[60,303,958,170],"다음 페이지",147,orange,display);
    frame(s,[320,500,682,645],peach,orange,8,4,10);
    shape(s,[60,700,390,360],"scallop",orange,{},-7);
    text(s,[105,786,305,184],"조금 더\n용기 있게",83,cream,{...display,...center});
  }else{
    shape(s,[90,145,900,1015],"scallop",cream);
    shape(s,[110,165,860,975],"rectangle",orange,{stroke:orange,strokeWidth:2});
    text(s,[154,258,772,444],"바로 지금\n시작할 때",151,cream,{...display,...center});
    text(s,[172,782,736,124],"새로운 시작에 필요한 건\n단 하나의 작은 결심.",47,cream,{...small,...center});
    text(s,[226,980,628,95],"나를 믿고, 한 걸음",65,cream,{...script,...center});
  }
  top(s,"GOOD THINGS CLUB",c,i);bottom(s,i===4?"SAVE & START":"A LITTLE COURAGE",c);return s;
 });
}
function holidayLuxe(){
 const wine="#701E29",red="#A52D37",green="#263F36",gold="#E6C28F",cream="#FBF0DE",muted="#C2A584";
 return pages(i=>{
  const bg=i===1||i===3?cream:wine,s=page(bg,bg===wine?cream:wine,gold);
  shape(s,[-5,97,1090,155],"plaid",green,{stroke:wine,textColor:gold,strokeWidth:21,radius:68});
  seamlessBand(s,green,1170,60);rect(s,[-8,1192,W+16,5],gold);
  if(i===0){
    shape(s,[95,288,890,780],"scallop",cream);
    text(s,[150,365,780,155],"겨울의 온기",102,wine,{...script,...center});
    text(s,[140,540,800,250],"소소한\n행복의 기록",147,wine,{...serif,...center});
    text(s,[200,871,680,107],"소중한 순간을 위한 겨울의 기록",43,wine,{...small,...center});
    spark(s,478,278,124,gold);spark(s,70,1040,95,gold);spark(s,930,1000,80,gold);
  }else if(i===1){
    shape(s,[72,305,481,775],"paper","#FFFFFF",{},-4);
    frame(s,[585,390,425,580],muted,wine,0,7,13);
    tape(s,[677,359,180,62],gold,9);
    text(s,[112,370,407,122],"01 /",91,wine,serif);
    text(s,[112,530,408,200],"천천히\n나를 돌보기",74,wine,serif);
    text(s,[113,796,403,210],"조금 여유로운 아침,\n좋아하는 향과 따뜻한 차.\n나만의 작은 휴식.",36,wine,small);
    spark(s,890,1020,83,red);
  }else if(i===2){
    frame(s,[90,327,442,600],"#BF9276",cream,4,-6,16);
    frame(s,[569,465,440,590],"#BBA48A",cream,4,7,16);
    tape(s,[185,300,210,63],gold,-8);tape(s,[670,437,183,60],gold,6);
    shape(s,[240,265,600,138],"paper",cream,{},0);
    text(s,[275,286,530,100],"02. 작은 일상의 의식",68,wine,{...script,...center});
    text(s,[95,1000,440,105],"하루에 작은 설렘을 더하기.",40,cream,small);
    spark(s,870,285,100,gold);
  }else if(i===3){
    shape(s,[92,290,894,803],"rectangle",wine,{stroke:gold,strokeWidth:7,radius:12});
    text(s,[140,370,800,140],"03. 마음을 전하는 일",73,gold,{...script,...center});
    for(let j=0;j<3;j++){
      rect(s,[152,598+j*145,775,112],cream);
      text(s,[180,615+j*145,710,75],["작은 관심","정성스러운 마음","함께하는 시간"][j],51,wine,{...serif,...center});
    }
  }else{
    shape(s,[90,284,900,813],"arch",cream,{stroke:gold,strokeWidth:6});
    spark(s,478,321,124,gold);
    text(s,[130,488,820,270],"따뜻한 마음을\n당신에게",143,wine,{...serif,...center});
    text(s,[190,850,700,160],"당신의 겨울이\n따뜻한 순간으로 가득하길.",48,wine,{...small,...center});
    spark(s,64,1038,94,gold);spark(s,924,1048,85,gold);
  }
  top(s,"THE WINTER EDIT",bg===wine?cream:wine,i);bottom(s,i===4?"WITH LOVE":"A LITTLE WINTER MAGIC",bg===wine?cream:wine);return s;
 });
}
const factories:Record<PresetId,()=>Slide[]>={
 "blue-journal":blueJournal,"sage-story":sageStory,"bold-brand":boldBrand,
 "night-scrapbook":nightScrap,"orange-editorial":orangeEditorial,"holiday-luxe":holidayLuxe,
};
export function makePresetDraft(id:PresetId,height:Draft["height"]=1350):Draft{
 const info=builtInPresets.find(p=>p.id===id);
 if(!info)throw Error("알 수 없는 프리셋입니다.");
 const draft=newDraft(info.name);
 const scale=height/H;
 const slides=factories[id]().map(s=>height===H?s:{...s,floating:s.floating.map(l=>({
   ...l,y:Math.round(l.y*scale),height:Math.round(l.height*scale),
 }))});
 return {...draft,height,slides};
}
