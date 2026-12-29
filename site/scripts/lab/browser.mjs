import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
const [url,video,upload]=process.argv.slice(2);
assert.ok(['localhost','127.0.0.1','[::1]'].includes(new URL(url).hostname));
for(const path of ['/lab/vendor/ort.wasm.min.mjs','/lab/vendor/ort-wasm-simd-threaded.wasm','/lab/sizes.json']){
  const r=await fetch(new URL(path,url),{method:'HEAD'});
  assert.equal(r.status,200,'Missing staged asset '+path);
}
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:[
  '--enable-unsafe-swiftshader','--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--use-file-for-fake-video-capture='+resolve(video)]});
try{
  const ctx=await browser.newContext({viewport:{width:320,height:740},permissions:['camera']});
  let captureStarted=false;
  const activeRequests=[];
  await ctx.exposeBinding('cameraAcquired',()=>{captureStarted=true;});
  await ctx.addInitScript(()=>{
    const acquire=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia=async options=>{
      const stream=await acquire(options);
      await window.cameraAcquired();
      return stream;
    };
  });
  const page=await ctx.newPage();const requests=[],external=[],errors=[];
  ctx.on('request',r=>{requests.push(r.url());if(captureStarted)activeRequests.push(r.url());if(r.url().startsWith('http')&&new URL(r.url()).origin!==new URL(url).origin)external.push(r.url());});
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{window.cspErrors=[];document.addEventListener('securitypolicyviolation',e=>window.cspErrors.push(e.effectiveDirective));});
  const get=id=>page.locator('#'+id);
  const wait=fn=>page.waitForFunction(fn,null,{timeout:90000});
  await page.goto(url);
  await wait(()=>!document.querySelector('#start').disabled);
  assert.equal(requests.some(u=>/vendor|reader\.onnx|hand_landmarker|hand-detector/.test(u)),false);
  await get('run-sample').click();await wait(()=>document.querySelector('#sample-status').textContent.startsWith('Computed here'));
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  assert.equal(await page.locator('[data-sample]').count(),48);
  assert.equal(requests.some(u=>/vision_bundle|hand_landmarker|hand-detector/.test(u)),false);
  const manifest=await (await fetch(new URL('/lab/gallery.json',url))).json();
  for(const [i,row] of manifest.entries()){
    if(i)await page.locator('[data-sample="'+i+'"]').click();
    await wait(()=>document.querySelector('#sample-status').textContent.startsWith('Computed here'));
    assert.deepEqual(await get('ranking').locator('strong').allTextContents(),row.top.map(([label])=>label));
    const actual=await get('ranking').locator('meter').evaluateAll(meters=>meters.map(m=>m.value));
    assert.ok(actual.every((p,k)=>Math.abs(p-row.top[k][1])<1e-4));
  }
  await get('upload').setInputFiles(upload);
  await wait(()=>document.querySelector('#picture').src.startsWith('blob:') && document.querySelector('#sample-status').textContent.startsWith('Computed here'));
  await page.locator('[data-letter="Z"]').click();await get('yaw').focus();await page.keyboard.press('ArrowRight');
  assert.match(await get('pose-note').innerText(),/one instant of Z/);
  await get('reset-angle').click();assert.equal(await get('yaw').inputValue(),'0');
  await page.locator('summary').filter({hasText:'Detector and offline use'}).click();
  for(const detector of ['points','box']){
    await get('detector').selectOption(detector);await get('start').click();
    await wait(()=>document.querySelector('#score').textContent.includes('8/8'));
    assert.equal(await get('hand-film').isVisible(),true);
    await get('lab-time').fill('4.8');
    assert.match(await get('film-caption').innerText(),/Camera frame.*Block 3.*64 measured channels/);
    await get('plain').locator('summary').click();
    const track=await page.evaluateHandle(()=>document.querySelector('video').srcObject.getVideoTracks()[0]);
    await ctx.setOffline(true);requests.length=0;
    await get('mirror').click();await get('other').click();
    await wait(()=>document.querySelector('#score').textContent.includes('8/8'));
    const first=await get('score').innerText();
    await page.waitForFunction(s=>{const t=document.querySelector('#score').textContent;return t!==s&&t.includes('8/8');},first,{timeout:45000});
    assert.equal(requests.length,0);await get('stop').click();
    assert.equal(await track.evaluate(t=>t.readyState),'ended');
    await track.dispose();captureStarted=false;assert.equal(await get('hand-film').isVisible(),false);await get('plain').locator('summary').click();
    assert.deepEqual(activeRequests,[]);
    await ctx.setOffline(false);
    console.log(detector+': live probability changes offline, 0 requests, capture track ended');
  }
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.deepEqual(await page.evaluate(()=>window.cspErrors),[]);
  await ctx.close();
  const blockedContext=await browser.newContext();
  const blockedPage=await blockedContext.newPage();
  const cdp=await blockedContext.newCDPSession(blockedPage);
  const {targetInfo:{browserContextId}}=await cdp.send('Target.getTargetInfo');
  await cdp.send('Browser.setPermission',{
    browserContextId,origin:new URL(url).origin,permission:{name:'camera'},setting:'denied',
  });
  const blockedRequests=[];
  blockedPage.on('request',request=>blockedRequests.push(new URL(request.url()).pathname));
  await blockedPage.goto(url);
  assert.equal(await blockedPage.evaluate(async()=>(await navigator.permissions.query({name:'camera'})).state),'denied');
  await blockedPage.locator('#start').press('Enter');
  await blockedPage.waitForFunction(()=>document.querySelector('#camera-status').textContent.includes('Camera permission was declined.'));
  assert.deepEqual(blockedRequests.filter(path=>/\/vendor\/|\.(onnx|task)$/.test(path)),[]);
  await blockedPage.locator('[data-sample="2"]').press('Enter');
  await blockedPage.waitForFunction(()=>document.querySelector('#sample-status').textContent.startsWith('Computed here'));
  await blockedContext.close();
  for(const mode of ['denied','absent','no-wasm']){
    const c=await browser.newContext(),p=await c.newPage();
    await p.addInitScript(mode=>{
      if(mode==='no-wasm')Object.defineProperty(window,'WebAssembly',{value:undefined});
      else {
        if(mode==='denied')Object.defineProperty(navigator.permissions,'query',{value:async()=>{throw new TypeError('Unsupported permission');}});
        Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async()=>{throw new DOMException('',mode==='denied'?'NotAllowedError':'NotFoundError');}});
      }
    },mode);
    await p.goto(url);await p.locator('#start').click();
    await p.waitForFunction(()=>/declined|No camera|WebAssembly is unavailable/.test(document.querySelector('#camera-status').textContent),null,{timeout:90000});
    await p.locator('[data-sample="2"]').click();
    await p.waitForFunction(()=>/Computed here|Showing the recorded/.test(document.querySelector('#sample-status').textContent));
    assert.equal(await p.locator('#ranking li').count(),5);
    await c.close();
  }
  console.log('Gallery, upload, 3D, 320 px, permission denial, absent camera and missing WebAssembly passed.');
}finally{await browser.close();}
