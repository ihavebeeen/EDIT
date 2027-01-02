import assert from "node:assert/strict";
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
const browser=await chromium.launch({headless:true,args:["--no-sandbox"]});
const page=await browser.newPage({viewport:{width:1440,height:900}});
const errors=[];
page.on("pageerror",e=>errors.push(e.message));
mkdirSync("browser-qa",{recursive:true});
const left=page.locator(".left-panel"),right=page.locator(".right-panel");
const rows=page.locator(".left-layers .layer-list .layer-row");
const toolbar=page.locator(".workspace-toolbar");
async function visible(loc){await loc.waitFor({state:"visible",timeout:15000});}
async function checkWidth(w,h){
  await page.setViewportSize({width:w,height:h});
  const rect=await toolbar.evaluate(el=>{
    const box=el.getBoundingClientRect(),buttons=[...el.querySelectorAll("button")].filter(e=>e.getBoundingClientRect().width>0);
    return {width:document.documentElement.scrollWidth,viewport:innerWidth,overflow:buttons.filter(e=>e.getBoundingClientRect().right>box.right+1||e.getBoundingClientRect().left<box.left-1).map(e=>e.title||e.textContent),canvas:document.querySelector(".canvas-viewport").getBoundingClientRect().height};
  });
  assert.equal(rect.width,rect.viewport,JSON.stringify(rect));
  assert.equal(rect.overflow.length,0,JSON.stringify(rect));
  assert(rect.canvas>60,JSON.stringify(rect));
  console.log("viewport",w,h,JSON.stringify(rect));
}
try{
  await page.goto("http://127.0.0.1:4173/",{waitUntil:"domcontentloaded"});
  await visible(toolbar);
  await visible(left.locator(".left-slides"));await visible(left.locator(".left-layers"));await visible(right);
  await page.screenshot({path:"browser-qa/01-desktop.png"});
  // Core workflow: add a text layer, add a frame, select the text from left, update the right.
  await page.locator(".workspace-tool-dock").getByRole("button",{name:"자유 텍스트 추가",exact:true}).click();
  const newTextName=await rows.first().getAttribute("title");
  await left.getByRole("button",{name:"사진 프레임 추가",exact:true}).click();
  assert((await rows.first().innerText()).includes("프레임"));
  const textLayer=rows.filter({hasText:"텍스트"}).first();
  assert(newTextName);
  await textLayer.click();
  await visible(right.locator(".selected-inspector-head"));
  await right.getByLabel("빠른 글꼴",{exact:true}).selectOption("serif");
  await right.getByLabel("글자 크기",{exact:true}).fill("36");
  await right.getByLabel("박스 너비",{exact:true}).fill("520");
  assert.equal(await right.getByLabel("박스 너비",{exact:true}).inputValue(),"520");
  assert.equal(await right.getByLabel("글자 크기",{exact:true}).inputValue(),"36");
  await right.getByRole("button",{name:"맨 앞으로",exact:true}).click();
  assert((await rows.first().innerText()).includes("텍스트"));
  await right.getByRole("button",{name:"맨 뒤로",exact:true}).click();
  assert((await rows.last().innerText()).includes("텍스트"));
  await page.screenshot({path:"browser-qa/02-desktop-properties.png"});
  await left.locator(".navigator-tabs").getByRole("button",{name:"에셋",exact:true}).click();
  await visible(left.locator(".media-subtabs"));
  await left.locator(".navigator-tabs").getByRole("button",{name:"구성",exact:true}).click();
  await visible(left.locator(".left-layers"));
  await toolbar.getByTitle("이미지 누끼 작업실",{exact:true}).click();
  await visible(page.getByRole("dialog",{name:"이미지 누끼 작업실"}));
  await page.keyboard.press("Escape");
  await page.getByRole("dialog",{name:"이미지 누끼 작업실"}).waitFor({state:"detached",timeout:10000});
  for(const [w,h] of [[1440,900],[1190,800],[1100,780],[951,800],[768,900],[513,740],[375,812],[320,680]])await checkWidth(w,h);
  await page.setViewportSize({width:513,height:740});
  const nav=page.locator(".mobile-navigation");
  await visible(nav.getByRole("button",{name:"레이어",exact:true}));
  await nav.getByRole("button",{name:"레이어",exact:true}).click();
  await visible(left.locator(".left-layers"));
  assert(!(await left.locator(".left-slides").isVisible()));
  await rows.filter({hasText:"텍스트"}).first().click();
  await page.screenshot({path:"browser-qa/03-mobile-layers.png"});
  await left.getByRole("button",{name:"선택 레이어 편집",exact:true}).click();
  await visible(right.getByLabel("빠른 글꼴",{exact:true}));
  assert.equal(await right.getByLabel("글자 크기",{exact:true}).inputValue(),"36");
  await page.screenshot({path:"browser-qa/04-mobile-properties.png"});
  await nav.getByRole("button",{name:"슬라이드",exact:true}).click();
  await visible(left.locator(".left-slides"));
  assert(!(await left.locator(".left-layers").isVisible()));
  await nav.getByRole("button",{name:"에셋",exact:true}).click();
  await visible(left.locator(".media-subtabs"));
  await nav.getByRole("button",{name:"캔버스",exact:true}).click();
  assert(!(await left.isVisible())&&!(await right.isVisible()));
  await page.screenshot({path:"browser-qa/05-mobile-canvas.png"});
  assert.deepEqual(errors,[]);
  console.log("Workspace navigation, both layer panels, property editing, layer reorder, cutout dialog, and responsive tools passed.");
}catch(e){
  console.log("PAGE ERRORS",errors);
  console.log("PAGE TEXT",(await page.locator("body").innerText()).slice(0,3500));
  await page.screenshot({path:"browser-qa/failure.png"});
  throw e;
}finally{await browser.close();}
