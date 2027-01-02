// Optional portrait matting. Pixel data stays in this worker; only public
// weights and the pinned ONNX Runtime are fetched. MODNet is Apache-2.0.
const MODEL="https://huggingface.co/Xenova/modnet/resolve/e231692/onnx/model.onnx";
const RUNTIME="https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/";
const CACHE="carousel-modnet-e231692";
type Request={rgba:Uint8ClampedArray;width:number;height:number};
const scope=self as unknown as {onmessage:((e:MessageEvent<Request>)=>void)|null;postMessage:(data:unknown,transfer?:Transferable[])=>void};
const status=(message:string)=>scope.postMessage({type:"status",message});
async function weights(){
  let cache:Cache|undefined;
  try{cache=await caches.open(CACHE);const hit=await cache.match(MODEL);if(hit)return new Uint8Array(await hit.arrayBuffer());}catch{}
  const response=await fetch(MODEL,{cache:"force-cache"});
  if(!response.ok)throw Error("인물 모델 다운로드 실패 ("+response.status+")");
  const bytes=new Uint8Array(await response.arrayBuffer());
  if(cache)try{await cache.put(MODEL,new Response(bytes as Uint8Array<ArrayBuffer>,{headers:{"Content-Type":"application/octet-stream"}}));}catch{}
  return bytes;
}
scope.onmessage=async({data})=>{
  let session:any;
  try{
    const {rgba,width,height}=data,N=width*height;
    if(rgba.length!==N*4||width%32||height%32)throw Error("인물 모델 입력 크기 오류");
    status("정밀 인물 모델 준비 중 · 최초 모델 약 26 MB");
    const [ort,bytes]=await Promise.all([import(/* @vite-ignore */ (RUNTIME+"ort.wasm.min.mjs")),weights()]);
    ort.env.wasm.wasmPaths=RUNTIME;ort.env.wasm.numThreads=1;ort.env.wasm.proxy=false;
    session=await ort.InferenceSession.create(bytes,{executionProviders:["wasm"],graphOptimizationLevel:"all"});
    const input=new Float32Array(N*3);
    for(let i=0;i<N;i++){input[i]=rgba[i*4]/127.5-1;input[i+N]=rgba[i*4+1]/127.5-1;input[i+N*2]=rgba[i*4+2]/127.5-1;}
    status("잔머리와 반투명 경계를 계산하는 중…");
    const result=await session.run({[session.inputNames[0]]:new ort.Tensor("float32",input,[1,3,height,width])});
    const output=result[session.outputNames[0]],values=output?.data as Float32Array;
    const oh=Number(output?.dims.at(-2)),ow=Number(output?.dims.at(-1));
    if(!values||!oh||!ow||values.length!==ow*oh)throw Error("인물 모델 출력 크기 오류");
    const alpha=new Uint8Array(values.length);
    // Preserve fractional coverage; do not threshold hair to a binary mask.
    for(let i=0;i<alpha.length;i++){const v=Math.min(1,Math.max(0,values[i]));alpha[i]=v<.015?0:v>.985?255:Math.round(v*255);}
    await session.release();session=null;
    scope.postMessage({type:"result",alpha,width:ow,height:oh},[alpha.buffer]);
  }catch(e){scope.postMessage({type:"error",message:e instanceof Error?e.message:String(e)});}
  finally{if(session)try{await session.release();}catch{}}
};
export {};
