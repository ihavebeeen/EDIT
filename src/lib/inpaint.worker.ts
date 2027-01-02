// Keyless, local LaMa inference. Network traffic contains only public model/runtime downloads.
// Apache-2.0 ONNX export: https://huggingface.co/g-ronimo/lama
const STANDARD_MODEL="https://huggingface.co/g-ronimo/lama/resolve/7be723c92809c3b52f1bc11c1c403081b5243656/lama_512_int8.onnx";
const RUNTIME="https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/";
const DETAIL_MODEL="https://huggingface.co/g-ronimo/lama/resolve/7be723c92809c3b52f1bc11c1c403081b5243656/lama_int8.onnx";
const CACHE="carousel-lama-7be723c";
type Request={rgb:Uint8ClampedArray;mask:Uint8Array;size?:512|768};
const scope=self as unknown as {onmessage:((e:MessageEvent<Request>)=>void)|null;postMessage:(data:unknown,transfer?:Transferable[])=>void};
const status=(message:string)=>scope.postMessage({type:"status",message});
async function weights(MODEL:string){
  let cache:Cache|undefined;try{cache=await caches.open(CACHE);const hit=await cache.match(MODEL);if(hit){status("저장된 모델 불러오는 중");return new Uint8Array(await hit.arrayBuffer());}}catch{/* private mode */}
  const response=await fetch(MODEL,{cache:"force-cache"});
  if(!response.ok)throw Error("공개 모델 다운로드 실패 ("+response.status+")");
  const reader=response.body?.getReader();let bytes:Uint8Array;
  if(!reader)bytes=new Uint8Array(await response.arrayBuffer());
  else{
    const chunks:Uint8Array[]=[];let received=0;const total=Number(response.headers.get("content-length"))||62100000;
    for(;;){const {value,done}=await reader.read();if(done)break;chunks.push(value);received+=value.length;status("배경 복원 모델 다운로드 "+Math.min(99,Math.round(received/total*100))+"%");}
    bytes=new Uint8Array(received);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
  }
  if(cache)try{await cache.put(MODEL,new Response(bytes as Uint8Array<ArrayBuffer>,{headers:{"Content-Type":"application/octet-stream"}}));}catch{/* quota */}
  return bytes;
}
scope.onmessage=async({data})=>{
  let session:any;
  try{
    const n=data.size??512,N=n*n;if(n!==512&&n!==768)throw Error("지원하지 않는 복원 해상도");
    if(data.rgb.length!==N*4||data.mask.length!==N)throw Error("복원 이미지 크기가 잘못되었습니다.");
    status("배경 복원 모델 준비 중");
    const [ort,bytes]=await Promise.all([import(/* @vite-ignore */ (RUNTIME+"ort.wasm.min.mjs")),weights(n===768?DETAIL_MODEL:STANDARD_MODEL)]);
    ort.env.wasm.wasmPaths=RUNTIME;ort.env.wasm.numThreads=1;ort.env.wasm.proxy=false;
    status("배경 복원 엔진 준비 중");
    session=await ort.InferenceSession.create(bytes,{executionProviders:["wasm"],graphOptimizationLevel:"all"});
    const input=new Float32Array(N*4);
    for(let i=0;i<N;i++){const hole=data.mask[i]?1:0;input[i+N*3]=hole;if(!hole){input[i]=data.rgb[i*4]/255;input[i+N]=data.rgb[i*4+1]/255;input[i+N*2]=data.rgb[i*4+2]/255;}}
    status(n+"px 해상도로 배경을 복원하는 중…");
    const result=await session.run({input:new ort.Tensor("float32",input,[1,4,n,n])});
    const values=result.output?.data as Float32Array;
    if(!values||values.length!==N*3)throw Error("모델 출력 크기가 잘못되었습니다.");
    const rgba=new Uint8ClampedArray(N*4);for(let i=0;i<N;i++){rgba[i*4]=values[i]*255;rgba[i*4+1]=values[i+N]*255;rgba[i*4+2]=values[i+N*2]*255;rgba[i*4+3]=255;}
    await session.release();session=null;scope.postMessage({type:"result",rgba},[rgba.buffer]);
  }catch(e){scope.postMessage({type:"error",message:e instanceof Error?e.message:String(e)});}
  finally{if(session)try{await session.release();}catch{}}
};
export {};
