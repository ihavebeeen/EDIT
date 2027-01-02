import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { PNG } from 'pngjs';
import { mkdirSync,readFileSync } from 'node:fs';
mkdirSync('browser-qa',{recursive:true});
const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
const page=await browser.newPage({viewport:{width:1440,height:960},acceptDownloads:true});
const errors=[];page.on('pageerror',e=>errors.push(e.message));
const studio=page.getByRole('dialog',{name:'이미지 편집'}),stage=studio.locator('.cutout-image');
const files=[['station',.46,.53],['market',.75,.55],['records',.37,.43]];
const shot=async n=>page.screenshot({path:'browser-qa/'+n+'.png'});
const ready=async()=>{await page.waitForFunction(()=>/사진에서 남길 대상을 클릭하세요|실패|실행하지 못했습니다|분석하지 못했습니다/.test(document.querySelector('.cutout-model-status')?.textContent||''),{},{timeout:300000});assert.match(await studio.locator('.cutout-model-status').innerText(),/사진에서 남길 대상을 클릭하세요/);};
const result=async()=>{await page.waitForFunction(()=>/선택 영역을 확인하세요|실행하지 못했습니다/.test(document.querySelector('.cutout-model-status')?.textContent||''),{},{timeout:120000});assert.match(await studio.locator('.cutout-model-status').innerText(),/선택 영역을 확인하세요/);await studio.locator('.cutout-candidates button').first().waitFor();};
const click=async(x,y)=>{let r=await stage.boundingBox();assert(r?.width>0);await stage.click({position:{x:r.width*x,y:r.height*y}});await result();};
function alpha(p){let clear=0,solid=0,partial=0;for(let i=3;i<p.data.length;i+=4){if(!p.data[i])clear++;else if(p.data[i]===255)solid++;else partial++;}return {clear,solid,partial,total:p.width*p.height,w:p.width,h:p.height};}
async function download(label,n){const event=page.waitForEvent('download',{timeout:60000});await studio.getByRole('button',{name:label,exact:true}).click();const d=await event;const name='browser-qa/'+n+'.png';await d.saveAs(name);const p=PNG.sync.read(readFileSync(name));const a=alpha(p);assert(a.clear>0&&a.solid>0,JSON.stringify(a));console.log(n,a);return a;}
try{
 await page.goto('http://127.0.0.1:4173/',{waitUntil:'domcontentloaded'});await page.getByTitle('이미지 편집 작업실',{exact:true}).click();await studio.waitFor();await studio.getByRole('tab',{name:'누끼',exact:true}).click();await shot('00-empty');
 for(const [name,x,y] of files){
   await studio.locator('input[type=file]').setInputFiles('public/presets/opinion-v1/'+name+'.jpg');await ready();assert.equal(await studio.getByRole('button',{name:/포함/}).getAttribute('aria-pressed'),'true','Mode must reset when a new source is loaded');await click(x,y);await shot(name+'-mask');
   const count=await studio.locator('.cutout-candidates button').count();assert(count>=2);await studio.locator('.cutout-candidates button').nth(1).click();assert.equal(await studio.locator('.cutout-candidates button').nth(1).getAttribute('aria-pressed'),'true');await studio.locator('.cutout-candidates button').first().click();
   if(name==='station'){
     await studio.getByRole('button',{name:/제외/}).click();await click(.70,.52);assert.equal(await studio.locator('.cutout-point.negative').count(),1);
     await studio.getByRole('button',{name:/마지막 취소/}).click();await result();assert.equal(await studio.locator('.cutout-point.negative').count(),0);
     // Edit actual SAM alpha, verify both erase and restore change real pixels and undo restores them.
     const overlay=studio.locator('.cutout-mask');
     const locatePixel=async(want)=>overlay.evaluate((c,v)=>{const a=c.getContext('2d').getImageData(0,0,c.width,c.height).data;for(let y=8;y<c.height-8;y++)for(let x=8;x<c.width-8;x++){if(a[(y*c.width+x)*4+3]===v)return {x,y,w:c.width,h:c.height};}throw Error('missing mask pixel '+v);},want);
     const pixel=async(p)=>overlay.evaluate((c,q)=>c.getContext('2d').getImageData(q.x,q.y,1,1).data[3],p);
     const solid=await locatePixel(255),clear=await locatePixel(0);
     const drawAt=async(p)=>{const r=await stage.boundingBox();await stage.click({position:{x:(p.x+.5)*r.width/p.w,y:(p.y+.5)*r.height/p.h}});};
     await studio.getByRole('button',{name:'지우기',exact:true}).click();await drawAt(solid);await page.waitForFunction(p=>document.querySelector('.cutout-mask').getContext('2d').getImageData(p.x,p.y,1,1).data[3]===0,solid);assert.equal(await pixel(solid),0);
     await studio.getByRole('button',{name:'보정 취소',exact:true}).click();await page.waitForFunction(p=>document.querySelector('.cutout-mask').getContext('2d').getImageData(p.x,p.y,1,1).data[3]===255,solid);
     await studio.getByRole('button',{name:'복원',exact:true}).click();await drawAt(clear);await page.waitForFunction(p=>document.querySelector('.cutout-mask').getContext('2d').getImageData(p.x,p.y,1,1).data[3]===255,clear);assert.equal(await pixel(clear),255);
     await studio.getByRole('button',{name:'보정 초기화',exact:true}).click();await page.waitForFunction(p=>document.querySelector('.cutout-mask').getContext('2d').getImageData(p.x,p.y,1,1).data[3]===0,clear);
     const fit=await stage.boundingBox();await studio.getByRole('button',{name:'누끼 확대',exact:true}).click();await page.waitForFunction(w=>document.querySelector('.cutout-image').getBoundingClientRect().width>w*1.4,fit.width);await studio.getByRole('button',{name:'누끼 화면 이동',exact:true}).click();await shot('station-zoom-refinement');await studio.getByRole('button',{name:'누끼 화면에 맞춤',exact:true}).click();await studio.getByRole('button',{name:'누끼 화면 이동',exact:true}).click();

   }
   if(name==='market'||name==='records'){
     const landmarks=name==='market'?[[.70,.34],[.75,.55],[.73,.84],[.66,.96]]:[[.38,.25],[.37,.43],[.37,.61],[.39,.70]];
     const outside=name==='market'?[.92,.56]:[.64,.43];
     await studio.getByRole('button',{name:/포함/}).click();for(const [px,py] of landmarks)await click(px,py);
     await studio.getByRole('button',{name:/제외/}).click();await click(...outside);
     const masks=studio.locator('.cutout-candidates button');let candidates=[];
     for(let k=0;k<await masks.count();k++){await masks.nth(k).click();await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));const q=await studio.locator('.cutout-mask').evaluate((c,pts)=>{const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let top=c.height,bottom=-1,left=c.width,right=-1,area=0;for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++)if(d[(y*c.width+x)*4+3]>127){top=Math.min(top,y);bottom=Math.max(bottom,y);left=Math.min(left,x);right=Math.max(right,x);area++;}const included=pts.map(([x,y])=>d[(Math.min(c.height-1,Math.round(y*(c.height-1)))*c.width+Math.min(c.width-1,Math.round(x*(c.width-1))))*4+3]>127);return{top:top/c.height,bottom:bottom/c.height,left:left/c.width,right:right/c.width,area:area/(c.width*c.height),included};},landmarks);candidates.push({k,...q});}
     console.log(name+' whole-subject candidate metrics',JSON.stringify(candidates));
     const desired=candidates.filter(c=>c.included.every(Boolean)&&c.bottom-c.top>.42).sort((a,b)=>a.area-b.area)[0];
     assert(desired,name+' multi-point subject-height/landmark check failed '+JSON.stringify(candidates));
     await masks.nth(desired.k).click();await shot(name+'-whole-subject-mask');
   }
   await studio.getByRole('button',{name:'누끼 미리보기',exact:true}).click();await studio.locator('.cutout-result').waitFor();await shot(name+'-preview');
   const trim=studio.getByRole('checkbox',{name:/투명 여백/});await trim.uncheck();const untrim=await download('투명 PNG 저장',name+'-full');await trim.check();const cropped=await download('투명 PNG 저장',name+'-trim');assert(cropped.w<=untrim.w&&cropped.h<=untrim.h&&cropped.total<=untrim.total);const actual=await studio.locator('.cutout-result').evaluate(c=>({w:c.width,h:c.height}));assert.deepEqual(actual,{w:cropped.w,h:cropped.h},'Preview dimensions must match downloaded PNG');
 }
 for(const [w,h] of [[513,740],[375,812],[320,680]]){await page.setViewportSize({width:w,height:h});const dims=await studio.evaluate(e=>({window:innerWidth,document:document.documentElement.scrollWidth,header:e.querySelector('.image-edit-header').scrollWidth,client:e.querySelector('.image-edit-header').clientWidth}));console.log('mobile',w,dims);assert(dims.document===w&&dims.header<=dims.client+1,JSON.stringify(dims));await shot('mobile-'+w);}
 await page.setViewportSize({width:1440,height:960});await studio.getByRole('button',{name:/슬라이드에 새 레이어 추가/}).click();await studio.waitFor({state:'detached',timeout:30000});await page.locator('.selected-inspector-head').waitFor();assert.match(await page.locator('.selected-inspector-head').innerText(),/누끼/);
 await page.waitForFunction(()=>document.querySelector('.save-status')?.textContent.includes('저장 완료'),{},{timeout:20000});await shot('inserted');await page.reload();await page.locator('.workspace-toolbar').waitFor();await page.waitForFunction(()=>[...document.querySelectorAll('.floating-layer img')].some(i=>i.complete&&i.naturalWidth>0),{},{timeout:30000});await shot('restored');
 assert.deepEqual(errors,[]);console.log('Real cutout: 3 image types, mask candidates, exclusions, undo, full/trim transparent PNG, mobile, insertion and persistence passed.');
}catch(e){console.log('ERRORS',errors,'STATUS',await studio.locator('.cutout-model-status').innerText().catch(()=>''));await shot('cutout-failure');throw e;}finally{await browser.close();}
