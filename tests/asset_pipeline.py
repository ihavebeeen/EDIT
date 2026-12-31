from playwright.sync_api import sync_playwright, expect
from pathlib import Path
from PIL import Image
import io, zipfile, json, base64, time, os, tempfile
from urllib.parse import urljoin
temp=tempfile.TemporaryDirectory(prefix="carousel-v2-");data=Path(temp.name);url=os.environ.get("TEST_URL","http://127.0.0.1:4173/");v1_url=os.environ.get("V1_URL")
def png(rgb): 
 b=io.BytesIO();Image.new("RGB",(220,140),rgb).save(b,format="PNG");return b.getvalue()
(data/'old.png').write_bytes(png((220,42,62)))
(data/'new.png').write_bytes(png((20,170,210)))
with zipfile.ZipFile(data/'assets.zip','w') as z:
 z.writestr('스티커/한글 이미지.png',png((110,30,210)))
 z.writestr('도형/테스트.svg','<svg xmlns="http://www.w3.org/2000/svg" width="220" height="150" onload="alert(1)"><script>alert(1)</script><rect width="220" height="150" fill="#23ff70"/><image href="https://example.com/a.png" width="4" height="4"/></svg>')
 z.writestr('__MACOSX/hidden.png',png((3,4,5)))
 z.writestr('스티커/.hidden.png',png((3,4,5)))
 z.writestr('스티커/.DS_Store',b'bad');z.writestr('지원안됨.txt',b'bad');z.writestr('빈 폴더/',b'')
folder=data/'폴더팩';(folder/'카테고리').mkdir(parents=True,exist_ok=True);(folder/'카테고리'/'폴더이미지.png').write_bytes(png((20,50,60)))
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),headless=True,args=['--no-sandbox'])
 page=b.new_page(viewport={'width':1440,'height':960},accept_downloads=True)
 page.on('pageerror',lambda e: print('PAGE ERROR',e,flush=True))
 page.on('console',lambda m: print('CONSOLE',m.type,m.text[:350],flush=True) if m.type in ('error','warning') else None)
 if v1_url:
  page.goto(v1_url)
  page.locator('.slide-item').first.wait_for()
  title=page.locator('.interactive .field-title .field-text');title.click();title.press('Control+a');page.keyboard.insert_text('마이그레이션 테스트');page.locator('.workspace-toolbar').click()
  page.locator('input[type=file]').first.set_input_files(str(data/'old.png'))
  page.locator('.media-card').first.wait_for()
  page.get_by_role('button',name='자유 레이어로 추가').first.click()
  expect(page.locator('.interactive .floating-layer')).to_have_count(1);page.wait_for_timeout(1100)
  print('v1 old data saved',flush=True)
 else:
  page.goto(urljoin(url,"licenses/Pretendard-OFL.txt"))
  page.evaluate("""(b64)=>new Promise((resolve,reject)=>{const req=indexedDB.open('carousel-studio',1);
  req.onupgradeneeded=()=>{req.result.createObjectStore('drafts',{keyPath:'id'});req.result.createObjectStore('blobs');};
  req.onsuccess=()=>{const db=req.result,tx=db.transaction(['drafts','blobs'],'readwrite'),assetId='v1-image',id='v1-draft';
  const style={titleSize:104,bodySize:45,letterSpacing:-2,lineHeight:1.35,paddingX:92,paddingY:100,align:'left',accent:'#ceef6c',background:'#182821',color:'#f8f8ef'};
  const offsets={title:{x:0,y:0},subtitle:{x:0,y:0},body:{x:0,y:0},keyword:{x:0,y:0}};
  const content={title:'마이그레이션 테스트',subtitle:'테스트',body:'기존 이미지와 텍스트 유지',keyword:'V1'};
  tx.objectStore('drafts').put({version:1,id,name:'V1 초안',updatedAt:Date.now(),height:1350,slides:[{id:'s1',layout:'cover',content,style,offsets,photo:{assetId:null,x:50,y:50,zoom:1},floating:[{id:'old-layer',assetId,x:400,y:650,width:220,height:140,rotation:0,opacity:1}]}],media:[{id:assetId,name:'old.png',type:'image/png',width:220,height:140}]});
  tx.objectStore('blobs').put(new Blob([Uint8Array.from(atob(b64),c=>c.charCodeAt(0))],{type:'image/png'}),assetId);tx.oncomplete=()=>{localStorage.setItem('carousel-active',id);db.close();resolve()};tx.onerror=reject};req.onerror=reject})""",base64.b64encode((data/'old.png').read_bytes()).decode())
  print('V1 migration fixture created',flush=True)
 page.goto(url)
 page.locator('.slide-item').first.wait_for()
 expect(page.locator('.interactive .field-title .field-text')).to_have_text('마이그레이션 테스트')
 expect(page.locator('.interactive .floating-layer img')).to_have_count(1)
 page.get_by_role('button',name='미디어',exact=True).click()
 page.get_by_role('button',name='에셋',exact=True).click()
 expect(page.locator('.asset-tile')).to_have_count(39,timeout=90000)
 print('Penpot 39 loaded; v1 title and layer preserved',flush=True)
 page.get_by_role('tab',name='G01/Variations/Form',exact=True).click()
 expect(page.locator('.asset-tile')).to_have_count(12)
 page.get_by_role('tab',name='전체',exact=True).click()
 page.get_by_role('textbox',name='에셋 파일명 검색').fill('G01V Form 01')
 expect(page.locator('.asset-tile')).to_have_count(1)
 page.locator('.asset-tile').first.click()
 expect(page.locator('.interactive .floating-layer img')).to_have_count(2)
 # asset pack
 page.get_by_role('textbox',name='에셋 파일명 검색').fill('')
 page.locator('input[aria-label="에셋 ZIP 업로드"]').set_input_files(str(data/'assets.zip'))
 expect(page.locator('.asset-tile')).to_have_count(41,timeout=60000)
 page.get_by_role('tab',name='스티커',exact=True).click()
 expect(page.locator('.asset-tile')).to_have_count(1)
 expect(page.locator('.asset-tile')).to_contain_text('한글 이미지.png')
 page.get_by_role('tab',name='도형',exact=True).click()
 page.locator('.asset-tile').first.click()
 expect(page.locator('.interactive .floating-layer img')).to_have_count(3)
 svg=page.locator('.interactive .floating-layer img').last.evaluate('(img)=>fetch(img.src).then(r=>r.text())')
 assert '<script' not in svg and 'onload' not in svg and 'https://example' not in svg
 print('ZIP filtering and SVG sanitation OK',flush=True)
 # crop
 page.get_by_role('spinbutton',name='크롭 확대 값').fill('2')
 assert 'scale(2)' in page.locator('.interactive .floating-layer img').last.get_attribute('style')
 # shape
 page.get_by_role('button',name='도형',exact=True).click()
 expect(page.locator('.shape-preset')).to_have_count(12)
 page.get_by_role('button',name='일반 말풍선',exact=False).last.click()
 shape=page.locator('.interactive .floating-layer .shape-graphic')
 expect(shape).to_have_count(1)
 oldheight=shape.locator('..').evaluate('(e)=>e.clientHeight')
 page.get_by_role('textbox',name='도형 문구').fill('길어진 문구를 자연스럽게 줄바꿈하여 꼬리와 테두리 비율을 유지하는 테스트 문장입니다. 반복해서 길이를 확인합니다.')
 newheight=shape.locator('..').evaluate('(e)=>e.clientHeight')
 assert newheight>oldheight,(oldheight,newheight)
 assert shape.locator('tspan').count()>1
 page.get_by_label('도형 배경색').fill('#ff00aa')
 page.get_by_label('도형 글자색').fill('#ffffff')
 page.get_by_label('꼬리 또는 화살표 방향').select_option('left')
 page.screenshot(path=str(data/'editor.png'))
 print('shape long text and controls OK',oldheight,newheight,flush=True)
 # export immediate
 page.get_by_role('button',name='내보내기',exact=False).first.click()
 with page.expect_download(timeout=60000) as dl:page.get_by_role('button',name='01.png 다운로드').click()
 dl.value.save_as(str(data/'v2.png'))
 img=Image.open(data/'v2.png').convert('RGB')
 assert img.size==(1080,1350)
 assert sum(1 for px in img.getdata() if px==(255,0,170))>1000
 print('SnapDOM shape color/size verified',flush=True)
 # canvas direct file drop + image paste
 payload=base64.b64encode((data/'new.png').read_bytes()).decode()
 page.evaluate('''(b64)=>{const bytes=Uint8Array.from(atob(b64),c=>c.charCodeAt(0)),dt=new DataTransfer();dt.items.add(new File([bytes],'드롭.png',{type:'image/png'}));const v=document.querySelector('.canvas-viewport');v.dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:dt,clientX:650,clientY:400}))}''',payload)
 expect(page.locator('.interactive .floating-layer')).to_have_count(5,timeout=30000)
 page.evaluate('''(b64)=>{const dt=new DataTransfer();dt.items.add(new File([Uint8Array.from(atob(b64),c=>c.charCodeAt(0))],'붙여넣기.png',{type:'image/png'}));document.body.dispatchEvent(new ClipboardEvent('paste',{bubbles:true,cancelable:true,clipboardData:dt}))}''',payload)
 expect(page.locator('.interactive .floating-layer')).to_have_count(6,timeout=30000)
 print('canvas file drop and clipboard paste OK',flush=True)
 # replace old list, preserve existing layers
 page.get_by_role('button',name='전체 교체',exact=True).click()
 page.once('dialog',lambda d:d.accept())
 page.locator('input[aria-label="에셋 ZIP 업로드"]').set_input_files(str(data/'new.png'))
 expect(page.locator('.asset-tile')).to_have_count(1,timeout=30000)
 expect(page.locator('.interactive .floating-layer')).to_have_count(6)
 page.get_by_role('button',name='팩 추가',exact=True).click()
 page.locator('input[aria-label="에셋 폴더 불러오기"]').set_input_files(str(folder))
 expect(page.locator('.asset-tile')).to_have_count(2,timeout=30000)
 print('folder / pack replacement OK',flush=True)
 page.wait_for_timeout(1100)
 page.reload()
 page.locator('.slide-item').first.wait_for()
 expect(page.locator('.interactive .floating-layer')).to_have_count(6)
 expect(page.locator('.interactive .floating-layer img')).to_have_count(5)
 page.get_by_role('button',name='미디어',exact=True).click();page.get_by_role('button',name='에셋',exact=True).click()
 expect(page.locator('.asset-tile')).to_have_count(2,timeout=30000)
 state=page.evaluate('''()=>new Promise((resolve,reject)=>{const req=indexedDB.open('carousel-studio');req.onsuccess=()=>{const d=req.result,tx=d.transaction(['drafts','assetMeta'],'readonly'),r=tx.objectStore('drafts').getAll(),m=tx.objectStore('assetMeta').getAll();tx.oncomplete=()=>{resolve({version:d.version,stores:[...d.objectStoreNames],draftVersion:r.result[0].version,assets:m.result.length,visible:m.result.filter(v=>v.visible).length});d.close()}};req.onerror=reject})''')
 print('IDB after reload',state,flush=True); assert state['version']==2 and state['draftVersion']==2 and state['visible']==2
 b.close()
temp.cleanup()
