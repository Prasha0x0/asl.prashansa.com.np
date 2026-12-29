export const labels = [...'0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ'];
export const layerNames = [1,2,3,4].map(i => `/block${i}/block${i}.2/Relu_output_0`);

export function probabilities(logits) {
  const max = Math.max(...logits);
  const scores = Array.from(logits, x => Math.exp(x-max));
  const total = scores.reduce((a,b) => a+b, 0);
  return scores.map(x=>x/total);
}

export function rank(scores) {
  return scores.map((p,i)=>[labels[i], p]).sort((a,b)=>b[1]-a[1]);
}

export function smooth(history, frame) {
  history.push(frame);
  if (history.length>8) history.shift();
  return frame.map((_,i)=>history.reduce((sum,p)=>sum+p[i],0)/history.length);
}

export function normalize(rgba, side, imagenet=true) {
  const means=[.485,.456,.406], deviations=[.229,.224,.225];
  const area=side*side, out=new Float32Array(area*3);
  for(let c=0;c<3;c++) {
    for(let i=0;i<area;i++){
      const v=rgba[i*4+c]/255;
      out[c*area+i]=imagenet?(v-means[c])/deviations[c]:v;
    }
  }
  return out;
}

export function strongestMap(tensor) {
  const [,channels,h,w]=tensor.dims;
  const size=h*w;
  let best=0, high=-Infinity;
  for(let c=0;c<channels;c++){
    let sum=0;
    for(let i=c*size;i<(c+1)*size;i++) sum+=tensor.data[i];
    if(sum>high){high=sum;best=c;}
  }
  const values=tensor.data.subarray(best*size,(best+1)*size);
  const peak=Math.max(1e-12,...values);
  return {channel:best,width:w,height:h,gray:Uint8ClampedArray.from(values,v=>255*v/peak)};
}
