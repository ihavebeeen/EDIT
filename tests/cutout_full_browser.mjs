import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { PNG } from 'pngjs';
import { mkdirSync,readFileSync } from 'node:fs';
mkdirSync('browser-qa',{recursive:true});
const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
const page=await browser.newPage({viewport:{width:1440,height:960},acceptDownloads:true});
const errors=[];page.on('pageerror',e=>errors.push(e.message));
const studio=page.getByRole('dialog',{name:'이미지 누끼 작업실'}),stage=studio.locator('.cutout-image');
const files=[['station',.46,.53],['market',.75,.55],['records',.37,.43]];
const shot=async n=>page.screenshot({path:'browser-qa/'+n+'.png'});
const ready=async()=>{await page.waitForFunction(()=>/사진에서 남길 대상을 클릭하세요|실패|실행하지 못했습니다|분석하지 못했습니다/.test(document.querySelector('.cutout-model-status')?.textContent||''),{},{timeout:300000});assert.match(await studio.locator('.cutout-model-status').innerText(),/사진에서 남길 대상을 클릭하세요/);};
const result=async()=>{await page.waitForFunction(()=>/선택 영역을 확인하세요|실행하지 못했습니다/.test(document.querySelector('.cutout-model-status')?.textContent||''),{},{timeout:120000});assert.match(await studio.locator('.cutout-model-status').innerText(),/선택 영역을 확인하세요/);await studio.locator('.cutout-candidates button').first().waitFor();};
const click=async(x,y)=>{let r=await stage.boundingBox();assert(r?.width>0);await stage.click({position:{x:r.width*x,y:r.height*y}});await result();};
function alpha(p){let clear=0,solid=0,partial=0;for(let i=3;i<p.data.length;i+=4){if(!p.data[i])clear++;else if(p.data[i]===255)solid++;else partial++;}return {clear,solid,partial,total:p.width*p.height,w:p.width,h:p.height};}
async function download(label,n){const event=page.waitForEvent('download',{timeout:60000});await studio.getByRole('button',{name:label,exact:true}).click();const d=await event;const name='browser-qa/'+n+'.png';await d.saveAs(name);const p=PNG.sync.read(readFileSync(name));const a=alpha(p);assert(a.clear>0&&a.solid>0,JSON.stringify(a));console.log(n,a);return a;}
try{
 await page.goto('http://127.0.0.1:4173/',{waitUntil:'domcontentloaded'});await page.getByTitle('이미지 누끼 작업실',{exact:true}).click();await studio.waitFor();await shot('00-empty');
 for(const [name,x,y] of files){
   await studio.locator('input[type=file]').setInputFiles('public/presets/opinion-v1/'+name+'.jpg');await ready();await click(x,y);await shot(name+'-mask');
   const count=await studio.locator('.cutout-candidates button').count();assert(count>=2);await studio.locator('.cutout-candidates button').nth(1).click();assert.equal(await studio.locator('.cutout-candidates button').nth(1).getAttribute('aria-pressed'),'true');await studio.locator('.cutout-candidates button').first().click();
   if(name==='station'){
     await studio.getByRole('button',{name:/제외/}).click();await click(.70,.52);assert.equal(await studio.locator('.cutout-point.negative').count(),1);
     await studio.getByRole('button',{name:/마지막 취소/}).click();await result();assert.equal(await studio.locator('.cutout-point.negative').count(),0);
   }
   await studio.getByRole('button',{name:'누끼 미리보기',exact:true}).click();await studio.locator('.cutout-result').waitFor();await shot(name+'-preview');
   const trim=studio.getByRole('checkbox',{name:/투명 여백/});await trim.uncheck();const untrim=await download('투명 PNG 저장',name+'-full');await trim.check();const cropped=await download('투명 PNG 저장',name+'-trim');assert(cropped.w<=untrim.w&&cropped.h<=untrim.h&&cropped.total<=untrim.total);
 }
 for(const [w,h] of [[513,740],[375,812],[320,680]]){await page.setViewportSize({width:w,height:h});const dims=await studio.evaluate(e=>({window:innerWidth,document:document.documentElement.scrollWidth,header:e.querySelector('.cutout-header').scrollWidth,client:e.querySelector('.cutout-header').clientWidth}));console.log('mobile',w,dims);assert(dims.document===w&&dims.header<=dims.client+1,JSON.stringify(dims));await shot('mobile-'+w);}
 await page.setViewportSize({width:1440,height:960});await studio.getByRole('button',{name:/번 슬라이드에 추가/}).click();await studio.waitFor({state:'detached',timeout:30000});await page.locator('.selected-inspector-head').waitFor();assert.match(await page.locator('.selected-inspector-head').innerText(),/누끼/);
 await page.waitForFunction(()=>document.querySelector('.save-status')?.textContent.includes('저장 완료'),{},{timeout:20000});await shot('inserted');await page.reload();await page.locator('.workspace-toolbar').waitFor();await page.waitForFunction(()=>[...document.querySelectorAll('.floating-layer img')].some(i=>i.complete&&i.naturalWidth>0),{},{timeout:30000});await shot('restored');
 assert.deepEqual(errors,[]);console.log('Real cutout: 3 image types, mask candidates, exclusions, undo, full/trim transparent PNG, mobile, insertion and persistence passed.');
}catch(e){console.log('ERRORS',errors,'STATUS',await studio.locator('.cutout-model-status').innerText().catch(()=>''));await shot('cutout-failure');throw e;}finally{await browser.close();}
