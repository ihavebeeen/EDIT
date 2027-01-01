// Run ONLY in an owner-only authenticated deployment. The public Pages build
// uses npm run build and never contains private-payload or these output files.
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { readFileSync, mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
const root=resolve('private-payload'), manifestBytes=readFileSync(resolve(root,'manifest.json'));
const manifest=JSON.parse(manifestBytes);
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
if(manifest.version!==1||!Array.isArray(manifest.parts)||!manifest.parts.length||manifest.parts.length>128||manifest.size>60*1024*1024)throw Error('Invalid private manifest');
const full=createHash('sha256');let size=0;
for(const [i,part] of manifest.parts.entries()){
 if(part.path!==`pack/part-${String(i).padStart(3,'0')}.bin`)throw Error('Invalid part path');
 const bytes=readFileSync(resolve(root,part.path));
 if(bytes.length!==part.size||sha(bytes)!==part.sha256)throw Error('Private part integrity failure');
 full.update(bytes);size+=bytes.length;
}
if(size!==manifest.size||full.digest('hex')!==manifest.sha256)throw Error('Private ZIP integrity failure');
if(existsSync('public/private-pack'))throw Error('Private pack must never be in the public Vite directory');
const build=spawnSync(process.platform==='win32'?'npm.cmd':'npm',['run','build'],{stdio:'inherit',env:{...process.env,VITE_PRIVATE_HOST:'1'}});
if(build.status!==0)process.exit(build.status||1);
mkdirSync('dist/private-pack/pack',{recursive:true});
writeFileSync('dist/private-pack/manifest.json',manifestBytes);
for(const part of manifest.parts)writeFileSync(resolve('dist/private-pack',part.path),readFileSync(resolve(root,part.path)));
console.log('Owner-only build prepared:',manifest.assets,'assets;',manifest.slides,'template slides. Verify the hosting access boundary before publishing.');
