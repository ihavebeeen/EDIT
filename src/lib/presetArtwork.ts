import { uid, defaultCrop, type Slide, type ShapeLayer, type ImageLayer, type ShapeProps, type VectorArtwork, type Point } from "../types/schema";
import { shapeDefaults } from "./shapeGeometry";
import { presetPhotoId, presetSceneId, presetCutoutId, type PhotoPresetId, type CutoutName } from "./presetPhotography";

type Box=[number,number,number,number];
type P=[number,number];
const W=1080,H=1350;
const FULL="M0 0H1000V1000H0Z", OVAL="M500 0A500 500 0 1 1 500 1000A500 500 0 1 1 500 0Z";
const white="#FFF9EF",paper="#F1E8D7",royal="#214F91",blueInk="#1A3D70",cream="#FBEDD9",sage="#8D9A7B",olive="#4C6041",wine="#741E28",gold="#C6A268",orange="#E9500B",dark="#151311";
const g=(name:string,[x,y,w,h]:Box,rotation=0)=>({id:uid(),name,x:x*W/100,y:y*H/100,width:w*W/100,height:h*H/100,rotation,opacity:1});
const poly=(pts:P[])=>"M"+pts.map(([x,y])=>[Math.round(x*1000)/100,Math.round(y*1000)/100].join(" ")).join("L")+"Z";
const all=(s:Slide,c:string)=>{s.style.background=c};
function art(s:Slide,name:string,b:Box,fill:string,path=FULL,opts:Partial<VectorArtwork>={},stroke=fill,strokeWidth=0,secondary=fill,rotation=0,opacity=1){
  const l:ShapeLayer={...g(name,b,rotation),opacity,kind:"shape",shape:{...shapeDefaults("rectangle"),text:"",fill,stroke,strokeWidth,textColor:secondary,radius:0,artwork:{path,...opts}}};
  s.floating.push(l);return l;
}
const texture=(name:"paper"|"print"|"fabric"="paper",strength=.45):Partial<VectorArtwork>=>({texture:name,textureStrength:strength});
function ground(s:Slide,fill:string,secondary=fill,kind:"paper"|"print"|"fabric"="paper"){
  all(s,fill);art(s,"바탕 · 표면 질감",[0,0,100,100],fill,FULL,{...texture(kind,.52),...(fill!==secondary?{gradient:"diagonal" as const}:{})},fill,0,secondary);
}
function pattern(s:Slide,name:string,b:Box,fill:string,line:string,mode:VectorArtwork["pattern"],size:number,extra:Partial<VectorArtwork>={},secondary=line){
  art(s,name,b,fill,FULL,{pattern:mode,patternSize:size,...texture(mode==="plaid"||mode==="checker"?"fabric":"paper",.34),...extra},line,mode==="plaid"?2:1.8,secondary);
}
const tear=(seed=0)=>{
  const e=(ax:number,ay:number,bx:number,by:number,n:number,k:number)=>Array.from({length:n},(_,i)=>{
    const t=i/n,dx=bx-ax,dy=by-ay,len=Math.hypot(dx,dy),j=i===0?0:(3+((i*19+k*17+seed*11)%23))*(i%3===0?.48:1);
    return [ax+dx*t-dy/len*j,ay+dy*t+dx/len*j].map(v=>Math.round(v)).join(" ");
  });
  return "M"+[...e(12,12,988,12,40,1),...e(988,12,988,988,36,2),...e(988,988,12,988,41,3),...e(12,988,12,12,34,4)].join("L")+"Z";
};
function sheet(s:Slide,name:string,b:Box,fill=paper,rot=0,seed=1,path?:string){
  return art(s,name,b,fill,path??tear(seed),{...texture("paper",.62),shadow:12},fill,0,fill,rot);
}
function line(s:Slide,name:string,b:Box,color:string,path:string,sw=5,rotation=0){
  return art(s,name,b,color,path,{paint:"stroke"},color,sw,color,rotation);
}
function ellipse(s:Slide,name:string,b:Box,fill:string,gradient?:string,shadow=0){
  return art(s,name,b,fill,OVAL,{...(gradient?{gradient:"radial" as const}:{}),...(shadow?{shadow}:{})},fill,0,gradient??fill);
}
function sparkle(s:Slide,x:number,y:number,w:number,h:number,c=white){
  art(s,"손그림 별",[x,y,w,h],c,"M500 0Q545 360 1000 500Q545 560 500 1000Q450 560 0 500Q450 450 500 0Z",{},c,0);
}
function star(s:Slide,x:number,y:number,w:number,h:number,c=white){
  line(s,"별 낙서",[x,y,w,h],c,"M500 12L605 365 977 377 689 592 787 952 500 730 212 952 310 592 23 377 396 365Z",4);
}
function bow(s:Slide,b:Box,c=white){
  line(s,"리본 손그림",b,c,"M508 421C360 72 54 10 45 246C38 424 297 479 508 421C703 93 968 57 959 291C950 460 724 503 508 421C459 570 312 714 264 988M508 421C626 591 740 742 787 941",7);
}
function tape(s:Slide,b:Box,fill="#DAC7A2",rot=-9){
  art(s,"마스킹 테이프",b,fill,"M0 70L970 0 950 110 990 190 961 260 994 370 963 490 998 600 970 735 1000 850 980 1000 0 952 32 843 4 734 28 610 3 490 28 370 0 258 30 150Z",{...texture("paper",.48),shadow:3},fill,0,fill,rot,.84);
}
function clip(s:Slide,b:Box,rot=-12,c="#B7B5AD"){
  line(s,"금속 페이퍼클립",b,"#55554F","M656 870C777 870 845 740 845 610V211C845 65 751 18 632 18H324C204 18 135 117 135 238V780C135 910 216 978 339 978C460 978 540 896 540 772V258C540 184 499 150 426 150C356 150 313 204 313 278V720",10,rot);
  line(s,"페이퍼클립 반사광",b,c,"M656 870C777 870 845 740 845 610V211C845 65 751 18 632 18H324C204 18 135 117 135 238V780C135 910 216 978 339 978C460 978 540 896 540 772V258C540 184 499 150 426 150C356 150 313 204 313 278V720",5,rot);
}
function photo(s:Slide,id:PhotoPresetId,i:number,name:string,src:Box,dest:Box=src,rotation=0,mask?:Point[],scene=false){
  const l:ImageLayer={...g(name,dest,rotation),kind:"image",assetId:scene?presetSceneId(i):presetPhotoId(id,i),crop:{...defaultCrop,fit:"fill"},
    sourceRegion:{x:src[0]/100,y:src[1]/100,width:src[2]/100,height:src[3]/100},
    ...(mask?{mask:{points:mask}}:{}),
    frame:{background:"#171412",borderColor:"#171412",borderWidth:0,radius:0}};
  s.floating.push(l);return l;
}
/** Genuine alpha-based cutouts: editable photographs with no cropped source-art residue. */
function alphaPhoto(s:Slide,key:CutoutName,name:string,b:Box,outline=0,rotation=0){
  const l:ImageLayer={...g(name,b,rotation),kind:"image",assetId:presetCutoutId(key),
    crop:{...defaultCrop,fit:"fill"},lockAspect:true,
    frame:{background:"#FFFFFF",borderColor:"#FFFEFA",borderWidth:outline,radius:0,cutout:true}};
  s.floating.push(l);return l;
}
function cut(s:Slide,id:PhotoPresetId,i:number,name:string,points:P[],outline=0,outlineColor=white,shadow=5){
  const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]),x=Math.min(...xs),y=Math.min(...ys),w=Math.max(...xs)-x,h=Math.max(...ys)-y;
  const b:Box=[x,y,w,h];
  const mask=points.map(([xx,yy])=>({x:(xx-x)/w,y:(yy-y)/h}));
  if(outline>0)art(s,name+" · SVG 테두리",b,outlineColor,poly(mask.map(p=>[p.x*100,p.y*100])),{shadow},outlineColor,Math.min(40,outline*2));
  return photo(s,id,i,name,b,b,0,mask);
}
function photoFrame(s:Slide,id:PhotoPresetId,i:number,name:string,points:P[],color=white,outline=25){
  return cut(s,id,i,name,points,outline,color,12);
}
function rings(s:Slide,b:Box,side:"left"|"top",count=12,color="#66534A"){
  for(let j=0;j<count;j++){
    const x=side==="left"?b[0]:b[0]+(j/count)*b[2],y=side==="left"?b[1]+(j/count)*b[3]:b[1];
    ellipse(s,"제본 구멍",[x+1.2,y+1,2.6,1.7],"#342B28");
    line(s,"스프링 제본 고리",[x,y,side==="left"?5.5:3,side==="left"?2.6:5],color,"M900 555C940 70 100 20 60 470S730 970 850 590",4);
  }
}
function postage(){
  let d="M0 44";const n=10,z=12;
  for(let i=0;i<n;i++){const a=i*1000/n,b=(i+1)*1000/n;d+=`H${a+z}Q${a+50} 100 ${b-z} 44H${b}`;}
  for(let i=0;i<n;i++){const a=44+i*912/n,b=44+(i+1)*912/n;d+=`V${a+z}Q934 ${(a+b)/2} 1000 ${b-z}V${b}`;}
  for(let i=0;i<n;i++){const a=1000-i*1000/n,b=1000-(i+1)*1000/n;d+=`H${a-z}Q${a-50} 900 ${b+z} 956H${b}`;}
  for(let i=0;i<n;i++){const a=956-i*912/n,b=956-(i+1)*912/n;d+=`V${a-z}Q66 ${(a+b)/2} 0 ${b+z}V${b}`;}
  return d+"Z";
}
const arch="M0 1000V390C0 150 225 0 500 0S1000 150 1000 390V1000Z";
const luxeArch="M3 1000V338Q3 262 80 249Q81 157 185 144Q196 54 340 68Q389 4 500 4Q611 4 660 68Q804 54 815 144Q919 157 920 249Q997 262 997 338V1000Z";
const scallopFrame=()=>{
  let d="M0 60";for(let i=0;i<5;i++)d+=`Q${i*200+100} -60 ${(i+1)*200} 60`;
  for(let i=0;i<6;i++)d+=`Q1120 ${60+(i+.5)*880/6} 1000 ${60+(i+1)*880/6}`;
  for(let i=0;i<5;i++)d+=`Q${900-i*200} 1060 ${800-i*200} 940`;
  for(let i=0;i<6;i++)d+=`Q-120 ${940-(i+.5)*880/6} 0 ${940-(i+1)*880/6}`;
  return d+"Z";
};
function blueArt(s:Slide,i:number){
  const id="blue-journal";
  if(i===0){
    ground(s,"#275B9C","#17396B","print");
    alphaPhoto(s,"blue-cloud","구름 누끼 사진",[-9,62,90,40]);
    sheet(s,"찢은 노트 모서리",[-7,-7,48,23],paper,-15,2,poly([[0,0],[100,0],[99,31],[84,36],[73,48],[55,60],[33,74],[20,92],[0,100]]));
    for(let j=0;j<5;j++)ellipse(s,"노트 펀칭",[1+j*7,10-j*2.1,2.6,2.1],"#275B9C");
    star(s,88,4,7,6);sparkle(s,94,11,2,2);
    line(s,"별 꼬리",[72,8,18,7],white,"M0 980Q460 260 1000 40",4);
    alphaPhoto(s,"blue-person","노트북을 든 인물 · 투명 누끼",[35,40,65,65],5);
  }else if(i===1){
    ground(s,paper);pattern(s,"파란 체크 노트",[0,0,100,100],paper,"#8FA6C7","grid",48);
    photo(s,id,i,"하늘 사진 모서리",[77,0,23,18],[65,0,35,18],0,[{x:0,y:0},{x:1,y:0},{x:1,y:1},{x:.6,y:.62},{x:.35,y:.35}]);
    for(let j=0;j<4;j++)ellipse(s,"노트 펀칭",[38+j*7,0+j*.9,3,2.6],royal);
    art(s,"비스듬한 블루 직물",[25,31,78,73],"#CAD3E2",poly([[100,0],[100,100],[0,100],[0,67]]),
      {pattern:"stripe",patternSize:86,...texture("fabric",.55)},"#41689E",2,royal);
    alphaPhoto(s,"blue-notebook","노트와 펜 · 투명 누끼",[32,61,77,48]);
    alphaPhoto(s,"blue-coffee","아이스 커피 · 투명 누끼",[63,42,38,28]);
    alphaPhoto(s,"blue-phone","스마트폰 · 투명 누끼",[75,64,29,30]);
  }else if(i===2){
    ground(s,royal,"#15376C","print");
    photo(s,id,i,"하늘 조각",[69,0,31,22],[69,0,31,22],0,[{x:0,y:0},{x:1,y:0},{x:1,y:1},{x:.5,y:.62},{x:.15,y:.32}]);
    sheet(s,"하단 노트",[0,79,62,30],"#D9CDB1",12,7);
    rings(s,[1,83,0,30],"left",7,"#AA8458");
    art(s,"우표 모양 종이",[8,6,86,82],paper,postage(),{...texture("paper",.68),shadow:12});
    clip(s,[12,7,8,14],-18);
    cut(s,id,i,"작은 꽃 사진",[[67,100],[72,85],[76,74],[81,68],[86,68],[90,60],[94,67],[97,65],[100,70],[100,100]],0);
  }else if(i===3){
    ground(s,paper);pattern(s,"체크 노트",[0,0,100,100],paper,"#9BB1CE","grid",48);
    art(s,"찢은 블루 페이퍼",[62,0,38,47],royal,poly([[0,0],[100,0],[100,100],[72,96],[60,77],[37,65],[21,40]]),texture("paper",.5));
    photoFrame(s,id,i,"인물 폴라로이드",[[70,5],[96,9],[92,32],[64,28]]);
    clip(s,[88,1,6,10],20);
    photoFrame(s,id,i,"일상 폴라로이드",[[57,37],[77,33],[85,54],[62,58]],white,19);
    cut(s,id,i,"파란 수국 사진",[[0,77],[5,69],[14,68],[21,67],[28,71],[31,82],[23,91],[27,100],[0,100]],0);
    cut(s,id,i,"노트북 인물 사진",[[39,100],[50,86],[61,78],[67,65],[68,58],[75,51],[83,48],[90,49],[96,51],[100,57],[100,100]],10);
    star(s,48,63,6,5,royal);sparkle(s,42,69,3,3,royal);
  }else if(i===4){
    ground(s,royal,"#15376C","print");
    sheet(s,"오른쪽 찢은 아이보리 종이",[45,-4,61,104],paper,0,8,poly([[75,0],[100,0],[100,100],[0,100],[4,88],[0,75],[8,62],[2,56],[10,44],[12,31],[25,21],[39,15],[52,8]]));
    pattern(s,"하단 블루 스트라이프",[0,87,100,13],"#BBCBDD","#5379A7","stripe",95,{},blueInk);
    photoFrame(s,id,i,"하늘 사진",[[34,74],[57,71],[61,88],[38,92]],white,20);
    cut(s,id,i,"노트북 사진",[[37,94],[55,84],[70,76],[76,67],[100,64],[100,100],[43,100]],0);
    star(s,64,4,6,5);sparkle(s,59,10,3,3);
  }else{
    ground(s,royal);
    pattern(s,"체크 패브릭",[0,0,100,100],"#F5EEE6","#3E6598","checker",125);
    photoFrame(s,id,i,"구름 사진",[[6,10],[52,7],[54,24],[10,28]],white,15);
    sheet(s,"찢은 메모지",[5,18,92,63],paper,-2,5);
    photoFrame(s,id,i,"바다 폴라로이드",[[70,8],[94,12],[88,29],[64,25]],white,22);
    tape(s,[69,5,18,4],"#D4C8A6",9);
    photoFrame(s,id,i,"바닷가 사진",[[47,76],[97,65],[99,94],[46,97]],white,15);
    cut(s,id,i,"꽃 사진",[[0,100],[1,84],[7,77],[11,66],[17,65],[18,73],[25,72],[32,77],[25,87],[22,100]],0);
  }
}
function sageArt(s:Slide,i:number){
  const id="sage-story";
  if(i===0){
    ground(s,"#AABAA4");pattern(s,"민트 세로 줄무늬",[0,0,100,100],"#A6B9AA","#F0EDE1","stripe",36);
    sheet(s,"찢은 빈티지 종이",[-8,-4,78,105],paper,0,9,poly([[0,0],[93,0],[99,7],[92,20],[97,32],[88,48],[90,61],[82,77],[90,91],[64,100],[0,100]]));
    cut(s,id,i,"빈티지 모니터와 데스크 소품",[[18,100],[24,91],[25,86],[29,85],[28,79],[35,78],[43,82],[46,71],[55,69],[56,61],[59,57],[66,57],[68,52],[69,47],[75,41],[82,40],[89,41],[100,50],[100,100]],0);
  }else if(i===1){
    ground(s,paper,"#E7D5BE");
    art(s,"아날로그 필름 스트립",[28,0,72,100],"#28251F",poly([[97,0],[100,3],[100,63],[58,100],[0,100]]),{shadow:10});
    const strip=[[[82,29],[100,34],[100,53],[75,49]],[[71,52],[95,56],[85,77],[61,72]],[[56,75],[82,81],[70,100],[44,100]]] as P[][];
    strip.forEach((p,j)=>cut(s,id,i,"필름 사진 "+(j+1),p,0));
    for(let j=0;j<13;j++){
      const y=7+j*7;art(s,"필름 퍼포레이션",[96-j*5.45,y,2.9,1.8],"#F5E8D5",FULL,{},paper,0,paper,31);
      if(j>4&&j<12)art(s,"필름 퍼포레이션 반대편",[113-j*4.2,y+3,2.7,1.7],"#F5E8D5",FULL,{},paper,0,paper,31);
    }
  }else if(i===2){
    ground(s,"#76836A","#4D5F45");
    sheet(s,"중앙 찢은 메모지",[6,19,90,58],paper,-1,4);
    tape(s,[37,17,21,5],"#CBBEA3",-7);
    photoFrame(s,id,i,"나뭇잎 폴라로이드",[[61,0],[98,2],[95,26],[57,23]],white,25);
    photoFrame(s,id,i,"수국 폴라로이드",[[3,76],[28,72],[36,95],[0,100]],white,24);
    line(s,"하트 낙서",[5,2,23,19],"#D9D0BC","M300 845C53 445 2 139 165 123S430 270 448 500C400 115 670 -20 694 207S490 712 300 845Q660 400 1000 718",5);
    line(s,"꼬리 낙서",[53,82,44,15],"#D9D0BC","M0 880C700 30 1100 40 870 498Q510 970 330 750",4);
  }else if(i===3){
    ground(s,paper);
    sheet(s,"하단 세이지 찢은 종이",[-2,82,104,20],"#75846B",-3,4);
    photoFrame(s,id,i,"책장 사진",[[66,34],[97,38],[100,79],[64,75]],white,19);
    photoFrame(s,id,i,"데스크 사진",[[4,49],[70,47],[73,88],[3,95]],white,24);
    line(s,"사진 강조 낙서",[86,20,10,12],olive,"M20 980L300 430M460 460L630 30M780 610L980 350",6);
  }else if(i===4){
    ground(s,"#788B71","#687F62");
    photo(s,id,i,"하늘과 들판 사진",[23,0,77,100],[23,0,77,100],0,[{x:1,y:0},{x:1,y:1},{x:0,y:1},{x:0,y:.58},{x:.19,y:.42},{x:.49,y:.22},{x:.8,y:.08}]);
    art(s,"찢은 종이 경계",[21,-2,79,65],paper,poly([[0,96],[9,89],[25,82],[38,63],[54,49],[67,27],[86,8],[98,0],[100,0],[89,12],[71,31],[58,53],[42,67],[28,86],[12,95],[0,100]]),texture("paper",.5));
    cut(s,id,i,"앉아 있는 인물 사진",[[31,100],[36,88],[44,78],[47,70],[54,65],[57,57],[61,49],[66,41],[71,39],[78,41],[84,43],[89,50],[90,56],[100,64],[100,100]],8);
  }else{
    ground(s,"#B0C3B1");pattern(s,"민트 줄무늬",[0,0,100,100],"#A9BCAC","#EFEDE3","stripe",36);
    art(s,"패브릭 핀보드",[51,5,49,87],"#BFA98B",FULL,{...texture("fabric",.72),shadow:12});
    photoFrame(s,id,i,"나뭇잎 사진",[[61,12],[100,8],[100,34],[62,38]],white,22);
    clip(s,[83,3,8,12],0,"#B89758");
    sheet(s,"작은 메모지",[48,27,31,36],paper,-5,3);
    ellipse(s,"황동 압정",[51,28,3,2],"#A77943","#6B4B24",3);
    photoFrame(s,id,i,"바다 사진",[[81,44],[98,48],[95,77],[77,72]],white,19);
    cut(s,id,i,"드라이플라워 사진",[[53,77],[56,72],[59,75],[61,57],[65,48],[68,47],[68,56],[71,50],[75,55],[79,55],[77,62],[71,65],[66,80],[62,89]],0);
    tape(s,[54,77,23,7],"#D8C8A4",-9);
    sheet(s,"올리브 스와치",[70,71,31,17],"#717B50",-10,7);
  }
}
function brandArt(s:Slide,i:number){
  const id="bold-brand";
  if(i===0){
    ground(s,"#F7EBDD","#EAD9C8","print");ellipse(s,"오렌지 원형 포인트",[48,78,73,58],"#FF5A00","#E54B00");
    cut(s,id,i,"에디슨 전구 사진",[[83,0],[86,0],[86,14],[91,16],[93,20],[93,32],[95,38],[98,49],[100,57],[100,72],[95,78],[89,80],[83,77],[76,69],[70,62],[67,52],[68,44],[75,32],[74,22],[75,16],[82,14]],0);
  }else if(i===1){
    all(s,dark);photo(s,id,i,"야간 오피스 사진",[0,0,100,100]);
    art(s,"왼쪽 어두운 그라데이션",[0,0,66,100],"#100E0E",FULL,{gradient:"diagonal"},dark,0,"#211B19",0,.32);
  }else if(i===2){
    ground(s,"#F7EBDD","#E9D6C1","print");
    art(s,"말풍선 그림자",[49,25,59,57],"#B34304","M80 70Q30 90 30 174V720Q30 850 170 850H248L185 997Q170 1000 205 1000L433 850H860Q997 850 997 714V160Q997 30 860 30Z",{gradient:"diagonal",shadow:34},"#A83A00",5,"#EC5A02");
    art(s,"입체 오렌지 말풍선",[47,22,59,57],"#FF7C10","M80 70Q30 90 30 174V720Q30 850 170 850H248L185 997Q170 1000 205 1000L433 850H860Q997 850 997 714V160Q997 30 860 30Z",{gradient:"diagonal"},"#F75902",5,"#D83C00");
    line(s,"유광 하이라이트",[54,27,43,10],"#FFD8AA","M0 850Q100 10 380 15L950 15",8);
    art(s,"하트 입체 도형",[64,34,26,24],"#FFF6E4","M500 970C390 850 45 585 45 295C45 20 345 -80 500 170C655 -80 955 20 955 295C955 585 610 850 500 970Z",{gradient:"diagonal",shadow:15},"#F4C9A0",2,"#D4A478");
  }else if(i===3){
    ground(s,"#141212","#090909","print");
    cut(s,id,i,"헤드폰 인물 사진",[[30,100],[38,90],[42,76],[49,66],[56,61],[52,55],[50,49],[54,42],[59,34],[62,29],[66,21],[70,14],[81,10],[89,8],[97,11],[100,15],[100,100]],0);
  }else if(i===4){
    ground(s,"#F6E8D6","#E6D6C1","print");ellipse(s,"오렌지 원형 포인트",[40,3,83,82],"#FF5900","#EB4600");
    cut(s,id,i,"선글라스 조각상 사진",[[28,100],[32,92],[40,86],[53,81],[59,74],[64,61],[61,55],[57,46],[57,37],[60,27],[66,19],[70,14],[78,12],[89,9],[100,13],[100,100]],0);
  }else{
    ground(s,"#12100F","#070707","print");
    art(s,"오렌지 사선",[60,0,40,83],"#FF6507",poly([[88,0],[100,0],[100,100],[0,100]]),{gradient:"diagonal"},orange,0,"#CB3600");
    cut(s,id,i,"노트북 사진",[[23,68],[54,65],[67,59],[55,44],[100,31],[100,100],[47,100]],0);
  }
}
function nightArt(s:Slide,i:number){
  const id="night-scrapbook";
  all(s,"#181A1B");photo(s,id,i,"무드 배경 사진",[0,0,100,100],[0,0,100,100],0,undefined,true);
  art(s,"어두운 사진 톤",[0,0,100,100],"#101014",FULL,{gradient:"vertical"},dark,0,"#2B2925",0,.20);
  if(i===0){
    cut(s,id,i,"커피잔 손 사진",[[0,100],[0,73],[6,67],[14,65],[23,68],[31,65],[38,64],[46,65],[51,71],[51,78],[46,83],[53,86],[50,94],[38,97],[24,100]],9);
    bow(s,[4,2,17,13]);sparkle(s,91,3,4,4);sparkle(s,87,10,3,3);sparkle(s,15,58,4,4);
  }else if(i===1){
    cut(s,id,i,"헤드폰 인물 스티커",[[46,100],[51,87],[56,78],[59,71],[55,68],[55,63],[61,59],[66,61],[69,53],[68,50],[72,47],[78,47],[84,47],[89,49],[95,45],[100,49],[100,100]],10);
    bow(s,[79,0,17,14]);sparkle(s,5,3,4,4);sparkle(s,10,1,3,3);sparkle(s,89,37,5,4);
  }else if(i===2){
    cut(s,id,i,"레트로 카메라 사진",[[49,100],[50,80],[51,72],[56,62],[64,61],[69,63],[72,61],[83,64],[90,65],[96,64],[100,67],[100,100]],10);
    cut(s,id,i,"앤틱 시계 사진",[[83,0],[100,0],[100,26],[94,26],[89,22],[85,15],[82,7]],3,"#E2D4B9");
    sparkle(s,90,35,5,5);sparkle(s,96,40,3,3);
  }else if(i===3){
    cut(s,id,i,"여행 여권과 티켓 사진",[[1,100],[1,72],[17,65],[21,57],[33,58],[41,60],[43,64],[39,77],[42,86],[39,100]],8);
    cut(s,id,i,"커피잔 사진",[[32,100],[33,84],[39,80],[49,78],[58,80],[65,85],[65,93],[57,100]],8);
    cut(s,id,i,"카메라 사진",[[61,100],[60,88],[64,82],[69,78],[76,78],[82,76],[91,80],[97,82],[100,87],[100,100]],8);
    bow(s,[81,2,16,13]);sparkle(s,16,7,4,4);
  }else if(i===4){
    cut(s,id,i,"크루아상과 접시 사진",[[21,100],[25,87],[29,80],[35,77],[43,73],[55,71],[65,75],[75,74],[80,78],[82,85],[76,91],[67,95],[51,98],[45,100]],9);
    sparkle(s,90,6,5,5);sparkle(s,85,2,3,3);sparkle(s,9,78,5,5);
  }else{
    cut(s,id,i,"책방 인물 사진",[[0,100],[0,66],[9,60],[20,60],[19,56],[20,49],[25,42],[31,37],[40,35],[49,36],[55,37],[62,41],[66,46],[65,53],[64,59],[66,66],[67,79],[73,86],[78,100]],9);
    cut(s,id,i,"빈티지 책 사진",[[68,100],[68,90],[74,86],[71,80],[76,75],[74,69],[80,66],[100,66],[100,100]],0);
    bow(s,[3,2,17,13]);sparkle(s,87,3,3,3);sparkle(s,94,5,5,5);
  }
}
function orangeArt(s:Slide,i:number){
  const id="orange-editorial";
  if(i===0){
    ground(s,"#F05C19","#D94908","print");
    [2,4,96,98].forEach((y,j)=>art(s,"크림 인쇄 띠 "+(j+1),[0,y,100,j%2===0?.8:1.3],cream));
    cut(s,id,i,"핑크 수트 패션 인물 사진",[[24,96],[30,87],[36,80],[41,68],[53,61],[52,56],[54,49],[55,42],[59,35],[64,32],[71,27],[79,27],[85,29],[90,32],[94,38],[100,41],[100,96]],0);
  }else if(i===1){
    ground(s,"#F9E6C6","#F3D4AE","paper");
    ellipse(s,"외부 오렌지 원",[2,10,96,81],"#E7540F");ellipse(s,"크림 원 링",[10,17,80,67],"#F7E7CB");ellipse(s,"안쪽 베이지 원",[16,22,68,57],"#DDA678","#C77F4D");
    cut(s,id,i,"레드 하이힐 사진",[[18,44],[24,37],[27,31],[31,29],[36,32],[43,43],[48,40],[46,35],[51,29],[56,29],[62,35],[69,47],[77,55],[83,61],[81,67],[70,70],[62,66],[56,68],[49,75],[40,73],[34,66],[28,62],[23,65],[21,61]],0);
  }else if(i===2){
    ground(s,"#F0611B","#DB4408","print");
    cut(s,id,i,"선글라스 패션 인물 사진",[[27,100],[34,87],[38,69],[34,64],[37,52],[42,45],[49,40],[53,35],[61,32],[70,31],[79,31],[90,36],[96,41],[100,47],[100,100]],0);
  }else if(i===3){
    ground(s,"#F7E5C6","#EBD0A1");
    art(s,"레트로 오렌지 아치 외곽",[2,1,96,95],orange,arch,{...texture("print",.68)});
    art(s,"안쪽 크림 아치",[10,10,80,87],"#FAE8C7",arch,texture("paper",.52));
    for(let j=0;j<5;j++)ellipse(s,"아래쪽 물결",[j*22-4,90,25,21],orange);
  }else if(i===4){
    ground(s,"#F7E6C8","#F2D6AE");
    for(let j=0;j<5;j++){
      art(s,"레트로 햇살 그래픽 "+(j+1),[45,-10,65,35],orange,"M1000 470Q400 0 40 100Q-80 190 10 380Q400 600 1000 470Z",texture("print",.28),orange,0,orange,-26+j*16);
    }
    cut(s,id,i,"오렌지 수트 패션 인물 사진",[[34,100],[46,85],[53,70],[52,60],[49,55],[47,46],[49,40],[54,35],[58,30],[66,29],[71,25],[78,26],[83,29],[92,28],[100,34],[100,100]],0);
  }else{
    ground(s,"#F4681D","#DC4507","print");
    art(s,"크림 스캘럽 테두리",[4,5,92,90],cream,scallopFrame(),{...texture("paper",.42)});
    art(s,"내부 오렌지 스캘럽",[8,9,84,82],orange,scallopFrame(),texture("print",.5));
  }
}
function holidayBow(s:Slide,b:Box,rot=0){
  art(s,"벨벳 리본",[b[0],b[1],b[2],b[3]],"#B13943","M497 415C320 85 80 7 35 206C8 420 243 526 497 415C710 51 967 60 971 229C975 426 744 501 497 415L290 990 180 866 405 451Q442 504 497 415L804 1000 891 847 590 421Z",{gradient:"diagonal",...texture("fabric",.42),shadow:8},"#6E1522",2,"#741620",rot);
}
function goldStar(s:Slide,x:number,y:number,w:number,h:number){art(s,"골드 장식 별",[x,y,w,h],"#E8C88B","M500 0L574 400 1000 500 574 598 500 1000 426 598 0 500 426 400Z",{gradient:"diagonal"},gold,1,"#976432");}
function holidayArt(s:Slide,i:number){
  const id="holiday-luxe";
  if(i===0){
    ground(s,"#761F2B","#3B0D16","fabric");
    pattern(s,"그린 타탄 체크",[0,0,21,100],"#1E392D","#7F2530","plaid",96,{},"#B79A6D");
    sheet(s,"찢은 크림 노트",[9,8,76,78],"#F1E3C8",0,7);
    cut(s,id,i,"상단 솔잎 사진",[[0,0],[53,0],[45,5],[35,8],[26,19],[19,18],[15,14],[9,17],[0,22]],0);
    photoFrame(s,id,i,"스킨케어 인물 폴라로이드",[[64,55],[95,58],[90,88],[59,86]],white,29);
    holidayBow(s,[61,0,37,44],-5);
    cut(s,id,i,"하단 베리와 솔잎",[[0,100],[0,91],[6,82],[13,80],[16,85],[22,82],[31,86],[26,90],[37,97],[40,100]],0);
    goldStar(s,94,49,4,4);goldStar(s,58,6,4,3);
  }else if(i===1){
    ground(s,wine,"#3B0D17","fabric");
    art(s,"스파이럴 크림 노트",[8,4,68,86],"#F0DEC3",FULL,{...texture("paper",.66),shadow:12});
    rings(s,[4.5,6,0,78],"left",21,"#AE956D");
    holidayBow(s,[67,0,33,30],-11);
    cut(s,id,i,"골드 오너먼트 사진",[[77,16],[85,14],[91,17],[95,23],[96,29],[91,34],[85,34],[79,29],[77,23]],0);
    photoFrame(s,id,i,"크림과 세럼 사진",[[59,59],[93,62],[88,93],[54,89]],paper,30);
    cut(s,id,i,"하단 골드 오너먼트",[[4,94],[5,87],[11,81],[15,80],[16,75],[20,75],[23,81],[32,85],[34,100],[3,100]],0);
  }else if(i===2){
    ground(s,"#631823","#3D0D13","fabric");
    // Keep the interior photography separate from the decorative stars and frame.
    photo(s,id,i,"홀리데이 인테리어 사진",[69,12,31,44],[59,0,41,72],0,[{x:.06,y:0},{x:1,y:0},{x:1,y:1},{x:0,y:1}]);
    art(s,"하단 버건디 벨벳",[0,65,100,35],"#781E28",poly([[0,0],[36,5],[100,17],[100,100],[0,100]]),{gradient:"diagonal",...texture("fabric",.45)},"#731A29",0,"#460E16");
    sheet(s,"인물 사진 뒤 찢은 종이",[47,57,53,42],paper,-5,6);
    photoFrame(s,id,i,"스킨케어 인물 사진",[[57,65],[89,63],[94,93],[59,95]],white,28);
    goldStar(s,61,5,6,6);goldStar(s,54,11,3,3);
    cut(s,id,i,"홀리데이 베리 사진",[[88,87],[93,83],[95,80],[100,82],[100,94],[95,95],[91,100],[89,100]],0);
  }else if(i===3){
    ground(s,wine,"#4F1017","fabric");
    sheet(s,"찢은 아이보리 메모지",[3,10,67,75],paper,0,6);
    cut(s,id,i,"소나무와 솔방울 사진",[[0,0],[69,0],[57,7],[46,10],[29,10],[20,15],[11,13],[0,19]],0);
    holidayBow(s,[50,0,40,29],-7);
    cut(s,id,i,"금빛 크리스마스 공",[[61,13],[67,10],[74,13],[77,20],[73,27],[67,28],[61,25],[59,18]],0);
    photoFrame(s,id,i,"클렌징 루틴 사진",[[67,29],[93,35],[87,56],[60,53]],white,23);
    photoFrame(s,id,i,"세럼 루틴 사진",[[59,61],[91,56],[99,88],[67,92]],white,25);
    cut(s,id,i,"솔잎과 오너먼트 사진",[[0,84],[12,77],[25,81],[30,86],[40,82],[45,87],[55,90],[55,100],[0,100]],0);
  }else if(i===4){
    ground(s,wine,"#4B1018","fabric");
    art(s,"골드 아치 프레임",[8,5,84,88],gold,luxeArch,{gradient:"diagonal",shadow:13},gold,0,"#785322");
    art(s,"얇은 아이보리 아치 라인",[9,6,82,86],"#F5E5C7",luxeArch,{},gold,2);
    art(s,"아치형 크림 종이",[10,7,80,84],"#F3DFC1",luxeArch,{...texture("paper",.58)},gold,2);
    goldStar(s,91,29,5,5);goldStar(s,16,5,5,5);goldStar(s,84,2,5,5);
    cut(s,id,i,"크리스마스 트리 사진",[[1,100],[0,86],[6,73],[11,68],[10,61],[13,57],[10,55],[15,46],[19,42],[20,50],[28,56],[25,62],[32,69],[27,75],[38,86],[34,100]],0);
    cut(s,id,i,"선물 상자 사진",[[22,100],[22,88],[29,85],[30,83],[38,83],[38,80],[47,80],[52,83],[52,92],[59,100]],0);
    cut(s,id,i,"오른쪽 선물 사진",[[77,100],[77,80],[87,77],[92,78],[100,81],[100,100]],0);
    holidayBow(s,[78,78,24,12]);
  }else{
    ground(s,"#21382D","#10261D","fabric");
    pattern(s,"빈티지 타탄 패브릭",[0,0,100,100],"#1C3A2E","#8A2830","plaid",120,{},"#C2A05E");
    sheet(s,"상단 클립 메모지",[37,10,62,32],paper,-2,9);
    sheet(s,"하단 줄노트",[44,39,51,28],"#EDE0C4",1,2);
    for(let j=0;j<6;j++)line(s,"노트 줄",[48,42+j*4,42,.5],"#C7B497","M0 500H1000",2);
    clip(s,[77,0,9,15],8,"#D6B16F");
    goldStar(s,4,6,20,18);
    cut(s,id,i,"향수와 크림 제품 사진",[[0,87],[0,49],[6,43],[11,43],[12,38],[15,34],[20,34],[22,39],[20,44],[24,50],[27,62],[31,56],[35,56],[35,49],[39,48],[40,56],[43,60],[43,70],[49,71],[51,81],[48,87]],0);
    cut(s,id,i,"하단 크리스마스 오너먼트",[[18,100],[20,89],[27,85],[33,85],[41,89],[46,96],[46,100]],0);
    holidayBow(s,[63,73,43,26],18);
  }
}

/** These are real editable native SVGs plus independent image windows.
 * All percentages describe the original artboard; no full composite image
 * serves as a backdrop. Existing version-2 asset IDs still resolve. */
export function addPresetArtwork(slide:Slide,id:PhotoPresetId,i:number){
  const painters:Record<PhotoPresetId,(s:Slide,i:number)=>void>={
    "blue-journal":blueArt,"sage-story":sageArt,"bold-brand":brandArt,
    "night-scrapbook":nightArt,"orange-editorial":orangeArt,"holiday-luxe":holidayArt
  };
  painters[id](slide,i);
}
