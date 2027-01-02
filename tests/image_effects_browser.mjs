import {createHash} from "node:crypto";
import assert from "node:assert/strict";
import {chromium} from "playwright";
import {PNG} from "pngjs";
import {mkdirSync,readFileSync,writeFileSync} from "node:fs";
mkdirSync("browser-qa",{recursive:true});
const browser=await chromium.launch({headless:true,args:["--no-sandbox","--disable-dev-shm-usage"]});
const page=await browser.newPage({viewport:{width:1440,height:960},acceptDownloads:true});
const errors=[];page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")console.log("CONSOLE",m.text().slice(0,500));});
const modal=page.getByRole("dialog",{name:"이미지 효과 작업실"}),right=page.locator(".right-panel"),frame=page.locator("[data-workspace-frame]").first(),row=name=>page.locator(".layer-row").filter({hasText:name});
async function modalLayout(dialog,minMargin=15){
 const info=await dialog.evaluate(e=>{const r=e.getBoundingClientRect(),body=document.querySelector(".editor-grid"),back=document.querySelector(".image-editor-backdrop"),stage=e.querySelector(".fx-stage,.cutout-stage");return {x:r.left,y:r.top,right:r.right,bottom:r.bottom,vw:innerWidth,vh:innerHeight,doc:document.documentElement.scrollWidth,inert:body.inert,back:!!back,stage:stage.getBoundingClientRect().height};});
 assert(info.x>=minMargin&&info.y>=minMargin&&info.right<=info.vw-minMargin&&info.bottom<=info.vh-minMargin&&info.vw===info.doc&&info.inert&&info.back&&info.stage>70,JSON.stringify(info));
}
const shot=n=>page.screenshot({path:"browser-qa/"+n+".png"});
const btn=(name,root=modal)=>root.getByRole("button",{name,exact:true});
const selected=()=>frame.locator(".floating-layer.element-selected");
async function drop(filename,name,type){const src=readFileSync(filename).toString("base64");await frame.locator(".interactive.slide-canvas").evaluate((el,{src,name,type})=>{const file=new File([Uint8Array.from(atob(src),c=>c.charCodeAt(0))],name,{type}),dt=new DataTransfer();dt.items.add(file);const r=el.getBoundingClientRect();el.dispatchEvent(new DragEvent("drop",{dataTransfer:dt,clientX:r.left+r.width*.5,clientY:r.top+r.height*.5,bubbles:true,cancelable:true}));},{src,name,type});await row(name).waitFor({timeout:40000});}
async function open(label="효과 추가"){await btn(label,right).click();await modal.waitFor();await modal.locator(".fx-preset img").first().waitFor({timeout:30000});await modal.locator("canvas").waitFor();}
async function ready(){await page.waitForFunction(()=>!document.querySelector(".fx-processing")&&!document.querySelector(".fx-error")&&document.querySelector(".effect-studio .fx-footer")?.textContent.includes("미리보기 완료"),{},{timeout:45000});}
async function previewFile(name){const b64=await modal.locator("canvas").evaluate(c=>c.toDataURL("image/png").split(",")[1]);writeFileSync("browser-qa/"+name+".png",Buffer.from(b64,"base64"));return createHash("sha256").update(b64).digest("hex");}
async function imageFile(loc,name){const b64=await loc.evaluate(async i=>{await i.decode();const c=document.createElement("canvas");c.width=i.naturalWidth;c.height=i.naturalHeight;c.getContext("2d").drawImage(i,0,0);return c.toDataURL("image/png").split(",")[1];});writeFileSync("browser-qa/"+name+".png",Buffer.from(b64,"base64"));return PNG.sync.read(Buffer.from(b64,"base64"));}
async function apply(){await btn("편집기에 적용").click();await modal.waitFor({state:"detached",timeout:90000});}
try{
 await page.goto("http://127.0.0.1:4173/",{waitUntil:"domcontentloaded"});await page.locator(".workspace-toolbar").waitFor();await page.getByRole("button",{name:"프레임 1 선택",exact:true}).click();
 await drop("public/presets/opinion-v1/market.jpg","effect-market.jpg","image/jpeg");const id=await selected().getAttribute("data-element"),layer=frame.locator('[data-element="'+id+'"]'),image=layer.locator("img"),original=await image.getAttribute("src"),geom=await layer.evaluate(e=>e.style.cssText);
 await imageFile(image,"original-market");
 const url=page.url(),viewportBefore=await page.locator(".canvas-viewport").evaluate(e=>[e.scrollLeft,e.scrollTop]);
 await open();await modalLayout(modal);assert.equal(page.url(),url);await page.mouse.click(4,4);assert(await modal.isVisible());
 await page.keyboard.press("Tab");assert(await modal.evaluate(e=>e.contains(document.activeElement)));
 await page.keyboard.press("Shift+Tab");assert(await modal.evaluate(e=>e.contains(document.activeElement)));
 await btn("만화 망점 추가").click();await ready();
 await btn("효과 잉크 색상").click();const color=page.getByRole("dialog",{name:"효과 잉크 색상 색상 편집"});await color.waitFor();
 await page.keyboard.press("Tab");assert(await color.evaluate(e=>e.contains(document.activeElement)));
 await page.keyboard.press("Escape");await color.waitFor({state:"detached"});assert(await modal.isVisible());
 await page.keyboard.press("Escape");await modal.waitFor({state:"detached"});assert.equal(page.url(),url);assert.equal(await image.getAttribute("src"),original);assert.equal(await layer.evaluate(e=>e.style.cssText),geom);
 assert.equal(await page.locator(".editor-grid").evaluate(e=>e.inert),false);
 const viewportAfter=await page.locator(".canvas-viewport").evaluate(e=>[e.scrollLeft,e.scrollTop]);
 assert.deepEqual(viewportAfter,viewportBefore);
 await open();assert.equal(await modal.locator(".fx-preset").count(),15);await shot("01-effect-gallery");
 const outputs=new Set();
 for(const [label,name] of [["만화 망점","manga"],["CMYK 망점","cmyk"],["리소그래프","riso"],["RGB 색 분리","rgb"],["신문 인쇄","newsprint"],["1비트 디더","dither"]]){
   if(await modal.locator(".fx-stack-row").count())await btn("효과 모두 제거").click();
   await btn(label+" 추가").click();await ready();outputs.add(await previewFile("sample-"+name));if(name==="cmyk")await shot("02-cmyk");if(name==="manga")await shot("03-manga");
 }
 assert.equal(outputs.size,6);
 await btn("효과 모두 제거").click();await btn("CMYK 망점 추가").click();await ready();const base=await previewFile("cmyk-before-size");
 const size=modal.getByLabel("패턴 크기",{exact:true});await size.fill("24");await size.press("Enter");await ready();const after=await previewFile("cmyk-after-size");assert.notEqual(base,after,"changing dot size must actually change rendered pixels");
 await btn("필름 그레인 추가").click();await ready();const stack=await previewFile("stack-cmyk-grain");assert.notEqual(stack,after);
 await btn("효과 끄기 · 필름 그레인").click();await ready();assert.equal(await previewFile("stack-grain-off"),after);
 await btn("효과 켜기 · 필름 그레인").click();await ready();await btn("필름 그레인 순서 위로").click();await ready();assert.notEqual(await previewFile("stack-reordered"),stack);
 await btn("나란히 비교").click();await shot("04-comparison");
 for(const [w,h] of [[375,812],[320,680]]){await page.setViewportSize({width:w,height:h});const dimensions=await modal.evaluate(e=>({w:innerWidth,document:document.documentElement.scrollWidth,header:e.querySelector(".fx-header").scrollWidth,client:e.querySelector(".fx-header").clientWidth}));assert(dimensions.w===dimensions.document&&dimensions.header<=dimensions.client+1,JSON.stringify(dimensions));await modalLayout(modal,3);await shot("mobile-"+w);}
 await page.setViewportSize({width:812,height:375});await modalLayout(modal,3);await shot("mobile-landscape");await page.setViewportSize({width:1440,height:960});await apply();assert.notEqual(await image.getAttribute("src"),original);assert.equal(await layer.evaluate(e=>e.style.cssText),geom);await imageFile(image,"market-applied");await shot("05-applied");
 await page.waitForFunction(()=>document.querySelector(".save-status")?.textContent.includes("저장 완료"),{},{timeout:30000});await page.reload();await page.locator(".workspace-toolbar").waitFor();await row("effect-market.jpg").click();await open("효과 편집");assert.equal(await modal.locator(".fx-stack-row").count(),2);assert.match(await modal.locator(".fx-stack-row").first().innerText(),/필름 그레인/);await btn("효과 모두 제거").click();await apply();await imageFile(image,"market-restored");assert.deepEqual(readFileSync("browser-qa/market-restored.png"),readFileSync("browser-qa/original-market.png"));
 // True transparent project asset: exact alpha plane, including fractional edges.
 const cutpath="public/presets/v4/blue-person.png";
 await drop(cutpath,"fx-cutout.png","image/png");const cutid=await selected().getAttribute("data-element"),cut=frame.locator('[data-element="'+cutid+'"] img'),before=await imageFile(cut,"cutout-original");
 await open();await btn("CMYK 망점 추가").click();await ready();await btn("RGB 색 분리 추가").click();await ready();await shot("06-cutout-effects");await apply();const result=await imageFile(cut,"cutout-processed");
 assert.equal(result.width,before.width);assert.equal(result.height,before.height);let changed=0,transparent=0,partial=0;for(let i=0;i<before.data.length;i+=4){assert.equal(result.data[i+3],before.data[i+3],"alpha mismatch");if(before.data[i+3]===0)transparent++;else if(before.data[i+3]<255)partial++;if(before.data[i+3]>0&&(result.data[i]!==before.data[i]||result.data[i+1]!==before.data[i+1]||result.data[i+2]!==before.data[i+2]))changed++;}assert(transparent>0&&changed>1000);console.log("CUTOUT alpha", {transparent,partial,changed});
 // Save and real slide PNG export with the actual rendered effect image.
 await page.getByRole("button",{name:"내보내기",exact:true}).click();const ex=page.getByRole("dialog",{name:"슬라이드 내보내기"});await ex.waitFor();await ex.getByRole("button",{name:/^1×/}).click();const confirm=ex.getByRole("checkbox",{name:"다운로드 전 파일 확인"});if(await confirm.isChecked())await confirm.uncheck();const downloaded=page.waitForEvent("download",{timeout:180000});await ex.getByRole("button",{name:/\.png 다운로드/}).click();await(await downloaded).saveAs("browser-qa/effect-export.png");const out=PNG.sync.read(readFileSync("browser-qa/effect-export.png"));assert.equal(out.width,1080);assert.equal(out.height,1350);
 await row("fx-cutout.png").click();await open("효과 편집");assert.equal(await modal.locator(".fx-stack-row").count(),2);await btn("취소").click();await modal.waitFor({state:"detached"});await btn("모든 이미지 효과 제거",right).click();await page.waitForFunction(()=>!document.querySelector(".right-panel .fx-current-label"));const restored=await imageFile(cut,"cutout-restored");assert.deepEqual(restored.data,before.data);
 assert.deepEqual(errors,[]);console.log("EFFECTS: 15 previews, six actual styles, dot size, stack/toggle/order, mobile, non-destructive edit, reload, transparent alpha and PNG export PASS");
}catch(e){console.log("ERROR",e,"PAGE ERRORS",errors,"BODY",(await page.locator("body").innerText()).slice(-4500));await shot("failure");throw e;}finally{await browser.close();}
