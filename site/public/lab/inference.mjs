import {activationWall} from './hand-film.mjs';
import { layerNames, normalize, probabilities, strongestMap } from './math.mjs';

const vendor='/lab/vendor/';
let engine, reader;
export function surface(w,h=w) {
  const canvas=document.createElement('canvas');
  canvas.width=w; canvas.height=h;
  return canvas;
}
export function context(canvas) {return canvas.getContext('2d',{willReadFrequently:true});}
async function runtime() {
  if(!globalThis.WebAssembly) throw Error('WebAssembly is unavailable.');
  engine ??= import(vendor+'ort.wasm.min.mjs').then(ort=>{
    ort.env.wasm.numThreads=1;
    ort.env.wasm.proxy=false;
    ort.env.wasm.wasmPaths=vendor;
    return ort;
  }).catch(err=>{engine=undefined;throw err;});
  return engine;
}
async function session(path) {
  const ort=await runtime();
  return ort.InferenceSession.create(path,{executionProviders:['wasm']});
}
export function loadReader() {
  reader ??= session('/lab/reader.onnx').catch(err=>{reader=undefined;throw err;});
  return reader;
}
async function run(model,canvas,imagenet,outputs) {
  const ort=await runtime();
  const side=canvas.width;
  const bytes=context(canvas).getImageData(0,0,side,side).data;
  const input=new ort.Tensor('float32',normalize(bytes,side,imagenet),[1,3,side,side]);
  try {return await model.run({image:input},outputs);} finally {input.dispose();}
}
export async function classify(canvas,maps=false) {
  const out=await run(await loadReader(),canvas,true,maps?['logits',...layerNames]:['logits']);
  try {
    return {scores:probabilities(out.logits.data),walls:maps?layerNames.map(name=>activationWall(out[name])):[],maps:maps?layerNames.map(name=>strongestMap(out[name])):[]};
  } finally {Object.values(out).forEach(t=>t.dispose());}
}
export async function loadDetector(kind) {
  if(kind==='points') {
    const { FilesetResolver, HandLandmarker }=await import(vendor+'vision_bundle.mjs');
    const detector=await HandLandmarker.createFromOptions(await FilesetResolver.forVisionTasks(vendor.slice(0,-1)),{
      baseOptions:{modelAssetPath:'/models/hand_landmarker.task',delegate:'CPU'},runningMode:'VIDEO',numHands:2});
    const {landmarkCrop}=await import('./landmark-crop.mjs');
    return {close:()=>detector.close(), box(frame,time,other){
      const hands=detector.detectForVideo(frame,time).landmarks;
      if(!hands.length)return null;
      const ordered=hands.slice().sort((a,b)=>a[0].x-b[0].x);
      return landmarkCrop(ordered[other?ordered.length-1:0],frame.width,frame.height,1.2,.2);
    }};
  }
  const model=await session('/models/hand-detector.onnx');
  const input=surface(640), ctx=context(input);
  return {close:()=>model.release(), async box(frame,time,other){
    const scale=Math.min(640/frame.width,640/frame.height);
    const w=Math.round(frame.width*scale),h=Math.round(frame.height*scale);
    const dx=Math.floor((640-w)/2),dy=Math.floor((640-h)/2);
    ctx.fillStyle='#727272';ctx.fillRect(0,0,640,640);
    ctx.drawImage(frame,dx,dy,w,h);
    const {boxes}=await run(model,input,false,['boxes']);
    try {
      const n=boxes.dims[2], data=boxes.data;
      let best=-1;
      for(let i=0;i<n;i++) if(data[4*n+i]>=.5 && (best<0||data[4*n+i]>data[4*n+best])) best=i;
      if(best<0)return null;
      if(other){
        // Suppress duplicates of the strongest box before choosing the next hand.
        let second=-1;
        for(let i=0;i<n;i++) {
          if(data[4*n+i]<.5)continue;
          if(Math.abs(data[i]-data[best])<(data[2*n+i]+data[2*n+best])/2 &&
             Math.abs(data[n+i]-data[n+best])<(data[3*n+i]+data[3*n+best])/2)continue;
          if(second<0 || data[4*n+i]>data[4*n+second])second=i;
        }
        if(second>=0)best=second;
      }
      const x=(data[best]-dx)/scale,y=(data[n+best]-dy)/scale;
      const half=.6*Math.max(data[2*n+best],data[3*n+best])/scale;
      return [Math.max(0,x-half),Math.max(0,y-half),Math.min(frame.width,x+half),Math.min(frame.height,y+half)].map(Math.trunc);
    } finally {boxes.dispose();}
  }};
}
