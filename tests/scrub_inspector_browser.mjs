import assert from "node:assert/strict";
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";

mkdirSync("browser-qa",{recursive:true});
const browser=await chromium.launch({headless:true,args:["--no-sandbox"]});
const page=await browser.newPage({viewport:{width:1440,height:900}});
const errors=[];page.on("pageerror",e=>errors.push(e.message));
const right=page.locator(".right-panel"),left=page.locator(".left-panel"),dock=page.locator(".workspace-tool-dock"),frames=page.locator(".workspace-artboard");
const number=label=>right.getByLabel(label,{exact:true});
const val=async label=>Number(await number(label).inputValue());
const screenshot=async name=>page.screenshot({path:"browser-qa/scrub-"+name+".png"});
async function scrub(label,dx,modifier,prefix=false){
 const input=number(label);
 await input.scrollIntoViewIfNeeded();
 const field=prefix?input.locator("..").locator(".scrub-prefix"):input;
 const b=await field.boundingBox();assert(b,label+" has no bounds");
 const x=b.x+b.width/2,y=b.y+b.height/2;
 if(modifier)await page.keyboard.down(modifier);
 await page.mouse.move(x,y);await page.mouse.down();
 await page.mouse.move(x+dx,y,{steps:8});await page.mouse.up();
 if(modifier)await page.keyboard.up(modifier);
}
async function selectTextLayer(){await left.locator(".layer-list .layer-row").filter({hasText:"텍스트"}).first().click();await number("글자 크기").waitFor();}
async function assertValue(label,v){assert.equal(await val(label),v,label);}
try{
 await page.goto("http://127.0.0.1:4173/",{waitUntil:"domcontentloaded"});
 await number("제목 크기 값").waitFor();
 assert.equal(await right.locator('input[type="range"]').count(),0);
 const slideTitle=await val("제목 크기 값");
 await scrub("제목 크기 값",15);await assertValue("제목 크기 값",slideTitle+15);
 await page.getByRole("button",{name:"실행 취소 (Ctrl+Z)",exact:true}).click();await assertValue("제목 크기 값",slideTitle);
 await page.getByRole("button",{name:"다시 실행 (Ctrl+Shift+Z)",exact:true}).click();await assertValue("제목 크기 값",slideTitle+15);
 await screenshot("01-slide");
 await dock.getByRole("button",{name:"자유 텍스트 추가",exact:true}).click();
 await number("X 위치").waitFor();
 const initialX=await val("X 위치");
 await scrub("X 위치",21);await assertValue("X 위치",initialX+21);
 await scrub("X 위치",-10,undefined,true);await assertValue("X 위치",initialX+11);
 await scrub("X 위치",5,"Shift");await assertValue("X 위치",initialX+61);
 await scrub("X 위치",10,"Alt");await assertValue("X 위치",initialX+62);
 await number("X 위치").fill("-19.23456");await assertValue("X 위치",-19);
 await number("X 위치").click();await number("X 위치").press("ControlOrMeta+a");await number("X 위치").pressSequentially("120");await number("X 위치").press("Enter");await assertValue("X 위치",120);
 await number("회전 각도").fill("10.25");await assertValue("회전 각도",10.25);
 await scrub("회전 각도",12);await assertValue("회전 각도",22.25);
 const font=await val("글자 크기");await scrub("글자 크기",10,undefined,true);await assertValue("글자 크기",font+10);
 await number("개별 행간 값").fill("1.3");await scrub("개별 행간 값",15);await assertValue("개별 행간 값",1.45);
 assert.equal(await right.locator('input[type="range"]').count(),0);
 const textFlip=right.getByRole("button",{name:"가로 반전",exact:true});
 await textFlip.click();assert.equal(await textFlip.getAttribute("aria-pressed"),"true");
 assert.match(await frames.nth(0).locator(".free-text-content").last().evaluate(e=>e.style.transform),/scale\(-1, 1\)/);
 await textFlip.click();await screenshot("02-text");
 await dock.getByRole("button",{name:"사진 프레임 추가",exact:true}).click();
 await number("프레임 곡률 값").waitFor();
 await scrub("프레임 곡률 값",28,undefined,true);await assertValue("프레임 곡률 값",28);
 const border=await val("프레임 테두리 값");await scrub("프레임 테두리 값",8);await assertValue("프레임 테두리 값",border+8);
 await number("프레임 테두리 값").fill("999");await assertValue("프레임 테두리 값",60);
 await number("프레임 테두리 값").fill("5");
 await number("크롭 확대 값").fill("1.2");await scrub("크롭 확대 값",10);await assertValue("크롭 확대 값",1.3);
 const vflip=right.getByRole("button",{name:"세로 반전",exact:true});await vflip.click();assert.equal(await vflip.getAttribute("aria-pressed"),"true");
 assert.match(await frames.nth(0).locator(".layer-image-crop").last().evaluate(e=>e.style.transform),/scale\(1, -1\)/);
 await screenshot("03-photo");
 // Shape scrub and general flip.
 await dock.getByRole("button",{name:"도형 추가",exact:true}).click();
 await left.locator(".shape-preset").first().click();
 await number("모서리 곡률 값").waitFor();
 const radius=await val("모서리 곡률 값");await scrub("모서리 곡률 값",8,undefined,true);await assertValue("모서리 곡률 값",radius+8);
 const stroke=await val("테두리 두께 값");await scrub("테두리 두께 값",4);await assertValue("테두리 두께 값",stroke+4);
 await right.getByRole("button",{name:"가로 반전",exact:true}).click();
 assert.match(await frames.nth(0).locator(".shape-layer-content").last().evaluate(e=>e.style.transform),/scale\(-1, 1\)/);
 await screenshot("04-shape");
 // Reopen layers, verify multi-selection scrubbing translates all selected layers.
 await left.locator(".navigator-tabs").getByRole("button",{name:"구성",exact:true}).click();
 const rows=left.locator(".layer-list .layer-row");
 await rows.first().click();await rows.nth(1).click({modifiers:["Shift"]});
 const group=await val("다중 X 위치");await scrub("다중 X 위치",14);await assertValue("다중 X 위치",group+14);
 await screenshot("05-multi-select");
 // Locked fields must reject pointer scrubbing; values and selection stay intact.
 await selectTextLayer();const lockedX=await val("X 위치");
 await right.getByRole("button",{name:"잠금",exact:true}).click();assert(await number("X 위치").isDisabled());
 await scrub("X 위치",20);await assertValue("X 위치",lockedX);
 await right.getByRole("button",{name:"잠금 해제",exact:true}).click();
 // Check responsive navigator and scrub fields.
 for(const [w,h] of [[1440,900],[1190,800],[951,800],[513,740],[375,812],[320,680]]){
   await page.setViewportSize({width:w,height:h});
   if(w<=950){const nav=page.locator(".mobile-navigation");if(!await right.isVisible()){await nav.getByRole("button",{name:"속성",exact:true}).click();await right.waitFor({state:"visible"});}}
   const info=await right.evaluate(el=>{const s=el.querySelector(".inspector-scroll");return {width:document.documentElement.scrollWidth,screen:innerWidth,scroll:s.scrollWidth,client:s.clientWidth,ranges:s.querySelectorAll('input[type="range"]').length};});
   assert.equal(info.width,info.screen);assert(info.scroll<=info.client+1,JSON.stringify({w,info}));assert.equal(info.ranges,0);
   console.log("responsive",w,info);
 }
 await page.setViewportSize({width:513,height:740});await screenshot("06-mobile");
 await page.locator(".mobile-navigation").getByRole("button",{name:"레이어",exact:true}).click();await screenshot("07-mobile-layers");
 assert.deepEqual(errors,[]);
 console.log("Scrubbing from digits and icons, shift/alt, typing, bounds, single-step undo/redo, text/image/shape flips and all responsive sizes passed.");
}catch(e){console.log("PAGE ERRORS",errors);await screenshot("failure");throw e;}finally{await browser.close();}
