import assert from "node:assert/strict";
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
mkdirSync("browser-qa",{recursive:true});
const browser=await chromium.launch({headless:true,args:["--no-sandbox"]});
const page=await browser.newPage({viewport:{width:1440,height:900}});
const errors=[];page.on("pageerror",e=>errors.push(e.message));
const right=page.locator(".right-panel"),left=page.locator(".left-panel"),dock=page.locator(".workspace-tool-dock"),frame=page.locator(".workspace-artboard").first();
const field=name=>right.getByLabel(name,{exact:true});
const shot=async name=>page.screenshot({path:"browser-qa/color-range-"+name+".png"});
const hex=async(name,value)=>{const f=field(name+" HEX");await f.fill(value);await f.press("Enter");};
const open=async name=>{await field(name).click();const pop=page.getByRole("dialog",{name:name+" 색상 편집",exact:true});await pop.waitFor();return pop;};
const close=async pop=>{await pop.getByRole("button",{name:"색상 편집 닫기",exact:true}).click();await pop.waitFor({state:"detached"});};
const rgb=async(el)=>el.evaluate(e=>getComputedStyle(e).color);
async function dragTrack(track,a,b,y=.5,y2=y){
 const r=await track.boundingBox();assert(r);
 await page.mouse.move(r.x+r.width*a,r.y+r.height*y);await page.mouse.down();
 await page.mouse.move(r.x+r.width*b,r.y+r.height*y2,{steps:8});await page.mouse.up();
}
async function selectStart(el,n){
 await el.press("Home");
 for(let i=0;i<n;i++)await page.keyboard.press("Shift+ArrowRight");
 await right.getByText(n+"자 선택",{exact:true}).waitFor();
}
try{
 await page.goto("http://127.0.0.1:4173/",{waitUntil:"domcontentloaded"});
 await field("배경색 HEX").waitFor();
 assert.equal(await page.locator('input[type="color"]').count(),0);
 await hex("배경색","#4070A0");
 let pop=await open("배경색");
 await pop.getByLabel("배경색 불투명도 %",{exact:true}).fill("40");await pop.getByLabel("배경색 불투명도 %",{exact:true}).press("Enter");
 assert.equal(await frame.locator(".slide-canvas").evaluate(e=>getComputedStyle(e).backgroundColor),"rgba(64, 112, 160, 0.4)");
 await pop.getByLabel("배경색 팝오버 HEX",{exact:true}).fill("AABBCC");await pop.getByLabel("배경색 팝오버 HEX",{exact:true}).press("Enter");
 assert.equal(await frame.locator(".slide-canvas").evaluate(e=>getComputedStyle(e).backgroundColor),"rgba(170, 187, 204, 0.4)");
 await dragTrack(pop.getByRole("slider",{name:"색상 불투명도"}),.4,.7);
 const alpha=Number(await pop.getByLabel("배경색 불투명도 %",{exact:true}).inputValue());assert(Math.abs(alpha-70)<=2);
 await dragTrack(pop.getByRole("slider",{name:"색상 계열"}),.2,.8);
 await dragTrack(pop.getByRole("group",{name:"채도 및 명도"}),.25,.7,.4,.25);
 assert.notEqual(await field("배경색 HEX").inputValue(),"#AABBCC");
 await shot("01-popup");await close(pop);
 // Free text: a selected substring uses the normal typography controls, not a separate form.
 await dock.getByRole("button",{name:"자유 텍스트 추가",exact:true}).click();
 const text=frame.locator(".free-text-content").last();
 await text.dblclick();await page.waitForFunction(()=>document.querySelector(".free-text-content.editing")?.isContentEditable);
 await text.fill("Alpha Beta Gamma");
 await selectStart(text,5);
 assert.equal(await right.getByRole("heading",{name:"부분 텍스트 서식",exact:true}).count(),0);
 const base=await rgb(text);
 await hex("빠른 글자색","#AA330066");
 assert.equal(await rgb(text),base);
 await right.getByLabel("글자 굵기",{exact:true}).selectOption("900");
 // Real typing instead of fill: the first digit 3 is below the minimum 12.
 await field("글자 크기").click();
 await field("글자 크기").press("ControlOrMeta+a");
 await field("글자 크기").pressSequentially("34");
 await field("글자 크기").press("Enter");
 assert.equal(await field("글자 크기").inputValue(),"34","Typing 34 must not clamp the first digit");
 await field("글자 크기").fill("72");await field("글자 크기").press("Enter");
 await field("빠른 글꼴").selectOption("serif");
 await right.getByRole("button",{name:"기울임",exact:true}).click();await right.getByRole("button",{name:"밑줄",exact:true}).click();
 const selected=text.locator("span.retained-text-selection").first();
 await selected.waitFor();
 const style=await selected.evaluate(e=>({text:e.textContent,color:getComputedStyle(e).color,weight:getComputedStyle(e).fontWeight,italic:getComputedStyle(e).fontStyle,underline:getComputedStyle(e).textDecorationLine,size:e.dataset.fontSize,font:getComputedStyle(e).fontFamily}));
 console.log("Selected run",style);
 assert.equal(style.text,"Alpha");assert.equal(style.color,"rgba(170, 51, 0, 0.4)");assert.equal(style.weight,"900");assert.equal(style.italic,"italic");assert.match(style.underline,/underline/);assert.equal(style.size,"72");assert.match(style.font,/Noto Serif/);
 assert.equal(await text.innerText(),"Alpha Beta Gamma");
 pop=await open("빠른 글자색");
 await pop.getByLabel("빠른 글자색 불투명도 %",{exact:true}).fill("25");await pop.getByLabel("빠른 글자색 불투명도 %",{exact:true}).press("Enter");
 assert.match(await rgb(selected),/rgba\(170, 51, 0, 0\.25[0-9]*\)/);
 await shot("02-range-popup");await close(pop);
 await left.locator(".layer-list .layer-row").filter({hasText:"텍스트"}).first().click();
 assert.equal(await right.getByText("5자 선택",{exact:true}).count(),0);assert.equal(await text.locator(".retained-text-selection").count(),0);assert.equal(await field("빠른 글자색 HEX").inputValue(),"");
 // Whole-layer color change clears color overrides without deleting other character styles.
 await hex("빠른 글자색","#219955");assert.equal(await rgb(text),"rgb(33, 153, 85)");
 assert.equal(await rgb(text.locator("span").first()),"rgb(33, 153, 85)");
 assert.equal(await text.locator("span").first().evaluate(e=>getComputedStyle(e).fontWeight),"900");
 await field("Y 위치").fill("1000");await field("Y 위치").press("Enter");
 // Base slide title also supports selecting characters.
 const title=frame.locator(".interactive .field-title .field-text");
 await title.click();await title.fill("Title Example");
 await selectStart(title,5);
 await hex("개별 글자색","#12345680");
 await field("개별 글자 크기 값").fill("60");await field("개별 글자 크기 값").press("Enter");
 const titleMark=title.locator("span.retained-text-selection").first();
 assert.equal(await titleMark.innerText(),"Title");
 assert.equal(await titleMark.evaluate(e=>getComputedStyle(e).fontSize),"60px");
 assert.match(await rgb(titleMark),/rgba\(18, 52, 86, 0\.5[0-9]*\)/);
 await shot("03-base-range");
 // Photo, shape and narrow viewport popovers.
 await dock.getByRole("button",{name:"사진 프레임 추가",exact:true}).click();await field("프레임 테두리색 HEX").waitFor();
 await hex("프레임 테두리색","#11223380");
 pop=await open("프레임 테두리색");assert.equal(await pop.getByLabel("프레임 테두리색 불투명도 %",{exact:true}).inputValue(),"50");
 await close(pop);
 await dock.getByRole("button",{name:"도형 추가",exact:true}).click();await left.locator(".shape-preset").first().click();
 await hex("도형 배경색","#ff660040");
 pop=await open("도형 배경색");assert.equal(await pop.getByLabel("도형 배경색 불투명도 %",{exact:true}).inputValue(),"25");await close(pop);
 for(const [w,h] of [[513,740],[375,812],[320,680]]){
  await page.setViewportSize({width:w,height:h});
  if(!await right.isVisible())await page.locator(".mobile-navigation").getByRole("button",{name:"속성",exact:true}).click();
  pop=await open("도형 배경색");
  const r=await pop.boundingBox();assert(r&&r.x>=0&&r.y>=0&&r.x+r.width<=w+1&&r.y+r.height<=h+1,JSON.stringify({w,h,r}));
  await shot("mobile-"+w);await close(pop);
 }
 assert.deepEqual(errors,[]);
 console.log("Custom HSV/alpha popup, retained range typography, mixed and whole styles, base titles and mobile placement passed.");
}catch(e){console.log("PAGE ERRORS",errors);await shot("failure");throw e;}finally{await browser.close();}
