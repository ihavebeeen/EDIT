import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import ts from "typescript";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),".."),cache=new Map();
function load(file){
  file=path.resolve(file);if(cache.has(file))return cache.get(file).exports;
  const mod={exports:{}};cache.set(file,mod);
  const source=ts.transpileModule(fs.readFileSync(file,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  const req=name=>name.startsWith(".")?load(path.resolve(path.dirname(file),name.endsWith(".ts")?name:name+".ts")):createRequire(file)(name);
  new Function("require","module","exports",source)(req,mod,mod.exports);
  return mod.exports;
}
const {makePresetDraft,allBuiltInPresets}=load(path.join(root,"src/lib/carouselPresets.ts"));
const {opinionPhoto,hasOpinionSlots}=load(path.join(root,"src/lib/opinionLayout.ts"));
const cmd=load(path.join(root,"src/store/commands.ts"));
const {opinionVariants,migrateDraft}=load(path.join(root,"src/types/schema.ts"));
const {presetPhotoPath}=load(path.join(root,"src/lib/presetPhotography.ts"));
const gallery=JSON.parse(fs.readFileSync(path.join(root,"src/data/templateGallery.json")));
assert.equal(allBuiltInPresets.length,7);
assert.deepEqual(gallery.find(g=>g.category==="opinion").pages.map(x=>x.index),[0,1,2,3,4,5,6]);
const intersection=(a,b)=>Math.min(a.x+a.width,b.x+b.width)-Math.max(a.x,b.x)>2&&Math.min(a.y+a.height,b.y+b.height)-Math.max(a.y,b.y)>2;
const texts=s=>s.floating.filter(l=>l.kind==="text");
function check(s,H) {
  assert.equal(s.layout,"freeform");
  assert(hasOpinionSlots(s));
  for(const l of s.floating) {
    assert(l.x>=0&&l.y>=0&&l.x+l.width<=1081&&l.y+l.height<=H+1&&l.width>0&&l.height>0,JSON.stringify([s.opinionLayout,l]));
    if(l.kind==="text"){
      assert.equal(l.textStyle.fontFamily,"sans");assert.equal(l.textStyle.fontSize,38);
      assert.equal(l.minAutoFontSize,30);assert(l.autoFit);
    }
  }
  const ph=opinionPhoto(s);
  const all=texts(s);
  for(const [i,t] of all.entries()){
    assert(!all.slice(i+1).some(other=>intersection(t,other)));
    if(s.opinionLayout.variant!=="full-bleed")assert(!intersection(t,ph));
  }
  if(ph.crop.fit==="contain"&&s.opinionLayout.photoAspect>=.1&&s.opinionLayout.photoAspect<=10)
    assert(Math.abs(ph.width/ph.height/s.opinionLayout.photoAspect-1)<.05,"Contain photo must match source: "+JSON.stringify([ph,s.opinionLayout]));
}
const samples=["짧은 사견입니다.","소년만화는 주인공이 성장하는 과정에서 보여주는 노력의 가치가 매력적이다. 재능이 있는 사람도 노력하지만\n재능만으로 모든 것을 해결하는 것은 아니다. 어떤 선택을 하는지가 더 중요하다고 생각한다.","문장이 조금 더 길어져도 기존 글을 삭제하거나 요약해서는 안 된다고 생각한다. ".repeat(8)];
let checked=0;
for(const H of [1350,1440]){
  const d=makePresetDraft("opinion",H);
  assert.deepEqual(d.slides.map(s=>s.opinionLayout.variant),opinionVariants);
  assert.deepEqual(d.media,[]);
  assert.deepEqual(migrateDraft(JSON.parse(JSON.stringify(d))),d);
  for(const s of d.slides){
    check(s,H);
    const ph=opinionPhoto(s);
    assert.equal(ph.frame.borderWidth,0);
    const file=path.join(root,"public",presetPhotoPath(ph.assetId));
    assert(fs.statSync(file).size>5000);
    for(const [w,h] of [[1600,900],[900,1600],[1200,1200],[3000,500],[500,3000]]){
      const media={id:"test-"+w+"-"+h,name:"photo.jpg",width:w,height:h,type:"image/jpeg"};
      let next=cmd.replaceImageLayer(d,s.id,ph.id,media);
      const repl=next.slides.find(x=>x.id===s.id);
      assert.equal(opinionPhoto(repl).assetId,media.id);
      assert.equal(opinionPhoto(repl).id,ph.id);
      check(repl,H);
      for(const value of samples){
        for(const t of texts(repl))next=cmd.updateTextLayer(next,s.id,t.id,value);
        const edited=next.slides.find(x=>x.id===s.id);
        assert(texts(edited).every(t=>t.text===value));
        check(edited,H);checked++;
      }
    }
    const moved=cmd.updateFloatingElement(d,s.id,ph.id,{x:ph.x+11});
    const manual=moved.slides.find(x=>x.id===s.id);
    assert.equal(manual.opinionLayout.auto,false);
    const replace=cmd.replaceImageLayer(moved,s.id,ph.id,{id:"manual",name:"m.jpg",width:10,height:20,type:"image/jpeg"}).slides.find(x=>x.id===s.id);
    assert.equal(opinionPhoto(replace).x,ph.x+11);
    assert.equal(opinionPhoto(replace).width,ph.width);
    assert.equal(cmd.setOpinionAutoLayout(moved,s.id,true).slides.find(x=>x.id===s.id).opinionLayout.auto,true);
    const duplicate=cmd.duplicateLayer(d,s.id,ph.id).slides.find(x=>x.id===s.id);
    assert.equal(duplicate.floating.filter(l=>l.opinionRole==="photo").length,1);
  }
  const resized=cmd.setRatio(d,H===1350?1440:1350);
  resized.slides.forEach(s=>check(s,resized.height));
  const inserted=cmd.applyTemplatePages(d,makePresetDraft("opinion"),{source:"built-in",id:"opinion"},d.slides[0].id);
  assert.equal(inserted.slides.length,14);
  assert(inserted.slides.slice(1,8).every(hasOpinionSlots));
  assert.equal(new Set(inserted.slides.flatMap(s=>s.floating.map(l=>l.id))).size,inserted.slides.flatMap(s=>s.floating).length);
}
console.log("Opinion: all 7 editable designs, 2 canvas ratios, 5 image ratios, 3 text lengths ("+checked+" edits), preserved content, no unintended collisions, manual override, ratio conversion, insertion and serialized drafts.");
