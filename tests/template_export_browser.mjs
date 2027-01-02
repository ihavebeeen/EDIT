import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { PNG } from 'pngjs';
import JSZip from 'jszip';
import { mkdirSync,readFileSync,writeFileSync } from 'node:fs';
mkdirSync('browser-qa',{recursive:true});
const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
const page=await browser.newPage({viewport:{width:1440,height:960},acceptDownloads:true});const errors=[];page.on('pageerror',e=>errors.push(e.message));
const frames=page.locator('.workspace-artboard');
const shot=async n=>page.screenshot({path:'browser-qa/'+n+'.png'});
async function template(){await page.getByTitle('템플릿 선택',{exact:true}).click();const gallery=page.locator('.template-gallery');await gallery.waitFor();return gallery;}
async function applyDeck(gallery){await gallery.getByRole('radio',{name:'새 초안'}).check();await gallery.getByRole('button',{name:/전체 \d+장 열기/}).click();await gallery.waitFor({state:'detached',timeout:120000});await page.locator('.busy-overlay').waitFor({state:'detached',timeout:120000});await frames.first().waitFor();return frames.count();}
async function download(scale,all,name){await page.getByRole('button',{name:'내보내기',exact:true}).click();const modal=page.getByRole('dialog',{name:'슬라이드 내보내기'});await modal.getByRole('button',{name:new RegExp('^'+scale+'×')}).click();let event=page.waitForEvent('download',{timeout:300000});await modal.getByRole('button',{name:all?/전체 .*ZIP 다운로드/:/\.png 다운로드/}).click();let d=await event;let path='browser-qa/'+name+(all?'.zip':'.png');await d.saveAs(path);return readFileSync(path);}
function check(b,w,h){let p=PNG.sync.read(b);assert.equal(p.width,w);assert.equal(p.height,h);let colors=new Set(),solid=0;for(let y=0;y<h;y+=Math.max(1,Math.floor(h/80)))for(let x=0;x<w;x+=Math.max(1,Math.floor(w/80))){let i=(y*w+x)*4;colors.add(Array.from(p.data.subarray(i,i+4)).join(','));if(p.data[i+3]>128)solid++;}assert(colors.size>15&&solid>100,'Blank or missing rendering');return p;}
function compare(view,out){let sum=0,n=0;for(let y=.04;y<.96;y+=.02)for(let x=.04;x<.96;x+=.02){let a=(Math.floor(y*view.height)*view.width+Math.floor(x*view.width))*4,b=(Math.floor(y*out.height)*out.width+Math.floor(x*out.width))*4;for(let k=0;k<3;k++){sum+=Math.abs(view.data[a+k]-out.data[b+k]);n++;}}return sum/n;}
try{
 await page.goto('http://127.0.0.1:4173/',{waitUntil:'domcontentloaded'});await frames.first().waitFor();
 let gallery=await template();await gallery.locator('.theme-card').filter({hasText:'블루 저널'}).click();const n=await applyDeck(gallery);assert(n>=5);
 await page.getByRole('button',{name:'프레임 1 선택',exact:true}).click();const guides=page.getByRole('button',{name:'안전 가이드',exact:true});if(await guides.getAttribute('aria-pressed')==='true')await guides.click();
 await page.waitForFunction(()=>[...document.querySelectorAll('.workspace-artboard:first-child img')].every(e=>e.complete&&e.naturalWidth>0),{},{timeout:30000});await page.evaluate(()=>document.fonts.ready);await shot('blue-editor');
 const preview=PNG.sync.read(await frames.first().locator('.interactive.slide-canvas').screenshot({path:'browser-qa/blue-preview.png'}));
 const zip=await JSZip.loadAsync(await download(2,true,'blue-2x-all'));let names=Object.keys(zip.files);assert.deepEqual(names,Array.from({length:n},(_,i)=>String(i+1).padStart(2,'0')+'.png'));
 for(let i=0;i<n;i++){let b=await zip.file(names[i]).async('nodebuffer');let p=check(b,2160,2700);writeFileSync('browser-qa/blue-'+names[i],b);if(!i){let metric=compare(preview,p);console.log('Editor/export sampled RGB difference',metric);assert(metric<35,'First cover visual differs substantially from editor');}}
 console.log('Design preset blue journal',n,'full 2x slides verified');
 gallery=await template();if(await gallery.getByRole('button',{name:'모든 템플릿',exact:true}).isVisible())await gallery.getByRole('button',{name:'모든 템플릿',exact:true}).click();await gallery.getByRole('button',{name:'사견형',exact:true}).click();await gallery.getByRole('radio',{name:'새 초안'}).check();await gallery.locator('.page-design-card').first().click();await gallery.getByRole('button',{name:'1장 열기',exact:true}).click();await gallery.waitFor({state:'detached',timeout:120000});await page.locator('.busy-overlay').waitFor({state:'detached',timeout:120000});
 await page.getByRole('button',{name:'프레임 1 선택',exact:true}).click();const b=await download(1,false,'opinion-1x');check(b,1080,1350);await shot('opinion-editor');assert.deepEqual(errors,[]);console.log('Design and opinion template raster fidelity / complete 2x ZIP passed.');
}catch(e){console.log('ERRORS',errors, (await page.locator('body').innerText()).slice(0,2500));await shot('template-failure');throw e;}finally{await browser.close();}
