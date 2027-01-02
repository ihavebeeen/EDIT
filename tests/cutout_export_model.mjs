import assert from 'node:assert/strict';import fs from 'node:fs';import ts from 'typescript';
function load(path){let m={exports:{}};new Function('exports','module',ts.transpileModule(fs.readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(m.exports,m);return m.exports;}
const {parseExportRange}=load('src/lib/exportRange.ts');
assert.deepEqual(parseExportRange(' 3,1-2,2 ',5).indices,[0,1,2]);assert.deepEqual(parseExportRange('',3).indices,[0,1,2]);for(const v of ['0','1-9','3-2','a','1,,2','1-999999999'])assert(parseExportRange(v,5).error);
const {refineMask,cropBounds}=load('src/lib/cutoutMask.ts');let a=new Uint8Array(100).fill(255);let b=refineMask(a,10,10,[{points:[{x:.5,y:.5}],radius:.2,restore:false}]);assert.equal(a[44],255);assert.equal(b[44],0);let c=refineMask(b,10,10,[{points:[{x:.5,y:.5}],radius:.2,restore:true}]);assert.equal(c[44],255);assert.equal(cropBounds(new Uint8Array(100),10,10,100,100,true),null);assert.deepEqual(cropBounds(a,10,10,100,100,false),{x:0,y:0,width:100,height:100});
console.log('Strict export range and normalized mask erase/restore/crop passed.');
