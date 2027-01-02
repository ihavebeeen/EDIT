// General-use ISNet from IMG.LY (MIT); xrds weight-only QDQ export.
// Only model/runtime downloads go over the network. Images stay in the worker.
const MODEL="https://huggingface.co/xrds/isnet-general-onnx-int8/resolve/71eff23/onnx/model_quantized.onnx";
const RUNTIME="https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/";
const CACHE="carousel-isnet-71eff23";
const SIZE=1024,N=SIZE*SIZE;
type Request={rgba:Uint8ClampedArray;width:number;height:number};
const scope=self as unknown as {onmessage:((e:MessageEvent<Request>)=>void)|null;postMessage:(data:unknown,transfer?:Transferable[])=>void};
const status=(message:string)=>scope.postMessage({type:"status",message});
async function weights(){
  let cache:Cache|undefined;
  try{cache=await caches.open(CACHE);const hit=await cache.match(MODEL);if(hit){status("저장된 사물 모델 불러오는 중");return new Uint8Array(await hit.arrayBuffer());}}catch{}
  const response=await fetch(MODEL,{cache:"force-cache"});
  if(!response.ok)throw Error("사물 모델 다운로드 실패 ("+response.status+")");
  const reader=response.body?.getReader();let bytes:Uint8Array;
  if(!reader)bytes=new Uint8Array(await response.arrayBuffer());
  else{const chunks:Uint8Array[]=[];let received=0;const total=Number(response.headers.get("content-length"))||44200000;
    for(;;){const{value,done}=await reader.read();if(done)break;chunks.push(value);received+=value.length;status("사물 모델 다운로드 "+Math.min(99,Math.round(received/total*100))+"%");}
    bytes=new Uint8Array(received);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
  }
  if(cache)try{await cache.put(MODEL,new Response(bytes as Uint8Array<ArrayBuffer>,{headers:{"Content-Type":"application/octet-stream"}}));}catch{}
  return bytes;
}
scope.onmessage=async({data})=>{
  let session:any;
  try{
    if(data.rgba.length!==N*4||data.width!==SIZE||data.height!==SIZE)throw Error("사물 모델 입력 크기 오류");
    status("정밀 사물 모델 준비 중 · 최초 약 44 MB");
    const [ort,bytes]=await Promise.all([import(/* @vite-ignore */ (RUNTIME+"ort.wasm.min.mjs")),weights()]);
    ort.env.wasm.wasmPaths=RUNTIME;ort.env.wasm.numThreads=1;ort.env.wasm.proxy=false;
    status("사물 모델 실행 준비 중");
    session=await ort.InferenceSession.create(bytes,{executionProviders:["wasm"],graphOptimizationLevel:"all"});
    const input=new Float32Array(N*3);
    for(let i=0;i<N;i++){input[i]=(data.rgba[i*4]-128)/256;input[i+N]=(data.rgba[i*4+1]-128)/256;input[i+N*2]=(data.rgba[i*4+2]-128)/256;}
    status("사물 구조와 얇은 경계를 분석하는 중…");
    const result=await session.run({[session.inputNames[0]]:new ort.Tensor("float32",input,[1,3,SIZE,SIZE])},[session.outputNames[0]]);
    const out=result[session.outputNames[0]],values=out?.data as Float32Array,ow=Number(out?.dims.at(-1)),oh=Number(out?.dims.at(-2));
    if(!values||!ow||!oh||values.length!==ow*oh)throw Error("사물 모델 출력 크기 오류");
    let low=Infinity,high=-Infinity;for(const v of values){if(!Number.isFinite(v))throw Error("사물 모델 출력 오류");low=Math.min(low,v);high=Math.max(high,v);}
    if(high-low<1e-5)throw Error("사물 영역을 찾지 못했습니다.");
    const alpha=new Uint8Array(values.length);
    for(let i=0;i<alpha.length;i++){const v=(values[i]-low)/(high-low);alpha[i]=v<.015?0:v>.985?255:Math.round(v*255);}
    await session.release();session=null;scope.postMessage({type:"result",alpha,width:ow,height:oh},[alpha.buffer]);
  }catch(e){scope.postMessage({type:"error",message:e instanceof Error?e.message:String(e)});}
  finally{if(session)try{await session.release();}catch{}}
};
export {};
