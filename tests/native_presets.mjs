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
const {isImageLayer,migrateDraft,blankSlide,fontFamilies}=load(path.join(root,"src/types/schema.ts"));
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
      if(layer.kind==="text"){texts++; assert(layer.autoFit); assert(layer.text.length);assert.equal(layer.rotation,0);assert.equal(layer.textStyle.italic,false);assert(fontFamilies.includes(layer.textStyle.fontFamily));assert(layer.textStyle.lineHeight>=1.13);}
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
const {fontInfo,typePresets,textCSS}=load(path.join(root,"src/lib/textStyle.ts"));
assert.equal(Object.keys(fontInfo).length,8);
assert.equal(typePresets.length,4);
assert.equal(textCSS({fontFamily:"serif"}).fontFamily,"var(--font-noto-serif)");
assert.equal(textCSS({wrap:"natural",verticalAlign:"center"}).alignContent,"safe center");
assert.equal(textCSS({wrap:"natural"}).textWrap,"wrap");
const {refinePenpotTypography}=load(path.join(root,"src/lib/templateTypography.ts"));
let refinedSlides=0;
for(const file of fs.readdirSync(path.join(root,"public/templates/decks"))){
  const deck=JSON.parse(fs.readFileSync(path.join(root,"public/templates/decks",file),"utf8"));
  for(const {slide} of deck.slides){
    const refined=refinePenpotTypography(slide,deck.category);refinedSlides++;
    assert.equal(refined.layout,"freeform");assert.equal(refined.floating.length,slide.floating.length);
    for(let i=0;i<slide.floating.length;i++){
      const old=slide.floating[i],next=refined.floating[i];
      if(old.kind!=="text")assert.deepEqual(old,next);
      else {for(const k of ["id","x","y","width","height","opacity"])assert.equal(old[k],next[k]);assert.equal(next.rotation,0);assert.equal(next.textStyle.italic,false);assert(next.autoFit);assert(fontFamilies.includes(next.textStyle.fontFamily));}
    }
  }
}
assert.equal(refinedSlides,99);
console.log("Typography: eight named self-hosted family mappings, four type styles, 99 aligned Penpot templates; geometry and original photo slots unchanged.");

assert.equal(blankSlide("freeform").content.body,"");
assert.notEqual(blankSlide().content.body,"");
console.log(`OK: ${builtInPresets.length} presets, ${total} slides, ${texts} editable text layers, ${shapes} editable shapes, ${frames} replaceable photo frames; editing, copy, geometry, ratio and round-trip verified.`);

// The gallery is a build-time catalog of reusable page designs, not full canvases.
const gallery=JSON.parse(fs.readFileSync(path.join(root,"src/data/templateGallery.json"),"utf8"));
assert.equal(gallery.length,19);
assert.equal(gallery.reduce((count,t)=>count+t.pages.length,0),129);
assert.equal(new Set(gallery.map(t=>t.source+":"+t.id)).size,19);
assert.equal(new Set(gallery.map(t=>t.coverIndex)).size,19);
for(const theme of gallery){
  assert.deepEqual(theme.pages.map(p=>p.index),Array.from({length:theme.pages.length},(_,i)=>i));
  assert(fs.statSync(path.join(root,"public/template-previews",theme.source+"-"+theme.id+".webp")).size>0);
}
assert(fs.statSync(path.join(root,"public/template-previews/covers.webp")).size>0);
const original=makePresetDraft(builtInPresets[0].id,1440);
const template=makePresetDraft(builtInPresets[1].id);
const reference={source:"built-in",id:builtInPresets[1].id};
const subset={...template,slides:[template.slides[0],template.slides[2]]};
const inserted=cmd.applyTemplatePages(original,subset,reference,original.slides[1].id);
assert.equal(inserted.slides.length,7);
assert.equal(inserted.height,1440);
assert.deepEqual(inserted.template,reference);
assert.equal(inserted.slides[1],original.slides[1]);
assert.equal(inserted.slides[4],original.slides[2]);
assert.notEqual(inserted.slides[2].id,subset.slides[0].id);
assert.equal(inserted.slides[2].floating[0].y,Math.round(subset.slides[0].floating[0].y*1440/1350));
const replaced=cmd.applyTemplatePages(inserted,{...subset,slides:[subset.slides[0]]},reference,inserted.slides[2].id,true);
assert.equal(replaced.slides.length,7);
assert.equal(replaced.slides[1],inserted.slides[1]);
assert.equal(replaced.slides[3],inserted.slides[3]);
assert.notEqual(replaced.slides[2].id,inserted.slides[2].id);
assert.equal(original.slides.length,5);
assert.deepEqual(migrateDraft(JSON.parse(JSON.stringify(inserted))).template,reference);
assert.deepEqual(cmd.createTemplateDraft(subset,reference,"선택한 디자인").template,reference);
console.log("Gallery: 19 themes, 129 page thumbnails; immutable insert, replace, ratio conversion and saved template reference verified.");

// Composition-first quality gates for the new native templates. Text may sit
// over deliberate background shapes, never over editable photos or other text.
const {compositionSlide}=load(path.join(root,"src/lib/compositionReview.ts"));
const overlap=(a,b)=>Math.min(a.x+a.width,b.x+b.width)-Math.max(a.x,b.x)>3&&Math.min(a.y+a.height,b.y+b.height)-Math.max(a.y,b.y)>3;
let reviewedPages=0,photoSlots=0;
for(const theme of builtInPresets){
  const d=makePresetDraft(theme.id);
  for(const slide of d.slides){
    reviewedPages++;
    const ts=slide.floating.filter(l=>l.kind==="text");
    const ps=slide.floating.filter(isImageLayer);photoSlots+=ps.length;
    assert(ts.some(t=>t.textStyle.fontSize>=80),"Each page needs a clear primary headline.");
    for(const [i,t] of ts.entries()){
      assert(t.x>=60&&t.y>=75&&t.x+t.width<=1020&&t.y+t.height<=1275,"Safe text bounds: "+t.text);
      assert(!(t.x+t.width>915&&t.y<165),"Instagram icon avoidance zone: "+t.text);
      assert(!ts.slice(i+1).some(other=>overlap(t,other)),"Text/text region collision: "+t.text);
      assert(!ps.some(photo=>overlap(t,photo)),"Text/photo region collision: "+t.text);
    }
    const before=JSON.stringify(slide),projection=compositionSlide(slide);
    assert.equal(JSON.stringify(slide),before,"Review must never modify the user draft.");
    assert.equal(projection.floating.filter(isImageLayer).length,0);
    for(const t of projection.floating.filter(l=>l.kind==="text")){
      const src=slide.floating.find(l=>l.id===t.id);
      assert(src);for(const k of ["x","y","width","height","rotation","text"])assert.equal(t[k],src[k]);
    }
    for(const p of ps){
      const proxy=projection.floating.find(l=>l.id===p.id);
      assert.equal(proxy.kind,"shape");assert.equal(proxy.shape.kind,"rectangle");
      for(const k of ["x","y","width","height","rotation","opacity"])assert.equal(proxy[k],p[k]);
    }
  }
}
assert.equal(reviewedPages,30);assert.equal(photoSlots,26);
const sampleReview=compositionSlide({...original.slides[0],photo:{...original.slides[0].photo,assetId:"test-private-photo"}});
assert.equal(sampleReview.photo.assetId,"");
console.log("Design gates: 30 native pages, 26 photo frames, safe text bounds, no text collisions, non-destructive geometric review.");
