"""Partial text formatting, fit-to-box, persistence and exported PNG regression."""
from playwright.sync_api import sync_playwright, expect
from pathlib import Path
from PIL import Image
import os, tempfile

with tempfile.TemporaryDirectory(prefix="carousel-rich-") as tmp, sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH"), headless=True, args=["--no-sandbox"])
    page = b.new_page(viewport={"width":1440,"height":960}, accept_downloads=True)
    errors=[]
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(os.environ.get("TEST_URL","http://127.0.0.1:4173/"))
    page.locator(".slide-item").first.wait_for()
    canvas=page.locator(".interactive.slide-canvas")
    button=lambda n: page.get_by_role("button",name=n,exact=True)
    def setn(n,v):
        field=page.get_by_role("spinbutton",name=n,exact=True)
        field.fill(str(v)); field.press("Tab")
    def select_first(el,n=2):
        el.press("Control+Home")
        for _ in range(n): el.press("Shift+ArrowRight")
    def assert_mark(el, text, color, weight):
        span=el.locator("span").filter(has_text=text)
        expect(span).to_have_count(1)
        expect(span).to_have_text(text)
        assert span.evaluate("(e)=>getComputedStyle(e).color")==color
        assert span.evaluate("(e)=>getComputedStyle(e).fontWeight")==str(weight)

    # Flow fields: selection on the actual editable canvas, not only a panel.
    title=canvas.locator(".field-title .field-text")
    title.fill("강조 일반 문장")
    select_first(title)
    expect(page.locator(".rich-selection")).to_have_text("선택: 강조")
    page.get_by_label("선택 색상",exact=True).fill("#ff00ff")
    button("선택 색상 적용").click()
    page.get_by_label("선택 굵기",exact=True).select_option("300")
    button("선택 굵기 적용").click()
    assert_mark(title,"강조","rgb(255, 0, 255)",300)
    expect(title).to_have_text("강조 일반 문장")
    assert title.evaluate("(e)=>e.childNodes[1].nodeType===3")
    print("canvas range selection + independent color/weight OK",flush=True)
    # Panel selection of an overlapping segment + reset only selected region.
    field=page.get_by_label("부분 서식 문구")
    field.click(); field.press("Control+Home"); field.press("Shift+ArrowRight")
    button("선택 서식 초기화").click()
    assert_mark(title,"조","rgb(255, 0, 255)",300)
    field.click(); field.press("Control+Home"); field.press("A")
    assert_mark(title,"조","rgb(255, 0, 255)",300)
    # A separate formatting command must enter the normal history stack.
    field.click(); field.press("Control+Home"); field.press("Shift+ArrowRight")
    page.get_by_label("선택 색상",exact=True).fill("#112233")
    button("선택 색상 적용").click()
    expect(title.locator("span").filter(has_text="A")).to_have_count(1)
    page.keyboard.press("Control+z")
    expect(title.locator("span").filter(has_text="A")).to_have_count(0)
    page.keyboard.press("Control+Shift+z")
    expect(title.locator("span").filter(has_text="A")).to_have_count(1)
    print("range reset, rebasing, undo and redo OK",flush=True)

    button("자유 텍스트 추가").click()
    current=canvas.locator(".floating-layer.element-selected")
    text=current.locator(".free-text-content")
    ta=page.get_by_label("자유 텍스트 문구")
    ta.fill("강조 일반 문구")
    select_first(ta)
    page.get_by_label("선택 색상",exact=True).fill("#00ff22")
    button("선택 색상 적용").click()
    page.get_by_label("선택 굵기",exact=True).select_option("900")
    button("선택 굵기 적용").click()
    assert_mark(text,"강조","rgb(0, 255, 34)",900)
    setn("개별 글자 크기 값",100)
    setn("너비",220); setn("높이",90); setn("X",100); setn("Y",900)
    expect(text).to_have_attribute("data-text-overflow","false")
    small=int(text.get_attribute("data-effective-font-size")); assert 1<=small<100,small
    setn("너비",850);setn("높이",300)
    expect(text).to_have_attribute("data-effective-font-size","100")
    # Text box resizing with actual drag uses the same fit logic.
    setn("너비",220);setn("높이",90)
    r=current.locator(".resize-handle.right.bottom").bounding_box()
    page.mouse.move(r["x"]+r["width"]/2,r["y"]+r["height"]/2);page.mouse.down()
    page.mouse.move(r["x"]+r["width"]/2+200,r["y"]+r["height"]/2+85,steps=8);page.mouse.up()
    assert int(text.get_attribute("data-effective-font-size"))>small
    setn("너비",220);setn("높이",90)
    button("텍스트 박스 자동 맞춤 · 켜짐").click()
    expect(text).to_have_attribute("data-effective-font-size","100")
    expect(text).to_have_attribute("data-text-overflow","true")
    button("텍스트 박스 자동 맞춤 · 꺼짐").click()
    expect(text).to_have_attribute("data-text-overflow","false")
    print("auto-fit shrink/grow, pointer resizing, toggle OK",flush=True)
    # Direct text edit of a marked layer. Then verify persisted text and marks.
    text.dblclick()
    select_first(text)
    expect(page.locator(".rich-selection")).to_have_text("선택: 강조")
    text.press("Escape")
    assert_mark(text,"강조","rgb(0, 255, 34)",900)
    button("내보내기").click()
    with page.expect_download(timeout=60000) as dl: button("01.png 다운로드").click()
    path=Path(tmp)/"output.png";dl.value.save_as(str(path))
    im=Image.open(path).convert("RGB")
    assert im.size==(1080,1350)
    assert sum(1 for px in im.getdata() if px==(255,0,255))>10
    assert sum(1 for px in im.crop((100,900,320,990)).getdata() if px==(0,255,34))>10
    print("PNG includes selected colors (flow and fitted free text) OK",flush=True)
    expect(page.get_by_text("저장 완료",exact=True)).to_be_visible(timeout=10000)
    page.reload();page.locator(".slide-item").first.wait_for()
    text=canvas.locator(".free-text-content")
    assert_mark(text,"강조","rgb(0, 255, 34)",900)
    expect(text).to_have_attribute("data-text-overflow","false")
    assert_mark(canvas.locator(".field-title .field-text"),"조","rgb(255, 0, 255)",300)
    assert not errors,errors
    print("reload preserves ranges and auto-fit, no browser errors OK",flush=True)
    b.close()
