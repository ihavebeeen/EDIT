"""Browser UI regression for the v1.2 editing tools."""
from playwright.sync_api import sync_playwright, expect
from pathlib import Path
from PIL import Image
import os, tempfile, math

with tempfile.TemporaryDirectory(prefix="carousel-editing-") as tmp, sync_playwright() as p:
    path = Path(tmp)
    b = p.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH"), headless=True, args=["--no-sandbox"])
    page = b.new_page(viewport={"width":1440,"height":960}, accept_downloads=True)
    errors=[]
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(os.environ.get("TEST_URL","http://127.0.0.1:4173/"))
    page.locator(".slide-item").first.wait_for()
    canvas = page.locator(".interactive.slide-canvas")
    layers = canvas.locator(".floating-layer")
    button = lambda n: page.get_by_role("button", name=n, exact=True)
    spin = lambda n: page.get_by_role("spinbutton", name=n, exact=True)
    def setn(n,v):
        spin(n).fill(str(v))
        spin(n).press("Tab")
    def current():
        return canvas.locator(".floating-layer.element-selected")
    def val(n): return int(spin(n).input_value())
    def style(l): return l.evaluate("(e)=>({x:parseInt(e.style.left),y:parseInt(e.style.top),w:e.offsetWidth,h:e.offsetHeight,transform:e.style.transform})")
    def export(name):
        button("내보내기").click()
        with page.expect_download(timeout=60000) as dl: button("01.png 다운로드").click()
        file=path/name; dl.value.save_as(str(file)); return Image.open(file).convert("RGB")

    # Flow elements accept independent styles without altering the other fields.
    title=canvas.locator(".field-title")
    body=canvas.locator(".field-body")
    body_size=body.evaluate("(e)=>getComputedStyle(e).fontSize")
    title.locator(".field-text").click()
    setn("개별 글자 크기 값",84)
    page.get_by_label("글자 굵기",exact=True).select_option("300")
    page.get_by_label("개별 글자색",exact=True).fill("#f04080")
    button("개별 center 정렬").click()
    assert title.evaluate("(e)=>getComputedStyle(e).fontSize")=="84px"
    assert title.evaluate("(e)=>getComputedStyle(e).fontWeight")=="300"
    assert title.evaluate("(e)=>getComputedStyle(e).color")=="rgb(240, 64, 128)"
    assert body.evaluate("(e)=>getComputedStyle(e).fontSize")==body_size
    button("스타일 초기화").click()
    assert title.evaluate("(e)=>getComputedStyle(e).fontSize")=="116px"
    print("independent field typography and reset OK",flush=True)

    button("자유 텍스트 추가").click()
    expect(layers).to_have_count(1)
    text=current().locator(".free-text-content")
    page.get_by_label("자유 텍스트 문구").fill("자유 텍스트 테스트")
    expect(text).to_have_text("자유 텍스트 테스트")
    setn("개별 글자 크기 값",64)
    page.get_by_label("개별 글자색").fill("#ff00ff")
    page.get_by_label("글자 굵기",exact=True).select_option("700")
    button("기울임").click(); button("밑줄").click()
    assert text.evaluate("(e)=>getComputedStyle(e).fontStyle")=="italic"
    assert text.evaluate("(e)=>getComputedStyle(e).textDecorationLine")=="underline"
    setn("너비",400); setn("높이",200); setn("X",40); setn("Y",900)
    assert style(current())["w"]==400 and style(current())["h"]==200
    # Direct editing, then actual pointer resize.
    text.dblclick()
    expect(page.get_by_role("textbox",name="자유 텍스트 직접 편집")).to_be_visible()
    text.fill("직접 편집")
    text.press("Escape")
    expect(page.get_by_label("자유 텍스트 문구")).to_have_value("직접 편집")
    r=current().locator(".resize-handle.right.bottom").bounding_box()
    page.mouse.move(r["x"]+r["width"]/2,r["y"]+r["height"]/2)
    page.mouse.down(); page.mouse.move(r["x"]+r["width"]/2+52,r["y"]+r["height"]/2+23,steps=6); page.mouse.up()
    assert style(current())["w"]>400 and style(current())["h"]>200
    print("free text content, direct edit, geometry, style and resize OK",flush=True)

    # persistent aspect lock, both numeric and drag.
    button("비율 고정").click()
    a=style(current()); setn("너비",a["w"]+120); c=style(current())
    assert abs(c["w"]/c["h"]-a["w"]/a["h"])<.015,(a,c)
    r=current().locator(".resize-handle.right.bottom").bounding_box()
    page.mouse.move(r["x"]+r["width"]/2,r["y"]+r["height"]/2); page.mouse.down()
    page.mouse.move(r["x"]+r["width"]/2+35,r["y"]+r["height"]/2+44,steps=5); page.mouse.up()
    d=style(current()); assert abs(d["w"]/d["h"]-a["w"]/a["h"])<.02,(a,d)
    button("캔버스 가로 중앙 정렬").click(); assert abs((val("X")+val("너비")/2)-540)<=1
    button("캔버스 아래쪽 정렬").click(); assert abs(val("Y")+val("높이")-1350)<=1
    setn("회전 °",30)
    button("캔버스 왼쪽 정렬").click()
    a=style(current()); w=a["w"]*math.cos(math.pi/6)+a["h"]*math.sin(math.pi/6)
    assert abs(a["x"]+a["w"]/2-w/2)<=1
    print("persistent ratio and rotated canvas alignment OK",flush=True)

    # Lock blocks movement and deletion; hide removes canvas/render tree.
    button("잠금").click()
    expect(current().locator(".resize-handle")).to_have_count(0)
    before=style(current()); page.keyboard.press("ArrowRight"); page.keyboard.press("Delete")
    expect(layers).to_have_count(1); assert style(current())==before
    expect(spin("너비")).to_be_disabled()
    button("잠금 해제").click()
    button("숨기기").click(); expect(layers).to_have_count(0)
    button("표시").click(); expect(layers).to_have_count(1)
    # Duplicate/copy/paste across slides, preserving text/style.
    button("레이어 복제").click(); expect(layers).to_have_count(2)
    button("레이어 복사").click()
    button("슬라이드 2").click()
    button("레이어 붙여넣기").click(); expect(layers).to_have_count(1)
    expect(current().locator(".free-text-content")).to_have_text("직접 편집")
    assert current().locator(".free-text-content").evaluate("(e)=>getComputedStyle(e).color")=="rgb(255, 0, 255)"
    page.keyboard.press("Control+c"); page.keyboard.press("Control+v")
    expect(layers).to_have_count(2)
    page.keyboard.press("Control+d"); expect(layers).to_have_count(3)
    print("lock, visibility, duplicate, copy and keyboard paste OK",flush=True)

    button("슬라이드 1").click()
    # 4 basic SVG shapes.
    button("도형 추가").click()
    expect(page.locator(".shape-preset")).to_have_count(12)
    for name,tag in [("사각형","rect"),("원 / 타원","ellipse"),("삼각형","polygon"),("구분선","line")]:
        page.locator(".shape-preset").filter(has_text=name).click()
        expect(current().locator("svg.shape-graphic "+tag)).to_have_count(1)
    # image with different colored halves, test actual export mirroring
    im=Image.new("RGB",(200,100),(11,101,201)); im.paste((231,71,31),(100,0,200,100)); im.save(path/"mirror.png")
    button("사진").click()
    page.locator('input[type=file]').first.set_input_files(str(path/"mirror.png"))
    page.get_by_role("button",name="자유 레이어로 추가").last.click()
    setn("너비",200); setn("높이",100); setn("X",70); setn("Y",70)
    button("가로 반전").click()
    assert "scale(-1, 1)" in current().locator(".layer-image-crop").get_attribute("style")
    button("세로 반전").click()
    assert "scale(-1, -1)" in current().locator(".layer-image-crop").get_attribute("style")
    button("도형").click()
    page.locator(".shape-preset").filter(has_text="사각형").click()
    page.get_by_label("도형 배경색").fill("#02ff05")
    setn("너비",180);setn("높이",100);setn("X",40);setn("Y",300)
    button("숨기기").click()
    pic=export("out.png")
    assert pic.size==(1080,1350)
    assert pic.getpixel((100,100))==(231,71,31),pic.getpixel((100,100))
    assert pic.getpixel((240,100))==(11,101,201),pic.getpixel((240,100))
    assert sum(1 for px in pic.getdata() if px==(2,255,5))==0
    assert sum(1 for px in pic.getdata() if px==(255,0,255))>20
    print("four basic shapes, actual flipped image and hidden-layer PNG verified",flush=True)
    # Save and reopen, hidden rectangle omitted and both text layers preserved.
    expect(page.get_by_text("저장 완료",exact=True)).to_be_visible(timeout=10000)
    page.reload()
    page.locator(".slide-item").first.wait_for()
    expect(canvas.locator(".free-text-content")).to_have_count(2)
    expect(canvas.locator(".layer-image-crop")).to_have_count(1)
    assert "scale(-1, -1)" in canvas.locator(".layer-image-crop").get_attribute("style")
    assert not errors,errors
    print("v1.2 persistence + no page errors OK",flush=True)
    b.close()
