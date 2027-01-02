import assert from "node:assert/strict";
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";

mkdirSync("browser-qa",{recursive:true});
const browser=await chromium.launch({headless:true,args:["--no-sandbox"]});
const page=await browser.newPage({viewport:{width:1440,height:900}});
const right=page.locator(".right-panel"),left=page.locator(".left-panel"),dock=page.locator(".workspace-tool-dock"),frames=page.locator(".workspace-artboard");
const errors=[];page.on("pageerror",e=>errors.push(e.message));
const field=label=>right.getByLabel(label,{exact:true});
async function hex(label,v,expected,key="Enter"){
  const f=field(label+" HEX");
  await f.fill(v);await f.press(key);
  assert.equal(await f.inputValue(),expected);
  assert.equal(await field(label).locator("i").evaluate(e=>e.style.background),await f.evaluate((e)=>{const x=document.createElement("span");x.style.background=e.value;return x.style.background;}));
}
async function columns(name){
 const result=await right.evaluate(el=>{
  const screen=el.querySelector(".inspector-scroll");
  const fields=[...screen.querySelectorAll(".scrub-property-row>.number-scrub,.shape-direction-label>select,.alignment-row>.segmented,.inspector-property-row>.hex-color-field,.inspector-property-row>.auto-fit-status")].filter(e=>e.getBoundingClientRect().width);
  const rects=fields.map(e=>{const r=e.getBoundingClientRect();return {left:r.left,right:r.right,width:r.width,label:e.querySelector("input")?.getAttribute("aria-label")||e.getAttribute("aria-label")||e.parentElement.textContent.slice(0,20)}});
  const widths=rects.map(r=>r.width),starts=rects.map(r=>r.left),ends=rects.map(r=>r.right);
  return {rects,spread:Math.max(...widths)-Math.min(...widths),start:Math.max(...starts)-Math.min(...starts),end:Math.max(...ends)-Math.min(...ends),scroll:screen.scrollWidth,client:screen.clientWidth};
 });
 assert(result.rects.length>=2,name+" too few fields");
 assert(result.spread<1.5&&result.start<1.5&&result.end<1.5,JSON.stringify({name,result}));
 assert(result.scroll<=result.client+1,JSON.stringify({name,result}));
 console.log(name,result.rects.length,"fields aligned",result.rects[0].width);
}
async function shot(name){await page.screenshot({path:"browser-qa/hex-"+name+".png"});}
try {
 await page.goto("http://127.0.0.1:4173/",{waitUntil:"domcontentloaded"});
 await field("배경색 HEX").waitFor();await columns("slide");
 const bg=await field("배경색 HEX").inputValue();
 await hex("배경색","123456","#123456");
 assert.equal(await frames.first().locator(".slide-canvas").evaluate(e=>getComputedStyle(e).backgroundColor),"rgb(18, 52, 86)");
 await hex("배경색","not-hex","#123456");
 await hex("배경색","ABC","#AABBCC");
 await hex("배경색","009900","#AABBCC","Escape");
 await page.getByRole("button",{name:"실행 취소 (Ctrl+Z)",exact:true}).click();
 assert.equal(await field("배경색 HEX").inputValue(),"#123456");
 await page.getByRole("button",{name:"실행 취소 (Ctrl+Z)",exact:true}).click();
 assert.equal(await field("배경색 HEX").inputValue(),bg);
 await shot("01-slide");
 await dock.getByRole("button",{name:"자유 텍스트 추가",exact:true}).click();
 await field("빠른 글꼴").waitFor();
 // Presets first in typography, then uniform controls.
 const typography=right.locator(".inspector-section").filter({has:page.getByRole("heading",{name:"텍스트",exact:true})});
 assert.equal(await typography.locator(":scope > :nth-child(2)").getAttribute("class"),"type-preset-control");
 await typography.getByRole("button",{name:"본문",exact:true}).click();
 assert.equal(await field("글자 크기").inputValue(),"42");
 assert.equal(await field("빠른 글꼴").inputValue(),"noto-sans");
 await field("빠른 글꼴").selectOption("serif");
 await hex("빠른 글자색","#3A648C","#3A648C");
 const last=frames.first().locator(".free-text-content").last();
 assert.equal(await last.evaluate(e=>getComputedStyle(e).color),"rgb(58, 100, 140)");
 await field("빠른 글자색").click();
 const popup=page.getByRole("dialog",{name:"빠른 글자색 색상 편집"});await popup.waitFor();
 await popup.getByLabel("빠른 글자색 팝오버 HEX",{exact:true}).fill("#654321");await popup.getByLabel("빠른 글자색 팝오버 HEX",{exact:true}).press("Enter");
 await popup.getByRole("button",{name:"색상 편집 닫기"}).click();
 assert.equal(await field("빠른 글자색 HEX").inputValue(),"#654321");
 await columns("text");
 await typography.scrollIntoViewIfNeeded();await shot("02-text");
 // All color field variants including photo and shape.
 await dock.getByRole("button",{name:"사진 프레임 추가",exact:true}).click();
 await field("프레임 배경색 HEX").waitFor();await columns("photo");
 await hex("프레임 배경색","AA7733","#AA7733");await hex("프레임 테두리색","334455","#334455");
 await shot("03-photo");
 await dock.getByRole("button",{name:"도형 추가",exact:true}).click();
 await left.locator(".shape-preset").first().click();
 await field("도형 배경색 HEX").waitFor();await columns("shape");
 await hex("도형 배경색","#cc7744","#CC7744");
 await hex("도형 글자색","#234","#223344");await hex("도형 테두리 색","223344","#223344");
 await shot("04-shape");
 await left.locator(".navigator-tabs").getByRole("button",{name:"구성",exact:true}).click();
 await left.locator(".layer-list .layer-row").filter({hasText:"텍스트"}).first().click();
 await field("빠른 글꼴").waitFor();
 for(const [w,h] of [[1190,800],[951,800],[513,740],[375,812],[320,680]]){
  await page.setViewportSize({width:w,height:h});
  if(w<=950&&!await right.isVisible())await page.locator(".mobile-navigation").getByRole("button",{name:"속성",exact:true}).click();
  await right.waitFor({state:"visible"});await columns("text "+w);
  if(w===513||w===375){await field("빠른 글꼴").scrollIntoViewIfNeeded();await shot("text-"+w);}
 }
 assert.deepEqual(errors,[]);
 console.log("HEX validation, shorthand, picker, cancel/undo, presets and aligned controls passed.");
}catch(e){console.log("PAGE ERRORS",errors);await shot("failure");throw e;}finally{await browser.close();}
