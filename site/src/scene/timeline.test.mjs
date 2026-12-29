import assert from 'node:assert/strict';
import test from 'node:test';
import { frame } from './timeline.mjs';

test('seek is repeatable and wraps through the same A', () => {
  for (const t of [0, 3.5, 8, 14, 19.5, 21.5]) {
    assert.deepEqual(frame(t), frame(t - 24));
    assert.deepEqual(frame(t), frame(t + 24));
  }
  assert.deepEqual(frame(NaN), frame(0));
});

test('the L holds and flattens before its four blocks, averages and scores', () => {
  assert.equal(frame(2).as, 0);
  assert.equal(frame(4).as, 1);
  assert.equal(frame(7).sl, 1);
  assert.equal(frame(8).flatten, 0);
  assert.equal(frame(10).input, 1);
  for (const [i, t] of [13, 14, 15.25, 16.5].entries()) {
    assert.deepEqual(frame(t).block, [0,1,2,3].map(n => +(n <= i)));
  }
  assert.equal(frame(17.8).pool, 1);
  assert.equal(frame(19).answer, 0);
  assert.equal(frame(20).answer, 1);
  assert.equal(frame(23.5).gather, 1);
});
