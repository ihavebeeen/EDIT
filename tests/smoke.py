from playwright.sync_api import sync_playwright
from pathlib import Path
from PIL import Image
import zipfile, io, os, tempfile
tmp=tempfile.TemporaryDirectory(prefix="carousel-smoke-")
root=Path(tmp.name)
(root/".test").mkdir()
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),headless=True,args=['--no-sandbox'])
 page=b.new_page(viewport={'width':1440,'height':960},accept_downloads=True)
 page.on('pageerror',lambda e:print('PAGE ERROR',e,flush=True))
 page.on('console',lambda m:print('CONSOLE',m.type,m.text[:400],flush=True) if m.type in ('error','warning') else None)
 page.goto(os.environ.get('TEST_URL','http://127.0.0.1:4173/'))
 page.locator('.slide-item').first.wait_for()
 assert page.locator('.slide-item').count()==6
 page.evaluate('document.fonts.ready')
 page.screenshot(path=str(root/'.test/editor.png'))
 # capture 1x
 page.get_by_role('button',name='내보내기',exact=False).first.click()
 with page.expect_download(timeout=60000) as dl:
  page.get_by_role('button',name='01.png 다운로드').click()
 d=dl.value;d.save_as(str(root/'.test/01.png'))
 assert Image.open(root/'.test/01.png').size==(1080,1350)
 print('1x PNG OK',flush=True)
 # choose 3:4 and 2x
 page.get_by_role('button',name='3:4',exact=True).click()
 page.get_by_role('button',name='내보내기',exact=False).first.click()
 page.get_by_role('button',name='2× 고해상도').click()
 with page.expect_download(timeout=60000) as dl:
  page.get_by_role('button',name='01.png 다운로드').click()
 dl.value.save_as(str(root/'.test/2x.png'))
 assert Image.open(root/'.test/2x.png').size==(2160,2880)
 print('2x PNG OK',flush=True)
 # field direct edit
 field=page.locator('.interactive .field-title .field-text')
 field.click()
 field.press('Control+a')
 page.keyboard.insert_text('테스트 제목')
 page.locator('.workspace-toolbar').click()
 assert field.inner_text()=='테스트 제목',field.inner_text()
 page.wait_for_timeout(1100)
 page.reload()
 page.locator('.slide-item').first.wait_for()
 assert page.locator('.interactive .field-title .field-text').inner_text()=='테스트 제목'
 print('save & restore OK',flush=True)
 # upload local photo, click to apply and add layer
 Image.new('RGB',(300,200),(222,60,90)).save(root/'.test/test-image.png')
 page.locator('input[type=file]').first.set_input_files(str(root/'.test/test-image.png'))
 page.locator('.media-card').first.wait_for()
 page.locator('.media-image').first.click()
 assert page.locator('.interactive .photo-slot img').count()==1
 page.get_by_role('button',name='자유 레이어로 추가').first.click()
 assert page.locator('.interactive .floating-layer').count()==1
 box=page.locator('.interactive .floating-layer').bounding_box()
 page.mouse.move(box['x']+box['width']/2,box['y']+box['height']/2)
 page.mouse.down();page.mouse.move(box['x']+box['width']/2+40,box['y']+box['height']/2+30,steps=5);page.mouse.up()
 page.wait_for_timeout(150)
 print('layer drag',page.locator('.interactive .floating-layer').get_attribute('style'),flush=True)
 page.get_by_role('button',name='내보내기',exact=False).first.click()
 page.get_by_role('button',name='1× 기본 해상도').click()
 with page.expect_download(timeout=60000) as dl:
  page.get_by_role('button',name='전체 6장 ZIP 다운로드').click()
 dl.value.save_as(str(root/'.test/test.zip'))
 with zipfile.ZipFile(root/'.test/test.zip') as z:
  print('ZIP',[(n,Image.open(io.BytesIO(z.read(n))).size) for n in z.namelist()],flush=True)
  im=Image.open(io.BytesIO(z.read('01.png'))).convert('RGB')
  assert sum(1 for px in im.getdata() if px==(222,60,90))>1000
  assert z.namelist()==[f'{i:02}.png' for i in range(1,7)]
  assert all(Image.open(io.BytesIO(z.read(n))).size==(1080,1440) for n in z.namelist())
  print('ZIP image and dimensions OK',flush=True)
 # test script splitting
 page.get_by_role('button',name='대본 입력').click()
 page.locator('.script-input').fill('1. 제목 A\n본문 A\n\n2. 제목 B\n본문 B\n\n---\n\n제목 C\n본문 C')
 page.get_by_role('button',name='슬라이드 생성').click()
 assert page.locator('.slide-item').count()==3
 page.get_by_role('button',name='실행 취소 (Ctrl+Z)').click()
 assert page.locator('.slide-item').count()==6
 print('script + history OK',flush=True)
 b.close()
tmp.cleanup()
