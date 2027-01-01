// Local, keyless click segmentation. The only network requests are the
// pinned Transformers.js runtime and publicly distributed SlimSAM weights.
type Prompt = { x: number; y: number; label: 0 | 1 };
type Request = { type: "prepare"; id: number; image: string } |
  { type: "segment"; id: number; revision: number; points: Prompt[] };
const scope = self as unknown as {
  onmessage: ((event: MessageEvent<Request>) => void) | null;
  postMessage: (data: unknown, transfer?: Transferable[]) => void;
};
const MODEL = "Xenova/slimsam-77-uniform";
const RUNTIME = "https://cdn.jsdelivr.net/npm/@xenova/transformers@2.14.0";
let loading: Promise<{lib:any; model:any; processor:any}> | null = null;
let encoded: {id:number; inputs:any; embeddings:any} | null = null;
async function load(id:number) {
  if (!loading) loading = (async () => {
    const lib = await import(/* @vite-ignore */ RUNTIME);
    lib.env.allowLocalModels = false;
    // GitHub Pages does not require cross-origin isolation.
    if (lib.env.backends?.onnx?.wasm) lib.env.backends.onnx.wasm.numThreads = 1;
    const progress = (p:any) => {
      if (p.status === "progress" && Number.isFinite(p.progress))
        scope.postMessage({type:"progress", id, progress:Math.round(p.progress), file:String(p.file??"").split("/").pop()});
    };
    const [model,processor] = await Promise.all([
      lib.SamModel.from_pretrained(MODEL,{quantized:true,progress_callback:progress}),
      lib.AutoProcessor.from_pretrained(MODEL,{progress_callback:progress}),
    ]);
    return {lib,model,processor};
  })().catch(error=>{ loading=null; throw error; });
  return loading;
}
let queue=Promise.resolve();
scope.onmessage = event => {
  const request=event.data;
  queue=queue.then(async()=>{
    try {
      if (request.type==="prepare") {
        encoded=null;
        scope.postMessage({type:"status",id:request.id,status:"모델 준비 중"});
        const {lib,model,processor}=await load(request.id);
        scope.postMessage({type:"status",id:request.id,status:"사진 분석 중"});
        const image=await lib.RawImage.read(request.image);
        const inputs=await processor(image);
        const embeddings=await model.get_image_embeddings(inputs);
        encoded={id:request.id,inputs,embeddings};
        scope.postMessage({type:"ready",id:request.id});
      } else {
        if (!encoded || encoded.id!==request.id) return;
        const {lib,model,processor}=await load(request.id);
        const {inputs,embeddings}=encoded;
        const [rh,rw]=inputs.reshaped_input_sizes[0];
        const points=request.points.flatMap(p=>[p.x*rw,p.y*rh]);
        const labels=request.points.map(p=>BigInt(p.label));
        const output=await model({...embeddings,
          input_points:new lib.Tensor("float32",points,[1,1,request.points.length,2]),
          input_labels:new lib.Tensor("int64",labels,[1,1,request.points.length])});
        const masks=await processor.post_process_masks(output.pred_masks,inputs.original_sizes,inputs.reshaped_input_sizes);
        // RawImage interleaves the candidate channels. Copy them to separate alpha masks.
        const raw=lib.RawImage.fromTensor(masks[0][0]);
        const scores=Array.from(output.iou_scores.data) as number[];
        const n=raw.width*raw.height, channels=raw.channels??scores.length;
        const candidates=scores.map((score,i)=>{
          const alpha=new Uint8Array(n);
          for(let p=0;p<n;p++) alpha[p]=raw.data[p*channels+i]>0?255:0;
          return {score,alpha};
        }).sort((a,b)=>b.score-a.score);
        scope.postMessage({type:"result",id:request.id,revision:request.revision,width:raw.width,height:raw.height,candidates},candidates.map(c=>c.alpha.buffer));
      }
    } catch(error) {
      scope.postMessage({type:"error",id:request.id,revision:request.type==="segment"?request.revision:undefined,message:error instanceof Error?error.message:String(error)});
    }
  });
};
export {};
