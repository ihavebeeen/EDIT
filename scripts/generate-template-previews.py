#!/usr/bin/env python3
"""Generate the public gallery's WebP cover/contact sheets using the common SlideCanvas.
Requires a running Vite dev server, Python playwright, Pillow and Chromium.
No original photos or private assets are read; load only the built-in photo-free decks.
Run: npm run dev -- --host 127.0.0.1 --port 5173
     python scripts/generate-template-previews.py
"""
import io,json,math,os
from pathlib import Path
from PIL import Image
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parent.parent
OUT=ROOT/"public/template-previews"
OUT.mkdir(exist_ok=True)
W,H,COLS=240,300,4
NAMES={
 "001-cover":("극장판 콜라주","크림·레드 / 영화 포스터형"),
 "001-reading-a":("필름 에세이","페이퍼·레드 / 사진과 비평"),
 "001-reading-b":("애프터이미지","블랙·화이트·라임 / 강한 대비"),
 "001-e":("암전","블랙 / 집중형 영화 비평"),
 "001-f":("상영 후","다크 시네마 / 장면 중심"),
 "001-g":("영사광","딥 네이비 / 해석과 비교"),
 "001-h":("애프터필름","다크 에디토리얼 / 리뷰"),
 "001-i":("일러스트 에세이","다크 톤 / 설명·일러스트형"),
 "002-original":("소년만화 에디토리얼","블랙·아이보리 / 장면과 분석"),
 "002-original-b":("만화 수첩","다크 블루 / 다중 장면"),
 "002-template-a":("화이트 매거진","화이트 / 사진 그리드·본문"),
 "002-template-b":("화이트 미니멀","화이트 / 단일 사진과 여백"),
 "002-template-c":("화이트 분석 노트","화이트 / 다중 장면·해설"),
}
def label(index,count,item):
    n=item["photos"]
    if index==0: role,name="cover","표지"
    elif index==count-1: role,name="end","마무리"
    elif n>=2 or item["area"]>=.46: role,name="photo",f"사진 {n}칸" if n>=2 else "사진 강조"
    elif n==0 and item["text"]<=4: role,name="quote","강조 문구"
    else: role,name="body","본문 + 사진" if n else "텍스트 본문"
    detail=f"사진 자리 {n}개" if n else "텍스트·그래픽"
    return dict(index=index,role=role,name=name,detail=detail)
def sheet(images):
    rows=math.ceil(len(images)/COLS)
    atlas=Image.new("RGB",(W*COLS,H*rows),"#f5f5f1")
    for i,img in enumerate(images): atlas.paste(img,((i%COLS)*W,(i//COLS)*H))
    return atlas
allmeta=[];covers=[]
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get("CHROMIUM","/usr/bin/chromium"),args=["--no-sandbox","--disable-dev-shm-usage"])
    page=browser.new_page(viewport={"width":W,"height":H},device_scale_factor=1)
    page.goto(os.environ.get("PREVIEW_URL","http://127.0.0.1:5173/template-previews.html"),wait_until="networkidle")
    page.wait_for_function("!!window.previewGenerator")
    manifest=page.evaluate("window.previewGenerator.manifest")
    for index,theme in enumerate(manifest):
        info=page.evaluate("([source,id])=>window.previewGenerator.load(source,id)",[theme["source"],theme["id"]])
        images=[];overflow=0
        for i in range(len(info)):
            result=page.evaluate("i=>window.previewGenerator.render(i)",i)
            overflow+=result["overflow"]
            images.append(Image.open(io.BytesIO(page.locator("#preview").screenshot(type="png"))).convert("RGB"))
        covers.append(images[0])
        sheet(images).save(OUT/(theme["source"]+"-"+theme["id"]+".webp"),"WEBP",quality=82,method=5)
        name,desc=NAMES.get(theme["id"],(theme["name"],theme["description"]))
        allmeta.append(dict(id=theme["id"],source=theme["source"],name=name,description=desc,coverIndex=index,pages=[label(i,len(info),item) for i,item in enumerate(info)]))
        print(f'{index+1}/{len(manifest)} {name}: {len(info)} pages; overflow={overflow}',flush=True)
    browser.close()
sheet(covers).save(OUT/"covers.webp","WEBP",quality=82,method=5)
(ROOT/"src/data/templateGallery.json").write_text(json.dumps(allmeta,ensure_ascii=False,separators=(",",":"))+"\n",encoding="utf-8")
print(f"{len(allmeta)} themes, {sum(len(x['pages']) for x in allmeta)} page previews, {sum(x.stat().st_size for x in OUT.glob('*.webp')):,} bytes",flush=True)
