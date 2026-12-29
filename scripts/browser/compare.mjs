import {FilesetResolver, HandLandmarker} from './vision_bundle.mjs';
import * as ort from './ort.wasm.min.mjs';

const side = 640;
function expanded(box, factor) {
  const [x, y, r, b] = box;
  const dx = (r-x)*(factor-1)/2, dy = (b-y)*(factor-1)/2;
  return [x-dx, y-dy, r+dx, b+dy];
}
function iou(a,b) {
  const intersection = Math.max(0, Math.min(a[2],b[2])-Math.max(a[0],b[0])) *
    Math.max(0, Math.min(a[3],b[3])-Math.max(a[1],b[1]));
  return intersection / ((a[2]-a[0])*(a[3]-a[1])+(b[2]-b[0])*(b[3]-b[1])-intersection);
}
export async function compare() {
  ort.env.wasm.numThreads = 1;
  const yolo = await ort.InferenceSession.create('hand-detector.onnx', {executionProviders:['wasm']});
  const files = await FilesetResolver.forVisionTasks('.');
  const detector = await HandLandmarker.createFromOptions(files, {
    baseOptions:{modelAssetPath:'hand_landmarker.task',delegate:'CPU'}, runningMode:'IMAGE',numHands:1,
  });
  const records = await (await fetch('frames.json')).json();
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = side;
  const ctx = canvas.getContext('2d',{willReadFrequently:true});
  const pixels = side*side;
  for (const row of records) {
    const image = new Image();
    image.src = row.file;
    await image.decode();
    ctx.drawImage(image,0,0);
    const rgba = ctx.getImageData(0,0,side,side).data;
    const tensor = new Float32Array(3*pixels);
    for (let i=0;i<pixels;i++) {
      for (let c=0;c<3;c++) tensor[c*pixels+i] = rgba[4*i+c]/255;
    }
    const output = (await yolo.run({image:new ort.Tensor('float32',tensor,[1,3,side,side])})).boxes;
    const n = output.dims[2], data = output.data;
    let k=0;
    for(let i=1;i<n;i++) if(data[4*n+i]>data[4*n+k]) k=i;
    if (data[4*n+k]>=0.5) {
      const [x,y,w,h] = [0,1,2,3].map(c=>data[c*n+k]);
      row.yolo = [x-w/2,y-h/2,x+w/2,y+h/2];
    }
    const points = detector.detect(canvas).landmarks[0];
    if (points) {
      const x = points.map(p=>p.x*side), y = points.map(p=>p.y*side);
      row.landmarks = [Math.min(...x),Math.min(...y),Math.max(...x),Math.max(...y)];
    }
  }
  const calibration = records.filter(r=>r.calibration && r.box && r.landmarks);
  let factor=1, best=-1;
  for(let step=0;step<=40 && calibration.length;step++) {
    const f=1+step*0.025;
    const total=calibration.reduce((sum,r)=>sum+iou(r.box,expanded(r.landmarks,f)),0);
    if(total>best) {best=total;factor=f;}
  }
  const test=records.filter(r=>!r.calibration);
  const report={calibration_detected:calibration.length, calibration_hands:12, expansion:factor,
    reference:'Known pasted foreground extent', positives:24, negatives:24, face_only:12};
  for(const name of ['yolo','landmarks']) {
    const detected=test.filter(r=>r[name]);
    const overlaps=detected.filter(r=>r.box).map(r=>iou(r.box,expanded(r[name],name==='yolo'?1:factor)));
    report[name]={detected_hand_frames:overlaps.length, hits_iou50:overlaps.filter(v=>v>=0.5).length,
      mean_iou_all_hand_frames:overlaps.reduce((a,b)=>a+b,0)/24,
      false_positive_no_hand:detected.filter(r=>!r.box).length,
      false_positive_face_only:detected.filter(r=>!r.box && r.face).length};
  }
  detector.close();
  await yolo.release();
  return report;
}
