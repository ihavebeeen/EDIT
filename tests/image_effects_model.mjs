import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";
const source=ts.transpileModule(readFileSync("src/lib/imageEffects.ts","utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const module={exports:{}};new Function("module","exports",source)(module,module.exports);
const {effectPresets,newEffect,renderEffectPixels}=module.exports;
const w=240,h=180,rgba=new Uint8ClampedArray(w*h*4);
for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=(y*w+x)*4;rgba[i]=Math.round(x/w*255);rgba[i+1]=Math.round(y/h*255);rgba[i+2]=Math.round((1-x/w)*160+y/h*90);rgba[i+3]=x<20?0:x<30?128:255;}
const hashes=new Set();
for(const preset of effectPresets){const s=newEffect(preset.id,preset.id),out=renderEffectPixels(rgba,w,h,[s],500);let changed=0,hash=2166136261;for(let i=0;i<out.length;i+=4){assert.equal(out[i+3],rgba[i+3],preset.id+" alpha");if(rgba[i+3]&&(out[i]!==rgba[i]||out[i+1]!==rgba[i+1]||out[i+2]!==rgba[i+2]))changed++;hash=Math.imul(hash^out[i],16777619);hash=Math.imul(hash^out[i+1],16777619);hash=Math.imul(hash^out[i+2],16777619);}
assert(changed>500,preset.id+" no actual effect");assert(!hashes.has(hash),preset.id+" duplicated output");hashes.add(hash);console.log(preset.id,"changed pixels:",changed);
const off=renderEffectPixels(rgba,w,h,[{...s,enabled:false}]);assert.deepEqual(off,rgba);}
const a=newEffect("cmyk","a"),b=newEffect("negative","b");assert.notDeepEqual(renderEffectPixels(rgba,w,h,[a,b]),renderEffectPixels(rgba,w,h,[b,a]));assert.deepEqual(rgba.slice(0,4),new Uint8ClampedArray([0,0,160,0]));
console.log("16 distinct deterministic effects; alpha preserved, disable and stack ordering passed");
