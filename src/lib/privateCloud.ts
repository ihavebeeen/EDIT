/// <reference types="vite/client" />
/**
 * Private, read-only GitHub asset pack. The credential exists only for the
 * current request; never persist it, add it to a URL, log it, or send it to MCP.
 */
import type { AssetCatalog } from "../types/schema";

export const PRIVATE_REPO = "ihavebeeen/EDIT-assets";
export const PRIVATE_PACK_INFO = { assets:432, images:408, graphics:24, templates:13, slides:99 };
export const PRIVATE_TOKEN_URL = "https://github.com/settings/personal-access-tokens/new?name=Carousel+Studio+assets&description=Read+only+private+asset+pack&target_name=ihavebeeen&expires_in=90&contents=read";
export const PRIVATE_ARCHIVE_URL = "https://github.com/ihavebeeen/EDIT-assets/archive/refs/heads/main.zip";
const API = "https://api.github.com/repos/" + PRIVATE_REPO;
const MAX_BYTES = 60 * 1024 * 1024;
type Part = { path:string; size:number; sha256:string };
export type CloudManifest = { version:1; packVersion:string; name:string; size:number; sha256:string; parts:Part[]; assets:number; templates:number; slides:number };
const isHash = (s:unknown):s is string => typeof s==="string" && /^[0-9a-f]{64}$/.test(s);
const finiteInt = (v:unknown):v is number => typeof v==="number" && Number.isSafeInteger(v) && v>0;
export function parseCloudManifest(raw:unknown):CloudManifest {
  const m=raw as CloudManifest;
  if (!m || m.version!==1 || typeof m.packVersion!=="string" || !/^[\w.-]{1,40}$/.test(m.packVersion) ||
      typeof m.name!=="string" || !/^[\w.-]{1,90}\.zip$/i.test(m.name) ||
      !finiteInt(m.size) || m.size>MAX_BYTES || !isHash(m.sha256) ||
      !finiteInt(m.assets) || m.assets>2500 || !Number.isSafeInteger(m.templates) || m.templates<0 || m.templates>200 ||
      !Number.isSafeInteger(m.slides) || m.slides<0 || m.slides>2000 || !Array.isArray(m.parts) || !m.parts.length || m.parts.length>128)
    throw Error("개인 팩 목록 형식이 올바르지 않습니다.");
  let bytes=0;
  for (const [i,p] of m.parts.entries()) {
    if (!p || p.path!==`pack/part-${String(i).padStart(3,"0")}.bin` || !finiteInt(p.size) ||
        p.size>10*1024*1024 || !isHash(p.sha256)) throw Error("개인 팩 조각 형식 오류");
    bytes+=p.size;
  }
  if (bytes!==m.size) throw Error("개인 팩 용량 검증 실패");
  return m;
}
async function hash(bytes:ArrayBuffer) {
  const value=await crypto.subtle.digest("SHA-256",bytes);
  return Array.from(new Uint8Array(value),x=>x.toString(16).padStart(2,"0")).join("");
}
function responseError(status:number) {
  if (status===401) return "읽기 전용 토큰이 만료되었거나 올바르지 않습니다.";
  if (status===403) return "저장소 읽기 권한을 확인해 주세요.";
  if (status===404) return "비공개 저장소 또는 개인 팩을 찾을 수 없습니다. EDIT-assets만 읽을 수 있는 토큰인지 확인해 주세요.";
  return "GitHub 연결 실패 ("+status+")";
}
/** Download authenticated bytes directly from GitHub, never through a relay. */
export async function downloadPrivatePack(token:string, progress:(s:string)=>void, signal:AbortSignal) {
  if (!/^github_pat_[A-Za-z0-9_]{20,250}$/.test(token)) throw Error("GitHub에서 생성한 세분화된 읽기 전용 토큰을 입력해 주세요.");
  const request=async (path:string,raw=false) => {
    const response=await fetch(API+path,{
      headers:{Authorization:"Bearer "+token,Accept:raw?"application/vnd.github.raw+json":"application/vnd.github+json",
        "X-GitHub-Api-Version":"2022-11-28"},
      method:"GET",credentials:"omit",cache:"no-store",redirect:"error",referrerPolicy:"no-referrer",signal
    });
    if (!response.ok) throw Error(responseError(response.status));
    return response;
  };
  progress("비공개 저장소 접근 확인 중…");
  const repo=await (await request("")).json() as {private?:boolean;full_name?:string;default_branch?:string};
  if (repo.private!==true || repo.full_name?.toLowerCase()!==PRIVATE_REPO.toLowerCase() ||
      typeof repo.default_branch!=="string") throw Error("비공개 EDIT-assets 저장소만 연결할 수 있습니다.");
  // Pin every part to one immutable commit so a concurrent pack update cannot mix versions.
  const commit=await (await request("/commits/"+encodeURIComponent(repo.default_branch))).json() as {sha?:string};
  if (!commit.sha || !/^[0-9a-f]{40}$/.test(commit.sha)) throw Error("팩 버전을 확인할 수 없습니다.");
  const suffix="?ref="+commit.sha;
  const manifestResponse=await request("/contents/manifest.json"+suffix,true);
  const raw=await manifestResponse.text();
  if(raw.length>100_000)throw Error("개인 팩 목록 크기 제한");
  const manifest=parseCloudManifest(JSON.parse(raw));
  return assemblePrivatePack(manifest,part=>request("/contents/"+part.path+suffix,true),progress);
}
async function assemblePrivatePack(manifest:CloudManifest, request:(part:Part)=>Promise<Response>,progress:(s:string)=>void) {
  const chunks:ArrayBuffer[]=new Array(manifest.parts.length);
  let index=0,completed=0,loaded=0,failed=false;
  const worker=async()=>{
    try { while(!failed&&index<manifest.parts.length){
      const i=index++,part=manifest.parts[i];
      const res=await request(part);
      const bytes=await res.arrayBuffer();
      if(bytes.byteLength!==part.size || await hash(bytes)!==part.sha256)throw Error("개인 팩 파일 검증 실패");
      if(failed)return;
      chunks[i]=bytes;completed++;loaded+=bytes.byteLength;
      progress(`개인 팩 다운로드 ${completed}/${manifest.parts.length} · ${Math.round(loaded/manifest.size*100)}%`);
    }}catch(e){failed=true;throw e;}
  };
  const results=await Promise.allSettled(Array.from({length:Math.min(4,manifest.parts.length)},worker));
  const rejected=results.find((r):r is PromiseRejectedResult=>r.status==="rejected");
  if(rejected)throw rejected.reason;
  const zip=new Blob(chunks,{type:"application/zip"});
  if (zip.size!==manifest.size || await hash(await zip.arrayBuffer())!==manifest.sha256)
    throw Error("개인 팩 전체 검증 실패");
  return {file:new File([zip],manifest.name,{type:"application/zip"}),manifest};
}
/** A normal signed-in GitHub ZIP download can be imported once, without a PAT. */
export async function unpackPrivateRepositoryArchive(file:File,progress:(s:string)=>void):Promise<File> {
  if(!/\.zip$/i.test(file.name)||file.size>MAX_BYTES+10*1024*1024)throw Error("70MB 이하의 개인 에셋 ZIP을 선택해 주세요.");
  const {default:JSZip}=await import("jszip");
  const zip=await JSZip.loadAsync(await file.arrayBuffer());
  if(zip.file("carousel-penpot-assets.json"))return file;
  const manifests=Object.values(zip.files).filter(e=>!e.dir&&/^EDIT-assets-[\w.-]+\/manifest\.json$/i.test(e.name));
  if(manifests.length!==1)throw Error("EDIT-assets GitHub 저장소 ZIP 또는 개인 에셋 팩을 선택해 주세요.");
  const manifestEntry=manifests[0];
  if(manifestEntry.unsafeOriginalName&&manifestEntry.unsafeOriginalName!==manifestEntry.name)throw Error("ZIP 경로 오류");
  const root=manifestEntry.name.slice(0,-"manifest.json".length);
  const raw=await manifestEntry.async("string");if(raw.length>100_000)throw Error("개인 팩 목록 크기 제한");
  const manifest=parseCloudManifest(JSON.parse(raw));
  const {file:unpacked}=await assemblePrivatePack(manifest,async part=>{
    const entry=zip.file(root+part.path);
    if(!entry||(entry.unsafeOriginalName&&entry.unsafeOriginalName!==entry.name))throw Error("개인 팩 조각 누락");
    return new Response(await entry.async("arraybuffer"));
  },progress);
  return unpacked;
}
export async function localPrivatePackReady(catalog:AssetCatalog) {
  const images=catalog.assets.filter(a=>a.visible&&a.id.startsWith("penpot-img-")&&!a.templateOnly&&a.category!=="원본 디자인 사진").length;
  const graphics=catalog.assets.filter(a=>a.visible&&a.id.startsWith("penpot-png-")).length;
  return images>=PRIVATE_PACK_INFO.images && graphics>=PRIVATE_PACK_INFO.graphics;
}
