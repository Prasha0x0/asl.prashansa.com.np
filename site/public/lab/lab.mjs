import {handFilm} from './hand-film.mjs';
import {surface,context,loadReader,loadDetector,classify} from './inference.mjs';
import {rank,smooth} from './math.mjs';
import {poseViewer} from './poses.mjs';
const $=id=>document.getElementById(id);
const percent=p=>(100*p).toFixed(1)+'%';
const json=async path=>{const r=await fetch('/lab/'+path);if(!r.ok)throw Error('Data unavailable');return r.json();};
const [rows,poses,sizes]=await Promise.all([json('gallery.json'),json('poses.json'),json('sizes.json').catch(()=>null)]);
poseViewer(poses,$);
const film=handFilm($);
const samples=[...document.querySelectorAll('[data-sample]')];
let selected=0;
const upload=$('upload'),start=$('start'),stop=$('stop'),live=$('live'),crop=$('crop');
let revision=0, photoURL, reading=false, liveRun;
function controls(){
  const active=!!liveRun;
  start.disabled=active||reading;
  stop.disabled=!active;
  samples.forEach(button=>button.disabled=active);
  upload.disabled=$('detector').disabled=active;
  $('run-sample').disabled=active||reading;
  $('other').disabled=$('mirror').disabled=!active;
}
function ranking(top){
  $('ranking').replaceChildren(...top.map(([c,p])=>{
    const li=document.createElement('li'), label=document.createElement('strong'), bar=document.createElement('meter'), v=document.createElement('span');
    label.textContent=c;bar.min=0;bar.max=1;bar.value=p;bar.setAttribute('aria-label','Probability of '+c);v.textContent=percent(p);
    li.append(label,bar,v);return li;
  }));
}
function drawMaps(maps){
  const dest=$('computed-maps'),ctx=context(dest);
  ctx.imageSmoothingEnabled=false;
  for(const [i,m] of maps.entries()){
    const tile=surface(m.width,m.height),tc=context(tile),data=tc.createImageData(m.width,m.height);
    m.gray.forEach((v,k)=>{data.data.set([v,v,v,255],4*k);});
    tc.putImageData(data,0,0);ctx.drawImage(tile,i*64,0,64,64);
  }
  $('channel-list').textContent='Channels (from zero): '+maps.map(m=>m.channel).join(', ')+'.';
  $('maps').hidden=true;dest.hidden=false;
}
async function inspect(row,file){
  const token=++revision;
  film.clear();reading=true;controls();
  if(photoURL)URL.revokeObjectURL(photoURL);
  photoURL=file?URL.createObjectURL(file):null;
  const base=row?'/lab/samples/'+row.stem:'';
  const src=file?photoURL:base+'.png';
  $('picture').src=src;$('picture').alt=file?'Your selected hand crop':'Hand crop labelled '+row.label;
  $('picture-label').textContent=file?'Your local file':'Specimen '+(rows.indexOf(row)+1)+' · labelled '+row.label;
  $('source').textContent=file?'This file is read in this tab. Choose a tight crop of one hand.':row.source==='own'?'Owner crop · training status unverified. The gallery has no per-photo training record.':'Kaggle specimen. The fine-tuning script used all of these hands for training.';
  $('computed-maps').hidden=true;$('maps').hidden=!row;
  if(row){
    $('film-poster').src=base+'-input.png';
    $('film-poster').alt='Hand labelled '+row.label;
    $('film-caption').textContent='Sample '+row.label+' · recorded top answer '+row.top[0][0]+' · '+percent(row.top[0][1]);
    ranking(row.top);$('maps').src=base+'-maps.png';$('maps').alt='Four measured maps for '+row.label;
    $('channel-list').textContent='Channels (from zero): '+row.channels.join(', ')+'.';
  }else{ranking([]);$('channel-list').textContent='';}
  $('sample-status').textContent='Reading the crop…';
  try{
    const img=new Image();img.src=file?src:base+'-input.png';await img.decode();
    const input=surface(128);context(input).drawImage(img,0,0,128,128);
    const result=await classify(input,true);
    if(token!==revision)return;
    film.show(input,result,file?'Your crop':'Sample '+row.label);
    ranking(rank(result.scores).slice(0,5));drawMaps(result.maps);
    $('sample-status').textContent='Computed here with MyArch · five probabilities and four feature maps.';
  }catch{
    if(token===revision)$('sample-status').textContent=row?'Live inference is unavailable. Showing the recorded model output for this exact sample.':'Could not read this file. Choose a PNG, JPEG or WebP hand crop in a browser with WebAssembly.';
  }finally{if(token===revision){reading=false;controls();}}
}
function showStudio(){document.querySelector('#studio').scrollIntoView({block:'start'});}
for(const button of samples)button.onclick=()=>{
  selected=Number(button.dataset.sample);upload.value='';
  samples.forEach(key=>key.setAttribute('aria-pressed',String(key===button)));
  showStudio();void inspect(rows[selected]);
};
upload.onchange=()=>{if(upload.files[0]){
  samples.forEach(key=>key.setAttribute('aria-pressed','false'));
  showStudio();void inspect(null,upload.files[0]);
}};
$('run-sample').onclick=()=>upload.files[0]?inspect(null,upload.files[0]):inspect(rows[selected]);
function download(){
  const kind=$('detector').value;
  const detectorName=kind==='points'?'MediaPipe':'YOLOv8n';
  const summary=sizes
    ? (sizes[kind]/1e6).toFixed(1)+' MB for '+detectorName+' and up to '+(sizes.shared/1e6).toFixed(1)+' MB for the reader and runtime'
    : 'about '+(kind==='points'?'18 MB for MediaPipe':'13 MB for YOLOv8n')+' plus the reader and its WebAssembly runtime';
  $('download').textContent='On first use, this site loads '+summary+'. A cached file can be reused.';
}
$('detector').onchange=download;download();

function clearAnswer(run,message){
  film.clear();$('box-outline').getContext('2d').clearRect(0,0,$('box-outline').width,$('box-outline').height);run.history.length=0;context(crop).clearRect(0,0,128,128);
  $('answer').textContent='?';$('score').textContent=message;
}
async function shutdown(run,message){
  if(!run||run!==liveRun)return;
  liveRun=null;cancelAnimationFrame(run.frame);
  run.stream?.getTracks().forEach(track=>track.stop());
  live.pause();live.srcObject=null;
  // A pending detector call releases its session when the frame finishes.
  if(!run.busy)await run.detector?.close();
  if(liveRun)return;
  clearAnswer(run,'No frames yet.');$('speed').textContent='Speed unavailable.';
  $('shutter').hidden=false;$('camera-status').textContent=message;controls();
}
async function tick(run){
  if(run!==liveRun)return;
  if(live.readyState<2||live.currentTime===run.lastVideo){
    run.frame=requestAnimationFrame(()=>tick(run));return;
  }
  run.lastVideo=live.currentTime;
  const now=performance.now();
  run.busy=true;
  try{
    const frame=run.surface;
    if(frame.width!==live.videoWidth||frame.height!==live.videoHeight){frame.width=live.videoWidth;frame.height=live.videoHeight;}
    context(frame).drawImage(live,0,0);
    const other=$('other').getAttribute('aria-pressed')==='true';
    const box=await run.detector.box(frame,now,other);
    if(liveRun!==run)return;
    if(box && box[2]>box[0] && box[3]>box[1]){
      context(crop).drawImage(frame,box[0],box[1],box[2]-box[0],box[3]-box[1],0,0,128,128);
      const capture=film.finished;
      const result=await classify(crop,capture);
      const {scores}=result;
      if(liveRun!==run||run.selection!==other)return;
      if(capture)film.show(crop,result,'Camera frame');
      const overlay=$('box-outline');
      overlay.width=frame.width;overlay.height=frame.height;
      const pen=overlay.getContext('2d');pen.strokeStyle='#fff0db';pen.lineWidth=3;
      pen.strokeRect(box[0],box[1],box[2]-box[0],box[3]-box[1]);
      const [c,p]=rank(smooth(run.history,scores))[0], [raw,rawP]=rank(scores)[0];
      $('answer').textContent=p>=.5?c:'?';
      $('score').textContent=percent(p)+' mean · '+run.history.length+'/8 frames. Current frame: '+raw+' '+percent(rawP)+'.';
    }else{
      run.history.length=0;context(crop).clearRect(0,0,128,128);
      const outline=$('box-outline');context(outline).clearRect(0,0,outline.width,outline.height);
      $('answer').textContent='?';$('score').textContent='No hand found. Try more light or a little more space.';
      if(film.finished){film.clear();$('film-poster').hidden=true;$('film-caption').textContent='Waiting for a hand';}
    }
    const elapsed=performance.now()-now;
    const period=run.lastTime?now-run.lastTime:elapsed;run.lastTime=now;
    $('speed').textContent=(1000/Math.max(period,1)).toFixed(1)+' frames/s · '+Math.round(elapsed)+' ms processing';
  }catch{await shutdown(run,'Live reading stopped. The samples are still available.');}
  finally{
    run.busy=false;
    if(run===liveRun)run.frame=requestAnimationFrame(()=>tick(run));
    else await run.detector?.close();
  }
}
start.onclick=async()=>{
  if(liveRun||reading)return;
  const run={history:[],surface:surface(1),selection:$('other').getAttribute('aria-pressed')==='true'};
  film.clear();$('film-poster').hidden=true;$('film-caption').textContent='Waiting for a hand';liveRun=run;controls();
  $('camera-status').textContent='Loading the reader and hand detector…';
  try{
    let permission;
    try{
      permission=await navigator.permissions?.query({name:'camera'});
    }catch{
      // Some browsers do not expose camera permission through this API.
    }
    if(run!==liveRun)return;
    if(permission?.state==='denied')throw new DOMException('','NotAllowedError');
    if(!navigator.mediaDevices?.getUserMedia)throw Error('Camera access is unavailable here. Use HTTPS and a browser with a camera.');
    if(!globalThis.WebAssembly)throw Error('WebAssembly is unavailable. Choose a sample to see its recorded reading.');
    await Promise.all([loadReader(),document.fonts.ready,...Array.from(document.images,img=>img.decode().catch(()=>{}))]);if(run!==liveRun)return;
    const detector=await loadDetector($('detector').value);
    if(run!==liveRun){await detector.close();return;}
    run.detector=detector;
    $('camera-status').textContent='Waiting for camera permission…';
    const stream=await navigator.mediaDevices.getUserMedia({video:{width:{ideal:640},height:{ideal:480},facingMode:'user'},audio:false});
    if(run!==liveRun){stream.getTracks().forEach(t=>t.stop());return;}
    run.stream=stream;stream.getVideoTracks()[0].onended=()=>shutdown(run,'Camera disconnected. Samples are still available.');
    live.srcObject=stream;await live.play();
    if(run!==liveRun)return;
    $('shutter').hidden=true;$('camera-status').textContent='Live on this device. You can go offline now.';
    run.frame=requestAnimationFrame(()=>tick(run));
  }catch(err){
    const reason=err.name==='NotAllowedError'?'Camera permission was declined.':err.name==='NotFoundError'?'No camera was found.':
      !globalThis.WebAssembly||!navigator.mediaDevices?.getUserMedia?err.message:'Could not start the camera or its model.';
    await shutdown(run,reason+' The sample gallery is available.');
  }
};
stop.onclick=()=>shutdown(liveRun,'Camera off. Samples work without permission.');
$('mirror').onclick=()=>{const on=live.parentElement.classList.toggle('mirrored');$('mirror').setAttribute('aria-pressed',String(on));};
$('other').onclick=()=>{const on=$('other').getAttribute('aria-pressed')==='false';$('other').setAttribute('aria-pressed',String(on));if(liveRun){liveRun.selection=on;clearAnswer(liveRun,'Waiting for the next hand.');}};
window.addEventListener('pagehide',()=>{void shutdown(liveRun,'Camera off.');});
controls();
