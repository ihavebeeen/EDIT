import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { inflateSync } from "node:zlib";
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
const {presetPhotoPath,presetPhotoId,presetSceneId,presetCutoutId,cutoutNames,presetStandaloneId,standaloneNames,PRESET_PAGE_COUNT}=load(path.join(root,"src/lib/presetPhotography.ts"));
// Decode PNG scanline filters solely to check that alpha is real, not a baked-in
// black/white/checkerboard background or a fully opaque RGBA image.
function pngAlphaCounts(bytes){
  const w=bytes.readUInt32BE(16),h=bytes.readUInt32BE(20);
  assert.equal(bytes[24],8);assert.equal(bytes[25],6);assert.equal(bytes[28],0);
  const chunks=[];let off=8;
  while(off<bytes.length){const len=bytes.readUInt32BE(off),type=bytes.toString("ascii",off+4,off+8);
    if(type==="IDAT")chunks.push(bytes.subarray(off+8,off+8+len));off+=12+len;}
  const raw=inflateSync(Buffer.concat(chunks)),stride=w*4;
  const p=(a,b,c)=>{const z=a+b-c,pa=Math.abs(z-a),pb=Math.abs(z-b),pc=Math.abs(z-c);return pa<=pb&&pa<=pc?a:pb<=pc?b:c;};
  let prior=Buffer.alloc(stride),clear=0,solid=0,partial=0,nearOpaque=0;
  for(let y=0;y<h;y++){
    const f=raw[y*(stride+1)];assert(f<=4);
    const row=Buffer.alloc(stride);
    for(let x=0;x<stride;x++){
      const a=x>=4?row[x-4]:0,b=prior[x],c=x>=4?prior[x-4]:0;
      row[x]=(raw[y*(stride+1)+1+x]+(f===0?0:f===1?a:f===2?b:f===3?Math.floor((a+b)/2):p(a,b,c)))&255;
      if(x%4===3){if(row[x]>=240)nearOpaque++;if(row[x]===0)clear++;else if(row[x]===255)solid++;else partial++;}
    }
    prior=row;
  }
  return {clear,solid,partial,nearOpaque,total:w*h};
}
assert.equal(builtInPresets.length,6);
const ids=new Set();
let total=0,frames=0,shapes=0,texts=0,vectors=0,masks=0,alphaFrames=0;
const alphaVerified=new Set();
for(const preset of builtInPresets){
  const draft=makePresetDraft(preset.id);
  assert.equal(draft.slides.length,PRESET_PAGE_COUNT);
  assert.equal(draft.height,1350);
  assert.deepEqual(draft.media,[]);
  for(const [index,slide] of draft.slides.entries()){
    total++;
    assert.equal(slide.layout,"freeform");
    assert.equal(slide.content.title,"");
    assert(slide.floating.some(l=>l.kind==="text"));
    assert(slide.floating.some(l=>l.kind==="shape"&&l.shape.artwork),"Native editable vector artwork required on every design");
    for(const l of [slide,...slide.floating]){
      assert(!ids.has(l.id),"IDs must be unique");ids.add(l.id);
    }
    for(const layer of slide.floating){
      assert(layer.width>0&&layer.height>0);
      assert([layer.x,layer.y,layer.width,layer.height,layer.opacity,layer.rotation].every(Number.isFinite));
      if(layer.kind==="text"){texts++; assert(layer.autoFit); assert(layer.text.length);assert.equal(layer.rotation,0);assert(fontFamilies.includes(layer.textStyle.fontFamily));assert(layer.textStyle.lineHeight>=.9);}
      else if(layer.kind==="shape"){shapes++;assert(layer.shape.kind);if(layer.shape.artwork){vectors++;assert(layer.name);assert(/^[MLHVQCZASTE0-9. ,\s+-]+$/i.test(layer.shape.artwork.path));assert(!/url|<|>/i.test(layer.shape.artwork.path));}}
      else {
        frames++;
        const isCutout=cutoutNames.some(name=>layer.assetId===presetCutoutId(name));
        const isStandalone=standaloneNames.some(name=>layer.assetId===presetStandaloneId(name));
        assert(isStandalone||layer.assetId===presetSceneId(index)||isCutout,"New preset must never use a legacy composite source");
        assert(layer.frame&&layer.name);
        const photo=presetPhotoPath(layer.assetId);assert(photo);
        const bytes=fs.readFileSync(path.join(root,"public",photo));assert(bytes.length>5000);
        if(isCutout){
          alphaFrames++;assert(layer.frame.cutout&&layer.lockAspect);
          if(layer.assetId.startsWith("preset-cutout-v5-"))assert.equal(layer.crop.fit,"contain");
          assert(!layer.mask&&!layer.sourceRegion,"True cutouts must not use a polygon or source-art crop");
          assert.equal(bytes.subarray(1,4).toString(),"PNG");
          if(!alphaVerified.has(layer.assetId)){const alpha=pngAlphaCounts(bytes);
          assert(alpha.clear>alpha.total*.05&&alpha.nearOpaque>alpha.total*.025&&alpha.partial>100,"Real alpha, opaque subject, antialiased edges: "+layer.assetId);alphaVerified.add(layer.assetId);}
        }else{
          assert(!layer.sourceRegion,"Photographs must use a clean standalone source");
          assert(!layer.frame.cutout&&layer.crop.fit==="cover");
          if(layer.mask){masks++;assert(layer.mask.points.length>=3);assert(layer.mask.points.every(p=>p.x>=-1e-9&&p.y>=-1e-9&&p.x<=1+1e-9&&p.y<=1+1e-9));}
          if(layer.width===1080&&layer.height===1350)assert(layer.assetId===presetSceneId(index)||(preset.id==="bold-brand"&&index===1));
          assert.equal(bytes[0],0xff);assert.equal(bytes[1],0xd8);
        }
      }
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
  assert.equal(replacement.crop.fit,frame.frame?.cutout?"contain":"cover");
  assert.equal(replacement.sourceRegion,undefined);assert.deepEqual(replacement.mask,frame.mask);
  for(const k of ["x","y","width","height","rotation","frame"])assert.deepEqual(replacement[k],frame[k]);
  const vector=oldSlide.floating.find(l=>l.kind==="shape"&&l.shape.artwork);
  const recolored=cmd.updateShapeProps(draft,oldSlide.id,vector.id,{fill:"#123456",artwork:{...vector.shape.artwork,textureStrength:.8}});
  const editedVector=recolored.slides[0].floating.find(l=>l.id===vector.id);assert.equal(editedVector.shape.fill,"#123456");assert.equal(editedVector.shape.artwork.textureStrength,.8);
  assert.equal(editedVector.shape.artwork.path,vector.shape.artwork.path);
  const copy=cmd.duplicateLayer(draft,photoSlide.id,frame.id);
  assert.equal(copy.slides.find(s=>s.id===photoSlide.id).floating.at(-1).assetId,frame.assetId);
  const newFrame=cmd.addPhotoFrame(draft,oldSlide.id,"new-frame");
  assert.equal(newFrame.slides[0].floating.at(-1).id,"new-frame");
  assert.deepEqual(migrateDraft(JSON.parse(JSON.stringify(draft))),draft);
}
assert.equal(total,36);assert(frames>=45&&alphaFrames>=30&&masks===4&&vectors>=180);assert.equal(alphaVerified.size,cutoutNames.length-1);assert(!alphaVerified.has(presetCutoutId("orange-heels")));assert(presetPhotoPath(presetCutoutId("orange-heels")),"Retired source still resolves for existing drafts");assert.equal(presetPhotoPath("unrelated"),undefined);assert.equal(presetPhotoPath("preset-photo-v2-blue-journal-7"),undefined);
const {fontInfo,typePresets,textCSS}=load(path.join(root,"src/lib/textStyle.ts"));
assert.equal(Object.keys(fontInfo).length,10);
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
console.log("Typography: ten named family mappings, four type styles, 99 aligned Penpot templates; geometry and original photo slots unchanged.");

assert.equal(blankSlide("freeform").content.body,"");
assert.notEqual(blankSlide().content.body,"");
console.log(`OK: ${builtInPresets.length} presets, ${total} slides, ${texts} editable text layers, ${shapes} editable shapes, ${frames} independent photo windows, ${vectors} vector layers and ${masks} intentional paper apertures, ${alphaFrames} true cutouts; editing, copy, geometry, ratio and round-trip verified.`);

// The gallery is a build-time catalog of reusable page designs, not full canvases.
const gallery=JSON.parse(fs.readFileSync(path.join(root,"src/data/templateGallery.json"),"utf8"));
assert.equal(gallery.length,20);
assert.equal(gallery.reduce((count,t)=>count+t.pages.length,0),142);
assert.equal(new Set(gallery.map(t=>t.source+":"+t.id)).size,20);
assert.equal(new Set(gallery.filter(t=>t.coverIndex!==undefined).map(t=>t.coverIndex)).size,19);
for(const theme of gallery){
  assert.deepEqual(theme.pages.map(p=>p.index),Array.from({length:theme.pages.length},(_,i)=>i));
  if(theme.source==="penpot")assert(fs.statSync(path.join(root,"public/template-previews",theme.source+"-"+theme.id+".webp")).size>0);
  else if(theme.category==="opinion"){assert.equal(theme.pages.length,7);assert.equal(theme.id,"opinion");assert.equal(theme.coverIndex,undefined);}
  else {assert.equal(theme.pages.length,PRESET_PAGE_COUNT);assert.equal(theme.category,"design-tick");}
}
assert(fs.statSync(path.join(root,"public/template-previews/covers.webp")).size>0);
const original=makePresetDraft(builtInPresets[0].id,1440);
const template=makePresetDraft(builtInPresets[1].id);
const reference={source:"built-in",id:builtInPresets[1].id};
const subset={...template,slides:[template.slides[0],template.slides[2]]};
const inserted=cmd.applyTemplatePages(original,subset,reference,original.slides[1].id);
assert.equal(inserted.slides.length,8);
assert.equal(inserted.height,1440);
assert.deepEqual(inserted.template,reference);
assert.equal(inserted.slides[1],original.slides[1]);
assert.equal(inserted.slides[4],original.slides[2]);
assert.notEqual(inserted.slides[2].id,subset.slides[0].id);
assert.equal(inserted.slides[2].floating[0].y,Math.round(subset.slides[0].floating[0].y*1440/1350));
const replaced=cmd.applyTemplatePages(inserted,{...subset,slides:[subset.slides[0]]},reference,inserted.slides[2].id,true);
assert.equal(replaced.slides.length,8);
assert.equal(replaced.slides[1],inserted.slides[1]);
assert.equal(replaced.slides[3],inserted.slides[3]);
assert.notEqual(replaced.slides[2].id,inserted.slides[2].id);
assert.equal(original.slides.length,6);
assert.deepEqual(migrateDraft(JSON.parse(JSON.stringify(inserted))).template,reference);
assert.deepEqual(cmd.createTemplateDraft(subset,reference,"선택한 디자인").template,reference);
console.log("Gallery: 20 themes, 142 page designs; immutable insert, replace, ratio conversion and saved template reference verified.");

// Composition QA: the generated image is deliberate full-bleed artwork.
// Headlines and labels remain independent, non-overlapping live text boxes.
const {compositionSlide}=load(path.join(root,"src/lib/compositionReview.ts"));
const overlap=(a,b)=>Math.min(a.x+a.width,b.x+b.width)-Math.max(a.x,b.x)>3&&Math.min(a.y+a.height,b.y+b.height)-Math.max(a.y,b.y)>3;
let reviewedPages=0,photoSlots=0;
for(const theme of builtInPresets){
  const d=makePresetDraft(theme.id);
  for(const slide of d.slides){
    reviewedPages++;
    const ts=slide.floating.filter(l=>l.kind==="text");
    const ps=slide.floating.filter(isImageLayer);photoSlots+=ps.length;
    assert(ts.some(t=>t.textStyle.fontSize>=55),"Each page needs a clear primary headline.");
    for(const [i,t] of ts.entries()){
      assert(t.x>=48&&t.y>=20&&t.x+t.width<=1032&&t.y+t.height<=1325,"Safe text bounds: "+t.text);
      assert(!ts.slice(i+1).some(other=>overlap(t,other)),"Text/text region collision: "+t.text);
      // Photograph and vector overlap is intentional and authored; only live text/text boxes are collision-gated.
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
assert.equal(reviewedPages,36);assert.equal(photoSlots,frames);
const {photoClip,validSourceRegion,sourceWindow,photoFrameStyle}=load(path.join(root,"src/lib/photoWindow.ts"));
const masked=makePresetDraft("blue-journal").slides[1].floating.find(l=>l.mask);
assert(masked&&photoClip(masked).startsWith("polygon("));assert.equal(masked.sourceRegion,undefined);
assert.equal(sourceWindow({x:.25,y:.5,width:.5,height:.5}).left,"-50%");
assert.equal(validSourceRegion({x:1,y:0,width:1,height:1}),undefined);
const maskDraft=makePresetDraft("blue-journal"), maskedLayer=maskDraft.slides[1].floating.find(l=>l.mask);
assert.equal(cmd.updateFloatingElement(maskDraft,maskDraft.slides[1].id,maskedLayer.id,{mask:null}).slides[1].floating.find(l=>l.id===maskedLayer.id).mask,undefined);
const cutoutLayers=makePresetDraft("blue-journal").slides.slice(0,2).flatMap(s=>s.floating.filter(l=>l.frame?.cutout));
assert.equal(cutoutLayers.length,5);
for(const l of cutoutLayers){assert.equal(photoClip(l),undefined);assert.equal(photoFrameStyle(l).background,"transparent");assert.equal(photoFrameStyle(l).border,"none");}
assert(photoFrameStyle(cutoutLayers.find(l=>l.name.includes("인물"))).filter.includes("drop-shadow("));
const sampleReview=compositionSlide({...original.slides[0],photo:{...original.slides[0].photo,assetId:"test-private-photo"}});
assert.equal(sampleReview.photo.assetId,"");
console.log("Design gates: 36 native pages, layered SVG/photographic designs, safe text bounds, no text collisions, non-destructive geometric review.");

await import("./opinion_presets.mjs");

/* Layer stack order is bottom-to-top and preserved through selected edits. */
{
  const d=makePresetDraft("blue-journal"),s=d.slides[0];
  const available=s.floating.find(l=>!l.locked&&!l.hidden&&l.id!==s.floating.at(-1).id);
  assert(available);
  const top=cmd.moveFloatingElementTo(d,s.id,available.id,s.floating.length-1);
  assert.equal(top.slides[0].floating.at(-1).id,available.id);
  assert.equal(top.slides[0].floating.length,s.floating.length);
  assert.deepEqual(top.slides[0].floating.filter(l=>l.id!==available.id),s.floating.filter(l=>l.id!==available.id));
  const bottom=cmd.moveFloatingElementTo(top,s.id,available.id,0);
  assert.equal(bottom.slides[0].floating[0].id,available.id);
  const locked=cmd.setLayerFlags(bottom,s.id,available.id,{locked:true});
  assert.deepEqual(cmd.moveFloatingElementTo(locked,s.id,available.id,2),locked);
  const hidden=cmd.setLayerFlags(bottom,s.id,available.id,{hidden:true});
  assert.deepEqual(cmd.moveFloatingElementTo(hidden,s.id,available.id,2),hidden);
  assert.equal(d.slides[0],s);
}
console.log("Contextual inspector: immutable front/back layering, locked and hidden protection verified.");

{
  const d=makePresetDraft("blue-journal"),s=d.slides[0];
  const b=cmd.setFieldBox(d,s.id,"title",{width:460,height:118});
  assert.deepEqual(b.slides[0].fieldBoxes.title,{width:460,height:118});
  assert.equal(d.slides[0].fieldBoxes,undefined);
  const partial=cmd.setFieldBox(b,s.id,"title",{width:undefined});
  assert.deepEqual(partial.slides[0].fieldBoxes.title,{height:118});
  assert.equal(cmd.setFieldBox(partial,s.id,"title",null).slides[0].fieldBoxes.title,undefined);
}
console.log("Legacy text box sizing and automatic reset verified.");
