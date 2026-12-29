// Run after Astro build. Model serving is configured by the host.
import { copyFile, mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const site=fileURLToPath(new URL('../../',import.meta.url));
const dest=resolve(process.argv[2]||join(site,'dist'),'lab');
const req=createRequire(join(site,'package.json'));
async function root(name) {
  let dir=dirname(req.resolve(name));
  while(dir!==dirname(dir)){
    try {if(JSON.parse(await readFile(join(dir,'package.json'),'utf8')).name===name)return dir;}catch{}
    dir=dirname(dir);
  }
  throw Error('Cannot locate '+name);
}
const ort=await root('onnxruntime-web'), mp=await root('@mediapipe/tasks-vision');
await mkdir(join(dest,'vendor'),{recursive:true});
for(const file of ['ort.wasm.min.mjs','ort-wasm-simd-threaded.mjs','ort-wasm-simd-threaded.wasm']){
  await copyFile(join(ort,'dist',file),join(dest,'vendor',file));
}
for(const file of ['vision_bundle.mjs','wasm/vision_wasm_internal.js','wasm/vision_wasm_internal.wasm','wasm/vision_wasm_nosimd_internal.js','wasm/vision_wasm_nosimd_internal.wasm']){
  await copyFile(join(mp,file),join(dest,'vendor',file.split('/').at(-1)));
}
await copyFile(join(site,'src/scene/hand-tone.mjs'),join(dest,'hand-tone.mjs'));
await copyFile(join(site,'src/scene/mounts.mjs'),join(dest,'mounts.mjs'));
await copyFile(join(site,'hand-crop.mjs'),join(dest,'landmark-crop.mjs'));

const size=async file=>(await stat(file)).size;
async function vendorSize(files){
  const sizes=await Promise.all(files.map(f=>size(join(dest,'vendor',f))));
  return sizes.reduce((a,b)=>a+b,0);
}
// Upper bound on a fresh, uncompressed load. MediaPipe selects one WASM variant.
const shared=await size(join(dest,'reader.onnx'))+await vendorSize(['ort.wasm.min.mjs','ort-wasm-simd-threaded.mjs','ort-wasm-simd-threaded.wasm']);
const points=await size(join(site,'../models/hand_landmarker.task'))+await size(join(dest,'landmark-crop.mjs'))+
  await vendorSize(['vision_bundle.mjs'])+Math.max(...await Promise.all(['internal','nosimd_internal'].map(s=>
    vendorSize(['vision_wasm_'+s+'.js','vision_wasm_'+s+'.wasm']))));
const box=await size(join(site,'../models/hand-detector.onnx'));
await writeFile(join(dest,'sizes.json'),JSON.stringify({shared,points,box})+'\n');
