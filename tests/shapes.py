from playwright.sync_api import sync_playwright, expect
from pathlib import Path
from PIL import Image
import zipfile,io,os,tempfile
temp=tempfile.TemporaryDirectory(prefix='carousel-shape-');data=Path(temp.name)
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),headless=True,args=['--no-sandbox'])
 page=b.new_page(viewport={'width':1440,'height':960},accept_downloads=True)
 page.on('pageerror',lambda e: print('PAGE ERROR',e,flush=True))
 page.goto(os.environ.get('TEST_URL','http://127.0.0.1:4173/'))
 page.locator('.slide-item').first.wait_for()
 page.get_by_role('button',name='미디어',exact=True).click();page.get_by_role('button',name='에셋',exact=True).click()
 expect(page.locator('.asset-tile')).to_have_count(39,timeout=90000)
 page.get_by_role('textbox',name='에셋 파일명 검색').fill('G01V Form 01')
 expect(page.locator('.asset-tile')).to_have_count(1)
 page.locator('.asset-tile').first.drag_to(page.locator('.interactive.slide-canvas'),target_position={'x':174,'y':420})
 expect(page.locator('.interactive .floating-layer img')).to_have_count(1)
 page.get_by_role('button',name='내보내기',exact=False).first.click()
 with page.expect_download(timeout=60000) as dl:page.get_by_role('button',name='01.png 다운로드').click()
 dl.value.save_as(str(data/'penpot.png'))
 im=Image.open(data/'penpot.png').convert('RGB');count=sum(1 for px in im.getdata() if abs(px[0]-244)<4 and abs(px[1]-152)<4 and abs(px[2]-113)<4)
 assert count>50,count
 print('Penpot drag and actual export pixels',count,flush=True)
 page.get_by_role('textbox',name='에셋 파일명 검색').fill('')
 page.screenshot(path=str(data/'library.png'))
 page.get_by_role('button',name='도형',exact=True).click()
 expect(page.locator('.shape-preset')).to_have_count(12)
 for i in range(12):
  page.locator('.shape-preset').nth(i).click()
  expect(page.locator('.interactive .floating-layer .shape-graphic')).to_have_count(i+1)
  if i==3:page.get_by_label('도형 문구').fill('방향 테스트');page.get_by_label('꼬리 또는 화살표 방향').select_option('top')
  if i==7:page.get_by_label('도형 문구').fill('길어진 형광펜 강조 문구를 각 줄에 표시합니다.')
 print('All twelve internal shapes added',flush=True)
 page.get_by_role('button',name='내보내기',exact=False).first.click();page.get_by_role('button',name='2× 고해상도').click()
 with page.expect_download(timeout=90000) as dl:page.get_by_role('button',name='01.png 다운로드').click()
 dl.value.save_as(str(data/'shape-2x.png'));assert Image.open(data/'shape-2x.png').size==(2160,2700)
 page.get_by_role('button',name='내보내기',exact=False).first.click();page.get_by_role('button',name='1× 기본 해상도').click()
 with page.expect_download(timeout=90000) as dl:page.get_by_role('button',name='전체 6장 ZIP 다운로드').click()
 dl.value.save_as(str(data/'shape.zip'))
 with zipfile.ZipFile(data/'shape.zip') as z:assert z.namelist()==[f'{i:02}.png' for i in range(1,7)]
 print('2x PNG and 6-slide ZIP verified',flush=True)
 b.close()
temp.cleanup()
