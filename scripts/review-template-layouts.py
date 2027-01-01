#!/usr/bin/env python3
"""Design QA: inspect the actual editable layers as grayscale geometric masses.
No photographs, SVG artwork, or text glyphs are used in the wireframe. The
original composition, order, dimensions, text scale/measure, and color values
are retained as tonal proxies. Run against the Vite preview-generator page.
Outputs are local review artifacts, not bundled assets or a new runtime.
"""
import json, math, os, re
from pathlib import Path
from PIL import Image, ImageDraw, ImageOps
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parent.parent
OUT=Path(os.environ.get("REVIEW_DIR",ROOT/".test/template-layout-review"))
OUT.mkdir(parents=True,exist_ok=True)
W,H=270,338
S=W/1080
def box(l):
    return tuple(round(v*S) for v in (l["x"],l["y"],l["x"]+l["width"],l["y"]+l["height"]))
def tone(hexcolor,default=180):
    if not isinstance(hexcolor,str) or not re.fullmatch(r"#[0-9a-fA-F]{6}",hexcolor):return default
    r,g,b=[int(hexcolor[i:i+2],16) for i in (1,3,5)]
    return round(.2126*r+.7152*g+.0722*b)
def text_bars(draw,l):
    st=l["textStyle"];size=st["fontSize"];lh=size*st["lineHeight"];x,y,x2,y2=box(l)
    rgb=tone(st["color"],40)
    lines=[]
    # Approximate text measure using full-width characters, Latin and spacing;
    # the real browser checks overflow and actual fit separately.
    def units(c):return .34 if c.isspace() else .54 if ord(c)<128 else 1
    for para in l["text"].splitlines():
        if not para:lines.append("");continue
        row="";n=0
        for c in para:
            u=units(c)*size
            if row and n+u>l["width"]:lines.append(row);row="";n=0
            row+=c;n+=u
        lines.append(row)
    h=max(2,round(size*S*.68));dy=round(lh*S)
    if st.get("verticalAlign")=="center": y+=max(0,round((y2-y-len(lines)*dy)/2))
    for j,line in enumerate(lines):
        if not line.strip():continue
        yy=y+round(size*S*.16)+j*dy
        if yy+h>y2:break
        ww=min(x2-x,max(4,round(sum(units(c)*size for c in line)*S)))
        xx=x if st.get("align")=="left" else x2-ww if st.get("align")=="right" else (x+x2-ww)//2
        draw.rectangle((xx,yy,xx+ww,yy+h),fill=rgb)
def wire(data):
    im=Image.new("L",(W,H),tone(data["background"],245));d=ImageDraw.Draw(im)
    for l in data["layers"]:
        if l.get("opacity",1)<.12:continue
        k=l.get("kind","image");b=box(l)
        if k=="text":
            text_bars(d,l)
        elif k=="shape":
            sh=l["shape"];fill=tone(sh.get("fill"),190)
            # Every decorative asset is represented by its bounding rectangle.
            if sh["kind"] in ("grid","checker","plaid"):fill=round(fill*.78+210*.22)
            d.rectangle(b,fill=fill)
        else:
            # Photo and imported graphic are distinguishable but never rendered.
            if l.get("frame") or l.get("assetId","").startswith("template-slot-"):
                d.rectangle(b,fill=162,outline=102,width=1)
                d.line((b[0],b[1],b[2],b[3]),fill=120,width=1)
                d.line((b[0],b[3],b[2],b[1]),fill=120,width=1)
            else:d.rectangle(b,fill=200,outline=160,width=1)
    return im.convert("RGB")
def overlaps(a,b):
    return min(a["x"]+a["width"],b["x"]+b["width"])-max(a["x"],b["x"])>3 and min(a["y"]+a["height"],b["y"]+b["height"])-max(a["y"],b["y"])>3
def audit(data):
    layers=data["layers"]
    texts=[l for l in layers if l.get("kind")=="text"]
    photos=[l for l in layers if l.get("kind","image")=="image" and (l.get("frame") or l.get("assetId","").startswith("template-slot-"))]
    flags=[]
    for t in texts:
        if t["x"]<60 or t["y"]<75 or t["x"]+t["width"]>1020 or t["y"]+t["height"]>1275:flags.append(("safe-area",t["text"][:28]))
        if t["x"]+t["width"]>915 and t["y"]<165:flags.append(("icon-zone",t["text"][:28]))
        for p in photos:
            if overlaps(t,p):flags.append(("text/photo",t["text"][:28]))
    for i,t in enumerate(texts):
        for other in texts[i+1:]:
            if overlaps(t,other):flags.append(("text/text",t["text"][:28],other["text"][:28]))
    return flags
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ.get("CHROMIUM","/usr/bin/chromium"),args=["--no-sandbox","--disable-dev-shm-usage"])
    page=b.new_page(viewport={"width":240,"height":300},device_scale_factor=1)
    page.goto(os.environ.get("PREVIEW_URL","http://127.0.0.1:5173/template-previews.html"))
    page.wait_for_function("!!window.previewGenerator")
    themes=page.evaluate("window.previewGenerator.manifest")
    report=[]
    for t in themes:
        if os.environ.get("REVIEW_SCOPE","native")=="native" and t["source"]!="built-in":continue
        info=page.evaluate("([source,id])=>window.previewGenerator.load(source,id)",[t["source"],t["id"]])
        imgs=[]
        for i in range(len(info)):
            data=page.evaluate("i=>window.previewGenerator.geometry(i)",i)
            imgs.append(wire(data));flags=audit(data)
            report.append(dict(theme=t["id"],page=i+1,flags=flags))
        cols=5 if len(imgs)==5 else 4
        sheet=Image.new("RGB",(cols*(W+10),math.ceil(len(imgs)/cols)*(H+10)), "#efefef")
        for i,img in enumerate(imgs):sheet.paste(img, (5+i%cols*(W+10),5+i//cols*(H+10)))
        sheet.save(OUT/(t["source"]+"-"+t["id"]+"-wire.png"))
        print(t["id"],len(info),"pages",sum(len(r["flags"]) for r in report if r["theme"]==t["id"]),"flags",flush=True)
    b.close()
(OUT/"geometry-review.json").write_text(json.dumps(report,ensure_ascii=False,indent=2))
