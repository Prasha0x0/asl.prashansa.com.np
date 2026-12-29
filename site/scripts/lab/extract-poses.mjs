// Run with the staged MediaPipe runtime and the public Kaggle class directories.
import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { resolve, extname } from 'node:path';
const [data, vendor, task, output] = process.argv.slice(2);
const letters = [...'abcdefghijklmnopqrstuvwxyz'];
const paths = new Map([['/model',task]]);
const candidates = {};
for (const label of letters) {
  const files = (await readdir(resolve(data,label))).filter(f=>f.endsWith('.jpeg')).sort();
  // Try distinct hands and views before near-identical neighbours in a burst.
  files.sort((a,b)=> Number(!a.includes('_1_cropped'))-Number(!b.includes('_1_cropped')));
  candidates[label] = files;
  for (const file of files) paths.set('/'+file,resolve(data,label,file));
}
for (const file of await readdir(vendor)) paths.set('/'+file,resolve(vendor,file));
const server=createServer(async(req,res)=>{
  const types={'.js':'text/javascript','.mjs':'text/javascript','.wasm':'application/wasm','.jpeg':'image/jpeg'};
  if(req.url==='/') return res.end('<!doctype html><title>Pose extraction</title>');
  try { const body=await readFile(paths.get(req.url)); res.setHeader('Content-Type',types[extname(req.url)]||'application/octet-stream'); res.end(body); }
  catch {res.writeHead(404).end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let browser;
try {
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--enable-unsafe-swiftshader']});
  const page=await browser.newPage();
  await page.goto('http://127.0.0.1:'+server.address().port);
  const poses=await page.evaluate(async candidates=>{
    const {HandLandmarker,FilesetResolver}=await import('/vision_bundle.mjs');
    const detector=await HandLandmarker.createFromOptions(await FilesetResolver.forVisionTasks(''),{
      baseOptions:{modelAssetPath:'/model',delegate:'CPU'},runningMode:'IMAGE',numHands:1});
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=480;
    const ctx=canvas.getContext('2d');
    const results={};
    for(const [label,files] of Object.entries(candidates)){
      results[label]=null;
      for(const file of files){
        const img=new Image(); img.src='/'+file; await img.decode();
        ctx.fillStyle='#000'; ctx.fillRect(0,0,480,480);
        const scale=360/Math.max(img.width,img.height);
        ctx.drawImage(img,(480-img.width*scale)/2,(480-img.height*scale)/2,img.width*scale,img.height*scale);
        const hand=detector.detect(canvas).worldLandmarks[0];
        if(hand?.length===21 && hand.every(p=>[p.x,p.y,p.z].every(Number.isFinite))){
          results[label]={file,points:hand.map(p=>[p.x,p.y,p.z].map(v=>Number(v.toFixed(6))))}; break;
        }
      }
    }
    detector.close(); return results;
  },candidates);
  await writeFile(output,JSON.stringify(poses,null,1)+'\n');
  console.log(Object.values(poses).filter(Boolean).length+' of 26 detected');
} finally {await browser?.close(); server.close();}
