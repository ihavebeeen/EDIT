import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { PNG } from 'pngjs';
import JSZip from 'jszip';
import { mkdirSync,readFileSync,writeFileSync } from 'node:fs';
mkdirSync('browser-qa',{recursive:true});
const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
const page=await browser.newPage({viewport:{width:1440,height:960},acceptDownloads:true});const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')console.log('CONSOLE',m.text().slice(0,500));});
const right=page.locator('.right-panel'),dock=page.locator('.workspace-tool-dock'),frames=page.locator('.workspace-artboard');
const field=name=>right.getByLabel(name,{exact:true});const shot=async n=>page.screenshot({path:'browser-qa/'+n+'.png'});
const set=async(name,v)=>{let f=field(name);await f.fill(String(v));await f.press('Enter');};
const selectFrame=async n=>{await page.getByRole('button',{name:'프레임 '+n+' 선택',exact:true}).click();};
const exportModal=async(scale)=>{await page.getByRole('button',{name:'내보내기',exact:true}).click();const modal=page.getByRole('dialog',{name:'슬라이드 내보내기'});await modal.waitFor();await modal.getByRole('button',{name:new RegExp('^'+scale+'×')}).click();return modal;};
async function output(scale,all,name){let modal=await exportModal(scale);await shot(name+'-dialog');let pending=page.waitForEvent('download',{timeout:180000});await modal.getByRole('button',{name:all?/전체 .*ZIP 다운로드/:/\.png 다운로드/}).click();const d=await pending;const path='browser-qa/'+name+(all?'.zip':'.png');await d.saveAs(path);console.log('download',d.suggestedFilename(),readFileSync(path).length);return readFileSync(path);}
function decode(bytes,w,h){const p=PNG.sync.read(bytes);assert.equal(p.width,w);assert.equal(p.height,h);return p;}
function colorCounts(p){let clear=0,partial=0,opaque=0,red=0,green=0;for(let i=0;i<p.data.length;i+=4){const [r,g,b,a]=p.data.subarray(i,i+4);if(!a)clear++;else if(a===255)opaque++;else partial++;if(r>140&&g<95&&b<110&&a>15)red++;if(g>100&&r<100&&b<130&&a>15)green++;}return{clear,partial,opaque,red,green};}
try{
 await page.goto('http://127.0.0.1:4173/',{waitUntil:'domcontentloaded'});await frames.first().waitFor();const total=await frames.count();assert(total>=2);await selectFrame(1);
 await field('배치 프리셋').selectOption('freeform');await set('배경색 HEX','#00000000');
 await dock.getByRole('button',{name:'자유 텍스트 추가',exact:true}).click();const text=frames.first().locator('.free-text-content').last();await text.dblclick();await text.fill('한글 export TEST');await text.press('Home');for(let i=0;i<2;i++)await page.keyboard.press('Shift+ArrowRight');await right.getByText('2자 선택',{exact:true}).waitFor();await set('빠른 글자색 HEX','#E0202066');await set('글자 크기',100);await field('빠른 글꼴').selectOption('serif');
 await selectFrame(1);await page.locator('.layer-list .layer-row').filter({hasText:'텍스트'}).first().click();await set('X 위치',80);await set('Y 위치',90);await set('박스 너비',900);await set('박스 높이',220);
 await dock.getByRole('button',{name:'사진 프레임 추가',exact:true}).click();await right.locator('input[type=file]').setInputFiles('public/presets/v5/brand-bulb.png');await page.waitForFunction(()=>[...document.querySelectorAll('.workspace-artboard:first-child img')].some(e=>e.complete&&e.naturalWidth>0),{},{timeout:30000});await set('X 위치',390);await set('Y 위치',420);await set('박스 너비',500);await set('박스 높이',660);
 await shot('editor');
 const p1=decode(await output(1,false,'single-1x'),1080,1350),stat=colorCounts(p1);console.log('single stats',stat);assert(stat.clear>50000,'transparent slide background lost');assert(stat.partial>50,'text/photo alpha missing');assert(stat.opaque>5000,'image missing');assert(stat.red>30,'partial Korean text color missing');
 const p2=decode(await output(2,false,'single-2x'),2160,2700),s2=colorCounts(p2);console.log('2x stats',s2);assert(s2.clear>stat.clear*3&&s2.red>stat.red*3);
 const zip=await JSZip.loadAsync(await output(1,true,'all-1x'));let names=Object.keys(zip.files).filter(n=>!zip.files[n].dir);assert.deepEqual(names,Array.from({length:total},(_,i)=>String(i+1).padStart(2,'0')+'.png'));for(let i=0;i<names.length;i++){const b=await zip.file(names[i]).async('nodebuffer');decode(b,1080,1350);writeFileSync('browser-qa/zip-'+names[i],b);}assert.deepEqual(await zip.file('01.png').async('nodebuffer'),readFileSync('browser-qa/single-1x.png'),'ZIP first frame differs from single export');
 // Range parsing, preview before save, repeat downloads and cancel without altering the project.
 let rm=await exportModal(1),ri=rm.getByRole('textbox',{name:'내보낼 슬라이드 범위'});
 await ri.fill('0-99');assert.equal(await rm.getByRole('button',{name:/ZIP 다운로드/}).isDisabled(),true);
 await ri.fill('2');await rm.getByRole('checkbox',{name:'다운로드 전 파일 확인'}).check();await rm.getByRole('button',{name:/선택 1장 ZIP 다운로드/}).click();
 let ready=page.getByRole('dialog',{name:'파일 준비 완료'});await ready.waitFor({timeout:180000});assert.match(await ready.innerText(),/1장/);await shot('range-preview');
 let rangeDownload=page.waitForEvent('download',{timeout:60000});await ready.getByRole('link',{name:/\.zip 저장/}).click();let rd=await rangeDownload;await rd.saveAs('browser-qa/range-2.zip');let rz=await JSZip.loadAsync(readFileSync('browser-qa/range-2.zip'));assert.deepEqual(Object.keys(rz.files),['02.png']);decode(await rz.file('02.png').async('nodebuffer'),1080,1350);await ready.getByRole('button',{name:'닫기',exact:true}).click();
 rm=await exportModal(1);await rm.getByRole('button',{name:/\.png 다운로드/}).click();ready=page.getByRole('dialog',{name:'파일 준비 완료'});await ready.waitFor({timeout:180000});assert(await ready.getByRole('img',{name:'내보낸 슬라이드 미리보기'}).isVisible());await shot('png-preview');await ready.getByRole('button',{name:'닫기',exact:true}).click();
 rm=await exportModal(2);await rm.getByRole('checkbox',{name:'다운로드 전 파일 확인'}).uncheck();await rm.getByRole('button',{name:/전체 .*ZIP 다운로드/}).click();await page.locator('.busy-overlay').getByRole('button',{name:'취소',exact:true}).click();await page.locator('.busy-overlay').waitFor({state:'detached',timeout:180000});assert.match(await page.locator('.toast').innerText(),/취소/);assert.equal(await frames.count(),total);
 await page.getByRole('button',{name:'3:4',exact:true}).click();await selectFrame(1);decode(await output(1,false,'ratio-3x4'),1080,1440);
 await page.setViewportSize({width:375,height:812});const modal=await exportModal(1);const b=await modal.boundingBox();assert(b.x>=0&&b.x+b.width<=376&&b.y>=0&&b.y+b.height<=813);await shot('mobile-dialog');await modal.getByRole('button',{name:'닫기',exact:true}).click();
 assert.deepEqual(errors,[]);console.log('Export: 1x/2x PNG, real alpha, Korean partial text, image, numbered ZIP, 3:4 and mobile modal passed.');
}catch(e){console.log('ERRORS',errors,'BODY',(await page.locator('body').innerText()).slice(-3000));await shot('export-failure');throw e;}finally{await browser.close();}
