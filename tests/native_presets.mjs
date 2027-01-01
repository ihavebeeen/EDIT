import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import ts from "typescript";

// Compile just the dependency-free editor model in-memory; no browser or image packs.
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const cache=new Map();
function load(file){
  file=path.resolve(file);if(cache.has(file))return cache.get(file).exports;
  const mod={exports:{}};cache.set(file,mod);
  const source=ts.transpileModule(fs.readFileSync(file,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  const req=name=>name.startsWith(".")?load(path.resolve(path.dirname(file),name.endsWith(".ts")?name:name+".ts")):createRequire(file)(name);
  new Function("require","module","exports",source)(req,mod,mod.exports);
  return mod.exports;
}
const {builtInPresets,makePresetDraft}=load(path.join(root,"src/lib/carouselPresets.ts"));
const cmd=load(path.join(root,"src/store/commands.ts"));
const {isImageLayer,migrateDraft,blankSlide}=load(path.join(root,"src/types/schema.ts"));
assert.equal(builtInPresets.length,6);
const ids=new Set();
let total=0,frames=0,shapes=0,texts=0;
for(const preset of builtInPresets){
  const draft=makePresetDraft(preset.id);
  assert.equal(draft.slides.length,5);
  assert.equal(draft.height,1350);
  assert.deepEqual(draft.media,[]);
  for(const slide of draft.slides){
    total++;
    assert.equal(slide.layout,"freeform");
    assert.equal(slide.content.title,"");
    assert(slide.floating.some(l=>l.kind==="text"));
    assert(slide.floating.some(l=>l.kind==="shape"));
    for(const l of [slide,...slide.floating]){
      assert(!ids.has(l.id),"IDs must be unique");ids.add(l.id);
    }
    for(const layer of slide.floating){
      assert(layer.width>0&&layer.height>0);
      assert([layer.x,layer.y,layer.width,layer.height,layer.opacity,layer.rotation].every(Number.isFinite));
      if(layer.kind==="text"){texts++; assert(layer.autoFit); assert(layer.text.length);}
      else if(layer.kind==="shape"){shapes++;assert(layer.shape.kind);}
      else {frames++;assert.equal(layer.assetId,"");assert(layer.frame);}
    }
  }
  const fresh=makePresetDraft(preset.id);
  assert.notEqual(fresh.id,draft.id);
  assert.notEqual(fresh.slides[0].id,draft.slides[0].id);
  assert.notEqual(fresh.slides[0].floating[0].id,draft.slides[0].floating[0].id);
  const taller=cmd.setRatio(draft,1440);
  assert.equal(taller.height,1440);
  assert.equal(taller.slides[0].floating[0].y,Math.round(draft.slides[0].floating[0].y*1440/1350));
  const resized=makePresetDraft(preset.id,1440);
  assert.equal(resized.height,1440);
  const oldSlide=draft.slides[0];
  const text=oldSlide.floating.find(l=>l.kind==="text");
  const edited=cmd.updateTextLayer(draft,oldSlide.id,text.id,"직접 편집",{fontFamily:"mono"});
  assert.equal(edited.slides[0].floating.find(l=>l.id===text.id).text,"직접 편집");
  assert.equal(edited.slides[0].floating.find(l=>l.id===text.id).textStyle.fontFamily,"mono");
  assert.notEqual(draft.slides[0].floating.find(l=>l.id===text.id).text,"직접 편집");
  const photoSlide=draft.slides.find(s=>s.floating.some(isImageLayer));
  assert(photoSlide);
  const frame=photoSlide.floating.find(isImageLayer);
  const media={id:"test-photo",name:"test.png",type:"image/png",width:800,height:900};
  const replaced=cmd.replaceImageLayer(draft,photoSlide.id,frame.id,media);
  const replacement=replaced.slides.find(s=>s.id===photoSlide.id).floating.find(l=>l.id===frame.id);
  assert.equal(replacement.assetId,media.id);
  for(const k of ["x","y","width","height","rotation","frame"])assert.deepEqual(replacement[k],frame[k]);
  const copy=cmd.duplicateLayer(draft,photoSlide.id,frame.id);
  assert.equal(copy.slides.find(s=>s.id===photoSlide.id).floating.at(-1).assetId,"");
  const newFrame=cmd.addPhotoFrame(draft,oldSlide.id,"new-frame");
  assert.equal(newFrame.slides[0].floating.at(-1).id,"new-frame");
  assert.deepEqual(migrateDraft(JSON.parse(JSON.stringify(draft))),draft);
}
assert.equal(total,30);
assert.equal(blankSlide("freeform").content.body,"");
assert.notEqual(blankSlide().content.body,"");
console.log(`OK: ${builtInPresets.length} presets, ${total} slides, ${texts} editable text layers, ${shapes} editable shapes, ${frames} replaceable photo frames; editing, copy, geometry, ratio and round-trip verified.`);
