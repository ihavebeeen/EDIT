"""Verify v1.4 command import, atomicity, actual MCP HTTP tools, local pairing, safety and persistence."""
from playwright.sync_api import sync_playwright, expect
from pathlib import Path
from PIL import Image
import os, json, time, tempfile, urllib.request, urllib.error

base="http://127.0.0.1:8787"
token=os.environ["CAROUSEL_MCP_TOKEN"]
bridge=os.environ["CAROUSEL_BRIDGE_TOKEN"]
headers={"Authorization":"Bearer "+token,"Content-Type":"application/json","Accept":"application/json, text/event-stream","MCP-Protocol-Version":"2025-06-18"}
counter=0
def rpc(method,params=None):
    global counter
    counter+=1
    data={"jsonrpc":"2.0","id":counter,"method":method,"params":params or {}}
    req=urllib.request.Request(base+"/mcp",data=json.dumps(data).encode(),headers=headers)
    with urllib.request.urlopen(req,timeout=35) as res:
        raw=res.read().decode()
        if raw.startswith("event:"):
            raw=next(line[6:] for line in raw.splitlines() if line.startswith("data: "))
        result=json.loads(raw)
    if "error" in result: raise AssertionError(result)
    return result["result"]
def call(name,arguments={}):
    r=rpc("tools/call",{"name":name,"arguments":arguments})
    return json.loads(r["content"][0]["text"])
def make_plan(state,commands):
    return {"version":1,"expectedDraftId":state["draftId"],"expectedRevision":state["revision"],"commands":commands}
def check_denied(url,token=None,origin=None):
    h={"Content-Type":"application/json","Accept":"application/json, text/event-stream"}
    if token: h["Authorization"]="Bearer "+token
    if origin: h["Origin"]=origin
    try: urllib.request.urlopen(urllib.request.Request(url,data=b"{}",headers=h),timeout=5);raise AssertionError("unexpected authorization")
    except urllib.error.HTTPError as e: assert e.code in (401,403),e.code

init=rpc("initialize",{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"carousel-integration-test","version":"1"}})
assert init["serverInfo"]["name"]=="carousel-studio",init
tools=rpc("tools/list")["tools"]
assert {t["name"] for t in tools}=={"get_editor_state","search_editor_assets","preview_edit_plan","apply_edit_plan","review_editor_slide"}
assert not call("get_editor_state")["ok"]
check_denied(base+"/mcp")
check_denied(base+"/bridge/poll",bridge,"https://evil.example")
check_denied(base+"/bridge/poll","incorrect",os.environ["TEST_URL"].rstrip("/"))
print("MCP initialize/tools list and unauthenticated/foreign-origin denial OK",flush=True)

with tempfile.TemporaryDirectory(prefix="carousel-ai-") as tmp, sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH"),headless=True,args=["--no-sandbox"])
    page=b.new_page(viewport={"width":1440,"height":960},accept_downloads=True)
    errors=[];page.on("pageerror",lambda e:errors.append(str(e)))
    page.goto(os.environ["TEST_URL"]);page.locator(".slide-item").first.wait_for()
    button=lambda n:page.get_by_role("button",name=n,exact=True)
    canvas=page.locator(".interactive.slide-canvas")
    original=canvas.locator(".field-title .field-text").inner_text()
    button("AI 명령").click()
    txt=page.get_by_label("AI 편집 명령 JSON")
    txt.fill(json.dumps({"version":1,"commands":[{"op":"set_content","slide":1,"content":{"title":"적용되면 안 됨"}},{"op":"set_layer","slide":1,"layer":99,"geometry":{"x":12}}]},ensure_ascii=False))
    button("명령 검증").click();expect(page.get_by_role("alert")).to_contain_text("명령 2")
    expect(button("편집 명령 적용")).to_be_disabled()
    expect(canvas.locator(".field-title .field-text")).to_have_text(original)
    plan={"version":1,"commands":[{"op":"set_content","slide":1,"content":{"title":"AI 명령으로 만든 제목"}},{"op":"emphasize","slide":1,"field":"title","phrase":"AI","style":{"color":"#ff00ff","fontWeight":900}},{"op":"add_text","slide":1,"text":"자동 맞춤 명령 테스트","geometry":{"x":100,"y":900,"width":400,"height":110},"style":{"fontSize":90},"autoFit":True}]}
    txt.fill(json.dumps(plan,ensure_ascii=False));button("명령 검증").click()
    expect(page.get_by_text("검증 성공 · 3개 명령")).to_be_visible()
    expect(canvas.locator(".field-title .field-text")).to_have_text(original)
    button("편집 명령 적용").click();expect(page.get_by_text("편집 명령 적용 완료 · 실행 취소 가능")).to_be_visible()
    expect(canvas.locator(".field-title .field-text")).to_have_text("AI 명령으로 만든 제목")
    expect(canvas.locator(".field-title .field-text span")).to_have_text("AI")
    assert canvas.locator(".field-title .field-text span").evaluate("(e)=>getComputedStyle(e).color")=="rgb(255, 0, 255)"
    assert int(canvas.locator(".free-text-content").get_attribute("data-effective-font-size"))<90
    button("닫기").click();button("실행 취소 (Ctrl+Z)").click()
    expect(canvas.locator(".field-title .field-text")).to_have_text(original)
    expect(canvas.locator(".free-text-content")).to_have_count(0)
    button("다시 실행 (Ctrl+Shift+Z)").click()
    expect(canvas.locator(".free-text-content")).to_have_count(1)
    print("Manual JSON validation, atomic no partial writes, preview, batch apply and undo/redo OK",flush=True)

    button("AI 명령").click();button("MCP 연결").click();page.get_by_label("MCP 연결 토큰").fill(bridge);button("MCP 서버 연결").click()
    expect(page.get_by_text("연결됨",exact=True)).to_be_visible(timeout=15000)
    state=call("get_editor_state")
    assert state["ok"] and state["slides"][0]["content"]["title"]=="AI 명령으로 만든 제목",state
    deadline=time.time()+30
    while True:
        assets=call("search_editor_assets",{"query":""})
        if assets.get("assets"):break
        if time.time()>deadline:raise AssertionError(assets)
        time.sleep(.5)
    asset=assets["assets"][0]
    ops=[{"op":"set_content","slide":1,"content":{"title":"MCP가 편집한 실제 제목"}},{"op":"emphasize","slide":1,"field":"title","phrase":"MCP","style":{"color":"#00ff44","fontWeight":800}},{"op":"add_asset","slide":1,"assetId":asset["id"],"geometry":{"x":90,"y":750,"width":120}},{"op":"add_shape","slide":1,"kind":"badge","geometry":{"x":700,"y":1100},"shape":{"text":"TEST","fill":"#f63294"}}]
    remote=make_plan(state,ops)
    preview=call("preview_edit_plan",{"plan":remote})
    assert preview["ok"],preview
    blocked=call("apply_edit_plan",{"plan":remote})
    assert not blocked["ok"] and "자동 적용" in blocked["error"],blocked
    expect(canvas.locator(".field-title .field-text")).to_have_text("AI 명령으로 만든 제목")
    review=rpc("tools/call",{"name":"review_editor_slide","arguments":{"slide":1}})
    assert len(review["content"])==1 and json.loads(review["content"][0]["text"])["ok"],review
    page.get_by_label("렌더링 검수 이미지 공유 허용").check()
    review=rpc("tools/call",{"name":"review_editor_slide","arguments":{"slide":1,"plan":remote}})
    assert len(review["content"])==2 and review["content"][1]["mimeType"]=="image/png",review["content"][0]
    page.get_by_label("렌더링 검수 이미지 공유 허용").uncheck()
    page.get_by_label("AI 편집 명령 자동 적용 허용").check()
    button("닫기").click()
    applied=call("apply_edit_plan",{"plan":remote})
    assert applied["ok"],applied
    expect(canvas.locator(".field-title .field-text")).to_have_text("MCP가 편집한 실제 제목")
    expect(canvas.locator(".floating-layer")).to_have_count(3)
    expect(canvas.locator(".field-title .field-text span")).to_have_text("MCP")
    assert canvas.locator(".field-title .field-text span").evaluate("(e)=>getComputedStyle(e).color")=="rgb(0, 255, 68)"
    assert canvas.locator(".floating-layer img").evaluate("(e)=>e.complete&&e.naturalWidth>0")
    updated=call("get_editor_state")
    assert updated["revision"]!=state["revision"] and updated["slides"][0]["content"]["title"]=="MCP가 편집한 실제 제목",updated
    stale=call("apply_edit_plan",{"plan":remote});assert not stale["ok"] and "리비전" in stale["error"],stale
    print("Actual MCP tool calls: read/search/preview, approval required, apply to browser, local SVG placement, stale revision denied OK",flush=True)
    button("내보내기").click()
    with page.expect_download(timeout=60000) as dl:button("01.png 다운로드").click()
    output=Path(tmp)/"mcp.png";dl.value.save_as(str(output));im=Image.open(output).convert("RGB")
    assert im.size==(1080,1350)
    assert sum(1 for px in im.getdata() if px==(0,255,68))>10
    expect(page.get_by_text("저장 완료",exact=True)).to_be_visible(timeout=10000)
    page.reload();page.locator(".slide-item").first.wait_for()
    expect(canvas.locator(".field-title .field-text")).to_have_text("MCP가 편집한 실제 제목")
    expect(canvas.locator(".floating-layer")).to_have_count(3)
    time.sleep(5.2)
    assert not call("get_editor_state")["ok"]
    assert not errors,errors
    print("MCP edit PNG pixels, reload persistence, auto-disconnection and no page errors OK",flush=True)
    b.close()

