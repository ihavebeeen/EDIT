"""Reproducible production-browser A/B: original vs optimized.

Requires pristine baseline and candidate static URLs. Uses temporary browser
contexts and generated local fixture only; never accesses a real user's drafts.
Both versions receive identical actions and fixtures. Times include actual
browser rendering or actual output creation, rather than estimated speedups.
"""
from playwright.sync_api import sync_playwright, expect
from pathlib import Path
from PIL import Image
from statistics import median
import base64, hashlib, io, json, os, tempfile, time, zipfile

BASE=os.environ.get("BASELINE_URL","http://127.0.0.1:4173/")
NEW=os.environ.get("CANDIDATE_URL","http://127.0.0.1:4174/")
OUT=Path(os.environ.get("PERF_OUTPUT",".test/performance-results.json"))
ENGINE=os.environ.get("TEST_ENGINE","chromium")
SLIDES=30
FRAMES=36
EVENTS_PER_FRAME=6
RUNS=3

def click(page, name, exact=True):
    locator=page.get_by_role("button", name=name, exact=exact).first
    if ENGINE=="webkit": locator.tap()
    else: locator.click()

def zip_export(page, tmp):
    click(page,"내보내기",False)
    btn=page.get_by_role("button", name="전체 6장 ZIP 다운로드")
    start=time.perf_counter()
    if ENGINE=="webkit":
        btn.tap()
        dialog=page.get_by_role("dialog",name="파일 준비 완료")
        dialog.wait_for(timeout=120000)
        elapsed=(time.perf_counter()-start)*1000
        data=base64.b64decode(dialog.get_by_role("link",name="저장",exact=False).evaluate("""async el=>await new Promise(async (resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result.split(',')[1]);reader.onerror=reject;reader.readAsDataURL(await (await fetch(el.href)).blob())})"""))
        click(page,"닫기")
    else:
        with page.expect_download(timeout=120000) as download: btn.click()
        elapsed=(time.perf_counter()-start)*1000
        file=Path(tmp)/"benchmark.zip"; download.value.save_as(str(file));data=file.read_bytes()
    hashes=[]
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        assert z.namelist()==[f"{i:02}.png" for i in range(1,7)]
        for n in z.namelist():
            im=Image.open(io.BytesIO(z.read(n))).convert("RGBA")
            assert im.size==(1080,1350) and len(im.getcolors(maxcolors=1000000))>1, (n,im.size)
            hashes.append(hashlib.sha256(im.tobytes()).hexdigest())
    return round(elapsed,2),hashes

def fixture(page):
    # Generate fixture from the actual saved v1 schema, including real free-text
    # defaults. Use different IDs and the original six layouts repeated.
    click(page,"자유 텍스트 추가")
    expect(page.locator(".interactive .free-text-content")).to_have_count(1)
    expect(page.get_by_text("저장 완료",exact=True)).to_be_visible(timeout=10000)
    page.evaluate("""async count=>{
      const db=await new Promise((resolve,reject)=>{const r=indexedDB.open("carousel-studio",2);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});
      const draft=await new Promise((resolve,reject)=>{const tx=db.transaction("drafts","readonly");const r=tx.objectStore("drafts").get(localStorage.getItem("carousel-active"));r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});
      const template=draft.slides[0].floating.find(l=>l.kind==="text");
      if(!template)throw Error("fixture source missing");
      const slides=Array.from({length:count},(_,i)=>{
        const s=structuredClone(draft.slides[i%6]);
        s.id="bench-slide-"+i;
        s.content.title="성능 테스트 슬라이드 "+(i+1);
        s.floating=Array.from({length:4},(_,j)=>({
          ...structuredClone(template),id:"bench-"+i+"-text-"+j,
          x:100+(j%2)*450,y:700+Math.floor(j/2)*210,width:370,height:150,
          text:"모바일과 PC에서 같은 편집 기능을 유지하는 테스트 문장 "+(j+1),
          marks:[{start:0,end:4,color:"#e91e63",fontWeight:700}],
          autoFit:true
        }));
        s.floating.push({id:"bench-"+i+"-shape",kind:"shape",x:350,y:150,width:400,height:200,rotation:0,opacity:1,
          shape:{kind:"speech",text:"슬라이드 "+(i+1)+" 말풍선 테스트입니다",fontSize:42,fill:"#ffffff",textColor:"#182821",stroke:"#182821",strokeWidth:5,radius:28,tailDirection:"bottom",tailLength:52}});
        return s;
      });
      const record={...draft,id:"performance-fixture",name:"성능 비교 30장",slides,updatedAt:Date.now()};
      await new Promise((resolve,reject)=>{const tx=db.transaction("drafts","readwrite");tx.objectStore("drafts").put(record);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error)});
      localStorage.setItem("carousel-active",record.id);db.close();
    }""",SLIDES)

DRAG="""async ({frames,events,mobile})=>{
 const target=document.querySelector('.interactive [data-element="bench-0-text-0"]');
 if(!target)throw Error("missing target");
 const raf=()=>new Promise(resolve=>requestAnimationFrame(resolve));
 await raf();await raf();
 const box=target.getBoundingClientRect(),canvas=document.querySelector('.interactive.slide-canvas').getBoundingClientRect(),scale=canvas.width/1080;
 const x=box.left+box.width/2,y=box.top+box.height/2;
 const startX=parseFloat(target.style.left),startY=parseFloat(target.style.top);
 const dx=startX>130?-70:70,dy=22;
 const ev=(type,px,py,buttons)=>new PointerEvent(type,{bubbles:true,cancelable:true,clientX:px,clientY:py,pointerId:37,isPrimary:true,pointerType:mobile?'touch':'mouse',button:0,buttons,altKey:true});
 const intervals=[],costs=[];let prev=performance.now();
 target.dispatchEvent(ev('pointerdown',x,y,1));
 for(let i=0;i<frames;i++){
    const before=performance.now();
    for(let j=0;j<events;j++){
      const f=(i*events+j+1)/(frames*events);
      window.dispatchEvent(ev('pointermove',x+dx*scale*f,y+dy*scale*f,1));
    }
    costs.push(performance.now()-before);
    await raf();const now=performance.now();intervals.push(now-prev);prev=now;
 }
 window.dispatchEvent(ev('pointerup',x+dx*scale,y+dy*scale,0));
 await raf();await raf();
 const endX=parseFloat(target.style.left),endY=parseFloat(target.style.top);
 if(Math.abs(endX-startX-dx)>1||Math.abs(endY-startY-dy)>1)throw Error('gesture final mismatch '+JSON.stringify({startX,endX,startY,endY,dx,dy,scale}));
 const sum=a=>a.reduce((s,v)=>s+v,0);
 const sorted=intervals.toSorted((a,b)=>a-b);
 return {dispatch_ms:sum(costs),frame_p95_ms:sorted[Math.ceil(sorted.length*.95)-1],elapsed_ms:sum(intervals),slow_frames:intervals.filter(n=>n>25).length,normalized_delta:endX-startX};
}"""

def benchmark(browser, device, url, label, tmp):
    context=browser.new_context(**device,accept_downloads=True)
    page=context.new_page()
    errors=[];page.on("pageerror",lambda e:errors.append(str(e)))
    page.goto(url)
    canvas=page.locator(".interactive.slide-canvas");canvas.wait_for()
    page.evaluate("document.fonts.ready")
    # Ensure the bundled asset init has actually completed, for fair export times.
    page.wait_for_function("""async()=>{const d=await new Promise(r=>{let q=indexedDB.open("carousel-studio",2);q.onsuccess=()=>r(q.result)});return await new Promise(r=>{let tx=d.transaction("assetMeta","readonly");let q=tx.objectStore("assetMeta").count();tx.oncomplete=()=>{d.close();r(q.result>=39)}})}""",timeout=60000)
    print(ENGINE,label,"start export benchmark",flush=True)
    export_times=[]; hashes=None
    for i in range(3):
        t,h=zip_export(page,tmp)
        if hashes is None:hashes=h
        else:assert hashes==h, "unchanged export pixels changed"
        export_times.append(t)
        print(ENGINE,label,"ZIP",i,t,flush=True)
    # A one-slide change invalidates only the edited slide, preserving all
    # other exported pixel hashes, even with warm capture cache.
    title=canvas.locator(".field-title .field-text")
    title.fill("캐시 무효화 검증 문구")
    title.blur()
    t,changed=zip_export(page,tmp)
    assert changed[0]!=hashes[0] and changed[1:]==hashes[1:],"cache invalidation or output regression"
    fixture(page)
    reload_start=time.perf_counter()
    page.reload(wait_until="domcontentloaded")
    expect(page.locator(".slide-item")).to_have_count(SLIDES, timeout=30000)
    canvas.wait_for()
    page.evaluate("async()=>{await document.fonts.ready;for(let i=0;i<4;i++)await new Promise(requestAnimationFrame)}")
    open_ms=(time.perf_counter()-reload_start)*1000
    nodes=page.locator(".slide-canvas").count()
    dom_nodes=page.locator(".app-shell *").count()
    print(ENGINE,label,"loaded",nodes,"canvases",dom_nodes,"nodes",round(open_ms,2),"ms",flush=True)
    # Check offscreen thumbnail becomes available on scroll, including mobile panel.
    if ENGINE=="webkit":page.locator(".mobile-navigation").get_by_role("button",name="슬라이드",exact=True).tap()
    last=page.locator(".slide-item").last
    last.scroll_into_view_if_needed()
    expect(last.locator(".slide-canvas")).to_have_count(1)
    page.locator(".slide-item").first.scroll_into_view_if_needed()
    if ENGINE=="webkit":page.locator(".mobile-navigation").get_by_role("button",name="캔버스",exact=True).tap()
    page.evaluate("async()=>{for(let i=0;i<4;i++)await new Promise(requestAnimationFrame)}")
    samples=[]
    client=None
    if ENGINE=="chromium":
        client=context.new_cdp_session(page);client.send("Performance.enable")
    for i in range(RUNS):
        before={m["name"]:m["value"] for m in client.send("Performance.getMetrics")["metrics"]} if client else {}
        sample=page.evaluate(DRAG,{"frames":FRAMES,"events":EVENTS_PER_FRAME,"mobile":ENGINE=="webkit"})
        if client:
            after={m["name"]:m["value"] for m in client.send("Performance.getMetrics")["metrics"]}
            sample["task_ms"]=(after["TaskDuration"]-before["TaskDuration"])*1000
        samples.append(sample)
        print(ENGINE,label,"drag",i,sample,flush=True)
        page.wait_for_timeout(120)
    # Undo/redo final gesture must restore the actual saved positions.
    original=canvas.locator('[data-element="bench-0-text-0"]').evaluate("e=>parseFloat(e.style.left)")
    click(page,"실행 취소 (Ctrl+Z)")
    assert canvas.locator('[data-element="bench-0-text-0"]').evaluate("e=>parseFloat(e.style.left)")!=original
    click(page,"다시 실행 (Ctrl+Shift+Z)")
    assert canvas.locator('[data-element="bench-0-text-0"]').evaluate("e=>parseFloat(e.style.left)")==original
    assert not errors,errors
    result={"open_ms":round(open_ms,2),"mounted_canvases":nodes,"editor_dom_nodes":dom_nodes,"zip_cold_ms":export_times[0],"zip_repeat_ms":round(median(export_times[1:]),2),"zip_after_edit_ms":t,"png_hashes":hashes,"drag_samples":samples}
    for key in samples[0]:
        if key!="normalized_delta": result[key]=round(median(s[key] for s in samples),2)
    context.close()
    return result

with tempfile.TemporaryDirectory(prefix="perf-carousel-") as tmp,sync_playwright() as p:
    if ENGINE=="webkit":
        device=dict(p.devices["iPhone 13"]);device.pop("default_browser_type",None)
        b=p.webkit.launch(headless=True)
    else:
        device={"viewport":{"width":1440,"height":960},"device_scale_factor":1}
        b=p.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH"),headless=True,args=["--no-sandbox"])
    results={}
    for label,url in [("v1.5",BASE),("v2.0",NEW)]:
        results[label]=benchmark(b,device,url,label,tmp)
    assert results["v1.5"]["png_hashes"]==results["v2.0"]["png_hashes"],"baseline/candidate differ in exported PNG pixels"
    results["pixel_equal"]=True
    results["conditions"]={"engine":ENGINE,"slides":SLIDES,"layers_per_slide":5,"drag_frames":FRAMES,"events_per_frame":EVENTS_PER_FRAME,"drag_trials":RUNS,"viewport":device["viewport"]}
    OUT.write_text(json.dumps(results,ensure_ascii=False,indent=2));print(json.dumps({k:{m:v for m,v in x.items() if m not in ("png_hashes","drag_samples")} for k,x in results.items() if isinstance(x,dict)},ensure_ascii=False,indent=2),flush=True)
    b.close()
