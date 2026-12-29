const pct = p => (100*p).toFixed(1)+'%';
const names = ['Thumb','Index','Middle','Ring','Little'];

export function labMarkup(rows,poses) {
  const first=rows[0], base='/lab/samples/'+first.stem;
  const tile=(row,index)=>`<button type="button" data-sample="${index}" aria-label="Read ${row.label}, ${row.source==='own'?'owner':'Kaggle'} crop ${index+1}" aria-pressed="${index===0}"><img src="/lab/samples/${row.stem}-input.png" width="64" height="64" alt=""><b>${row.label}</b></button>`;
  const tiles=(source)=>rows.map((r,i)=>r.source===source?tile(r,i):'').join('');
  return `<article id="asl-lab" class="asl-lab">
<header class="lab-intro"><p class="lab-kicker">Manual alphabet / Hand lab</p>
<h1>Read your hand.</h1><p>Hold a letter up to the camera, or choose a photograph. Watch one crop become points, pixels, four layers of filters and a letter. Everything runs on your device.</p></header>
<section id="studio" aria-labelledby="camera-heading">
<header class="lab-heading"><h2 id="camera-heading">Inside the reader</h2></header>
<div class="studio-grid"><figure class="studio-screen"><img id="film-poster" width="128" height="128" src="${base}-input.png" alt="First sample, a hand making A"><canvas id="hand-film" width="800" height="460" role="img" aria-label="Film of the selected crop and its measured responses" hidden></canvas><figcaption id="film-caption">Sample A · ready to read</figcaption></figure>
<div class="studio-controls"><p>Hold one hand still with space around it. Each film follows one captured frame. Open the camera view below for a continuous reading.</p>
<div class="lab-tools"><button id="start" disabled>Start the camera</button><button id="stop" disabled>Stop</button></div>
<p id="download"></p><button id="run-sample" type="button" disabled>Play sample film</button> <a href="#samples">Choose a hand ↓</a>
<p id="camera-status" class="lab-status" role="status">Camera off. Samples work without permission.</p>
</div></div>
<div class="film-tools"><button id="film-play" disabled>Pause film</button><label>Film position<input id="lab-time" type="range" min="0" max="7.99" value="0" step=".01" disabled></label></div>
<details id="plain"><summary>Camera view, crop and live readings</summary>
<div class="lab-camera"><figure><div class="lab-video"><video id="live" playsinline muted aria-label="Local camera preview"></video><canvas id="box-outline" width="640" height="480" aria-hidden="true"></canvas><span id="shutter">Camera off</span></div><figcaption>Camera view</figcaption></figure>
<figure><canvas id="crop" width="128" height="128" role="img" aria-label="Exact classifier input"></canvas><figcaption>Model input · 128 × 128</figcaption></figure>
<div class="lab-live-answer"><h3>Reading</h3><output id="answer" aria-label="Smoothed answer">?</output><p id="score">No frames yet.</p><p id="speed">Speed unavailable.</p></div></div>
<div class="lab-tools"><button id="mirror" type="button" aria-pressed="false" disabled>Mirror preview</button><button id="other" type="button" aria-pressed="false" disabled>Other hand</button></div>
<p>With two hands in view, Other hand changes which one is read. The answer uses the mean of the last eight accepted frames. Below 50% it reads “?”.</p>
</details>
<details><summary>Detector and offline use</summary>
<label>Find the hand<select id="detector"><option value="points">MediaPipe · joints</option><option value="box">Project YOLOv8n · box</option></select></label><p>The project detector sometimes boxed a face. MediaPipe looks for hand joints.</p><p>Start the camera, wait for a live reading, then go offline. Stop releases the camera.</p></details>
</section>
<section id="samples" aria-labelledby="sample-heading"><header class="lab-heading"><p class="lab-kicker">Sample library</p><h2 id="sample-heading">Choose a hand</h2></header>
<p>Pick a crop to play its film. Each tile runs the same fine-tuned reader.</p>
<h3>My hand</h3><p>I photographed these 18 crops. No surviving record confirms which were used for training.</p>
<div class="sample-wall">${tiles('own')}</div>
<h3>Public dataset</h3><p>The fine-tuning script uses all Kaggle hands for training.</p><div class="sample-wall">${tiles('kaggle')}</div>
<label class="upload-label">Or open a crop from your device<input type="file" id="upload" accept="image/png,image/jpeg,image/webp"></label>
<p id="source">Owner crop · training status unverified.</p>
<div class="lab-reading"><figure class="lab-specimen"><img id="picture" width="320" height="320" src="${base}.png" alt="Approved hand crop labelled A"><figcaption id="picture-label">Specimen 1 · labelled A</figcaption></figure>
<div class="lab-answers"><h3>Five readings</h3><p>This model always scores all 36 letters and digits, even when an uploaded image contains no hand.</p><ol id="ranking">${first.top.map(([c,p])=>`<li><strong>${c}</strong><meter value="${p}" min="0" max="1" aria-label="Probability of ${c}"></meter><span>${pct(p)}</span></li>`).join('')}</ol></div></div>
<figure class="lab-maps"><img id="maps" width="256" height="64" src="${base}-maps.png" alt="Four activation maps for the A crop"><canvas id="computed-maps" width="256" height="64" aria-label="Computed feature maps" role="img" hidden></canvas>
<div class="lab-map-labels">${[16,32,64,128].map((c,i)=>`<span>Block ${i+1}<small>${c} channels</small></span>`).join('')}</div>
<figcaption>In each block I show the channel with the highest mean activation. Bright areas respond most within that map. <span id="channel-list">Channels (from zero): ${first.channels.join(', ')}.</span></figcaption></figure>
<p class="lab-status" id="sample-status" role="status">Recorded model output for this crop.</p>
<noscript>The first specimen and its measured outputs are ready to read. Enable JavaScript to change hands.</noscript></section>
<section aria-labelledby="pose-heading"><header class="lab-heading"><span>03 / Joint study</span><h2 id="pose-heading">Turn a hand</h2></header>
<p>These positions come from MediaPipe’s estimate of 21 joints in a single Kaggle photograph per letter. Drag the hand to turn it, or use the angle sliders. Depth is an estimate from one view.</p>
<div class="lab-pose"><figure><canvas id="skeleton" width="500" height="450" aria-label="Rotatable three-dimensional joint diagram" role="img"></canvas><figcaption id="pose-caption">Wrist and five fingers · estimated joint positions</figcaption></figure>
<div><div class="letter-keys" role="group" aria-label="Letter pose">${Object.keys(poses).map(l=>`<button type="button" data-letter="${l.toUpperCase()}" aria-pressed="${l==='a'}">${l.toUpperCase()}</button>`).join('')}</div><label>Turn sideways<input id="yaw" type="range" min="-180" max="180" value="0"></label><label>Tilt up or down<input id="pitch" type="range" min="-90" max="90" value="0"></label><button id="reset-angle">Front view</button><p>From the wrist: ${names.join(', ').toLowerCase()} finger chains.</p></div></div>
<p id="pose-note" role="status"></p><p>J and Z are movements. A photograph catches only one instant of either letter. This lab examines the manual alphabet, one small part of American Sign Language.</p></section></article>`;
}
