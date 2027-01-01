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
# Author the semantic roles instead of guessing from the number of photos.
NATIVE_PAGES={
 "blue-journal":[("cover","표지"),("body","세로 사진 + 본문"),("body","3단계 설명"),("photo","사진 2장 비교"),("end","마무리")],
 "sage-story":[("cover","표지"),("photo","필름 사진 3장"),("body","질문·리스트"),("photo","비대칭 사진 2장"),("end","마무리")],
 "bold-brand":[("cover","표지"),("body","사진 + 핵심 메시지"),("quote","타이포그래픽 강조"),("body","사진 + 행동 제안"),("end","마무리")],
 "night-scrapbook":[("cover","표지"),("photo","사진 2장 + 본문"),("quote","메모·인용"),("photo","가로 사진 강조"),("end","사진 + 마무리")],
 "orange-editorial":[("cover","표지"),("body","사진 + 본문"),("quote","강조 문구"),("photo","가로 사진 강조"),("end","마무리")],
 "holiday-luxe":[("cover","표지"),("body","본문 + 세로 사진"),("photo","사진 2장"),("body","3가지 포인트"),("end","마무리")],
}
def named_page(theme,index,count,item):
    p=label(index,count,item)
    if theme in NATIVE_PAGES:p["role"],p["name"]=NATIVE_PAGES[theme][index]
    return p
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
native_only=os.environ.get("PREVIEW_SCOPE","all")=="native"
old_meta={}
old_covers=None
review=[]
if native_only:
    old_meta={(t["source"],t["id"]):t for t in json.loads((ROOT/"src/data/templateGallery.json").read_text(encoding="utf-8"))}
    old_covers=Image.open(OUT/"covers.webp").convert("RGB")
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get("CHROMIUM","/usr/bin/chromium"),args=["--no-sandbox","--disable-dev-shm-usage"])
    page=browser.new_page(viewport={"width":W,"height":H},device_scale_factor=1)
    page.goto(os.environ.get("PREVIEW_URL","http://127.0.0.1:5173/template-previews.html"),wait_until="networkidle")
    page.wait_for_function("!!window.previewGenerator")
    manifest=page.evaluate("window.previewGenerator.manifest")
    for index,theme in enumerate(manifest):
        if native_only and theme["source"]!="built-in":
            old=old_meta[(theme["source"],theme["id"])]
            previous=old["coverIndex"]
            x,y=(previous%COLS)*W,(previous//COLS)*H
            covers.append(old_covers.crop((x,y,x+W,y+H)))
            allmeta.append({**old,"coverIndex":index})
            continue
        info=page.evaluate("([source,id])=>window.previewGenerator.load(source,id)",[theme["source"],theme["id"]])
        images=[];overflow=0
        for i in range(len(info)):
            result=page.evaluate("i=>window.previewGenerator.render(i)",i)
            overflow+=result["overflow"]
            review.append(dict(theme=theme["id"],page=i+1,**result))
            images.append(Image.open(io.BytesIO(page.locator("#preview").screenshot(type="png"))).convert("RGB"))
        covers.append(images[0])
        sheet(images).save(OUT/(theme["source"]+"-"+theme["id"]+".webp"),"WEBP",quality=82,method=5)
        name,desc=NAMES.get(theme["id"],(theme["name"],theme["description"]))
        allmeta.append(dict(id=theme["id"],source=theme["source"],name=name,description=desc,coverIndex=index,pages=[named_page(theme["id"],i,len(info),item) for i,item in enumerate(info)]))
        print(f'{index+1}/{len(manifest)} {name}: {len(info)} pages; overflow={overflow}',flush=True)
    browser.close()
sheet(covers).save(OUT/"covers.webp","WEBP",quality=82,method=5)
(ROOT/"src/data/templateGallery.json").write_text(json.dumps(allmeta,ensure_ascii=False,separators=(",",":"))+"\n",encoding="utf-8")
if os.environ.get("REVIEW_DIR"):
    review_dir=Path(os.environ["REVIEW_DIR"]);review_dir.mkdir(parents=True,exist_ok=True)
    (review_dir/"render-review.json").write_text(json.dumps(review,ensure_ascii=False,indent=2),encoding="utf-8")
print(f"{len(allmeta)} themes, {sum(len(x['pages']) for x in allmeta)} page previews, {sum(x.stat().st_size for x in OUT.glob('*.webp')):,} bytes",flush=True)
