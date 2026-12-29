const links=[[0,1,2,3,4],[0,5,6,7,8],[5,9,10,11,12],[9,13,14,15,16],[13,17,18,19,20],[0,17]];
export function project(points,yaw,pitch){
  const ax=pitch*Math.PI/180, ay=yaw*Math.PI/180;
  const center=[0,1,2].map(c=>points.reduce((s,p)=>s+p[c],0)/points.length);
  const offsets=points.map(p=>p.map((v,i)=>v-center[i]));
  const scale=185/Math.max(...offsets.map(p=>Math.hypot(...p)),.001);
  return offsets.map(([x,y,z])=>{
    const h=x*Math.cos(ay)+z*Math.sin(ay), d=z*Math.cos(ay)-x*Math.sin(ay);
    return [250+h*scale,225+(y*Math.cos(ax)-d*Math.sin(ax))*scale,(d*Math.cos(ax)+y*Math.sin(ax))*scale];
  });
}
export function poseViewer(poses,$){
  const canvas=$('skeleton'),ctx=canvas.getContext('2d');
  let letter='A';
  const keys=document.querySelectorAll('[data-letter]');
  const yaw=$('yaw'),pitch=$('pitch');
  function draw(){
    const pose=poses[letter.toLowerCase()];
    ctx.fillStyle='#211d19';ctx.fillRect(0,0,500,450);
    if(!pose){$('pose-note').textContent='No complete set of joints was detected for this letter.';return;}
    const points=project(pose.points,+yaw.value,+pitch.value);
    const strokes=links.flatMap(chain=>chain.slice(1).map((b,i)=>[points[chain[i]],points[b]]));
    strokes.sort(([a,b],[c,d])=>(c[2]+d[2])-(a[2]+b[2]));
    ctx.lineCap='round';
    for(const [a,b] of strokes){
      ctx.globalAlpha=Math.max(.42,Math.min(1,.78-(a[2]+b[2])/800));
      ctx.lineWidth=5;ctx.strokeStyle='#f1dfca';ctx.beginPath();ctx.moveTo(a[0],a[1]);ctx.lineTo(b[0],b[1]);ctx.stroke();
    }
    ctx.globalAlpha=1;
    for(const [i,p] of points.entries()){
      ctx.beginPath();ctx.arc(p[0],p[1],i===0?8:4,0,2*Math.PI);ctx.fillStyle=i===0?'#211d19':'#f4eee4';ctx.fill();
      ctx.lineWidth=2;ctx.strokeStyle='#f4eee4';ctx.stroke();
    }
    $('pose-caption').textContent=letter+' · 21 detected joints · '+pose.file.split('_')[0].replace('hand','Kaggle hand ');
    $('pose-note').textContent='JZ'.includes(letter)?'This is one instant of '+letter+'. The motion is missing from a still photograph.':'The open circle marks the wrist.';
  }
  for(const key of keys)key.onclick=()=>{
    letter=key.dataset.letter;
    keys.forEach(button=>button.setAttribute('aria-pressed',String(button===key)));
    draw();
  };
  for(const el of [yaw,pitch])el.addEventListener('input',draw);
  $('reset-angle').onclick=()=>{yaw.value=pitch.value=0;draw();};
  let drag;
  canvas.onpointerdown=e=>{drag=[e.clientX,e.clientY,+yaw.value,+pitch.value];canvas.setPointerCapture(e.pointerId);};
  canvas.onpointermove=e=>{if(drag){yaw.value=drag[2]+(e.clientX-drag[0])*.8;pitch.value=drag[3]+(e.clientY-drag[1])*.8;draw();}};
  canvas.onlostpointercapture=()=>{drag=null;};
  draw();
}
