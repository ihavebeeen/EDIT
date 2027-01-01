// Run with Node >=22. Tests use a mock API (no real token/network), with an
// optional real private ZIP path to verify its download/reassembly bit-for-bit.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import ts from 'typescript';
const source=fs.readFileSync(new URL('../src/lib/privateCloud.ts',import.meta.url),'utf8')
  .replace('import { listPenpotTemplates } from "./penpotTemplates";','const listPenpotTemplates=async()=>globalThis.mockDecks||[];');
const {outputText}=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}});
const {downloadPrivatePack,downloadHostedPack,parseCloudManifest,localPrivatePackReady,PRIVATE_PACK_INFO}=await import('data:text/javascript;base64,'+Buffer.from(outputText).toString('base64'));
const data=process.env.PRIVATE_PACK_PATH?fs.readFileSync(process.env.PRIVATE_PACK_PATH):Buffer.from('synthetic private asset pack bytes for checksum test');
const sha=b=>createHash('sha256').update(b).digest('hex');
const parts=[];const bytes=[];const size=process.env.PRIVATE_PACK_PATH?1024*1024:12;
for(let start=0,i=0;start<data.length;start+=size,i++){
 const b=data.subarray(start,start+size);bytes.push(b);parts.push({path:'pack/part-'+String(i).padStart(3,'0')+'.bin',size:b.length,sha256:sha(b)});
}
const manifest={version:1,packVersion:'2.1.0',name:'test-pack.zip',size:data.length,sha256:sha(data),parts,assets:529,templates:13,slides:99};
const token="github_pat_"+'X'.repeat(45); // dummy, not a credential
const pin='a'.repeat(40),api='https://api.github.com/repos/ihavebeeen/EDIT-assets';
let mode='success',requests=0;
globalThis.fetch=async(url,options)=>{
 requests++;
 assert.ok(url.startsWith(api));assert.equal(options.headers.Authorization,'Bearer '+token);
 assert.equal(options.credentials,'omit');assert.equal(options.cache,'no-store');assert.equal(options.redirect,'error');
 assert.ok(!url.includes(token));
 if(mode==='denied')return new Response('',{status:401});
 if(url===api)return Response.json({private:mode!=='public',full_name:'ihavebeeen/EDIT-assets',default_branch:'main'});
 if(url===api+'/commits/main')return Response.json({sha:pin});
 assert.ok(url.endsWith('?ref='+pin));
 if(url.includes('/contents/manifest.json'))return new Response(JSON.stringify(manifest));
 const i=Number(url.match(/part-(\d+)\.bin/)?.[1]);
 assert.ok(Number.isInteger(i));
 return new Response(mode==='corrupt'&&i===0 ? new Uint8Array(bytes[i].length) : bytes[i]);
};
assert.deepEqual(parseCloudManifest(manifest),manifest);
assert.throws(()=>parseCloudManifest({...manifest,parts:[{...parts[0],path:'../../evil'}]}));
const progress=[];const {file}=await downloadPrivatePack(token,x=>progress.push(x),new AbortController().signal);
assert.equal(file.size,data.length);assert.equal(sha(Buffer.from(await file.arrayBuffer())),sha(data));
assert.ok(progress.at(-1).includes('100%'));
assert.equal(requests,parts.length+3);
mode='denied';await assert.rejects(()=>downloadPrivatePack(token,()=>{},new AbortController().signal),/토큰/);
mode='public';await assert.rejects(()=>downloadPrivatePack(token,()=>{},new AbortController().signal),/비공개/);
mode='corrupt';await assert.rejects(()=>downloadPrivatePack(token,()=>{},new AbortController().signal),/검증 실패/);
await assert.rejects(()=>downloadPrivatePack('ghp_dummy',()=>{},new AbortController().signal),/토큰/);
// Managed private hosting: no PAT, no cross-origin credentials, and no redirects.
mode='success';requests=0;
globalThis.fetch=async(url,options)=>{
 requests++; assert.equal(url.origin,'https://private.example');
 assert.equal(options.credentials,'same-origin');assert.equal(options.redirect,'error');assert.equal(options.cache,'no-store');
 assert.equal(options.headers,undefined);
 if(mode==='denied')return new Response('',{status:403});
 if(url.pathname==='/private-pack/manifest.json')return new Response(mode==='html'?'<html>Sign in</html>':JSON.stringify(manifest));
 const i=Number(url.pathname.match(/^\/private-pack\/pack\/part-(\d+)\.bin$/)?.[1]);
 assert.ok(Number.isInteger(i));
 return new Response(mode==='corrupt'&&i===0?new Uint8Array(bytes[i].length):bytes[i]);
};
const hosted=await downloadHostedPack(()=>{},new AbortController().signal,'https://private.example/?utm_source=chatgpt');
assert.equal(sha(Buffer.from(await hosted.file.arrayBuffer())),sha(data));assert.equal(requests,parts.length+1);
mode='denied';await assert.rejects(()=>downloadHostedPack(()=>{},new AbortController().signal,'https://private.example/'),/인증/);
mode='html';await assert.rejects(()=>downloadHostedPack(()=>{},new AbortController().signal,'https://private.example/'),/로그인/);
mode='corrupt';await assert.rejects(()=>downloadHostedPack(()=>{},new AbortController().signal,'https://private.example/'),/검증 실패/);
const assets=Array.from({length:505},(_,i)=>({id:'penpot-img-'+i,visible:true})).concat(Array.from({length:24},(_,i)=>({id:'penpot-png-'+i,visible:true})));
globalThis.mockDecks=Array.from({length:13},(_,i)=>({count:i===0?15:7}));
assert.equal(await localPrivatePackReady({version:1,assets}),true);
assert.equal(await localPrivatePackReady({version:1,assets:assets.slice(0,-1)}),false);
console.log('PASS: private repo, owner-hosted pack, '+parts.length+' chunks, SHA-256, authentication/corruption rejection, offline readiness');
