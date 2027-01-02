import assert from "node:assert/strict";
import {chromium} from "playwright";
import {PNG} from "pngjs";
import {mkdirSync,readFileSync} from "node:fs";
mkdirSync("browser-qa",{recursive:true});
const browser=await chromium.launch({headless:true,args:["--no-sandbox","--disable-dev-shm-usage"]});
const page=await browser.newPage({viewport:{width:1440,height:960},acceptDownloads:true});
const errors=[];page.on("pageerror",e=>errors.push(e.message));
const btn=(name,root=page)=>root.getByRole("button",{name,exact:true});
try{
  await page.goto("http://127.0.0.1:4173/",{waitUntil:"domcontentloaded"});
  await page.locator(".workspace-toolbar").waitFor();
  const p=new PNG({width:120,height:120});for(let y=0;y<120;y++)for(let x=0;x<120;x++){const i=(y*120+x)*4;if(Math.hypot(x-60,y-60)<35){p.data[i]=0;p.data[i+1]=190;p.data[i+2]=235;p.data[i+3]=255;}}
  const data=PNG.sync.write(p).toString("base64");
  await page.locator(".interactive.slide-canvas").first().evaluate((el,data)=>{
    const file=new File([Uint8Array.from(atob(data),c=>c.charCodeAt(0))],"qa-transparent-subject.png",{type:"image/png"}),dt=new DataTransfer();dt.items.add(file);
    const r=el.getBoundingClientRect();el.dispatchEvent(new DragEvent("drop",{dataTransfer:dt,clientX:r.left+r.width*.5,clientY:r.top+r.height*.5,bubbles:true,cancelable:true}));
  },data);
  await page.locator(".layer-row").filter({hasText:"qa-transparent-subject.png"}).waitFor({timeout:40000});
  await btn("AI 명령").click();const modal=page.getByRole("dialog",{name:"AI 명령"});await modal.waitFor();
  await btn("편집 상태 · 에셋 보기",modal).click();
  const state=JSON.parse(await modal.getByLabel("현재 편집 상태 JSON").inputValue());const beforeCount=state.slides.length,newIndex=beforeCount+1;assert(state.assets.some(a=>a.name==="qa-transparent-subject.png"));
  await modal.locator(".ai-preview").getByRole("button",{name:"닫기",exact:true}).click();
  const plan={version:1,commands:[{op:"add_slide",layout:"freeform",style:{background:"#151520"},layers:[
    {op:"add_shape",kind:"rectangle",name:"thin accent",geometry:{x:80,y:80,width:920,height:6},shape:{fill:"#dfff55",strokeWidth:0}},
    {op:"add_asset",assetName:"qa-transparent-subject.png",name:"subject",geometry:{x:200,y:200,width:600,height:600,crop:{fit:"contain",x:50,y:50,zoom:1}},outline:{width:20,color:"#ff087f",offsetX:12,offsetY:0}},
    {op:"add_text",name:"overflow test",text:"긴 문장을 여러 줄로 작성해 텍스트가 박스에서 잘리는지 검사합니다. ".repeat(8),style:{fontSize:38,color:"#ffffff"},geometry:{x:80,y:920,width:420,height:80},autoFit:false}
  ]}]};
  await modal.getByLabel("명령 JSON 열기").setInputFiles({name:"qa-plan.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(plan))});
  await page.waitForFunction(()=>document.querySelector('textarea[aria-label="AI 편집 명령 JSON"]')?.value.includes("qa-transparent-subject.png"));await btn("검증하고 렌더링",modal).click();
  await modal.getByText("검증 성공 · 4개 명령").waitFor();
  assert.equal(await page.locator("[data-workspace-frame]").count(),beforeCount);
  const previews=modal.locator(".ai-review-page");
  const target=previews.nth(newIndex-1);
  await target.locator("img").waitFor({timeout:90000});
  assert.equal(await previews.count(),newIndex);
  assert.equal(await target.locator("img").evaluate(async e=>{await e.decode();return e.naturalWidth;}),540);
  await target.click();
  assert((await modal.locator(".ai-review-detail").innerText()).includes("텍스트가 박스에서 잘립니다"));
  await modal.locator(".ai-review-diagnostics").scrollIntoViewIfNeeded();
  await page.screenshot({path:"browser-qa/ai-review-detail.png"});
  await btn("편집 명령 적용",modal).click();await modal.getByText("편집 명령 적용 완료 · 실행 취소 가능").waitFor();
  await modal.getByRole("button",{name:"닫기",exact:true}).click();
  await page.locator(`[data-slide-index="${newIndex}"] [data-outline-state="ready"] img`).waitFor({timeout:30000});
  await page.getByRole("button",{name:`프레임 ${newIndex} 선택`,exact:true}).click();
  await btn("내보내기").click();
  const download=page.waitForEvent("download",{timeout:90000});
  await btn(String(newIndex).padStart(2,"0")+".png 다운로드").click();const saved=await download;await saved.saveAs("browser-qa/outline-export.png");
  const png=PNG.sync.read(readFileSync("browser-qa/outline-export.png"));
  assert.equal(png.width,1080);assert.equal(png.height,1350);
  let pink=0,cyan=0;for(let i=0;i<png.data.length;i+=4){if(png.data[i]>220&&png.data[i+1]<45&&png.data[i+2]>90&&png.data[i+2]<155)pink++;if(png.data[i]<35&&png.data[i+1]>160&&png.data[i+2]>200)cyan++;}
  let stripeHeight=0;for(let y=70;y<100;y++){const i=(y*png.width+500)*4;if(png.data[i]>190&&png.data[i+1]>240&&png.data[i+2]<120)stripeHeight++;}assert.equal(stripeHeight,6,"6px rectangle must actually render 6px");
  assert(pink>5000,"outline did not export: "+pink);assert(cyan>50000,"original cutout did not export: "+cyan);
  if(process.env.CAROUSEL_MCP_TOKEN){
    await btn("AI 명령").click();await btn("MCP 연결",modal).click();
    await modal.getByLabel("MCP 연결 토큰").fill(process.env.CAROUSEL_BRIDGE_TOKEN);await btn("MCP 서버 연결",modal).click();
    await modal.getByText("연결됨",{exact:true}).waitFor({timeout:15000});
    let id=0;
    const rpc=async(name,args)=>{const resp=await fetch("http://127.0.0.1:8787/mcp",{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json, text/event-stream","Authorization":"Bearer "+process.env.CAROUSEL_MCP_TOKEN,"MCP-Protocol-Version":"2025-06-18"},body:JSON.stringify({jsonrpc:"2.0",id:++id,method:"tools/call",params:{name,arguments:args}})});return (await resp.json()).result;};
    const restricted=await rpc("review_editor_slide",{slide:newIndex});assert.equal(restricted.content.length,1);assert(JSON.parse(restricted.content[0].text).review.issues.some(i=>i.kind==="overflow"));
    await modal.getByLabel("렌더링 검수 이미지 공유 허용").check();
    const shared=await rpc("review_editor_slide",{slide:newIndex});assert.equal(shared.content[1].type,"image");assert.equal(PNG.sync.read(Buffer.from(shared.content[1].data,"base64")).width,540);
    await modal.getByLabel("렌더링 검수 이미지 공유 허용").uncheck();await btn("MCP 연결 해제",modal).click();await modal.getByRole("button",{name:"닫기",exact:true}).click();
    console.log("PASS: MCP review metrics and per-session rendered-image permission.");
  }
  assert.deepEqual(errors,[]);
  console.log("PASS: actual PNG preview, overflow diagnostics, named local asset, atomic apply, alpha outline exported pixels",pink,cyan);
}finally{await browser.close();}
