import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { probabilities, rank, smooth, normalize, strongestMap } from '../../public/lab/math.mjs';
import { project } from '../../public/lab/poses.mjs';
const read=async name=>JSON.parse(await readFile(new URL('../../public/lab/'+name,import.meta.url)));

test('classifier probabilities are stable, in sorted class order, and averaged after softmax',()=>{
  const logits=Array(36).fill(-999);logits[35]=999;
  assert.deepEqual(rank(probabilities(logits))[0],['Z',1]);
  const history=[];smooth(history,[1,0]);
  for(let i=0;i<7;i++)smooth(history,[0,1]);
  assert.equal(history.length,8);
  assert.deepEqual(smooth(history,[0,1]),[0,1]);
  const x=normalize([255,0,128,255],1);
  assert.ok(Math.abs(x[0]-(1-.485)/.229)<1e-6);
  assert.ok(Math.abs(x[1]+.456/.224)<1e-6);
  assert.deepEqual(Array.from(normalize([0,255,0,255],1,false)),[0,1,0]);
});
test('feature maps select the strongest mean, and scale only that channel',()=>{
  const m=strongestMap({dims:[1,2,1,2],data:Float32Array.from([8,0,4,8])});
  assert.equal(m.channel,1);assert.deepEqual(Array.from(m.gray),[128,255]);
});
test('every displayed specimen has a picture, actual input, four maps and five measured scores',async()=>{
  const rows=await read('gallery.json');
  assert.equal(rows.length,48);
  assert.equal(rows.filter(r=>r.source==='own').length,18);
  for(const row of rows){
    assert.equal(row.top.length,5);assert.equal(row.channels.length,4);
    row.top.forEach(([c,p],i)=>{assert.match(c,/^[0-9A-Z]$/);assert.ok(p>=0 && p<=1 && (!i||row.top[i-1][1]>=p));});
    for(const suffix of ['', '-input','-maps']){
      const img=await readFile(new URL('../../public/lab/samples/'+row.stem+suffix+'.png',import.meta.url));
      assert.equal(img.toString('ascii',1,4),'PNG');
      if(suffix) assert.deepEqual([img.readUInt32BE(16),img.readUInt32BE(20)],suffix==='-maps'?[256,64]:[128,128]);
    }
  }
});
test('all letter slots have an explicit detection outcome, rotation preserves joint distances',async()=>{
  const poses=await read('poses.json');
  assert.equal(Object.keys(poses).join(''),'abcdefghijklmnopqrstuvwxyz');
  for(const [letter,pose] of Object.entries(poses)){
    if(pose===null)continue;
    assert.ok(pose.file.startsWith('hand') && pose.file.includes('_'+letter+'_'));
    assert.equal(pose.points.length,21);assert.ok(pose.points.flat().every(Number.isFinite));
    const distance=pts=>Math.hypot(...pts[4].map((v,i)=>v-pts[0][i]));
    assert.ok(Math.abs(distance(project(pose.points,0,0))-distance(project(pose.points,87,12)))<1e-6);
  }
});
