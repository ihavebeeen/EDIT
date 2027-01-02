// Real Chromium inference smoke test. Optional: npm i --no-save playwright
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
const browser=await chromium.launch({headless:true,args:["--no-sandbox"]});
const page=await browser.newPage({viewport:{width:1440,height:960}});
const errors=[];
page.on("pageerror",e=>errors.push(e.message));
page.on("console",m=>{if(m.type()==="error")console.log("BROWSER",m.text());});
mkdirSync("browser-qa",{recursive:true});
try {
  await page.goto("http://127.0.0.1:4173/",{waitUntil:"domcontentloaded"});
  await page.locator(".workspace-toolbar").waitFor({timeout:60000});
  await page.getByTitle("이미지 편집 작업실",{exact:true}).click();
  const studio=page.getByRole("dialog",{name:"이미지 편집"});
  await studio.waitFor();await studio.getByRole("tab",{name:"누끼",exact:true}).click();
  await studio.locator('input[type=file]').setInputFiles("public/presets/opinion-v1/station.jpg");
  await page.waitForFunction(()=>document.querySelector(".cutout-model-status")?.textContent?.includes("사진에서 남길 대상을 클릭하세요."),{},{timeout:300000});
  const image=studio.locator(".cutout-image"),bounds=await image.boundingBox();
  assert(bounds&&bounds.width>0&&bounds.height>0);
  await image.click({position:{x:Math.round(bounds.width*.46),y:Math.round(bounds.height*.51)}});
  await studio.locator(".cutout-candidates button").first().waitFor({timeout:120000});
  await page.screenshot({path:"browser-qa/01-mask.png"});
  await studio.getByRole("button",{name:"누끼 미리보기",exact:true}).click();
  const result=studio.locator(".cutout-result");
  await result.waitFor();
  await page.waitForFunction(()=>{
    const c=document.querySelector(".cutout-result");
    if(!c||c.width<20||c.height<20)return false;
    const d=c.getContext("2d").getImageData(0,0,c.width,c.height).data;let clear=false,solid=false;
    for(let i=3;i<d.length;i+=4){if(d[i]===0)clear=true;if(d[i]===255)solid=true;if(clear&&solid)return true;}
    return false;
  },{},{timeout:20000});
  await page.screenshot({path:"browser-qa/02-alpha.png"});
  await studio.getByRole("button",{name:/슬라이드에 새 레이어 추가/}).click();
  await studio.waitFor({state:"detached",timeout:30000});
  await page.locator(".selected-inspector-head").waitFor();
  assert((await page.locator(".selected-inspector-head").innerText()).includes("누끼"));
  await page.getByRole("button",{name:"자유 텍스트 추가",exact:true}).click();
  await page.getByLabel("빠른 글꼴",{exact:true}).selectOption("serif");
  await page.getByLabel("글자 크기",{exact:true}).fill("36");
  await page.getByLabel("박스 너비",{exact:true}).fill("520");
  assert.equal(await page.getByLabel("글자 크기",{exact:true}).inputValue(),"36");
  assert.equal(await page.getByLabel("박스 너비",{exact:true}).inputValue(),"520");
  await page.screenshot({path:"browser-qa/03-text-inspector.png"});
  await page.locator(".navigator-tabs").getByRole("button",{name:"구성",exact:true}).click();
  const rows=page.locator(".layer-list .layer-row");
  const top=await rows.first().innerText();
  assert(top.includes("텍스트"));
  await page.locator(".right-panel").getByRole("button",{name:"맨 뒤로",exact:true}).click();
  assert((await rows.last().innerText()).includes("텍스트"));
  await page.locator(".right-panel").getByRole("button",{name:"맨 앞으로",exact:true}).click();
  assert((await rows.first().innerText()).includes("텍스트"));
  await page.screenshot({path:"browser-qa/04-layer-stack.png"});
  console.log("Chromium smoke: real SlimSAM station image, alpha pixels, slide insertion, font/size/box controls, and layer order verified.");
} catch(e) {
  console.log("PAGE ERRORS",errors);
  console.log("PAGE STATUS",(await page.locator("body").innerText()).slice(0,3500));
  await page.screenshot({path:"browser-qa/failure.png"});
  throw e;
} finally {await browser.close();}
