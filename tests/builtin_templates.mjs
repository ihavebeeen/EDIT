import assert from 'node:assert/strict';
import fs from 'node:fs';
const dir=new URL('../public/templates/',import.meta.url);
const m=JSON.parse(fs.readFileSync(new URL('manifest.json',dir),'utf8'));
const built=JSON.parse(fs.readFileSync(new URL('../src/data/builtinTemplates.json',import.meta.url),'utf8'));
assert.deepEqual(m,built);assert.equal(m.length,13);assert.equal(m.reduce((s,t)=>s+t.count,0),99);
let slots=0,text=0,shapes=0;const graphics=new Set();
for(const info of m){
 assert.equal(info.source,'builtin');
 const d=JSON.parse(fs.readFileSync(new URL(info.file,dir),'utf8'));
 assert.equal(d.slides.length,info.count);
 const ids=new Set(d.media.map(i=>i.id));
 for(const s of d.slides){assert.equal(s.slide.photo.assetId,null);
  for(const l of s.slide.floating){
   if(l.kind==='image'){assert.ok(ids.has(l.assetId));if(l.assetId.startsWith('template-slot-'))slots++;else assert.ok(l.assetId in d.graphics);}
   if(l.kind==='text')text++;if(l.kind==='shape')shapes++;
  }
 }
 for(const [id,name] of Object.entries(d.graphics)){
  assert.equal(name,id+'.svg');graphics.add(id);
  const svg=fs.readFileSync(new URL('graphics/'+name,dir),'utf8');
  assert.ok(!/<(?:image|script|foreignObject|text)\b|data:|(?:href|src)\s*=/i.test(svg));
 }
 assert.ok(d.media.every(a=>a.id.startsWith('template-slot-')||a.id in d.graphics));
 assert.ok(!JSON.stringify(d).includes('penpot-img-'));
}
assert.equal(slots,182);assert.equal(text,906);assert.equal(shapes,616);assert.equal(graphics.size,50);
console.log('PASS: 13 decks / 99 slides / 182 replaceable empty image slots / 906 text / 616 native shapes / 50 vector-only decorations; no raster asset references');
