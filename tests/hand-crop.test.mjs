import {test} from 'node:test';
import assert from 'node:assert/strict';
import {landmarkCrop} from '../site/hand-crop.mjs';
test('landmark extent is enlarged, squared, padded once and clipped', () => {
  const points = Array.from({length:21}, (_,i)=>({x:i/100,y:0.4+i/200}));
  assert.deepEqual(landmarkCrop(points,100,100),[0,30,24,59]);
});
