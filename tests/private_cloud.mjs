// Node >=22; mock the GitHub API and verify real ZIP bytes if a local pack is supplied.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import ts from 'typescript';
import JSZip from 'jszip';
globalThis.testZip=JSZip;
const source=fs.readFileSync(new URL('../src/lib/privateCloud.ts',import.meta.url),'utf8')
  .replace('await import("jszip")','({default:globalThis.testZip})');
const {outputText}=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}});
const {downloadPrivatePack,unpackPrivateRepositoryArchive,parseCloudManifest,localPrivatePackReady}=await import('data:text/javascript;base64,'+Buffer.from(outputText).toString('base64'));
const data=process.env.PRIVATE_PACK_PATH?fs.readFileSync(process.env.PRIVATE_PACK_PATH):Buffer.from('synthetic private asset pack bytes for checksum test');
const sha=b=>createHash('sha256').update(b).digest('hex');
const parts=[];const bytes=[];const size=process.env.PRIVATE_PACK_PATH?1024*1024:12;
for(let start=0,i=0;start<data.length;start+=size,i++){
 const b=data.subarray(start,start+size);bytes.push(b);parts.push({path:'pack/part-'+String(i).padStart(3,'0')+'.bin',size:b.length,sha256:sha(b)});
}
const manifest={version:1,packVersion:'2.4.0',name:'test-pack.zip',size:data.length,sha256:sha(data),parts,assets:432,templates:0,slides:0};
const token="github_pat_"+'X'.repeat(45);
const pin='a'.repeat(40),api='https://api.github.com/repos/ihavebeeen/EDIT-assets';
let mode='success',requests=0;
globalThis.fetch=async(url,options)=>{
 requests++;assert.ok(url.startsWith(api));assert.equal(options.headers.Authorization,'Bearer '+token);
 assert.equal(options.credentials,'omit');assert.equal(options.cache,'no-store');assert.equal(options.redirect,'error');assert.ok(!url.includes(token));
 if(mode==='denied')return new Response('',{status:401});
 if(url===api)return Response.json({private:mode!=='public',full_name:'ihavebeeen/EDIT-assets',default_branch:'main'});
 if(url===api+'/commits/main')return Response.json({sha:pin});
 assert.ok(url.endsWith('?ref='+pin));
 if(url.includes('/contents/manifest.json'))return new Response(JSON.stringify(manifest));
 const i=Number(url.match(/part-(\d+)\.bin/)?.[1]);assert.ok(Number.isInteger(i));
 return new Response(mode==='corrupt'&&i===0?new Uint8Array(bytes[i].length):bytes[i]);
};
assert.deepEqual(parseCloudManifest(manifest),manifest);
assert.throws(()=>parseCloudManifest({...manifest,parts:[{...parts[0],path:'../../evil'}]}));
const progress=[];const {file}=await downloadPrivatePack(token,x=>progress.push(x),new AbortController().signal);
assert.equal(sha(Buffer.from(await file.arrayBuffer())),sha(data));assert.ok(progress.at(-1).includes('100%'));assert.equal(requests,parts.length+3);
mode='denied';await assert.rejects(()=>downloadPrivatePack(token,()=>{},new AbortController().signal),/토큰/);
mode='public';await assert.rejects(()=>downloadPrivatePack(token,()=>{},new AbortController().signal),/비공개/);
mode='corrupt';await assert.rejects(()=>downloadPrivatePack(token,()=>{},new AbortController().signal),/검증 실패/);
await assert.rejects(()=>downloadPrivatePack('ghp_dummy',()=>{},new AbortController().signal),/토큰/);
const archive=async(corrupt=false)=>{
 const zip=new JSZip(),root=zip.folder('EDIT-assets-main');
 root.file('manifest.json',JSON.stringify(manifest));for(const [i,p] of parts.entries())root.file(p.path,corrupt&&i===0?new Uint8Array(bytes[i].length):bytes[i]);
 return new File([await zip.generateAsync({type:'uint8array'})],'EDIT-assets-main.zip');
};
const rebuilt=await unpackPrivateRepositoryArchive(await archive(),()=>{});
assert.equal(sha(Buffer.from(await rebuilt.arrayBuffer())),sha(data));
await assert.rejects(async()=>unpackPrivateRepositoryArchive(await archive(true),()=>{}),/검증 실패/);
const assets=Array.from({length:408},(_,i)=>({id:'penpot-img-'+i,visible:true,category:'이라스토야'})).concat(Array.from({length:24},(_,i)=>({id:'penpot-png-'+i,visible:true})));
assert.equal(await localPrivatePackReady({version:1,assets}),true);
assert.equal(await localPrivatePackReady({version:1,assets:assets.slice(0,-1)}),false);
assert.equal(await localPrivatePackReady({version:1,assets:[...assets.slice(1),{id:'penpot-img-old',visible:true,category:'원본 디자인 사진'}]}),false);
console.log('PASS: private repo, ordinary GitHub ZIP, '+parts.length+' chunks, SHA-256, authentication/corruption rejection, offline readiness');
