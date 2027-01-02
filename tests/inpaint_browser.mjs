import assert from "node:assert/strict";
import { chromium } from "playwright";
import { PNG } from "pngjs";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
mkdirSync("browser-qa",{recursive:true});
const browser=await chromium.launch({headless:true,args:["--no-sandbox","--disable-dev-shm-usage"]});
const page=await browser.newPage({viewport:{width:1440,height:960},acceptDownloads:true});
const errors=[];page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")console.log("CONSOLE",m.text().slice(0,1000));});
page.on("requestfailed",r=>console.log("REQUEST FAILED",r.url(),r.failure()?.errorText));
const shot=n=>page.screenshot({path:"browser-qa/"+n+".png"});
const src=readFileSync("public/presets/opinion-v1/station.jpg").toString("base64");
const studio=page.getByRole("dialog",{name:"이미지 편집"}),frame=page.locator("[data-workspace-frame]").first();
const selected=()=>frame.locator(".floating-layer.element-selected");
const stage=studio.locator(".cutout-image");
const row=name=>page.locator(".layer-row").filter({hasText:name});
async function transfer(name,kind){
  await frame.locator(".interactive.slide-canvas").evaluate((el,{src,name,kind})=>{
    const file=new File([Uint8Array.from(atob(src),c=>c.charCodeAt(0))],name,{type:"image/jpeg"}),dt=new DataTransfer();dt.items.add(file);
    if(kind==="paste")window.dispatchEvent(new ClipboardEvent("paste",{clipboardData:dt,bubbles:true,cancelable:true}));
    else {const r=el.getBoundingClientRect();el.dispatchEvent(new DragEvent("drop",{dataTransfer:dt,clientX:r.left+r.width*.45,clientY:r.top+r.height*.5,bubbles:true,cancelable:true}));}
  },{src,name,kind});
  await row(name).waitFor({timeout:30000});
}
function changeMetrics(original,bg,alpha,mw,mh){let outside=0,changedOutside=0,inside=0,changedInside=0;for(let y=0;y<bg.height;y++)for(let x=0;x<bg.width;x++){const ax=Math.floor(x/bg.width*mw),ay=Math.floor(y/bg.height*mh),i=(y*bg.width+x)*4,d=Math.abs(original.data[i]-bg.data[i])+Math.abs(original.data[i+1]-bg.data[i+1])+Math.abs(original.data[i+2]-bg.data[i+2]);if(alpha[ay*mw+ax]>127){inside++;if(d>20)changedInside++;}else if(x<bg.width*.05&&y<bg.height*.05){outside++;if(d>0)changedOutside++;}}return {inside,changedInside,outside,changedOutside};}
try{
 await page.goto("http://127.0.0.1:4173/",{waitUntil:"domcontentloaded"});await page.locator(".workspace-toolbar").waitFor();
 await page.getByRole("button",{name:"프레임 1 선택",exact:true}).click();
 await transfer("direct-drop.jpg","drop");await shot("01-direct-drop");
 await transfer("direct-paste.jpg","paste");await shot("02-direct-paste");
 assert.equal(await row("direct-drop.jpg").count(),1);assert.equal(await row("direct-paste.jpg").count(),1);
 const originalId=await selected().getAttribute("data-element");assert(originalId);
 await page.getByTitle("이미지 편집 작업실",{exact:true}).click();await studio.waitFor();await studio.getByRole("tab",{name:"누끼",exact:true}).click();
 await page.waitForFunction(()=>/사진에서 남길 대상을 클릭하세요|분석하지 못했습니다|실행하지 못했습니다/.test(document.querySelector(".cutout-model-status")?.textContent||""),{},{timeout:300000});
 assert.match(await studio.locator(".cutout-model-status").innerText(),/사진에서 남길 대상을 클릭하세요/);
 const click=async(x,y)=>{const r=await stage.boundingBox();await stage.click({position:{x:r.width*x,y:r.height*y}});await page.waitForFunction(()=>/선택 영역을 확인하세요|실행하지 못했습니다/.test(document.querySelector(".cutout-model-status")?.textContent||""),{},{timeout:120000});};
 await click(.46,.53);
 const layout=async margin=>{const v=await studio.evaluate(e=>{const r=e.getBoundingClientRect(),s=e.querySelector(".cutout-stage").getBoundingClientRect();return {left:r.left,top:r.top,right:r.right,bottom:r.bottom,vw:innerWidth,vh:innerHeight,doc:document.documentElement.scrollWidth,stage:s.height,inert:document.querySelector(".editor-grid").inert,header:e.querySelector(".image-edit-header").scrollWidth,cw:e.querySelector(".image-edit-header").clientWidth};});assert(v.left>=margin&&v.top>=margin&&v.right<=v.vw-margin&&v.bottom<=v.vh-margin&&v.vw===v.doc&&v.stage>55&&v.inert&&v.header<=v.cw+1,JSON.stringify(v));};
 await layout(15);await page.mouse.click(4,4);assert(await studio.isVisible());await shot("03-subject-mask");
 for(const [width,height] of [[375,812],[320,680],[812,375]]){await page.setViewportSize({width,height});await layout(3);await shot("cutout-modal-"+width+"x"+height);}
 await page.setViewportSize({width:1440,height:960});
 const mask=await studio.locator(".cutout-mask").evaluate(c=>{const a=c.getContext("2d").getImageData(0,0,c.width,c.height).data;return {w:c.width,h:c.height,alpha:Array.from(a).filter((_,i)=>i%4===3)}});
 const originalPng=await studio.locator(".cutout-image img").evaluate(i=>{const c=document.createElement("canvas");c.width=i.naturalWidth;c.height=i.naturalHeight;c.getContext("2d").drawImage(i,0,0);return c.toDataURL().split(",")[1];});
 writeFileSync("browser-qa/original.png",Buffer.from(originalPng,"base64"));
 const tab=name=>studio.getByRole("tab",{name,exact:true});
 const effectButton=name=>studio.getByRole("button",{name,exact:true});
 const readyEffect=async()=>page.waitForFunction(()=>!document.querySelector(".fx-processing")&&!document.querySelector(".fx-error")&&document.querySelector(".effect-studio .fx-footer")?.textContent.includes("미리보기 완료"),{},{timeout:60000});
 const originalUrl=page.url();
 await studio.evaluate(e=>e.dataset.testSession="same-dialog");
 await tab("효과").click();assert.equal(await studio.getByLabel("효과 적용 대상").inputValue(),"subject");
 await effectButton("만화 망점 추가").click({timeout:60000});await readyEffect();await shot("03b-subject-effects");
 await tab("누끼").click();assert.equal(await studio.getAttribute("data-test-session"),"same-dialog");
 const currentMask=await studio.locator(".cutout-mask").evaluate(c=>Array.from(c.getContext("2d").getImageData(0,0,c.width,c.height).data).filter((_,i)=>i%4===3));
 assert.deepEqual(currentMask,mask.alpha,"mask must survive tab switches");assert.equal(await row("direct-paste.jpg").count(),1);
 await tab("배경 복원").click();assert.equal(page.url(),originalUrl);assert.equal(await studio.count(),1);
 await studio.getByRole("button",{name:"인물 제거 · 배경 복원",exact:true}).click();
 await page.waitForFunction(()=>/배경 복원 완료|배경 복원 실패/.test(document.querySelector(".cutout-inpaint")?.textContent||""),{},{timeout:600000});
 assert.match(await studio.locator(".cutout-inpaint").innerText(),/배경 복원 완료/);await shot("04-restored-background");
 const download=page.waitForEvent("download",{timeout:60000});await studio.getByRole("button",{name:"복원 배경 PNG 저장",exact:true}).click();await (await download).saveAs("browser-qa/reconstructed.png");
 const bg=PNG.sync.read(readFileSync("browser-qa/reconstructed.png")),original=PNG.sync.read(Buffer.from(originalPng,"base64"));
 assert.equal(bg.width,original.width);assert.equal(bg.height,original.height);
 const metrics=changeMetrics(original,bg,mask.alpha,mask.w,mask.h);console.log("LA MA PIXEL METRICS",metrics);assert(metrics.changedInside>metrics.inside*.35);assert(metrics.changedOutside===0);
 await tab("효과").click();assert.equal(await studio.getByLabel("효과 적용 대상").inputValue(),"background");
 const combined=studio.getByLabel("인물과 배경 합성 미리보기",{exact:true});
 const compositePixels=async()=>{await readyEffect();assert.equal(await effectButton("합성 미리보기").getAttribute("aria-pressed"),"true");return combined.evaluate(c=>c.toDataURL("image/png").split(",")[1]);};
 // The merged preview appears automatically after restoration, even before adding a background effect.
 const beforeBg=await compositePixels();
 await effectButton("CMYK 망점 추가").click({timeout:60000});const finalCombined=await compositePixels();assert.notEqual(finalCombined,beforeBg,"background effect must change merged pixels");
 writeFileSync("browser-qa/composite-preview.png",Buffer.from(finalCombined,"base64"));await shot("04b-background-effects");
 await studio.getByLabel("효과 적용 대상").selectOption("subject");assert.equal(await compositePixels(),finalCombined,"switching target must preserve the exact composition");assert.match(await studio.locator(".fx-stack-row").innerText(),/만화 망점/);
 await effectButton("효과 끄기 · 만화 망점").click();assert.notEqual(await compositePixels(),finalCombined,"subject effect must update merged pixels without changing background");
 await effectButton("효과 켜기 · 만화 망점").click();assert.equal(await compositePixels(),finalCombined);
 await effectButton("개별 효과 미리보기").click();await studio.getByLabel("효과 미리보기 이미지",{exact:true}).waitFor();assert.equal(await combined.count(),0);
 await effectButton("합성 미리보기").click();assert.equal(await compositePixels(),finalCombined);
 await shot("04c-subject-in-composite");
 for(const [width,height] of [[375,812],[320,680],[812,375]]){await page.setViewportSize({width,height});const dim=await studio.evaluate(e=>{const d=e.getBoundingClientRect(),bar=e.querySelector(".fx-viewbar"),stage=e.querySelector(".fx-stage");return {inside:d.left>=3&&d.right<=innerWidth-3&&d.top>=3&&d.bottom<=innerHeight-3,bar:bar.clientWidth,scroll:bar.scrollWidth,stage:stage.clientHeight,doc:document.documentElement.scrollWidth,vw:innerWidth};});assert(dim.inside&&dim.bar+1>=dim.scroll&&dim.stage>55&&dim.doc===dim.vw,JSON.stringify(dim));await shot("composite-mobile-"+width+"x"+height);}
 await page.setViewportSize({width:1440,height:960});
 await studio.getByLabel("효과 적용 대상").selectOption("background");assert.equal(await compositePixels(),finalCombined);assert.match(await studio.locator(".fx-stack-row").innerText(),/CMYK 망점/);
 assert.equal(await studio.getAttribute("data-test-session"),"same-dialog");
 await effectButton("편집기에 적용").click();await studio.waitFor({state:"detached",timeout:120000});
 await row("인물 · direct-paste").waitFor();await row("복원 배경 · direct-paste").waitFor();
 const fgId=await selected().getAttribute("data-element");assert(fgId&&fgId!==originalId);
 const foreground=frame.locator('[data-element="'+fgId+'"]'),background=frame.locator('[data-element="'+originalId+'"]');
 const pixels=await foreground.locator("img").evaluate(async i=>{await i.decode();const c=document.createElement("canvas");c.width=i.naturalWidth;c.height=i.naturalHeight;c.getContext("2d").drawImage(i,0,0);let transparent=0,opaque=0;const a=c.getContext("2d").getImageData(0,0,c.width,c.height).data;for(let j=3;j<a.length;j+=4){if(a[j]===0)transparent++;if(a[j]===255)opaque++;}return {transparent,opaque};});
 assert(pixels.transparent>0&&pixels.opaque>0);console.log("SUBJECT ALPHA",pixels);
 // Reconstruct the eventual image from the two actual persisted layer files
 // and their canvas geometry; the preview must match, not merely resemble it.
 const stacked=await page.evaluate(async({bgId,fgId})=>{const root=document.querySelector("[data-workspace-frame]"),b=root.querySelector('[data-element="'+bgId+'"]'),f=root.querySelector('[data-element="'+fgId+'"]'),bi=b.querySelector("img"),fi=f.querySelector("img");await Promise.all([bi.decode(),fi.decode()]);const c=document.createElement("canvas");c.width=bi.naturalWidth;c.height=bi.naturalHeight;const k=Math.min(parseFloat(b.style.width)/c.width,parseFloat(b.style.height)/c.height),x=Math.round((parseFloat(f.style.left)-parseFloat(b.style.left)-(parseFloat(b.style.width)-c.width*k)/2)/k),y=Math.round((parseFloat(f.style.top)-parseFloat(b.style.top)-(parseFloat(b.style.height)-c.height*k)/2)/k);const ctx=c.getContext("2d");ctx.drawImage(bi,0,0);ctx.drawImage(fi,x,y);return {png:c.toDataURL("image/png").split(",")[1],x,y};},{bgId:originalId,fgId});
 const previewPng=PNG.sync.read(Buffer.from(finalCombined,"base64")),actualPng=PNG.sync.read(Buffer.from(stacked.png,"base64"));assert.equal(previewPng.width,actualPng.width);assert.equal(previewPng.height,actualPng.height);let totalDifference=0,largeDifference=0;for(let i=0;i<previewPng.data.length;i++){const d=Math.abs(previewPng.data[i]-actualPng.data[i]);totalDifference+=d;if(d>2)largeDifference++;}
 const meanDifference=totalDifference/previewPng.data.length,largeFraction=largeDifference/previewPng.data.length;console.log("COMPOSITE VS SAVED LAYERS",{x:stacked.x,y:stacked.y,meanDifference,largeFraction});assert(meanDifference<.1&&largeFraction<.005,"merged preview must match persisted plates and their positions");
 writeFileSync("browser-qa/composite-from-saved-layers.png",Buffer.from(stacked.png,"base64"));
 await shot("05-split-layers");
 for(const [name,effect] of [["인물 · direct-paste","만화 망점"],["복원 배경 · direct-paste","CMYK 망점"]]){
   await row(name).click();await page.locator(".right-panel").getByRole("button",{name:"이미지 편집",exact:true}).click();await studio.waitFor();await readyEffect();assert.match(await studio.locator(".fx-stack-row").innerText(),new RegExp(effect));await effectButton("취소").click();await studio.waitFor({state:"detached"});
 }
 await row("인물 · direct-paste").click();
 const before=await background.evaluate(e=>e.style.cssText);const xpos=page.locator(".right-panel").getByLabel("X",{exact:true});if(await xpos.count()){const x=Number(await xpos.inputValue());await xpos.fill(String(x+80));await xpos.press("Enter");}else{const r=await foreground.boundingBox();await page.mouse.move(r.x+r.width/2,r.y+r.height/2);await page.mouse.down();await page.mouse.move(r.x+r.width/2+35,r.y+r.height/2+20,{steps:5});await page.mouse.up();}
 assert.equal(await background.evaluate(e=>e.style.cssText),before);await shot("06-independent-layer");
 await page.waitForFunction(()=>document.querySelector(".save-status")?.textContent.includes("저장 완료"),{},{timeout:30000});
 await page.reload();await page.locator(".workspace-toolbar").waitFor();await row("인물 · direct-paste").waitFor();await row("복원 배경 · direct-paste").waitFor();await shot("07-reload");
 await page.getByRole("button",{name:"내보내기",exact:true}).click();const modal=page.getByRole("dialog",{name:"슬라이드 내보내기"});await modal.waitFor();await modal.getByRole("button",{name:/^1×/}).click();const confirm=modal.getByRole("checkbox",{name:"다운로드 전 파일 확인"});if(await confirm.isChecked())await confirm.uncheck();
 const exported=page.waitForEvent("download",{timeout:180000});await modal.getByRole("button",{name:/\.png 다운로드/}).click();await(await exported).saveAs("browser-qa/split-export.png");const out=PNG.sync.read(readFileSync("browser-qa/split-export.png"));assert.equal(out.width,1080);assert.equal(out.height,1350);
 assert.deepEqual(errors,[]);console.log("REAL MODEL INPAINT, direct drop, paste, layer split, persistence, PNG export passed");
}catch(e){console.log("ERROR",e,"PAGE ERRORS",errors,"STUDIO",await studio.innerText().catch(()=>"closed"));await shot("failure");throw e;}finally{await browser.close();}
