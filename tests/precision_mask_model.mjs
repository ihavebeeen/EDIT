import assert from "node:assert/strict";
import fs from "node:fs";
import ts from "typescript";
function load(path){const m={exports:{}};new Function("exports","module",ts.transpileModule(fs.readFileSync(path,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(m.exports,m);return m.exports;}
const {refineMask}=load("src/lib/cutoutMask.ts");
const {prepareInpaint,REPAIR_ALPHA_THRESHOLD}=load("src/lib/inpaint.ts");
// Canvas is a minimal test double: this test exercises the mask geometry,
// not LaMa's pixels, which are exercised in the browser/inpaint workflow.
global.document={createElement(){const c={width:0,height:0};c.getContext=()=>({drawImage(){},getImageData(){return {data:new Uint8ClampedArray(c.width*c.height*4)};}});return c;}};
const w=512,h=512,source={},a=new Uint8Array(w*h);
for(let y=240;y<272;y++)for(let x=240;x<272;x++)a[y*w+x]=255;
a[256*w+285]=REPAIR_ALPHA_THRESHOLD+1;
const original=new Uint8Array(a);
const fix=refineMask(a,w,h,[{points:[{x:.4,y:.5}],radius:.04,restore:true}]);
assert.deepEqual(a,original,"independent repair strokes may not mutate the subject matte");
assert(fix[256*w+205]===255&&a[256*w+205]===0);
const input=prepareInpaint(source,w,h,a,w,h,6);
const at=(x,y)=>{const xx=Math.floor((x-input.region.x)*512/input.region.side),yy=Math.floor((y-input.region.y)*512/input.region.side);return input.mask[yy*512+xx];};
assert.equal(at(285,256),1,"soft alpha trace must be removed");
assert.equal(at(160,256),0,"far background pixels must remain outside the repair mask");
const expanded=prepareInpaint(source,w,h,fix,w,h,6);
assert(expanded.mask.reduce((x,y)=>x+y,0)>input.mask.reduce((x,y)=>x+y,0));
assert.throws(()=>prepareInpaint(source,w,h,new Uint8Array(w*h).fill(255),w,h,64),/영역이 부족/);
console.log("PASS: soft-alpha repair traces, independent repair strokes, local background and coverage guard");
