import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
const [url,video]=process.argv.slice(2);
assert.ok(['localhost','127.0.0.1','[::1]'].includes(new URL(url).hostname));
const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--enable-unsafe-swiftshader','--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--use-file-for-fake-video-capture='+resolve(video)]});
try{
 const c=await b.newContext({permissions:['camera']});
 const p=await c.newPage();
 await p.addInitScript(()=>{Object.defineProperty(window,'WebAssembly',{value:undefined});});
 await p.goto(url);
 for(const width of [320,375,768,1280]){
   await p.setViewportSize({width,height:740});
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 }
 for(let i=0;i<48;i++){
   if(i===0)await p.click('#run-sample');
   else await p.locator('[data-sample="'+i+'"]').click();
   await p.waitForFunction(()=>document.querySelector('#sample-status').textContent.includes('recorded model output')&&document.querySelector('#picture').complete&&document.querySelector('#picture').naturalWidth>0);
   assert.equal(await p.locator('#ranking li').count(),5);
 }
 for(const l of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'){
   await p.locator('[data-letter="'+l+'"]').click();assert.match(await p.locator('#pose-caption').innerText(),new RegExp(l+' · 21'));
 }
 await p.locator('#yaw').focus();await p.keyboard.press('ArrowRight');assert.equal(await p.inputValue('#yaw'),'1');
 await p.click('#start');
 await p.waitForFunction(()=>document.querySelector('#camera-status').textContent.includes('WebAssembly is unavailable'));
 assert.match(await p.locator('#camera-status').innerText(),/WebAssembly is unavailable/);
 console.log('48 recorded sample views, 26 selectable poses, keyboard rotation, no-WASM message, four viewport widths passed');
 await c.close();
 const ctx=await b.newContext({permissions:['camera']});
 const page=await ctx.newPage();const requests=[];
 ctx.on('request',r=>requests.push(r.url()));
 await page.addInitScript(()=>{window.cspErrors=[];document.addEventListener('securitypolicyviolation',e=>window.cspErrors.push(e.effectiveDirective));});
 await page.goto(url);
 await page.evaluate(async()=>{
   const {loadDetector,surface}=await import('/lab/inference.mjs');
   window.detector=await loadDetector('points');
   const video=document.querySelector('video');video.srcObject=await navigator.mediaDevices.getUserMedia({video:true});await video.play();
   const canvas=surface(video.videoWidth,video.videoHeight);
   window.box=()=>{canvas.getContext('2d').drawImage(video,0,0);return detector.box(canvas,performance.now(),false);};
 });
 await ctx.setOffline(true);requests.length=0;
 let detected=0;
 for(let i=0;i<24;i++){
    if(await page.evaluate(()=>box())) detected++;
    await page.waitForTimeout(125);
 }
 assert.ok(detected>=8,'few hands detected: '+detected);
 assert.equal(requests.length,0);
 assert.deepEqual(await page.evaluate(()=>window.cspErrors),[]);
 console.log('Offline MediaPipe fake camera:',detected,'of 24 frames detected; 0 requests and 0 CSP violations');
 await page.evaluate(()=>{document.querySelector('video').srcObject.getTracks().forEach(t=>t.stop());detector.close();});
}finally{await b.close();}
