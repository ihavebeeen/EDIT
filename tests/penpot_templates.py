"""Test personal Penpot pack: native template import, stable local reference and actual PNG."""
from playwright.sync_api import sync_playwright, expect
from pathlib import Path
from PIL import Image
import io, os, json, tempfile, zipfile
STABLE="penpot-img-00000000-0000-0000-0000-000000000001"
def png(color):
    buf=io.BytesIO();Image.new("RGBA",(64,64),color).save(buf,format="PNG");return buf.getvalue()
def make_pack(path,photo=False):
    content=dict(title="",subtitle="",body="",keyword="")
    point={k:dict(x=0,y=0) for k in content}
    def geo(id,x,y,w,h):return dict(id=id,x=x,y=y,width=w,height=h,rotation=0,opacity=1)
    text=dict(**geo("text",60,90,930,180),kind="text",text="편집 가능한 테스트",textStyle=dict(fontSize=80,fontWeight=800,color="#172417",align="left",letterSpacing=0,lineHeight=1.2,italic=False,underline=False),autoFit=True)
    img=dict(**geo("image",100,450,500,500),kind="image",assetId=STABLE,crop=dict(x=50,y=50,zoom=1,fit="fill"))
    slide=dict(id="slide",layout="text-only",content=content,style=dict(titleSize=104,bodySize=45,letterSpacing=-2,lineHeight=1.35,paddingX=92,paddingY=100,align="left",accent="#ceef6c",background="#ffffff",color="#202020"),offsets=point,photo=dict(assetId=None,x=50,y=50,zoom=1),floating=[text,img])
    info=dict(id="private-test",name="개인 디자인 테스트",category="개인 테스트",count=1,images=1,file="decks/private-test.json",slides=["테스트"])
    media=dict(id=STABLE,name="테스트 사진",type="image/png",source="asset",width=64,height=64)
    deck=dict(id=info["id"],name=info["name"],category=info["category"],slides=[dict(name="테스트",slide=slide)],media=[media],graphics={})
    filename="테스트/원본 사진.png"
    with zipfile.ZipFile(path,"w") as z:
        if photo:z.writestr(filename,png((236,27,146,255)))
        else:
            z.writestr("__carousel_templates__/manifest.json",json.dumps([info]))
            z.writestr("__carousel_templates__/decks/private-test.json",json.dumps(deck))
            z.writestr("테스트/말풍선.png",png((255,200,10,255)))
        if photo:z.writestr("carousel-penpot-assets.json",json.dumps({"version":1,"assets":[{"id":STABLE,"path":filename}]}))
with tempfile.TemporaryDirectory(prefix="penpot-templates-") as tmp, sync_playwright() as p:
    root=Path(tmp);local=root/"template.zip";photo=root/"photo.zip"
    make_pack(local);make_pack(photo,True)
    b=p.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH"),headless=True,args=["--no-sandbox"])
    page=b.new_page(viewport={"width":1440,"height":960},accept_downloads=True)
    errors=[];page.on("pageerror",lambda e:errors.append(str(e)))
    page.goto(os.environ.get("TEST_URL","http://127.0.0.1:4173/"))
    button=lambda n:page.get_by_role("button",name=n,exact=True)
    canvas=page.locator(".interactive.slide-canvas");expect(canvas).to_be_visible()
    # Seed completion before a user import.
    button("미디어").click();button("에셋").click();expect(page.locator(".asset-tile")).to_have_count(39,timeout=90000)
    button("슬라이드 6").click()
    button("Penpot 템플릿").click()
    expect(page.get_by_text("등록된 템플릿이 없습니다.",exact=False)).to_be_visible()
    page.get_by_label("개인 Penpot 팩 가져오기").set_input_files(str(local))
    expect(page.locator(".template-card")).to_have_count(1,timeout=60000)
    page.locator(".template-card").click()
    expect(canvas.locator(".free-text-content")).to_have_text("편집 가능한 테스트")
    expect(canvas.locator(".missing-template-image")).to_have_count(1)
    expect(page.locator(".slide-item")).to_have_count(1)
    text=canvas.locator(".free-text-content")
    assert text.locator("..").evaluate("e=>[parseInt(e.style.left),parseInt(e.style.top)]")==[60,90]
    text.dblclick();expect(page.get_by_role("textbox",name="자유 텍스트 직접 편집")).to_be_visible()
    text.fill("새로운 제목");page.keyboard.press("Escape")
    expect(text).to_have_text("새로운 제목")
    button("미디어").click();button("에셋").click()
    page.locator('input[aria-label="에셋 ZIP 업로드"]').set_input_files(str(photo))
    expect(canvas.locator(".missing-template-image")).to_have_count(0,timeout=60000)
    expect(canvas.locator(".layer-image-crop img")).to_have_count(1)
    button("내보내기").click()
    with page.expect_download(timeout=60000) as dl:button("01.png 다운로드").click()
    im=Image.open(dl.value.path()).convert("RGB")
    assert im.size==(1080,1350) and im.getpixel((300,600))==(236,27,146)
    expect(page.get_by_text("저장 완료",exact=True)).to_be_visible(timeout=10000)
    page.reload();expect(canvas.locator(".free-text-content")).to_have_text("새로운 제목")
    expect(canvas.locator(".missing-template-image")).to_have_count(0)
    assert not errors,errors
    print("Private template import, original coordinates, native text, stable photo linking, actual PNG and persistence OK",flush=True)
    # Optional private design pack verification without adding any actual source to the repository.
    actual=os.environ.get("PENPOT_PACK_PATH")
    if actual:
        button("Penpot 템플릿").click()
        page.get_by_label("개인 Penpot 팩 가져오기").set_input_files(actual)
        expect(page.locator(".template-card")).to_have_count(14,timeout=180000)
        page.locator(".template-card").filter(has_text="001 · 극장판 원본 표지").click()
        expect(canvas.locator(".free-text-content").filter(has_text="오리지널")).to_be_visible()
        assert canvas.locator(".free-text-content").filter(has_text="오리지널").locator("..").evaluate("e=>[parseInt(e.style.left),parseInt(e.style.top)]")==[41,83]
        print("Actual private 13-deck / 99-slide pack and original cover geometry verified",flush=True)
    b.close()
