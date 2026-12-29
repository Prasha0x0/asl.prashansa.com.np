import {handTone} from './hand-tone.mjs';
import {mounts} from './mounts.mjs';

// Pack every channel while its ONNX tensor is still alive. Each tile has its own scale.
export function activationWall(tensor) {
  const [,channels,height,width]=tensor.dims;
  const columns=channels===128?16:8;
  const canvas=document.createElement('canvas');
  canvas.width=columns*width;
  canvas.height=channels/columns*height;
  const ctx=canvas.getContext('2d'), pixels=ctx.createImageData(canvas.width,canvas.height);
  const plane=width*height, values=tensor.data;
  const means=[];
  for(let c=0;c<channels;c++){
    const offset=c*plane;
    let max=1e-12,sum=0;
    for(let i=0;i<plane;i++){max=Math.max(max,values[offset+i]);sum+=values[offset+i];}
    means.push(sum/plane);
    for(let y=0;y<height;y++){
      let dst=4*((Math.floor(c/columns)*height+y)*canvas.width+(c%columns)*width);
      for(let x=0;x<width;x++){
        const v=values[offset+y*width+x]/max;
        pixels.data[dst++]=18+225*v; pixels.data[dst++]=16+195*v;
        pixels.data[dst++]=15+164*v; pixels.data[dst++]=255;
      }
    }
  }
  ctx.putImageData(pixels,0,0);
  const ranked=means.map((_,c)=>c).sort((a,b)=>means[b]-means[a]);
  return {canvas,channels,columns,width,height,ranked,cells:mounts(800/385,channels,true)};
}

export function handFilm($){
  const canvas=$('hand-film'), ctx=canvas.getContext('2d'), slider=$('lab-time'), play=$('film-play');
  let shot, time=0, raf=0, previous=0, playing=false;
  const stop=()=>{cancelAnimationFrame(raf);previous=0;playing=false;play.textContent=time>=7.99?'Replay film':'Play film';};
  function draw(){
    if(!shot)return;
    ctx.fillStyle='#151314';ctx.fillRect(0,0,800,460);
    ctx.imageSmoothingEnabled=false;
    let caption;
    if(time<2.8){
      const flat=Math.min(1,Math.max(0,(time-1.25)/.95));
      const angle=(1-flat)*(.42-.19*time);
      ctx.globalAlpha=1-flat;
      for(const p of shot.points){
        ctx.fillStyle=p.color;
        const x=Math.cos(angle)*p.x+Math.sin(angle)*p.depth;
        ctx.fillRect(400+x,205+p.y,3.7,3.7);
      }
      ctx.globalAlpha=flat;
      ctx.drawImage(shot.crop,246,51,308,308);
      ctx.strokeStyle='#bdab97';ctx.strokeRect(245,50,310,310);
      ctx.globalAlpha=1;
      caption=time<1.6?'Photographed points · illustrated depth':'Model input · 128 × 128 RGB';
    }else if(time<6.4){
      const progress=(time-2.8)/.9, block=Math.min(3,Math.floor(progress));
      const wall=shot.result.walls[block];
      const scale=1+.05*(progress-block);
      for(const [slot,cell] of wall.cells.entries()){
        const c=wall.ranked[slot], col=c%wall.columns, row=Math.floor(c/wall.columns);
        const cx=(cell.x+cell.w/2)*385, cy=(cell.y+cell.h/2)*385;
        const side=Math.min(cell.w,cell.h)*385*.92*scale;
        ctx.drawImage(wall.canvas,col*wall.width,row*wall.height,wall.width,wall.height,
          (cx-400)*scale+400-side/2,cy-side/2+8,side,side);
      }
      caption='Block '+(block+1)+' · '+wall.channels+' measured channels';
    }else{
      const scores=shot.result.scores, peak=Math.max(...scores), best=scores.indexOf(peak);
      const letter='0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ'[best];
      ctx.fillStyle='#ff8767';ctx.font='190px Georgia, serif';ctx.fillText(letter,76,245);
      ctx.fillStyle='#f4e6d6';ctx.font='34px sans-serif';ctx.fillText((100*peak).toFixed(1)+'%',82,307);
      for(let i=0;i<scores.length;i++){
        ctx.fillStyle=i===best?'#ff8767':'#a2988c';
        ctx.fillRect(300+i*12,310-220*scores[i],9,Math.max(2,220*scores[i]));
      }
      caption='Top answer for this single crop · 36 classes';
    }
    $('film-caption').textContent=shot.name+' / '+caption;
    slider.value=String(time);slider.setAttribute('aria-valuetext',caption);
  }
  function tick(now){
    if(!playing)return;
    time=Math.min(7.99,time+(previous?Math.min(120,now-previous)/1000:0));previous=now;
    draw();
    if(time===7.99)stop();else raf=requestAnimationFrame(tick);
  }
  function start(){if(time>=7.99)time=0;playing=true;play.textContent='Pause film';raf=requestAnimationFrame(tick);}
  play.onclick=()=>playing?stop():start();
  slider.oninput=()=>{time=Number(slider.value);stop();draw();};
  return {
    get finished(){return !shot||time>=7.99;},
    show(input,result,name){
      stop();
      const crop=document.createElement('canvas');crop.width=crop.height=128;
      const cc=crop.getContext('2d');cc.drawImage(input,0,0);
      const pixels=cc.getImageData(0,0,128,128).data,points=[];
      for(let y=1;y<128;y+=2)for(let x=1;x<128;x+=2){
        const i=(y*128+x)*4,r=pixels[i],g=pixels[i+1],b=pixels[i+2];
        if(Math.max(r,g,b)<23)continue;
        points.push({x:(x-64)*2.4,y:(y-64)*2.4,
          depth:42*Math.max(0,1-Math.hypot(x-64,y-64)/90),color:'rgb('+handTone(r,g,b).join(',')+')'});
      }
      shot={crop,points,result,name};time=0;canvas.hidden=false;$('film-poster').hidden=true;
      play.disabled=slider.disabled=false;draw();
      if(!matchMedia('(prefers-reduced-motion: reduce)').matches)start();
    },
    clear(){
      stop();shot=null;time=0;slider.value='0';ctx.clearRect(0,0,800,460);
      play.disabled=slider.disabled=true;canvas.hidden=true;$('film-poster').hidden=false;
      $('film-caption').textContent='Choose a crop or start the camera';
    }
  };
}
