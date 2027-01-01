#!/usr/bin/env python3
"""Convert a user-owned Penpot export to reusable structural templates.
No original raster images, article copy, photo names or photo references are emitted.
The decorative SVGs are strictly vector-only (no image, text, external URL, script).
"""
import json, re, sys, zipfile
from pathlib import Path
from xml.etree import ElementTree as ET
src, out = Path(sys.argv[1]), Path(sys.argv[2])
prefix = "__carousel_templates__/"
out.mkdir(parents=True, exist_ok=True)
(out/"decks").mkdir(exist_ok=True); (out/"graphics").mkdir(exist_ok=True)
def write_json(p, value):
    p.write_text(json.dumps(value, ensure_ascii=False, separators=(",",":"))+"\n", encoding="utf-8")
def sample_line(line, font):
    stripped=line.strip()
    if not stripped: return ""
    if re.fullmatch(r"[0-9\s/·.\-]+",stripped): return line
    if re.fullmatch(r"(SUBCULTURE\s*[/·—-]?\s*(STUDIO|FILM ESSAY)|SC[—-]STUDIO)",stripped,re.I): return line
    if re.fullmatch(r"[A-Z0-9 /·—-]+",stripped) and len(stripped)<=32:
        generic="SECTION / NOTE" if font<50 else "TITLE"
        return generic
    n=len(stripped)
    if n<=2: return "제목"[:n]
    if n<=4: return "제목 입력"
    if n<=8: return "핵심 제목 입력"
    if n<=12: return "여기에 제목을 입력"
    if n<=22: return "여기에 내용을 입력해 주세요."
    phrase="핵심 내용을 입력하세요. 이 문단에는 이야기와 설명을 담아 보세요. "
    return (phrase*((n//len(phrase))+1))[:n].rstrip()
def clean_text(text, size):
    return "\n".join(sample_line(line,size) for line in text.split("\n"))
with zipfile.ZipFile(src) as z:
    manifest=json.loads(z.read(prefix+"manifest.json"))
    graphics_written=set(); counts={"decks":0,"slides":0,"slots":0,"textLayers":0,"shapeLayers":0,"vectors":0}
    for info in manifest:
        deck=json.loads(z.read(prefix+info["file"]))
        # Clean vector-only decorative drawings supplied in the user's layout.
        for asset_id, name in deck["graphics"].items():
            if not re.fullmatch(r"penpot-vector-[0-9a-f]{24}",asset_id) or name!=asset_id+".svg":raise ValueError(name)
            if asset_id in graphics_written: continue
            raw=z.read(prefix+"graphics/"+name); root=ET.fromstring(raw)
            allowed={"svg","defs","linearGradient","stop","rect","ellipse","path","circle","polygon","line","g"}
            for e in root.iter():
                if e.tag.split("}")[-1] not in allowed: raise ValueError("Non-vector SVG")
                for k,v in e.attrib.items():
                    local=k.split("}")[-1].lower()
                    if local.startswith("on") or local in {"href","src","srcset"} or re.search(r"(data:|https?:|javascript:)",v,re.I) or ("url(" in v and not re.fullmatch(r"url\(#[\w.-]+\)",v)): raise ValueError("External SVG reference")
            (out/"graphics"/name).write_bytes(raw); graphics_written.add(asset_id)
        media=[m for m in deck["media"] if m["id"] in deck["graphics"]]
        for idx,s in enumerate(deck["slides"]):
            slide=s["slide"];slide["photo"]={**slide["photo"],"assetId":None}
            for field,text in slide["content"].items():
                if isinstance(text,str) and text.strip():slide["content"][field]=clean_text(text,50)
            for j,l in enumerate(slide["floating"]):
                if l["kind"]=="image" and l["assetId"] not in deck["graphics"]:
                    slot=f"template-slot-{info['id']}-{idx+1}-{j+1}"
                    l["assetId"]=slot;l["locked"]=False
                    media.append({"id":slot,"name":"사진 자리","type":"image/png","source":"asset","width":l["width"],"height":l["height"]})
                    counts["slots"]+=1
                elif l["kind"]=="text":
                    l["text"]=clean_text(l["text"],l["textStyle"]["fontSize"]);l.pop("marks",None);counts["textLayers"]+=1
                elif l["kind"]=="shape":
                    if l["shape"].get("text"):l["shape"]["text"]=clean_text(l["shape"]["text"],l["shape"]["fontSize"])
                    counts["shapeLayers"]+=1
            counts["slides"]+=1
        deck["media"]=media
        info["images"]=sum(1 for m in media if m["id"].startswith("template-slot-"))
        info["source"]="builtin"
        write_json(out/info["file"],deck);counts["decks"]+=1
    write_json(out/"manifest.json",manifest)
    counts["vectors"]=len(graphics_written);print(counts)
