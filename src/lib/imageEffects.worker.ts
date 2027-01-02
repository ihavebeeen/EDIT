import {renderEffectPixels,type EffectStep} from "./imageEffects";
type Render={rgba:Uint8ClampedArray;width:number;height:number;steps:EffectStep[]};
const scope=self as unknown as {onmessage:((e:MessageEvent<Render>)=>void)|null;postMessage:(data:unknown,transfer?:Transferable[])=>void};
scope.onmessage=({data})=>{try{const rgba=renderEffectPixels(data.rgba,data.width,data.height,data.steps);scope.postMessage({rgba},[rgba.buffer]);}catch(e){scope.postMessage({error:e instanceof Error?e.message:String(e)});}};
